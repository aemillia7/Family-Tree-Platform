from models import User, Tree, Branch, Person, Family
import uuid

def test_login_user_success(client):
    """
    Test the login endpoint with valid credentials.
    Ensures that a successful login returns a JWT access token.
    """
    # Arrange: Create a user first
    user_payload = {
        "username": "auth_test_user",
        "email": "auth@example.com",
        "password": "SecurePassword123!"
    }
    client.post("/register/", json=user_payload)

    # Act: Attempt to log in with the exact same credentials
    login_payload = {
        "email": "auth@example.com",
        "password": "SecurePassword123!"
    }
    response = client.post("/login/", json=login_payload)

    # Assert: Verify successful authentication and token presence
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "success"
    assert "access_token" in data
    assert data["token_type"] == "bearer"


def test_login_user_failure(client):
    """
    Negative Test: Ensure the login endpoint rejects invalid credentials.
    """
    # Arrange: Create a user
    user_payload = {
        "username": "fail_test_user",
        "email": "fail@example.com",
        "password": "SecurePassword123!"
    }
    client.post("/register/", json=user_payload)

    # Act: Attempt to log in with a wrong password
    login_payload = {
        "email": "fail@example.com",
        "password": "WrongPassword!"
    }
    response = client.post("/login/", json=login_payload)

    # Assert: Verify the system returns a 401 Unauthorized
    assert response.status_code == 401
    assert response.json()["detail"] == "Incorrect email or password"


def test_create_person_api_authenticated(client, db_session):
    """
    Test the person creation API endpoint using an authenticated user.
    Ensures that the Authorization header is correctly processed.
    """
    # Arrange 1: Register a user and get the JWT token
    user_payload = {
        "username": "creator_user",
        "email": "creator@example.com",
        "password": "SecurePassword123!"
    }
    client.post("/register/", json=user_payload)
    
    login_response = client.post("/login/", json={
        "email": "creator@example.com",
        "password": "SecurePassword123!"
    })
    token = login_response.json()["access_token"]
    
    # Arrange 2: Get the user from DB to set up the tree/branch hierarchy
    user = db_session.query(User).filter(User.email == "creator@example.com").first()
    tree = Tree(name="Master Graph")
    db_session.add(tree)
    db_session.commit()

    branch = Branch(name="master_branch", tree_id=tree.id, owner_id=user.id)
    db_session.add(branch)
    db_session.commit()
    db_session.refresh(branch)

    # Arrange 3: Define the payload and the authorization headers
    person_payload = {
        "first_name": "Alan",
        "last_name": "Turing",
        "gender": "Male",
        "birth_date": "1912-06-23",
        "branch_id": str(branch.id)
    }
    
    headers = {
        "Authorization": f"Bearer {token}"
    }

    # Act: Send the POST request WITH the authentication header
    response = client.post("/persons/", json=person_payload, headers=headers)

    # Assert
    assert response.status_code == 200
    response_data = response.json()
    assert response_data["status"] == "success"
    assert response_data["name"] == "Alan Turing"

