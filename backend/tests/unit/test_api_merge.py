"""
API/E2E tests for the Branch Merge endpoints.
These tests focus on HTTP routing, payload validation, and role-based access control (RBAC),
mocking or bypassing the deep service logic which is already covered by service tests.
"""

import pytest
import uuid
from models import User, Tree, Branch, TreePermission

def _get_auth_headers(client, user_payload):
    """Helper to register and login a user, returning auth headers."""
    client.post("/register/", json=user_payload)
    login_response = client.post("/login/", json={
        "email": user_payload["email"],
        "password": user_payload["password"]
    })
    token = login_response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}

@pytest.fixture
def api_merge_setup(db_session, client):
    """
    Sets up the database state for API routing tests:
    Creates an OWNER (has write access) and a VIEWER (read-only access).
    """
    # 1. Setup Owner
    owner_payload = {"username": "owner_merge", "email": "owner_merge@test.com", "password": "SecurePassword123!"}
    owner_headers = _get_auth_headers(client, owner_payload)
    owner = db_session.query(User).filter_by(email="owner_merge@test.com").first()

    # 2. Setup Viewer (Read-Only)
    viewer_payload = {"username": "viewer_merge", "email": "viewer_merge@test.com", "password": "SecurePassword123!"}
    viewer_headers = _get_auth_headers(client, viewer_payload)
    viewer = db_session.query(User).filter_by(email="viewer_merge@test.com").first()

    # 3. Setup Tree and Branches
    tree = Tree(name="API Merge Tree")
    db_session.add(tree)
    db_session.flush()

    # Grant roles
    db_session.add(TreePermission(user_id=owner.id, tree_id=tree.id, role="OWNER"))
    db_session.add(TreePermission(user_id=viewer.id, tree_id=tree.id, role="VIEWER"))

    target_branch = Branch(name="master", tree_id=tree.id, owner_id=owner.id)
    source_branch = Branch(name="feature", tree_id=tree.id, owner_id=owner.id)
    db_session.add_all([target_branch, source_branch])
    db_session.commit()

    return {
        "target_branch_id": str(target_branch.id),
        "source_branch_id": str(source_branch.id),
        "owner_headers": owner_headers,
        "viewer_headers": viewer_headers
    }

# --- Tests ---

def test_preview_merge_diff_success(client, api_merge_setup):
    """
    Happy Path: Verify the GET endpoint returns a 200 OK and valid JSON array 
    when accessed by an authorized user.
    """
    source_id = api_merge_setup["source_branch_id"]
    target_id = api_merge_setup["target_branch_id"]
    headers = api_merge_setup["owner_headers"]

    # Act
    response = client.get(f"/api/branches/{source_id}/merge/{target_id}/diff", headers=headers)

    # Assert
    assert response.status_code == 200
    assert isinstance(response.json(), list)


def test_preview_merge_diff_forbidden_for_viewer(client, api_merge_setup):
    """
    Security Test: Verify that a VIEWER gets a 403 Forbidden because
    calculating a diff against a target implies the intent to write.
    """
    source_id = api_merge_setup["source_branch_id"]
    target_id = api_merge_setup["target_branch_id"]
    headers = api_merge_setup["viewer_headers"]

    # Act
    response = client.get(f"/api/branches/{source_id}/merge/{target_id}/diff", headers=headers)

    # Assert
    assert response.status_code == 403
    assert "permission to modify records" in response.json()["detail"]


def test_execute_merge_blocks_same_branch(client, api_merge_setup):
    """
    Validation Test: Verify the API rejects merging a branch into itself with a 400 Bad Request.
    """
    source_id = api_merge_setup["source_branch_id"]
    headers = api_merge_setup["owner_headers"]

    # Empty diff payload for the test
    payload = []

    # Act
    response = client.post(f"/api/branches/{source_id}/merge/{source_id}", json=payload, headers=headers)

    # Assert
    assert response.status_code == 400
    assert "cannot be the same" in response.json()["detail"]


def test_execute_merge_success(client, api_merge_setup):
    """
    Happy Path: Verify the POST endpoint correctly processes the merge 
    and returns a 200 OK with a transaction ID.
    """
    source_id = api_merge_setup["source_branch_id"]
    target_id = api_merge_setup["target_branch_id"]
    headers = api_merge_setup["owner_headers"]

    # We send an empty diff payload; the service handles idempotency 
    # and will just return a success status with a new transaction ID.
    payload = []

    # Act
    response = client.post(f"/api/branches/{source_id}/merge/{target_id}", json=payload, headers=headers)

    # Assert
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "success"
    assert "transaction_id" in data