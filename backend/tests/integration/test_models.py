"""
Integration tests for SQLAlchemy database models.
These tests verify database constraints, relationships, and the SCD2 versioning logic.
"""

import pytest
from sqlalchemy.exc import IntegrityError
from models import User, Tree, Branch, Person
from datetime import datetime, timezone

def test_create_user_generates_uuid_and_timestamp(db_session):
    """
    Verify that saving a new User automatically generates a primary key UUID
    and a created_at timestamp via the database defaults.
    """
    new_user = User(
        username="analytical_user",
        email="data@example.com",
        hashed_password="secure_hash_mock"
    )
    
    db_session.add(new_user)
    db_session.commit()
    db_session.refresh(new_user)  # Refresh to fetch auto-generated DB values
    
    assert new_user.id is not None
    assert new_user.created_at is not None
    assert new_user.username == "analytical_user"


def test_versioned_mixin_scd2_defaults(db_session):
    """
    Test that the VersionedMixin correctly injects the branch_id foreign key
    and sets the default Slowly Changing Dimension (SCD2) timestamps.
    """
    # Arrange: A Person requires a Branch, which requires a Tree and a User
    user = User(username="admin", email="admin@test.com", hashed_password="pw")
    tree = Tree(name="Master Graph")
    db_session.add_all([user, tree])
    db_session.commit()

    branch = Branch(name="master_branch", tree_id=tree.id, owner_id=user.id)
    db_session.add(branch)
    db_session.commit()

    # Act: Create a Person attached to the branch
    person = Person(
        given_name="Ada",
        surname="Lovelace",
        gender="Female",
        branch_id=branch.id
    )
    db_session.add(person)
    db_session.commit()
    db_session.refresh(person)

    # Assert
    assert person.entity_id is not None
    assert person.branch_id == branch.id
    assert person.valid_from is not None
    assert person.valid_to is not None
    assert person.is_active is True
    assert person.superseded_by is None


def test_foreign_key_constraint_blocks_invalid_branch(db_session):
    """
    Verify that the database strictly enforces referential integrity.
    Attempting to create a Branch with a non-existent Tree ID should fail.
    """
    # Arrange
    import uuid
    user = User(username="rogue_user", email="rogue@test.com", hashed_password="pw")
    db_session.add(user)
    db_session.commit()
    
    fake_tree_id = uuid.uuid4()
    
    invalid_branch = Branch(
        name="orphan_branch", 
        tree_id=fake_tree_id, 
        owner_id=user.id
    )
    db_session.add(invalid_branch)
    
    # Act & Assert
    # We expect PostgreSQL to throw an IntegrityError because fake_tree_id does not exist
    with pytest.raises(IntegrityError):
        db_session.commit()

def test_person_scd2_update_preserves_history(db_session):
    """
    Test that updating a Person utilizes SCD2 to create a new row
    and accurately closes the old one.
    """
    from crud import update_person
    from schema import PersonUpdate

    # Arrange
    user = User(username="scd2_user", email="scd2@test.com", hashed_password="pw")
    tree = Tree(name="SCD2 Graph")
    db_session.add_all([user, tree])
    db_session.commit()
    branch = Branch(name="master_branch", tree_id=tree.id, owner_id=user.id)
    db_session.add(branch)
    db_session.commit()

    person = Person(
        given_name="Original",
        surname="Name",
        gender="Male",
        branch_id=branch.id,
        json_data={"birth_date": "1900-01-01", "original_key": "stay"}
    )
    db_session.add(person)
    db_session.commit()
    db_session.refresh(person)
    original_id = str(person.entity_id)

    stable_entity_id = person.entity_id
    original_record_id = person.record_id

    # Act
    update_payload = PersonUpdate(
        first_name="Updated",
        death_date="1980-01-01",
        details={"bio": "Important figure"}
    )
    new_person = update_person(db_session, original_id, update_payload)

    # Assert
    # 1. New Person checks
    assert new_person.entity_id == stable_entity_id
    assert new_person.record_id != original_record_id
    assert new_person.given_name == "Updated"
    assert new_person.surname == "Name" # Merged from old person
    assert new_person.json_data["birth_date"] == "1900-01-01" # Preserved deepcopy
    assert new_person.json_data["death_date"] == "1980-01-01"
    assert new_person.is_active is True

    # 2. Old Person checks
    # Refetch to ensure we get closed values
    db_session.expire_all()
    old_person = db_session.query(Person).filter(Person.record_id == original_record_id).first()    
    assert old_person.is_active is False
    assert old_person.valid_to < datetime.now(timezone.utc)
    assert old_person.superseded_by == new_person.record_id