def test_get_network_graph_authenticated(client, db_session):
    """
    Test the /api/network endpoint with authentication.
    Ensures the graph structure is returned only to valid users.
    """
    # Arrange 1: Register and login to get a token using a valid password
    valid_password = "SecurePassword123!"
    
    client.post("/register/", json={
        "username": "network_user",
        "email": "network@test.com",
        "password": valid_password
    })
    
    login_response = client.post("/login/", json={
        "email": "network@test.com",
        "password": valid_password
    })
    token = login_response.json()["access_token"]

    # Arrange 2: Setup database hierarchy
    user = db_session.query(User).filter(User.email == "network@test.com").first()
    tree = Tree(name="Network Tree")
    db_session.add(tree)
    db_session.commit()

    branch = Branch(name="network_branch", tree_id=tree.id, owner_id=user.id)
    db_session.add(branch)
    db_session.commit()

    # Arrange 3: Create nodes and edges
    person1 = Person(given_name="Marie", surname="Curie", gender="Female", branch_id=branch.id)
    person2 = Person(given_name="Pierre", surname="Curie", gender="Male", branch_id=branch.id)
    child = Person(given_name="Irene", surname="Joliot-Curie", gender="Female", branch_id=branch.id)
    db_session.add_all([person1, person2, child])
    db_session.commit()

    # Explicitly refresh persons to load their generated record_id
    db_session.refresh(person1)
    db_session.refresh(person2)
    db_session.refresh(child)

    family = Family(
        partner1_id=person1.record_id, 
        partner2_id=person2.record_id, 
        branch_id=branch.id
    )
    db_session.add(family)
    db_session.commit()

    # Explicitly refresh family to load its generated record_id
    db_session.refresh(family)

    # Link child to family
    from models import FamilyChildLink
    child_link = FamilyChildLink(
        family_id=family.record_id,
        child_person_id=child.record_id,
        relationship_type="Biological",
        branch_id=branch.id
    )
    db_session.add(child_link)
    db_session.commit()

    # Act: Fetch the graph data WITH the authentication header
    headers = {"Authorization": f"Bearer {token}"}
    response = client.get(f"/api/network?branch_id={branch.id}", headers=headers)

    # Assert
    assert response.status_code == 200
    data = response.json()
    assert "nodes" in data
    assert "edges" in data

    # Verify that the JSON response explicitly exposes layout coordinates
    nodes = data["nodes"]
    assert len(nodes) == 3
    for node in nodes:
        assert "x" in node and node["x"] is not None, f"Node {node['id']} is missing 'x' coordinate."
        assert "y" in node and node["y"] is not None, f"Node {node['id']} is missing 'y' coordinate."
        assert isinstance(node["x"], float)
        assert isinstance(node["y"], float)

    # Verify that the edges expose geometric paths
    edges = data["edges"]
    assert len(edges) >= 3 # Two parents to anchor + one child to anchor
    for edge in edges:
        assert "points" in edge
        assert isinstance(edge["points"], list)
        assert len(edge["points"]) >= 2, "Edge must contain at least a start and end point"
        for pt in edge["points"]:
            assert "x" in pt and "y" in pt

def test_register_user_api(client):
    """
    Test the user registration API endpoint.
    Ensures that a valid POST request successfully creates a user.
    """
    # Arrange: Define the query parameters expected by the endpoint
    user_payload = {
        "username": "data_scientist",
        "email": "analytics@example.com",
        "password": "StrongPassword123!"
    }

    # Act: Send the POST request to the correct URL with the parameters
    response = client.post("/register/", json=user_payload)

    # Assert: Check the HTTP status code
    assert response.status_code == 201
    
    # Assert: Check that the API returns the correct success message
    response_data = response.json()
    assert response_data["status"] == "success"
    assert "user_id" in response_data # Ensure a UUID was returned


def test_read_root(client):
    """
    Test the root endpoint to ensure the API is running and returning 
    the correct system metadata.
    """
    # Act
    response = client.get("/")
    
    # Assert
    assert response.status_code == 200
    assert response.json() == {
            "System": "Family Tree Graph Platform", 
            "Database": "PostgreSQL", 
            "Status": "Healthy"
        }

def test_db_connection_api(client):
    """
    Verifies that the /db-test endpoint correctly reports a successful DB connection.
    """
    # Act
    response = client.get("/db-test")
    
    # Assert
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "success"
    # Ensure this matches the exact message in main.py
    assert data["message"] == "Connected to PostgreSQL Database!"


def test_register_user_duplicate_email(client):
    """
    Negative Test: Ensure the API handles duplicate user registrations 
    gracefully and returns a 400 Bad Request status.
    """
    # Arrange: Define a user payload
    user_payload = {
        "username": "unique_user",
        "email": "duplicate@example.com",
        "password": "StrongPassword123!"
    }

    # Act 1: Register the user the first time (should succeed)
    first_response = client.post("/register/", json=user_payload)
    assert first_response.status_code == 201

    # Act 2: Try to register the exact same user again
    second_response = client.post("/register/", json=user_payload)

    # Assert: The database constraint should trigger an exception 
    # which the API catches and returns as a 400 error.
    assert second_response.status_code == 400
    assert "already might be taken" in second_response.json()["detail"].lower() or "failed" in second_response.json()["detail"].lower()


def test_create_person_validation_error(client):
    """
    Negative Test: Ensure Pydantic catches missing required fields
    and returns a 422 Unprocessable Entity status for authenticated requests.
    """
    # Arrange 1: Register and login to bypass the 401 Unauthorized check
    client.post("/register/", json={
        "username": "validation_user",
        "email": "validation@test.com",
        "password": "SecurePassword123!"
    })
    login_response = client.post("/login/", json={
        "email": "validation@test.com",
        "password": "SecurePassword123!"
    })
    token = login_response.json()["access_token"]
    
    headers = {"Authorization": f"Bearer {token}"}

    # Arrange 2: Payload is intentionally missing the required 'branch_id'
    invalid_payload = {
        "first_name": "Incomplete",
        "last_name": "Record",
        "gender": "Unknown",
        "birth_date": "2026-01-01"
    }

    # Act: Send request with valid auth but invalid body
    response = client.post("/persons/", json=invalid_payload, headers=headers)

    # Assert: FastAPI/Pydantic should automatically reject this with a 422
    assert response.status_code == 422
    data = response.json()
    assert data["detail"][0]["loc"] == ["body", "branch_id"]
    assert data["detail"][0]["type"] == "missing"


