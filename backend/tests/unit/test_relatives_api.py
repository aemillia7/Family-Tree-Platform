import pytest
import uuid
from unittest.mock import patch
from models import User, Tree, Branch, Person, Family, FamilyChildLink
from sqlalchemy.exc import SQLAlchemyError
from datetime import datetime, timezone

# --- Helpers ---

def _setup_auth_and_base(client, db_session):
    unique_id = uuid.uuid4().hex[:8]
    user_payload = {
        "username": f"user_{unique_id}",
        "email": f"{unique_id}@example.com",
        "password": "SecurePassword123!"
    }
    client.post("/register/", json=user_payload)
    login_res = client.post("/login/", json={
        "email": user_payload["email"],
        "password": user_payload["password"]
    })
    token = login_res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    user = db_session.query(User).filter(User.email == user_payload["email"]).first()
    tree = Tree(name="Test Tree")
    db_session.add(tree)
    db_session.commit()
    
    branch = Branch(name="master", tree_id=tree.id, owner_id=user.id)
    db_session.add(branch)
    db_session.commit()
    db_session.refresh(branch)

    return headers, branch

def create_base_person(db_session, branch_id):
    """Updated to use the new json_data structure."""
    person = Person(
        given_name="Target",
        surname="Person",
        gender="Male",
        branch_id=branch_id,
        json_data={"birth_date": "1980"} # Changed from birth_year
    )
    db_session.add(person)
    db_session.commit()
    db_session.refresh(person)
    return person

# --- Test Suite 1: Happy Paths ---

def test_create_relative_spouse(client, db_session):
    headers, branch = _setup_auth_and_base(client, db_session)
    target = create_base_person(db_session, branch.id)
    
    payload = {
        "first_name": "Spouse",
        "last_name": "Person",
        "birth_date": "1982", # Changed from birth_year
        "gender": "Female",
        "branch_id": str(branch.id),
        "relationship": "spouse"
    }
    # Use entity_id for API path
    res = client.post(f"/persons/{target.entity_id}/relatives", json=payload, headers=headers)
    
    assert res.status_code == 201
    
    new_entity_id = res.json()["id"]
    family = db_session.query(Family).filter(
        Family.partner1_id == target.entity_id, # Check against entity_id
        Family.partner2_id == uuid.UUID(new_entity_id)
    ).first()
    assert family is not None

def test_create_relative_child(client, db_session):
    headers, branch = _setup_auth_and_base(client, db_session)
    target = create_base_person(db_session, branch.id)
    
    payload = {
        "first_name": "Child",
        "last_name": "Person",
        "birth_date": "2010", # Changed from birth_year
        "gender": "Male",
        "branch_id": str(branch.id),
        "relationship": "child",
        "child_type": "Adopted"
    }
    res = client.post(f"/persons/{target.entity_id}/relatives", json=payload, headers=headers)
    assert res.status_code == 201
    
    new_entity_id = res.json()["id"]
    link = db_session.query(FamilyChildLink).filter(
        FamilyChildLink.child_person_id == uuid.UUID(new_entity_id)
    ).first()
    
    assert link is not None
    assert link.relationship_type == "Adopted"

def test_create_relative_parent(client, db_session):
    headers, branch = _setup_auth_and_base(client, db_session)
    target = create_base_person(db_session, branch.id)
    
    payload = {
        "first_name": "Parent",
        "last_name": "Person",
        "birth_date": "1950",
        "gender": "Male",
        "branch_id": str(branch.id),
        "relationship": "parent"
    }
    res = client.post(f"/persons/{target.entity_id}/relatives", json=payload, headers=headers)
    assert res.status_code == 201
    
    new_entity_id = res.json()["id"]
    link = db_session.query(FamilyChildLink).filter(
        FamilyChildLink.child_person_id == target.entity_id # Check against entity_id
    ).first()
    
    assert link is not None
    # Links now point to the family's entity_id
    family = db_session.query(Family).filter(Family.entity_id == link.family_id).first()
    assert family is not None
    assert family.partner1_id == uuid.UUID(new_entity_id)

def test_create_relative_sibling(client, db_session):
    headers, branch = _setup_auth_and_base(client, db_session)
    target = create_base_person(db_session, branch.id)
    
    # Establish parent structure using entity_ids
    parent_family = Family(branch_id=branch.id)
    db_session.add(parent_family)
    db_session.flush()
    target_link = FamilyChildLink(
        family_id=parent_family.entity_id, 
        child_person_id=target.entity_id, 
        relationship_type="Biological", 
        branch_id=branch.id
    )
    db_session.add(target_link)
    db_session.commit()
    
    payload = {
        "first_name": "Sibling",
        "last_name": "Person",
        "birth_date": "1985",
        "gender": "Female",
        "branch_id": str(branch.id),
        "relationship": "sibling"
    }
    res = client.post(f"/persons/{target.entity_id}/relatives", json=payload, headers=headers)
    assert res.status_code == 201
    
    new_entity_id = res.json()["id"]
    sibling_link = db_session.query(FamilyChildLink).filter(
        FamilyChildLink.child_person_id == uuid.UUID(new_entity_id)
    ).first()
    
    assert sibling_link is not None
    assert sibling_link.family_id == parent_family.entity_id

