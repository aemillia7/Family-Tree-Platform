"""
Integration tests for the Branch Merge Feature using Test-Driven Development (TDD).
These tests verify the Diff calculation and the SCD2-compliant execution logic.
"""

import pytest
import uuid
from datetime import datetime, timezone
from models import User, Tree, Branch, Person, Family, FamilyChildLink
from services.merge_services import calculate_person_diff, execute_branch_merge, DiffItem

# --- Helper Fixtures ---

@pytest.fixture
def merge_setup(db_session):
    """
    Sets up a base Tree, User, a 'master' branch (target), and a 'feature' branch (source).
    Returns a dictionary with the setup components.
    """
    user = User(username="merge_tester", email="merge@test.com", hashed_password="pw")
    db_session.add(user)
    db_session.flush()

    tree = Tree(name="Merge Tree")
    db_session.add(tree)
    db_session.flush()

    target_branch = Branch(name="master", tree_id=tree.id, owner_id=user.id)
    source_branch = Branch(name="feature", tree_id=tree.id, owner_id=user.id)
    db_session.add_all([target_branch, source_branch])
    db_session.commit()

    return {
        "user": user,
        "tree": tree,
        "target_branch": target_branch,
        "source_branch": source_branch
    }

def _create_person(db, branch_id, entity_id, first_name, last_name, is_active=True):
    """Helper to inject a person record directly into the DB."""
    p = Person(
        entity_id=entity_id,
        branch_id=branch_id,
        given_name=first_name,
        surname=last_name,
        gender="Unknown",
        is_active=is_active,
        json_data={}
    )
    db.add(p)
    db.flush()
    return p

# --- 1. Diff Calculation Tests ---

def test_calculate_diff_identifies_create_update_and_ignore(db_session, merge_setup):
    """
    Verify that the diff engine correctly identifies new records (CREATE),
    modified records (UPDATE), and ignores records that only exist in the target (Additive Merge).
    """
    target = merge_setup["target_branch"]
    source = merge_setup["source_branch"]
    
    shared_id_update = uuid.uuid4()
    target_only_id = uuid.uuid4()
    source_only_id = uuid.uuid4()

    _create_person(db_session, target.id, shared_id_update, "Old", "Name")
    _create_person(db_session, target.id, target_only_id, "Target", "Only")
    _create_person(db_session, source.id, shared_id_update, "New", "Name")
    _create_person(db_session, source.id, source_only_id, "Source", "Only")
    db_session.commit()

    # Act
    diffs = calculate_person_diff(db_session, str(source.id), str(target.id))

    # Assert
    assert len(diffs) == 2, "Should ignore target_only_id, leaving exactly 2 diff items."
    
    actions = {str(d.entity_id): d.action for d in diffs}
    assert actions.get(str(source_only_id)) == "CREATE"
    assert actions.get(str(shared_id_update)) == "UPDATE"


def test_calculate_diff_identifies_delete_and_restore(db_session, merge_setup):
    """
    Verify the diff engine detects explicit soft-deletes in the source (DELETE),
    and active records in source that were deleted in the target (RESTORE).
    """
    target = merge_setup["target_branch"]
    source = merge_setup["source_branch"]
    
    deleted_in_source_id = uuid.uuid4()
    deleted_in_target_id = uuid.uuid4()

    _create_person(db_session, target.id, deleted_in_source_id, "To Be", "Deleted", is_active=True)
    _create_person(db_session, target.id, deleted_in_target_id, "I Will", "Return", is_active=False)

    _create_person(db_session, source.id, deleted_in_source_id, "To Be", "Deleted", is_active=False)
    _create_person(db_session, source.id, deleted_in_target_id, "I Will", "Return", is_active=True)
    db_session.commit()

    # Act
    diffs = calculate_person_diff(db_session, str(source.id), str(target.id))

    # Assert
    assert len(diffs) == 2
    actions = {str(d.entity_id): d.action for d in diffs}
    
    assert actions.get(str(deleted_in_source_id)) == "DELETE"
    assert actions.get(str(deleted_in_target_id)) == "RESTORE"


# --- 2. Execute Merge Tests ---

def test_execute_merge_scd2_and_idempotency(db_session, merge_setup):
    """
    Verify the execution applies SCD2 updates correctly, assigns a single transaction ID,
    and running the merge twice results in zero changes (Idempotency).
    """
    target = merge_setup["target_branch"]
    source = merge_setup["source_branch"]
    entity_id = uuid.uuid4()

    old_target_person = _create_person(db_session, target.id, entity_id, "Old", "Name")
    _create_person(db_session, source.id, entity_id, "New", "Name") # Creates source so the service finds it
    db_session.commit()

    mock_diff = [DiffItem(entity_id=str(entity_id), action="UPDATE", changes={"first_name": "New"})]

    # Act 1: Execute Merge
    result = execute_branch_merge(db_session, str(source.id), str(target.id), mock_diff)
    
    # Assert 1: SCD2 Compliance
    db_session.expire_all()
    
    closed_person = db_session.query(Person).filter_by(record_id=old_target_person.record_id).first()
    assert closed_person.is_active is False
    assert closed_person.valid_to < datetime.now(timezone.utc)
    assert closed_person.superseded_by is not None

    active_person = db_session.query(Person).filter_by(entity_id=entity_id, branch_id=target.id, is_active=True).first()
    assert active_person is not None
    assert active_person.given_name == "New"
    assert active_person.transaction_id == uuid.UUID(result["transaction_id"])
    
    assert closed_person.superseded_by == active_person.record_id

    # Act 2: Idempotency Check
    new_diffs = calculate_person_diff(db_session, str(source.id), str(target.id))
    assert len(new_diffs) == 0, "Second run should produce no differences."


def test_execute_merge_cascading_deletes(db_session, merge_setup):
    """
    Verify that when a Person receives a DELETE action, their associated 
    Family and FamilyChildLink edges in the target branch are also soft-deleted.
    """
    target = merge_setup["target_branch"]
    entity_id = uuid.uuid4()

    parent = _create_person(db_session, target.id, entity_id, "Dad", "Smith")
    
    family = Family(branch_id=target.id, partner1_id=entity_id, is_active=True, json_data={})
    db_session.add(family)
    db_session.flush()

    child_link = FamilyChildLink(branch_id=target.id, family_id=family.entity_id, child_person_id=entity_id, relationship_type="Biological", is_active=True)
    db_session.add(child_link)
    db_session.commit()

    mock_diff = [DiffItem(entity_id=str(entity_id), action="DELETE")]

    # Act
    execute_branch_merge(db_session, str(merge_setup["source_branch"].id), str(target.id), mock_diff)

    # Assert
    db_session.expire_all()
    
    target_parent = db_session.query(Person).filter_by(record_id=parent.record_id).first()
    target_fam = db_session.query(Family).filter_by(record_id=family.record_id).first()
    target_link = db_session.query(FamilyChildLink).filter_by(record_id=child_link.record_id).first()

    assert target_parent.is_active is False
    assert target_fam.is_active is False, "Family edge should be cascaded soft-deleted"
    assert target_link.is_active is False, "Child link edge should be cascaded soft-deleted"