from fastapi import FastAPI, HTTPException, Depends, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List
import os
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker, Session
from models import Base, Person, Family, FamilyChildLink, User
from security import get_password_hash, verify_password
from schema import NetworkNode, NetworkEdge, NetworkResponse, PersonCreate, UserCreate

app = FastAPI()

# --- CORS Configuration (Allow Frontend to talk to Backend) ---
origins = [
    "http://localhost:5173",      # Local development
    "http://127.0.0.1:5173",      # Local IP
    "http://193.219.42.55:5173",  # Your VM IP (Crucial for remote access)
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://postgres:password123@localhost:5432/family_tree")

engine = create_engine(DATABASE_URL)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# Ensure models are created
Base.metadata.create_all(bind=engine)

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

@app.get("/")
def read_root():
    return {"System": "Family Tree Graph Platform", "Database": "PostgreSQL"}

@app.get("/db-test")
def test_db_connection(db: Session = Depends(get_db)):
    """
    Tests the connection to PostgreSQL by verifying connectivity.
    """
    try:
        db.execute(text("SELECT 1"))
        return {"status": "success", "message": "Connected to PostgreSQL Database!"}
    except Exception as e:
        return {"status": "error", "message": str(e)}

@app.post("/register/", status_code=status.HTTP_201_CREATED)
def register_user(user_data: UserCreate, db: Session = Depends(get_db)):
    """
    Registers a new user using a Pydantic schema for the request body.
    """
    # 1. Access data from the validated Pydantic model
    # The bug 'raw_password' is fixed here by using user_data.password
    hashed_pw = get_password_hash(user_data.password)
    
    new_user = User(
        username=user_data.username,
        email=user_data.email,
        hashed_password=hashed_pw
    )
    
    try:
        db.add(new_user)
        db.commit()
        db.refresh(new_user)
        return {"status": "success", "user_id": str(new_user.id)}
    except Exception:
        db.rollback()
        # High-security practice: Don't reveal exactly if it was the email or username
        # to prevent account enumeration, but a 400 error is fine for development.
        raise HTTPException(
            status_code=400, 
            detail="Registration failed. Username or email might already be taken."
        )
        
@app.post("/persons/")
def create_person(person: PersonCreate, db: Session = Depends(get_db)):
    """
    Creates a new Person record in the PostgreSQL database.
    """
    try:
        new_person = Person(
            given_name=person.first_name,
            surname=person.last_name,
            gender=person.gender,
            branch_id=person.branch_id,
            json_data={"birth_year": person.birth_year}
        )
        db.add(new_person)
        db.commit()
        db.refresh(new_person)
        full_name = f"{new_person.given_name} {new_person.surname}"
        return {"status": "success", "id": str(new_person.record_id), "name": full_name}
    except Exception as e:
        db.rollback()
        print(f"Error creating person: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/network", response_model=NetworkResponse)
def get_network_graph(db: Session = Depends(get_db)):
    """
    Retrieves all Person records and Family relationships to build a graph network.
    Returns JSON object with 'nodes' and 'edges' lists.
    """
    try:
        persons = db.query(Person).all()
        families = db.query(Family).all()
        child_links = db.query(FamilyChildLink).all()

        nodes_dict = {}
        for p in persons:
            label = f"{p.given_name or ''} {p.surname or ''}".strip() or "Unknown Person"
            nodes_dict[str(p.record_id)] = NetworkNode(id=str(p.record_id), label=label)

        edges_list = []
        for f in families:
            if f.partner1_id and f.partner2_id:
                edges_list.append(NetworkEdge(
                    source=str(f.partner1_id),
                    target=str(f.partner2_id),
                    type="MARRIED_TO"
                ))

        for link in child_links:
            # We add CHILD_OF links from children to both parents
            family = db.query(Family).filter(Family.record_id == link.family_id).first()
            if family:
                if family.partner1_id:
                    edges_list.append(NetworkEdge(
                        source=str(link.child_person_id),
                        target=str(family.partner1_id),
                        type="CHILD_OF"
                    ))
                if family.partner2_id:
                    edges_list.append(NetworkEdge(
                        source=str(link.child_person_id),
                        target=str(family.partner2_id),
                        type="CHILD_OF"
                    ))

        return NetworkResponse(
            nodes=list(nodes_dict.values()),
            edges=edges_list
        )
    except Exception as e:
        print(f"Error fetching network: {e}")
        raise HTTPException(status_code=500, detail=str(e))