def test_create_relative_half_sibling(client, db_session):
    headers, branch = _setup_auth_and_base(client, db_session)
    target = create_base_person(db_session, branch.id)
    shared_parent = create_base_person(db_session, branch.id)
    
    parent_family = Family(partner1_id=shared_parent.entity_id, branch_id=branch.id)
    db_session.add(parent_family)
    db_session.flush()
    db_session.add(FamilyChildLink(
        family_id=parent_family.entity_id, 
        child_person_id=target.entity_id, 
        relationship_type="Biological", 
        branch_id=branch.id
    ))
    db_session.commit()
    
    payload = {
        "first_name": "Half Sibling",
        "last_name": "Person",
        "birth_date":  "1990",
        "gender": "Male",
        "branch_id": str(branch.id),
        "relationship": "half_sibling",
        "shared_parent_id": str(shared_parent.entity_id) # Must be entity_id
    }
    res = client.post(f"/persons/{target.entity_id}/relatives", json=payload, headers=headers)
    assert res.status_code == 201
    
    new_entity_id = res.json()["id"]
    half_link = db_session.query(FamilyChildLink).filter(
        FamilyChildLink.child_person_id == uuid.UUID(new_entity_id)
    ).first()
    
    assert half_link is not None
    assert half_link.family_id != parent_family.entity_id

    new_family = db_session.query(Family).filter(Family.entity_id == half_link.family_id).first()
    assert new_family.partner1_id == shared_parent.entity_id

def test_invalid_relationship_type(client, db_session):
    """
    Negative Test: Send a POST request with an unsupported relationship literal. 
    Assert a 422 Validation Error occurs directly from Pydantic.
    """
    # 1. Setup
    headers, branch = _setup_auth_and_base(client, db_session)
    target = create_base_person(db_session, branch.id)
    
    payload = {
        "first_name": "Cousin",
        "last_name": "Person",
        "birth_date": "1995",  # Updated to match new schema
        "gender": "Male",
        "branch_id": str(branch.id),
        "relationship": "cousin" # Invalid Literal (not in 'spouse', 'child', etc.)
    }
    
    # 2. Act
    # Use entity_id to ensure the route is correctly resolved
    res = client.post(f"/persons/{target.entity_id}/relatives", json=payload, headers=headers)
    
    # 3. Assert
    # FastAPI returns 422 Unprocessable Entity when Pydantic validation fails
    assert res.status_code == 422
    assert "msg" in res.json()["detail"][0]

# --- Test Suite 2: Constraints ---

def test_add_sibling_without_parents_fails(client, db_session):
    headers, branch = _setup_auth_and_base(client, db_session)
    target = create_base_person(db_session, branch.id)
    
    payload = {
        "first_name": "Orphan Sibling",
        "last_name": "Person",
        "birth_date": "1985",
        "gender": "Male",
        "branch_id": str(branch.id),
        "relationship": "sibling"
    }
    res = client.post(f"/persons/{target.entity_id}/relatives", json=payload, headers=headers)
    
    assert res.status_code == 400
    assert "Parents must be defined before adding siblings" in res.json()["detail"]

def test_add_child_with_multiple_families_missing_coparent(client, db_session):
    headers, branch = _setup_auth_and_base(client, db_session)
    target = create_base_person(db_session, branch.id)
    spouse1 = create_base_person(db_session, branch.id)
    spouse2 = create_base_person(db_session, branch.id)
    
    db_session.add(Family(partner1_id=target.entity_id, partner2_id=spouse1.entity_id, branch_id=branch.id))
    db_session.add(Family(partner1_id=target.entity_id, partner2_id=spouse2.entity_id, branch_id=branch.id))
    db_session.commit()
    
    payload = {
        "first_name": "Disputed Child",
        "last_name": "Person",
        "birth_date": "2012",
        "gender": "Female",
        "branch_id": str(branch.id),
        "relationship": "child"
    }
    res = client.post(f"/persons/{target.entity_id}/relatives", json=payload, headers=headers)
    
    assert res.status_code == 400
    assert "coparent_id is required" in res.json()["detail"]

# --- Test Suite 3: Rollback ---

@patch("crud.FamilyChildLink")
def test_transaction_rollback_on_failure(mock_link, client, db_session):
    mock_link.side_effect = Exception("Mocked database link creation error")
    
    headers, branch = _setup_auth_and_base(client, db_session)
    target = create_base_person(db_session, branch.id)
    
    payload = {
        "first_name": "Ghost",
        "last_name": "Child",
        "birth_date": "2024",
        "gender": "Female",
        "branch_id": str(branch.id),
        "relationship": "child"
    }
    
    res = client.post(f"/persons/{target.entity_id}/relatives", json=payload, headers=headers)
    
    assert res.status_code == 500
    
    # Check that no person version was created
    stranded_record = db_session.query(Person).filter(Person.given_name == "Ghost").count()
    assert stranded_record == 0

