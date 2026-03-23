"""
Integration tests for SQLAlchemy database models.
These tests verify database constraints, relationships, and the SCD2 versioning logic.
"""

import pytest
from sqlalchemy.exc import IntegrityError
from models import User, Tree, Branch, Person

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
    assert person.record_id is not None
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