def test_delete_person_success(client, db_session):
    """
    Test successful soft-delete by the branch owner.
    Verifies that is_active becomes False and valid_to is updated.
    """
    # 1. Setup: Register and Login
    valid_password = "SecurePassword123!"
    client.post("/register/", json={
        "username": "deleter_admin",
        "email": "delete@test.com",
        "password": valid_password
    })
    login_res = client.post("/login/", json={"email": "delete@test.com", "password": valid_password})
    token = login_res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Setup: Database Hierarchy
    user = db_session.query(User).filter(User.email == "delete@test.com").first()
    tree = Tree(name="Delete Tree")
    db_session.add(tree)
    db_session.commit()

    branch = Branch(name="master", tree_id=tree.id, owner_id=user.id)
    db_session.add(branch)
    db_session.commit()

    person = Person(given_name="Temporary", surname="Person", branch_id=branch.id)
    db_session.add(person)
    db_session.commit()
    db_session.refresh(person)
    public_id = str(person.entity_id)
    technical_id = person.record_id

    # 3. Act: Call the Delete API
    response = client.delete(f"/persons/{public_id}", headers=headers)

    # 4. Assert: API Response
    assert response.status_code == 200
    assert response.json()["status"] == "success"

    # 5. Assert: Database State
    # We must refresh the object or query again to see changes
    db_session.expire_all() 
    updated_person = db_session.query(Person).filter(Person.record_id == technical_id).first()
    assert updated_person.is_active is False
    assert updated_person.valid_to is not None


def test_delete_person_unauthorized(client, db_session):
    """
    Negative Test: Ensure a user cannot delete a person from someone else's branch.
    """
    # 1. User A creates a person
    client.post("/register/", json={"username": "user_a", "email": "a@test.com", "password": "SecurePassword123!"})
    user_a = db_session.query(User).filter(User.email == "a@test.com").first()
    tree = Tree(name="Tree A")
    db_session.add(tree)
    db_session.commit()
    branch = Branch(name="branch_a", tree_id=tree.id, owner_id=user_a.id)
    db_session.add(branch)
    db_session.commit()
    person = Person(given_name="Secret", surname="Person", branch_id=branch.id)
    db_session.add(person)
    db_session.commit()
    person_id = str(person.entity_id)

    # 2. User B logs in
    client.post("/register/", json={"username": "user_b", "email": "b@test.com", "password": "SecurePassword123!"})
    login_res = client.post("/login/", json={"email": "b@test.com", "password": "SecurePassword123!"})
    token_b = login_res.json()["access_token"]

    # 3. Act: User B tries to delete User A's person
    headers = {"Authorization": f"Bearer {token_b}"}
    response = client.delete(f"/persons/{person_id}", headers=headers)

    # 4. Assert: Should return 403 Forbidden
    assert response.status_code == 403
    assert "permission" in response.json()["detail"].lower()


def test_delete_person_not_found(client, db_session):
    """
    Negative Test: Returns 404 if the person_id does not exist or is already inactive.
    """
    # 1. Login
    client.post("/register/", json={"username": "test_user", "email": "test@test.com", "password": "SecurePassword123!"})
    login_res = client.post("/login/", json={"email": "test@test.com", "password": "SecurePassword123!"})
    token = login_res.json()["access_token"]
    
    # 2. Act: Delete a random UUID
    random_id = str(uuid.uuid4())
    headers = {"Authorization": f"Bearer {token}"}
    response = client.delete(f"/persons/{random_id}", headers=headers)

    # 3. Assert
    assert response.status_code == 404


