from models import User, Tree, Branch, TreePermission, Person, Family, FamilyChildLink
import uuid
from datetime import datetime, timezone

def _get_auth_headers(client, user_payload):
    """Helper to register and login a user, returning auth headers and the user email."""
    client.post("/register/", json=user_payload)
    login_response = client.post("/login/", json={
        "email": user_payload["email"],
        "password": user_payload["password"]
    })
    token = login_response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}

def test_get_user_trees(client, db_session):
    """
    Verify GET /api/trees returns only the trees the authenticated user has permissions for.
    """
    # Create two users
    user_payload_1 = {"username": "user1", "email": "user1@example.com", "password": "SecurePassword123!"}
    headers_1 = _get_auth_headers(client, user_payload_1)
    user_1 = db_session.query(User).filter(User.email == "user1@example.com").first()

    user_payload_2 = {"username": "user2", "email": "user2@example.com", "password": "SecurePassword123!"}
    headers_2 = _get_auth_headers(client, user_payload_2)
    user_2 = db_session.query(User).filter(User.email == "user2@example.com").first()

    # Create trees
    tree_1 = Tree(name="Tree 1", description="User 1 Tree")
    tree_2 = Tree(name="Tree 2", description="User 2 Tree")
    db_session.add_all([tree_1, tree_2])
    db_session.commit()

    # Assign permissions
    perm_1 = TreePermission(user_id=user_1.id, tree_id=tree_1.id, role="OWNER")
    perm_2 = TreePermission(user_id=user_2.id, tree_id=tree_2.id, role="OWNER")
    db_session.add_all([perm_1, perm_2])
    db_session.commit()

    # Act
    res_1 = client.get("/api/trees", headers=headers_1)
    res_2 = client.get("/api/trees", headers=headers_2)

    # Assert
    assert res_1.status_code == 200
    data_1 = res_1.json()
    assert len(data_1) == 1
    assert data_1[0]["id"] == str(tree_1.id)
    assert data_1[0]["name"] == "Tree 1"

    assert res_2.status_code == 200
    data_2 = res_2.json()
    assert len(data_2) == 1
    assert data_2[0]["id"] == str(tree_2.id)

def test_get_tree_branches_no_permission(client, db_session):
    """
    Confirm GET /api/trees/{tree_id}/branches returns a 403 or empty list 
    if the user lacks permissions for that tree.
    """
    user_payload = {"username": "noperm_user", "email": "noperm@example.com", "password": "SecurePassword123!"}
    headers = _get_auth_headers(client, user_payload)
    
    # Create a tree without assigning permission to this user
    tree = Tree(name="Restricted Tree")
    db_session.add(tree)
    db_session.commit()

    # Try to access its branches
    res = client.get(f"/api/trees/{tree.id}/branches", headers=headers)
    
    # It should return 403 FORBIDDEN based on our router logic
    assert res.status_code == 403
    assert "access to this tree" in res.json()["detail"]

def test_get_nested_workspaces(client, db_session):
    """
    Ensure the nested GET /api/workspaces correctly maps the hierarchy.
    """
    user_payload = {"username": "ws_user", "email": "ws@example.com", "password": "SecurePassword123!"}
    headers = _get_auth_headers(client, user_payload)
    user = db_session.query(User).filter(User.email == "ws@example.com").first()

    # Create a tree
    tree = Tree(name="Nested Tree")
    db_session.add(tree)
    db_session.commit()

    # Give permission
    perm = TreePermission(user_id=user.id, tree_id=tree.id, role="OWNER")
    db_session.add(perm)
    db_session.commit()

    # Create branches
    branch_1 = Branch(name="main", tree_id=tree.id, owner_id=user.id)
    branch_2 = Branch(name="feature-branch", tree_id=tree.id, owner_id=user.id)
    db_session.add_all([branch_1, branch_2])
    db_session.commit()

    # Act
    res = client.get("/api/workspaces", headers=headers)

    # Assert
    assert res.status_code == 200
    data = res.json()
    assert len(data) == 1
    
    workspace = data[0]
    assert workspace["id"] == str(tree.id)
    assert workspace["name"] == "Nested Tree"
    
    branches = workspace["branches"]
    assert len(branches) == 2
    
    branch_names = [b["name"] for b in branches]
    assert "main" in branch_names
    assert "feature-branch" in branch_names

