import pytest
import uuid
from unittest.mock import patch
from models import User, Tree, Branch, Person, Family, FamilyChildLink
from sqlalchemy.exc import SQLAlchemyError

def _setup_auth_and_base(client, db_session):
    """
    Helper to register a unique user, log them in, and return auth headers 
    along with a properly initialized workspace (Tree and Branch) to satisfy foreign keys.
    """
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
    """
    Helper function to inject a target person into the database before each test.
    """
    person = Person(
        given_name="Target",
        surname="Person",
        gender="Male",
        branch_id=branch_id,
        json_data={"birth_year": 1980}
    )
    db_session.add(person)
    db_session.commit()
    db_session.refresh(person)
    return person

# --- Test Suite 1: Happy Paths (Successful Creation) ---

def test_create_relative_spouse(client, db_session):
    """
    Assert that adding a spouse returns a 201 status and 
    creates a Family record linking target_id and the new person's ID.
    """
    headers, branch = _setup_auth_and_base(client, db_session)
    target = create_base_person(db_session, branch.id)
    
    payload = {
        "first_name": "Spouse",
        "last_name": "Person",
        "birth_year": 1982,
        "gender": "Female",
        "branch_id": str(branch.id),
        "relationship": "spouse"
    }
    res = client.post(f"/persons/{target.record_id}/relatives", json=payload, headers=headers)
    
    assert res.status_code == 201
    
    new_id = res.json()["id"]
    family = db_session.query(Family).filter(
        Family.partner1_id == target.record_id,
        Family.partner2_id == uuid.UUID(new_id)
    ).first()
    assert family is not None

def test_create_relative_child(client, db_session):
    """
    Assert the creation of a child. Verify that FamilyChildLink contains the new person
    and that child_type is correctly saved in the database.
    """
    headers, branch = _setup_auth_and_base(client, db_session)
    target = create_base_person(db_session, branch.id)
    
    payload = {
        "first_name": "Child",
        "last_name": "Person",
        "birth_year": 2010,
        "gender": "Male",
        "branch_id": str(branch.id),
        "relationship": "child",
        "child_type": "Adopted"
    }
    res = client.post(f"/persons/{target.record_id}/relatives", json=payload, headers=headers)
    assert res.status_code == 201
    
    new_id = res.json()["id"]
    link = db_session.query(FamilyChildLink).filter(
        FamilyChildLink.child_person_id == uuid.UUID(new_id)
    ).first()
    
    assert link is not None
    assert link.relationship_type == "Adopted"

def test_create_relative_parent(client, db_session):
    """
    Assert that the new person is created and the target person is correctly 
    linked as their child in a newly established Family record.
    """
    headers, branch = _setup_auth_and_base(client, db_session)
    target = create_base_person(db_session, branch.id)
    
    payload = {
        "first_name": "Parent",
        "last_name": "Person",
        "birth_year": 1950,
        "gender": "Male",
        "branch_id": str(branch.id),
        "relationship": "parent"
    }
    res = client.post(f"/persons/{target.record_id}/relatives", json=payload, headers=headers)
    assert res.status_code == 201
    
    new_id = res.json()["id"]
    link = db_session.query(FamilyChildLink).filter(
        FamilyChildLink.child_person_id == target.record_id
    ).first()
    
    assert link is not None
    family = db_session.query(Family).filter(Family.record_id == link.family_id).first()
    assert family is not None
    assert family.partner1_id == uuid.UUID(new_id)

def test_create_relative_sibling(client, db_session):
    """
    First create a parent structure for the target. Then add a sibling. 
    Verify both the target and new sibling share the exact same family_id in FamilyChildLink.
    """
    headers, branch = _setup_auth_and_base(client, db_session)
    target = create_base_person(db_session, branch.id)
    
    # Establish parent structure
    parent_family = Family(branch_id=branch.id)
    db_session.add(parent_family)
    db_session.flush()
    target_link = FamilyChildLink(
        family_id=parent_family.record_id, 
        child_person_id=target.record_id, 
        relationship_type="Biological", 
        branch_id=branch.id
    )
    db_session.add(target_link)
    db_session.commit()
    
    payload = {
        "first_name": "Sibling",
        "last_name": "Person",
        "birth_year": 1985,
        "gender": "Female",
        "branch_id": str(branch.id),
        "relationship": "sibling"
    }
    res = client.post(f"/persons/{target.record_id}/relatives", json=payload, headers=headers)
    assert res.status_code == 201
    
    new_id = res.json()["id"]
    sibling_link = db_session.query(FamilyChildLink).filter(
        FamilyChildLink.child_person_id == uuid.UUID(new_id)
    ).first()
    
    assert sibling_link is not None
    assert sibling_link.family_id == parent_family.record_id

