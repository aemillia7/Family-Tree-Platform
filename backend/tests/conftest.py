"""
Pytest configuration file for setting up the test environment.
This module creates an isolated database session for testing and overrides
the FastAPI dependency to use this test database instead of the development one.
"""

import os
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy_utils import database_exists, create_database

from main import app
from database import get_db 
from models import Base

import uuid
from models import User, Tree, Branch

# Define the test database URL. We append '_test' to isolate it from development data.
# In the docker-compose environment, 'postgres' is the hostname of the DB container.
TEST_DATABASE_URL = os.getenv(
    "TEST_DATABASE_URL", 
    "postgresql://postgres:password123@postgres:5432/family_tree_test"
)

# Create the SQLAlchemy engine for the test database
engine = create_engine(TEST_DATABASE_URL)

# Ensure the test database exists before running any tests
if not database_exists(engine.url):
    create_database(engine.url)

# Create a local session factory specifically for testing
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

@pytest.fixture(scope="function")
def db_session():
    """
    Fixture to provide a clean database session for each individual test.
    It creates all tables before the test, yields the session, and drops
    all tables after the test completes to ensure strict isolation.
    """
    # Create all tables in the test database
    Base.metadata.create_all(bind=engine)
    
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()
        # Drop all tables after the test to keep the environment pristine
        Base.metadata.drop_all(bind=engine)

@pytest.fixture(scope="function")
def client(db_session):
    """
    Fixture to provide a FastAPI TestClient.
    It overrides the 'get_db' dependency to inject the isolated test session.
    """
    def override_get_db():
        try:
            yield db_session
        finally:
            pass # The db_session fixture already handles closing

    # Override the dependency in the FastAPI application
    app.dependency_overrides[get_db] = override_get_db
    
    # Initialize the TestClient with the application
    with TestClient(app) as test_client:
        yield test_client
        
    # Clear overrides after the test to avoid side effects
    app.dependency_overrides.clear()

@pytest.fixture
def auth_setup(client, db_session):
    """
    Central fixture to register a user, login, and create a workspace.
    Replaces the local _setup_auth_and_base helper.
    """
    unique_id = uuid.uuid4().hex[:8]
    user_payload = {
        "username": f"user_{unique_id}", # Length > 3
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