def test_get_all_workspaces_full_hierarchy(client, db_session):
    """
    Verify GET /api/workspaces returns the full hierarchy for multiple trees and branches.
    """
    # 1. Register and log in a test user
    user_payload = {"username": "hierarchy_user", "email": "hierarchy@example.com", "password": "SecurePassword123!"}
    headers = _get_auth_headers(client, user_payload)
    user = db_session.query(User).filter(User.email == "hierarchy@example.com").first()

    # 2. Create two different Trees
    tree_1 = Tree(name="Tree One")
    tree_2 = Tree(name="Tree Two")
    db_session.add_all([tree_1, tree_2])
    db_session.commit()

    # 5. Assign 'OWNER' permissions for both trees to the user
    perm_1 = TreePermission(user_id=user.id, tree_id=tree_1.id, role="OWNER")
    perm_2 = TreePermission(user_id=user.id, tree_id=tree_2.id, role="OWNER")
    db_session.add_all([perm_1, perm_2])
    db_session.commit()

    # 3. For the first Tree, create two Branches ('master' and 'experiment')
    branch_1_1 = Branch(name="main", tree_id=tree_1.id, owner_id=user.id)
    branch_1_2 = Branch(name="experiment", tree_id=tree_1.id, owner_id=user.id)
    
    # 4. For the second Tree, create one Branch ('production')
    branch_2_1 = Branch(name="production", tree_id=tree_2.id, owner_id=user.id)
    
    db_session.add_all([branch_1_1, branch_1_2, branch_2_1])
    db_session.commit()

    # 6. Call GET /api/workspaces
    res = client.get("/api/workspaces", headers=headers)
    
    # 7. Assert that the response is a list of length 2, and that each Tree object correctly contains its specific nested branches
    assert res.status_code == 200
    data = res.json()
    assert len(data) == 2
    
    # Find trees in the response
    tree_one_data = next(t for t in data if t["id"] == str(tree_1.id))
    tree_two_data = next(t for t in data if t["id"] == str(tree_2.id))

    # Verify first tree branches
    assert tree_one_data["name"] == "Tree One"
    assert len(tree_one_data["branches"]) == 2
    tree_one_branch_names = [b["name"] for b in tree_one_data["branches"]]
    assert "main" in tree_one_branch_names
    assert "experiment" in tree_one_branch_names

    assert tree_two_data["name"] == "Tree Two"
    assert len(tree_two_data["branches"]) == 1
    assert tree_two_data["branches"][0]["name"] == "production"


def test_create_branch_success(client, db_session, auth_setup):
    """
    Verify POST /api/trees/{tree_id}/branches successful execution.
    """
    headers, branch = auth_setup
    
    tree_id = branch.tree_id
    user_id = branch.owner_id
    perm = TreePermission(user_id=user_id, tree_id=tree_id, role="OWNER")
    db_session.add(perm)
    db_session.commit()

    payload = {"name": "draft-branch"}

    # Act
    res = client.post(f"/api/trees/{tree_id}/branches", json=payload, headers=headers)

    # Assert
    assert res.status_code == 201
    data = res.json()
    assert data["name"] == "draft-branch"
    