def test_create_relative_half_sibling(client, db_session):
    """
    Setup a target with parents. Pass shared_parent_id in payload. Verify a secondary 
    Family is created for that parent and the half-sibling is linked there.
    """
    headers, branch = _setup_auth_and_base(client, db_session)
    target = create_base_person(db_session, branch.id)
    shared_parent = create_base_person(db_session, branch.id)
    
    parent_family = Family(partner1_id=shared_parent.record_id, branch_id=branch.id)
    db_session.add(parent_family)
    db_session.flush()
    db_session.add(FamilyChildLink(
        family_id=parent_family.record_id, 
        child_person_id=target.record_id, 
        relationship_type="Biological", 
        branch_id=branch.id
    ))
    db_session.commit()
    
    payload = {
        "first_name": "Half Sibling",
        "last_name": "Person",
        "birth_year":  1990,
        "gender": "Male",
        "branch_id": str(branch.id),
        "relationship": "half_sibling",
        "shared_parent_id": str(shared_parent.record_id)
    }
    res = client.post(f"/persons/{target.record_id}/relatives", json=payload, headers=headers)
    assert res.status_code == 201
    
    new_id = res.json()["id"]
    half_link = db_session.query(FamilyChildLink).filter(
        FamilyChildLink.child_person_id == uuid.UUID(new_id)
    ).first()
    
    assert half_link is not None
    assert half_link.family_id != parent_family.record_id # Belongs to a new family

    new_family = db_session.query(Family).filter(Family.record_id == half_link.family_id).first()
    assert new_family.partner1_id == shared_parent.record_id


# --- Test Suite 2: Constraints and Error Handling ---

def test_add_sibling_without_parents_fails(client, db_session):
    """
    Attempt to add a sibling to a target person lacking any FamilyChildLink structure. 
    Assert a 400 HTTP exception is raised safely.
    """
    headers, branch = _setup_auth_and_base(client, db_session)
    target = create_base_person(db_session, branch.id)
    
    payload = {
        "first_name": "Orphan Sibling",
        "last_name": "Person",
        "birth_year": 1985,
        "gender": "Male",
        "branch_id": str(branch.id),
        "relationship": "sibling"
    }
    res = client.post(f"/persons/{target.record_id}/relatives", json=payload, headers=headers)
    
    assert res.status_code == 400
    assert "Parents must be defined before adding siblings" in res.json()["detail"]

def test_add_child_with_multiple_families_missing_coparent(client, db_session):
    """
    Create a target person with two distinct spouses. Attempt to add a child 
    without providing a coparent_id. Assert a 400 HTTP exception.
    """
    headers, branch = _setup_auth_and_base(client, db_session)
    target = create_base_person(db_session, branch.id)
    spouse1 = create_base_person(db_session, branch.id)
    spouse2 = create_base_person(db_session, branch.id)
    
    db_session.add(Family(partner1_id=target.record_id, partner2_id=spouse1.record_id, branch_id=branch.id))
    db_session.add(Family(partner1_id=target.record_id, partner2_id=spouse2.record_id, branch_id=branch.id))
    db_session.commit()
    
    payload = {
        "first_name": "Disputed Child",
        "last_name": "Person",
        "birth_year": 2012,
        "gender": "Female",
        "branch_id": str(branch.id),
        "relationship": "child"
    }
    res = client.post(f"/persons/{target.record_id}/relatives", json=payload, headers=headers)
    
    assert res.status_code == 400
    assert "coparent_id is required" in res.json()["detail"]

def test_invalid_relationship_type(client, db_session):
    """
    Send a POST request with an unsupported relationship literal. 
    Assert a 422 Validation Error occurs directly from Pydantic.
    """
    headers, branch = _setup_auth_and_base(client, db_session)
    target = create_base_person(db_session, branch.id)
    
    payload = {
        "first_name": "Cousin",
        "last_name": "Person",
        "birth_year": 1995,
        "gender": "Male",
        "branch_id": str(branch.id),
        "relationship": "cousin" # Invalid Literal
    }
    res = client.post(f"/persons/{target.record_id}/relatives", json=payload, headers=headers)
    
    assert res.status_code == 422


# --- Test Suite 3: Transactional Integrity (Rollback) ---

@patch("crud.FamilyChildLink")
def test_transaction_rollback_on_failure(mock_link, client, db_session):
    """
    Mock the FamilyChildLink creation step to raise an SQLAlchemyError. 
    Attempt to add a child. Assert a 500 status code and verify that the initial 
    person creation was fully rolled back gracefully.
    """
    # Cause the link instantiation step to fail 
    mock_link.side_effect = Exception("Mocked database link creation error")
    
    headers, branch = _setup_auth_and_base(client, db_session)
    target = create_base_person(db_session, branch.id)
    
    payload = {
        "first_name": "Ghost",
        "last_name": "Child",
        "birth_year": 2024,
        "gender": "Female",
        "branch_id": str(branch.id),
        "relationship": "child"
    }
    
    res = client.post(f"/persons/{target.record_id}/relatives", json=payload, headers=headers)
    
    assert res.status_code == 500
    
    # Assert database rolled back the initial Person insertion protecting the graph integrity
    stranded_record = db_session.query(Person).filter(Person.given_name == "Ghost").count()
    assert stranded_record == 0