def test_create_relative_single_name_success(client, db_session):
    """
    Test that a relative can be successfully created with only a first name.
    Belongs in test_relativ / test_relatives.
    """
    headers, branch = _setup_auth_and_base(client, db_session)
    target = create_base_person(db_session, branch.id)
    
    payload = {
        "first_name": "Unknown Spouse",
        "last_name": "", # Explicitly empty
        "birth_date": "1985",
        "gender": "Female",
        "branch_id": str(branch.id),
        "relationship": "spouse"
    }
    
    res = client.post(f"/persons/{target.entity_id}/relatives", json=payload, headers=headers)
    
    assert res.status_code == 201
    assert "Unknown Spouse" in res.json()["name"]

def test_create_child_with_empty_names_fails_by_default(client, db_session, auth_setup):
    """
    TDD Step 1: Simulating the validation behavior.
    Verifies that sending an empty first_name and last_name for a NORMAL parent
    results in a 400 Bad Request from our custom service logic.
    """
    from models import Person 
    headers, branch = auth_setup
    
    normal_parent_id = uuid.uuid4()
    normal_person = Person(
        entity_id=normal_parent_id,
        branch_id=branch.id,
        given_name="Max",
        surname="Mustermann",
        gender="Male",
        json_data={}
    )
    db_session.add(normal_person)
    db_session.commit()
    
    payload = {
        "first_name": "",
        "last_name": "",
        "gender": "Unknown",
        "branch_id": str(branch.id),
        "relationship": "child",
        "child_type": "Biological"
    }
    
    response = client.post(f"/persons/{str(normal_parent_id)}/relatives", json=payload, headers=headers)
    
    assert response.status_code == 400
    
    assert "At least one valid name" in response.json()["detail"]

def test_create_child_for_unknown_parent_integration(client, db_session, auth_setup):
    """
    TDD Step 2: Verify that creating a child node without names for an 
    '__unknown__' parent succeeds. Currently fails due to Pydantic validation.
    """
    
    headers, branch = auth_setup

    # 1. Setup the target parent node as an anonymized/__unknown__ person
    unknown_parent_id = uuid.uuid4()
    unknown_person = Person(
        entity_id=unknown_parent_id,
        branch_id=branch.id,
        given_name="__unknown__",
        surname="",
        gender="Unknown",
        json_data={}
    )
    db_session.add(unknown_person)
    db_session.commit()

    # 2. Payload representing a new child with intentionally empty names
    payload = {
        "first_name": "",
        "last_name": "",
        "gender": "Unknown",
        "branch_id": str(branch.id),
        "relationship": "child",
        "child_type": "Biological"
    }

    # 3. Act: Attempt to create the relative via the API
    res = client.post(
        f"/persons/{str(unknown_parent_id)}/relatives", 
        json=payload, 
        headers=headers
    )

    # 4. Assert: We expect a 201 Created once the bug is fixed.
    # IN TDD RED PHASE: This will fail with 422 because Pydantic blocks it.
    assert res.status_code == 201
    assert res.json()["status"] == "success"

def test_create_social_cycle_with_existing_person(client, db_session, auth_setup):
    """
    TDD Step 1: Topology preparation for Pedigree Collapse.
    Verifies that the API can link two ALREADY EXISTING persons as spouses 
    using 'existing_person_id', effectively closing a graph cycle without 
    creating duplicate records.
    """
    from models import Person
    headers, branch = auth_setup
    
    # 1. Setup: Create two independent persons in the database
    person_a_id = uuid.uuid4()
    person_a = Person(
        entity_id=person_a_id, 
        branch_id=branch.id, 
        given_name="Cousin", 
        surname="A", 
        gender="Male", 
        json_data={}
    )
    
    person_b_id = uuid.uuid4()
    person_b = Person(
        entity_id=person_b_id, 
        branch_id=branch.id, 
        given_name="Cousin", 
        surname="B", 
        gender="Female", 
        json_data={}
    )
    
    db_session.add_all([person_a, person_b])
    db_session.commit()

    # 2. Act: Send payload with 'existing_person_id' instead of names
    payload = {
        "existing_person_id": str(person_b_id), # We want to link existing Person B
        "gender": "Female",
        "branch_id": str(branch.id),
        "relationship": "spouse"
    }

    res = client.post(f"/persons/{str(person_a_id)}/relatives", json=payload, headers=headers)

    # 3. Assert: We expect 201 Created and the family link established.
    # IN TDD RED PHASE: This will fail (likely 422 or 400) because the API 
    # doesn't know 'existing_person_id' yet and blocks missing names.
    assert res.status_code == 201
    
    # Verify the cycle in the DB
    family = db_session.query(Family).filter(
        Family.partner1_id == person_a_id,
        Family.partner2_id == person_b_id
    ).first()
    assert family is not None