def test_create_branch_unauthorized(client, db_session):
    """
    Verify POST /api/trees/{tree_id}/branches 403 response for cross-account meddling.
    """
    # Create user A
    user_a_payload = {"username": "usera", "email": "usera@example.com", "password": "SecurePassword123!"}
    _get_auth_headers(client, user_a_payload)
    user_a = db_session.query(User).filter(User.email == "usera@example.com").first()

    # User A creates a tree and gets permission
    tree_a = Tree(name="User A Tree")
    db_session.add(tree_a)
    db_session.commit()
    perm_a = TreePermission(user_id=user_a.id, tree_id=tree_a.id, role="OWNER")
    db_session.add(perm_a)
    db_session.commit()

    # Create user B
    user_b_payload = {"username": "userb", "email": "userb@example.com", "password": "SecurePassword123!"}
    headers_b = _get_auth_headers(client, user_b_payload)

    payload = {"name": "malicious-branch"}

    # Act
    res = client.post(f"/api/trees/{tree_a.id}/branches", json=payload, headers=headers_b)

    # Assert
    assert res.status_code == 403

def test_create_tree_success(client, db_session, auth_setup):
    """
    Verify POST /api/trees successful creation and permission assignments.
    """
    headers, _ = auth_setup
    payload = {"name": "New Family Tree", "description": "A test tree"}

    # Act
    res = client.post("/api/trees", json=payload, headers=headers)

    # Assert
    assert res.status_code == 201
    data = res.json()
    assert data["name"] == "New Family Tree"
    
    # Check DB internals
    tree_id = data["id"]
    db_permission = db_session.query(TreePermission).filter_by(tree_id=tree_id, role="OWNER").first()
    assert db_permission is not None
    
    db_branch = db_session.query(Branch).filter_by(tree_id=tree_id, name="main").first()
    assert db_branch is not None

def test_create_branch_success(client, db_session, auth_setup):
    """
    Verify POST /api/trees/{tree_id}/branches successful execution.
    """
    headers, branch = auth_setup
    
    # Needs to be OWNER or EDITOR. Wait, auth_setup doesn't create TreePermission for the tree it creates. Oh wait, wait. The tree created by auth_setup doesn't have an OWNER permission by default unless test does it. 
    # Let me check if TreePermission is created in auth_setup.
    # Actually wait, test_create_branch_success says: `Wait, auth_setup doesn't create TreePermission`
    # Let me assign TreePermission in test_create_branch_success.
    tree_id = branch.tree_id
    user_id = branch.owner_id
    perm = TreePermission(user_id=user_id, tree_id=tree_id, role="OWNER")
    db_session.add(perm)
    db_session.commit()

    payload = {"name": "draft-branch"}

    # Act
    res = client.post(f"/api/trees/{tree_id}/branches", json=payload, headers=headers)

    # Assert
    assert res.status_code == 201
    data = res.json()
    assert data["name"] == "draft-branch"
    
def test_create_branch_unauthorized(client, db_session):
    """
    Verify POST /api/trees/{tree_id}/branches 403 response for cross-account meddling.
    """
    # Create user A
    user_a_payload = {"username": "usera", "email": "usera@example.com", "password": "SecurePassword123!"}
    headers_a = _get_auth_headers(client, user_a_payload)
    user_a = db_session.query(User).filter(User.email == "usera@example.com").first()

    # User A creates a tree and gets permission
    tree_a = Tree(name="User A Tree")
    db_session.add(tree_a)
    db_session.commit()
    perm_a = TreePermission(user_id=user_a.id, tree_id=tree_a.id, role="OWNER")
    db_session.add(perm_a)
    db_session.commit()

    # Create user B
    user_b_payload = {"username": "userb", "email": "userb@example.com", "password": "SecurePassword123!"}
    headers_b = _get_auth_headers(client, user_b_payload)

    payload = {"name": "malicious-branch"}

    # Act
    res = client.post(f"/api/trees/{tree_a.id}/branches", json=payload, headers=headers_b)

    # Assert
    assert res.status_code == 403


