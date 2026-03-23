from main import register_user
from models import User, Tree, Branch, Person, Family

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
        "Database": "PostgreSQL"
    }

def test_db_connection_api(client):
    """
    Test the /db-test endpoint to verify the API can successfully 
    execute a raw SQL query against PostgreSQL.
    """
    # Act
    response = client.get("/db-test")
    
    # Assert
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "success"
    assert "Connected" in data["message"]

def test_create_person_api(client, db_session):
    """
    Test the person creation API endpoint.
    Ensures that a valid POST request creates a person linked to a branch.
    """
    # Arrange 1: Create the required database hierarchy first (User -> Tree -> Branch)
    user = User(username="admin", email="admin@test.com", hashed_password="pw")
    tree = Tree(name="Master Graph")
    db_session.add_all([user, tree])
    db_session.commit()

    branch = Branch(name="master_branch", tree_id=tree.id, owner_id=user.id)
    db_session.add(branch)
    db_session.commit()
    db_session.refresh(branch) # Get the generated UUID

    # Arrange 2: Define the payload, now including the valid branch_id
    person_payload = {
        "first_name": "Alan",
        "last_name": "Turing",
        "gender": "Male",
        "birth_year": 1912,
        "branch_id": str(branch.id)  # Pass the generated UUID as a string
    }

    # Act: Send the POST request
    response = client.post("/persons/", json=person_payload)

    # Assert: Check the HTTP status code and response structure
    assert response.status_code == 200
    
    response_data = response.json()
    assert response_data["status"] == "success"
    assert "id" in response_data
    assert response_data["name"] == "Alan Turing"


def test_get_network_graph(client, db_session):
    """
    Test the /api/network endpoint to ensure it correctly builds 
    and returns the graph structure (nodes and edges).
    """
    # Arrange: Setup the required hierarchy and two connected persons
    user = User(username="graph_admin", email="graph@test.com", hashed_password="pw")
    tree = Tree(name="Network Tree")
    db_session.add_all([user, tree])
    db_session.commit()

    branch = Branch(name="network_branch", tree_id=tree.id, owner_id=user.id)
    db_session.add(branch)
    db_session.commit()

    person1 = Person(given_name="Marie", surname="Curie", gender="Female", branch_id=branch.id)
    person2 = Person(given_name="Pierre", surname="Curie", gender="Male", branch_id=branch.id)
    db_session.add_all([person1, person2])
    db_session.commit()
    db_session.refresh(person1)
    db_session.refresh(person2)

    # Arrange: Create a relationship (Edge) between them
    family = Family(
        partner1_id=person1.record_id, 
        partner2_id=person2.record_id, 
        branch_id=branch.id
    )
    db_session.add(family)
    db_session.commit()

    # Act: Fetch the graph data
    response = client.get("/api/network")

    # Assert: Verify the response matches the NetworkResponse schema
    assert response.status_code == 200
    data = response.json()
    
    assert "nodes" in data
    assert "edges" in data
    # We expect at least the 2 nodes and 1 edge we just created
    assert len(data["nodes"]) >= 2
    assert len(data["edges"]) >= 1
    
    # Verify the edge type is correctly mapped
    edge_types = [edge["type"] for edge in data["edges"]]
    assert "MARRIED_TO" in edge_types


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
    and returns a 422 Unprocessable Entity status before hitting the database.
    """
    # Arrange: Payload is intentionally missing the required 'branch_id'
    invalid_payload = {
        "first_name": "Incomplete",
        "last_name": "Record",
        "gender": "Unknown",
        "birth_year": 2026
    }

    # Act
    response = client.post("/persons/", json=invalid_payload)

    # Assert: FastAPI/Pydantic should automatically reject this with a 422
    assert response.status_code == 422
    data = response.json()
    # Verify the error detail specifically points to the missing field
    assert data["detail"][0]["loc"] == ["body", "branch_id"]
    assert data["detail"][0]["type"] == "missing"