def test_update_person_partial_success(client, db_session, auth_setup):
    """Verifies that PATCH updates only specified fields and merges JSON details via SCD2 logic."""
    # 1. Setup using the central fixture
    headers, branch = auth_setup 
    
    person = Person(
        given_name="Old", 
        surname="Name", 
        gender="Male", 
        branch_id=branch.id, 
        json_data={"birth_date": "1900-01-01", "original_key": "stay"}
    )
    db_session.add(person)
    db_session.commit()
    person_id = str(person.entity_id)

    # 2. Act: Update name and add a bio in details
    update_payload = {
        "first_name": "New",
        "details": {"bio": "A great scientist", "death_date": "1980-01-01"}
    }
    res = client.patch(f"/persons/{person_id}", json=update_payload, headers=headers)

    # 3. Assert
    assert res.status_code == 200
    data = res.json()
    assert data["given_name"] == "New"
    
    # Verify JSON Merging logic
    json_res = data["json_data"]
    assert json_res["birth_date"] == "1900-01-01"
    assert json_res["original_key"] == "stay"
    assert json_res["bio"] == "A great scientist"
    
    # Ensure SCD2 generated a new ID
    new_id = data["record_id"]
    assert new_id != person_id

    # Verify Database state
    db_session.expire_all()
    old_person = db_session.query(Person).filter(Person.entity_id == person_id).first()
    assert old_person.is_active is False
    assert str(old_person.superseded_by) == new_id

def test_create_person_single_name_success(client, db_session, auth_setup):
    """
    Test that a person can be successfully created if only one name 
    component (e.g., first name) is provided, while the other is empty.
    """
    # Use the existing pytest fixture from test_api.py
    headers, branch = auth_setup
    
    payload = {
        "first_name": "Madonna",
        "last_name": "",  # Explicitly empty
        "gender": "Female",
        "branch_id": str(branch.id)
    }
    
    res = client.post("/persons/", json=payload, headers=headers)
    
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "success"
    assert "Madonna" in data["name"]


def test_create_person_no_names_validation_error(client, db_session, auth_setup):
    """
    Negative Test: Ensure that creating a person with only whitespace 
    or empty strings for both names triggers a Pydantic validation error (422).
    """
    headers, branch = auth_setup
    
    payload = {
        "first_name": "   ",  # Just spaces
        "last_name": "",      # Empty string
        "gender": "Unknown",
        "branch_id": str(branch.id)
    }
    
    res = client.post("/persons/", json=payload, headers=headers)
    
    assert res.status_code == 422
    data = res.json()
    # Verify that the custom error message from the model_validator is returned
    error_msg = str(data["detail"])
    assert "At least one valid name" in error_msg


def test_update_person_remove_only_name_fails(client, db_session, auth_setup):
    """
    Negative Test: Ensure the backend safeguards against rendering 
    an existing person nameless via a partial update.
    """
    headers, branch = auth_setup
    
    # 1. Create a person with ONLY a first name in the database
    person = Person(
        given_name="Prince",
        surname="",
        gender="Male",
        branch_id=branch.id,
        json_data={}
    )
    db_session.add(person)
    db_session.commit()
    db_session.refresh(person)
    
    # 2. Attempt to patch the record by wiping out the first name
    update_payload = {
        "first_name": "   " # Attempting to overwrite with whitespace
    }
    
    res = client.patch(f"/persons/{person.entity_id}", json=update_payload, headers=headers)
    
    # 3. Assert the transaction was rejected.
    assert res.status_code >= 400
    assert res.status_code == 500 
    assert "Failed to update person" in res.json()["detail"]

def test_get_network_graph_unauthorized_branch(client, db_session):
    """Ensures a user cannot fetch a graph of a branch they don't own/access."""
    # 1. User A (Corrected username length to satisfy UserCreate schema)
    user_a_payload = {"username": "user_a", "email": "a@t.com", "password": "SecurePassword123!"}
    client.post("/register/", json=user_a_payload)
    
    user_a = db_session.query(User).filter(User.email == "a@t.com").first()
    tree_a = Tree(name="Tree A")
    db_session.add(tree_a)
    db_session.commit()
    branch_a = Branch(name="master", tree_id=tree_a.id, owner_id=user_a.id)
    db_session.add(branch_a)
    db_session.commit()

    # 2. User B logs in
    client.post("/register/", json={"username": "user_b", "email": "b@t.com", "password": "SecurePassword123!"})
    login_res = client.post("/login/", json={"email": "b@t.com", "password": "SecurePassword123!"})
    token_b = login_res.json()["access_token"]
    headers_b = {"Authorization": f"Bearer {token_b}"}

    # 3. Act: User B tries to access Branch A
    res = client.get(f"/api/network?branch_id={branch_a.id}", headers=headers_b)

    # 4. Assert: RBAC verification should block access
    assert res.status_code == 403