def test_grant_tree_permission_success(client, db_session):
    """
    Verify the OWNER can successfully grant EDITOR access to another registered user.
    """
    # Arrange: Set up the owner, the target user, and the tree
    owner_payload = {"username": "owner_grant", "email": "owner_grant@example.com", "password": "SecurePassword123!"}
    headers_owner = _get_auth_headers(client, owner_payload)
    owner_user = db_session.query(User).filter(User.email == "owner_grant@example.com").first()

    target_payload = {"username": "target_user", "email": "target@example.com", "password": "SecurePassword123!"}
    _get_auth_headers(client, target_payload) # Register the target user
    target_user = db_session.query(User).filter(User.email == "target@example.com").first()

    tree = Tree(name="Shared Data Tree")
    db_session.add(tree)
    db_session.flush()

    owner_perm = TreePermission(user_id=owner_user.id, tree_id=tree.id, role="OWNER")
    db_session.add(owner_perm)
    db_session.commit()

    payload = {
        "email": "target@example.com",
        "role": "EDITOR"
    }

    # Act: Owner sends the request to grant permissions
    res = client.post(f"/api/trees/{tree.id}/permissions", json=payload, headers=headers_owner)

    # Assert: Verify the API response and database state
    assert res.status_code == 200
    assert "Successfully granted" in res.json()["message"]

    db_session.expire_all()
    target_perm = db_session.query(TreePermission).filter_by(user_id=target_user.id, tree_id=tree.id).first()
    assert target_perm is not None
    assert target_perm.role == "EDITOR"


def test_grant_tree_permission_forbidden(client, db_session):
    """
    Negative Test: Verify that a user without OWNER privileges cannot grant permissions.
    """
    # Arrange: Set up the owner, a malicious user, and the tree
    owner_payload = {"username": "owner_secure", "email": "owner_secure@example.com", "password": "SecurePassword123!"}
    _get_auth_headers(client, owner_payload)
    owner_user = db_session.query(User).filter(User.email == "owner_secure@example.com").first()

    malicious_payload = {"username": "malicious", "email": "malicious@example.com", "password": "SecurePassword123!"}
    headers_malicious = _get_auth_headers(client, malicious_payload)

    tree = Tree(name="Secure Tree")
    db_session.add(tree)
    db_session.flush()

    owner_perm = TreePermission(user_id=owner_user.id, tree_id=tree.id, role="OWNER")
    db_session.add(owner_perm)
    db_session.commit()

    payload = {
        "email": "owner_secure@example.com", 
        "role": "EDITOR"
    }

    # Act: Malicious user tries to modify permissions
    res = client.post(f"/api/trees/{tree.id}/permissions", json=payload, headers=headers_malicious)

    # Assert: The system must return a 403 Forbidden
    assert res.status_code == 403
    assert "Only the tree owner" in res.json()["detail"]


def test_grant_tree_permission_self_modification_fails(client, db_session):
    """
    Negative Test: Ensure the owner cannot accidentally demote themselves via the API.
    """
    # Arrange
    owner_payload = {"username": "owner_self", "email": "owner_self@example.com", "password": "SecurePassword123!"}
    headers_owner = _get_auth_headers(client, owner_payload)
    owner_user = db_session.query(User).filter(User.email == "owner_self@example.com").first()

    tree = Tree(name="Self Mod Tree")
    db_session.add(tree)
    db_session.flush()

    owner_perm = TreePermission(user_id=owner_user.id, tree_id=tree.id, role="OWNER")
    db_session.add(owner_perm)
    db_session.commit()

    payload = {
        "email": "owner_self@example.com",
        "role": "VIEWER"
    }

    # Act
    res = client.post(f"/api/trees/{tree.id}/permissions", json=payload, headers=headers_owner)

    # Assert: Should reject self-modification with a 400 Bad Request
    assert res.status_code == 400
    assert "own owner permissions" in res.json()["detail"]


def test_revoke_tree_permission_success(client, db_session):
    """
    Verify the OWNER can successfully revoke access from another user.
    """
    # Arrange: Owner, target user, and an existing permission
    owner_payload = {"username": "owner_revoke", "email": "owner_revoke@example.com", "password": "SecurePassword123!"}
    headers_owner = _get_auth_headers(client, owner_payload)
    owner_user = db_session.query(User).filter(User.email == "owner_revoke@example.com").first()

    target_payload = {"username": "target_revoke", "email": "target_revoke@example.com", "password": "SecurePassword123!"}
    _get_auth_headers(client, target_payload)
    target_user = db_session.query(User).filter(User.email == "target_revoke@example.com").first()

    tree = Tree(name="Revoke Tree")
    db_session.add(tree)
    db_session.flush()

    owner_perm = TreePermission(user_id=owner_user.id, tree_id=tree.id, role="OWNER")
    target_perm = TreePermission(user_id=target_user.id, tree_id=tree.id, role="EDITOR")
    db_session.add_all([owner_perm, target_perm])
    db_session.commit()

    # Act: Send the DELETE request using the target's email
    res = client.delete(f"/api/trees/{tree.id}/permissions/target_revoke@example.com", headers=headers_owner)

    # Assert: Verify response and ensure the record is deleted
    assert res.status_code == 200
    assert "Successfully revoked" in res.json()["message"]

    db_session.expire_all()
    deleted_perm = db_session.query(TreePermission).filter_by(user_id=target_user.id, tree_id=tree.id).first()
    assert deleted_perm is None


def test_revoke_tree_permission_self_fails(client, db_session):
    """
    Negative Test: Ensure the owner cannot revoke their own access.
    """
    # Arrange
    owner_payload = {"username": "owner_norevoke", "email": "owner_norevoke@example.com", "password": "SecurePassword123!"}
    headers_owner = _get_auth_headers(client, owner_payload)
    owner_user = db_session.query(User).filter(User.email == "owner_norevoke@example.com").first()

    tree = Tree(name="No Revoke Tree")
    db_session.add(tree)
    db_session.flush()

    owner_perm = TreePermission(user_id=owner_user.id, tree_id=tree.id, role="OWNER")
    db_session.add(owner_perm)
    db_session.commit()

    # Act: Owner tries to delete their own email
    res = client.delete(f"/api/trees/{tree.id}/permissions/owner_norevoke@example.com", headers=headers_owner)

    # Assert
    assert res.status_code == 400
    assert "revoke your own" in res.json()["detail"]

def test_undo_last_change_success(client, db_session):
    """
    Verify POST /api/{branch_id}/undo successfully reverts the last transaction 
    by deactivating the actively created records.
    """
    # 1. Setup authenticated user, tree, and branch
    user_payload = {"username": "undo_user", "email": "undo@example.com", "password": "SecurePassword123!"}
    headers = _get_auth_headers(client, user_payload)
    user = db_session.query(User).filter(User.email == "undo@example.com").first()

    tree = Tree(name="Undo Test Tree")
    db_session.add(tree)
    db_session.flush()

    perm = TreePermission(user_id=user.id, tree_id=tree.id, role="OWNER")
    branch = Branch(name="main", tree_id=tree.id, owner_id=user.id)
    db_session.add_all([perm, branch])
    db_session.commit()

    # 2. Simulate a user action by injecting a Person record with a transaction_id
    mock_transaction_id = uuid.uuid4()
    person = Person(
        branch_id=branch.id,
        is_active=True,
        valid_from=datetime.now(timezone.utc),
        transaction_id=mock_transaction_id,
        json_data={"first_name": "Test", "last_name": "Subject"}
    )
    db_session.add(person)
    db_session.commit()

    # 3. Act: Trigger the undo endpoint
    res = client.post(f"/api/{branch.id}/undo", headers=headers)

    # 4. Assert
    assert res.status_code == 200
    assert "successfully" in res.json()["message"]

    # 5. Assert: Verify the record is GONE (Hard Revert)
    db_session.expire_all()
    reverted_person = db_session.query(Person).filter_by(record_id=person.record_id).first()
    
    # Because our new logic uses db.delete() for newly created records:
    assert reverted_person is None


def test_undo_last_change_empty_history(client, db_session):
    """
    Negative Test: Verify POST /api/{branch_id}/undo handles cases gracefully 
    where no transaction history exists on the branch.
    """
    # 1. Setup authenticated user, tree, and a completely fresh branch
    user_payload = {"username": "empty_undo", "email": "empty@example.com", "password": "SecurePassword123!"}
    headers = _get_auth_headers(client, user_payload)
    user = db_session.query(User).filter(User.email == "empty@example.com").first()

    tree = Tree(name="Empty History Tree")
    db_session.add(tree)
    db_session.flush()

    perm = TreePermission(user_id=user.id, tree_id=tree.id, role="OWNER")
    branch = Branch(name="fresh-branch", tree_id=tree.id, owner_id=user.id)
    db_session.add_all([perm, branch])
    db_session.commit()

    # 2. Act: Try to undo on a branch with 0 persons/transactions
    res = client.post(f"/api/{branch.id}/undo", headers=headers)

    # 3. Assert: The endpoint should safely return a 400 Bad Request
    assert res.status_code == 400
    assert "No valid transaction history" in res.json()["detail"]


def test_update_family_metadata_api(client, db_session):
    """
    Verify PATCH /api/families/{family_id} updates relationship metadata 
    and returns the new record while respecting branch permissions.
    """
    # 1. Auth & Workspace Setup
    user_payload = {"username": "rel_edit", "email": "rel_edit@example.com", "password": "SecurePassword123!"}
    headers = _get_auth_headers(client, user_payload)
    user = db_session.query(User).filter(User.email == "rel_edit@example.com").first()

    tree = Tree(name="Relationship Metadata Tree")
    db_session.add(tree)
    db_session.flush()

    perm = TreePermission(user_id=user.id, tree_id=tree.id, role="OWNER")
    branch = Branch(name="main", tree_id=tree.id, owner_id=user.id)
    db_session.add_all([perm, branch])
    db_session.commit()

    # 2. Inject initial Data (Partners and Family)
    p1 = Person(branch_id=branch.id, given_name="John", surname="Doe")
    p2 = Person(branch_id=branch.id, given_name="Jane", surname="Doe")
    db_session.add_all([p1, p2])
    db_session.flush()

    family = Family(
        branch_id=branch.id,
        partner1_id=p1.entity_id,
        partner2_id=p2.entity_id,
        json_data={"marriage_date": "1990", "marriage_place": "Old Town"}
    )
    db_session.add(family)
    db_session.commit()

    # 3. Act: Send the PATCH request
    payload = {
        "marriage_date": "1990-05-15",
        "marriage_place": "New City"
    }
    res = client.patch(f"/api/families/{family.entity_id}", json=payload, headers=headers)

    # 4. Assert
    assert res.status_code == 200
    data = res.json()
    assert data["json_data"]["marriage_date"] == "1990-05-15"
    assert data["json_data"]["marriage_place"] == "New City"


def test_update_child_link_type_api(client, db_session):
    """
    Verify PATCH /api/links/{link_id} successfully updates the relationship type 
    (e.g., Biological to Adopted) of a child link.
    """
    # 1. Auth & Workspace Setup
    user_payload = {"username": "child_link", "email": "child_link@example.com", "password": "SecurePassword123!"}
    headers = _get_auth_headers(client, user_payload)
    user = db_session.query(User).filter(User.email == "child_link@example.com").first()

    tree = Tree(name="Child Link Update Tree")
    db_session.add(tree)
    db_session.flush()

    perm = TreePermission(user_id=user.id, tree_id=tree.id, role="OWNER")
    branch = Branch(name="main", tree_id=tree.id, owner_id=user.id)
    db_session.add_all([perm, branch])
    db_session.commit()

    # 2. Inject initial Data (Family and Child Link)
    family = Family(branch_id=branch.id, partner1_id=uuid.uuid4())
    db_session.add(family)
    db_session.flush()

    child_id = uuid.uuid4()
    link = FamilyChildLink(
        branch_id=branch.id,
        family_id=family.entity_id,
        child_person_id=child_id,
        relationship_type="Biological"
    )
    db_session.add(link)
    db_session.commit()

    # 3. Act: Send the PATCH request
    payload = {
        "relationship_type": "Adopted"
    }
    res = client.patch(f"/api/links/{link.entity_id}", json=payload, headers=headers)

    # 4. Assert
    assert res.status_code == 200
    data = res.json()
    assert data["relationship_type"] == "Adopted"

def test_delete_branch_success(client, db_session):
    """
    Verify that an OWNER can successfully delete a specific branch and 
    all its associated data from the workspace.
    """
    owner_payload = {"username": "branch_deleter", "email": "branch_deleter@example.com", "password": "SecurePassword123!"}
    headers = _get_auth_headers(client, owner_payload)
    owner = db_session.query(User).filter(User.email == "branch_deleter@example.com").first()

    tree = Tree(name="Tree with branches")
    db_session.add(tree)
    db_session.flush()

    perm = TreePermission(user_id=owner.id, tree_id=tree.id, role="OWNER")
    branch_to_delete = Branch(name="branch-to-delete", tree_id=tree.id, owner_id=owner.id)
    branch_to_keep = Branch(name="branch-to-keep", tree_id=tree.id, owner_id=owner.id)
    
    db_session.add_all([perm, branch_to_delete, branch_to_keep])
    db_session.commit()

    # IDs vor dem expire_all() speichern!
    target_branch_id = branch_to_delete.id
    kept_branch_id = branch_to_keep.id

    # Act
    res = client.delete(f"/api/trees/{tree.id}/branches/{target_branch_id}", headers=headers)

    # Assert
    assert res.status_code == 200
    assert "successfully deleted" in res.json()["message"]

    db_session.expire_all()
    deleted_branch = db_session.query(Branch).filter_by(id=target_branch_id).first()
    kept_branch = db_session.query(Branch).filter_by(id=kept_branch_id).first()
    
    assert deleted_branch is None
    assert kept_branch is not None


def test_delete_tree_success(client, db_session):
    """
    Verify that an OWNER can successfully delete an entire tree, 
    cascading the deletion to all its branches and permissions.
    """
    owner_payload = {"username": "tree_deleter", "email": "tree_deleter@example.com", "password": "SecurePassword123!"}
    headers = _get_auth_headers(client, owner_payload)
    owner = db_session.query(User).filter(User.email == "tree_deleter@example.com").first()

    tree = Tree(name="Tree to Delete")
    db_session.add(tree)
    db_session.flush()

    perm = TreePermission(user_id=owner.id, tree_id=tree.id, role="OWNER")
    branch = Branch(name="main", tree_id=tree.id, owner_id=owner.id)
    db_session.add_all([perm, branch])
    db_session.commit()

    # IDs vor dem expire_all() speichern!
    target_tree_id = tree.id
    target_branch_id = branch.id

    # Act
    res = client.delete(f"/api/trees/{target_tree_id}", headers=headers)

    # Assert
    assert res.status_code == 200
    assert "successfully deleted" in res.json()["message"]

    db_session.expire_all()
    deleted_tree = db_session.query(Tree).filter_by(id=target_tree_id).first()
    deleted_branch = db_session.query(Branch).filter_by(id=target_branch_id).first()
    deleted_perm = db_session.query(TreePermission).filter_by(tree_id=target_tree_id).first()

    assert deleted_tree is None
    assert deleted_branch is None
    assert deleted_perm is None

def test_delete_tree_unauthorized(client, db_session):
    """
    Negative Test: Verify that an EDITOR cannot delete a tree.
    """
    # Arrange
    editor_payload = {"username": "tree_editor", "email": "tree_editor@example.com", "password": "SecurePassword123!"}
    headers = _get_auth_headers(client, editor_payload)
    editor = db_session.query(User).filter(User.email == "tree_editor@example.com").first()

    tree = Tree(name="Safe Tree")
    db_session.add(tree)
    db_session.flush()

    perm = TreePermission(user_id=editor.id, tree_id=tree.id, role="EDITOR")
    db_session.add(perm)
    db_session.commit()

    # Act
    res = client.delete(f"/api/trees/{tree.id}", headers=headers)

    # Assert: Should reject with 403 Forbidden
    assert res.status_code == 403
    assert "Only the tree owner" in res.json()["detail"]