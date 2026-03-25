from fastapi import FastAPI, HTTPException, Depends, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List
from datetime import datetime, timezone
import os
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker, Session
from models import Base, Person, Family, FamilyChildLink, User, TreePermission, Branch
from security import get_password_hash, verify_password, create_access_token
from schema import NetworkNode, NetworkEdge, NetworkResponse, PersonCreate, UserCreate, UserLogin
from fastapi.security import OAuth2PasswordBearer
import jwt
from security import SECRET_KEY, ALGORITHM 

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

# This tells FastAPI to look for an 'Authorization' header containing 'Bearer <token>'
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="login")

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)):
    """
    Validates the provided JWT token and retrieves the authenticated user from the database.
    If the token is missing, expired, or invalid, it automatically rejects the request.
    """
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    
    try:
        # Decode the token using the same secret key and algorithm
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        
        # Extract the user_id ("sub") we encoded during login
        user_id: str = payload.get("sub")
        if user_id is None:
            raise credentials_exception
            
    except jwt.PyJWTError:
        # This catches expired tokens or manipulated tokens
        raise credentials_exception
        
    # Look up the user in the database
    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        raise credentials_exception
        
    return user

@app.post("/login/", status_code=status.HTTP_200_OK)
def login_user(user_data: UserLogin, db:Session = Depends(get_db)):
    """
    Authenticates a user and prepares to return a JWT token.
    """

    # 1. Check if the email is in our database 
    user = db.query(User).filter(User.email ==user_data.email).first()

    #We use a generic error message for both cases to prevent user enumeration attack 
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Incorrect email or password",
        headers={"WWW-Authenticate": "Bearer"},
    )
    
    if not user:
        raise credentials_exception
    
    # 2. Verify the passwprd
    if not verify_password(user_data.password, user.hashed_password):
        raise credentials_exception
    
    # 3. Generate the JWT containing the user_id
    access_token = create_access_token(data={"sub": str(user.id)})
    
    # 4. Return the token in the standard OAuth2 format
    return {
        "status": "success",
        "message": "Login successful",
        "user_id": str(user.id),
        "access_token": access_token,
        "token_type": "bearer"
    }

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
def create_person(
    person: PersonCreate, 
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)):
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
def get_network_graph(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)):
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

@app.delete("/persons/{person_id}", status_code=status.HTTP_200_OK)
def delete_person(
    person_id: str, 
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Performs a soft-delete on a Person record to maintain historical integrity.
    Validates that the user has sufficient permissions for the associated branch.
    """
    # 1. Fetch the active person record
    person = db.query(Person).filter(
        Person.record_id == person_id, 
        Person.is_active == True
    ).first()
    
    if not person:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, 
            detail="Active person record not found."
        )

    # 2. Authorization Check: Fetch the branch to verify ownership
    branch = db.query(Branch).filter(Branch.id == person.branch_id).first()
    
    has_permission = False
    
    # Rule A: User owns the branch
    if branch and branch.owner_id == current_user.id:
        has_permission = True
    else:
        # Rule B: User is an OWNER or EDITOR of the parent tree
        tree_permission = db.query(TreePermission).filter(
            TreePermission.tree_id == branch.tree_id,
            TreePermission.user_id == current_user.id
        ).first()
        
        if tree_permission and tree_permission.role in ['OWNER', 'EDITOR']:
            has_permission = True

    if not has_permission:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, 
            detail="You do not have permission to delete records in this branch."
        )

    # 3. Execute Soft Delete
    try:
        person.is_active = False
        person.valid_to = datetime.now(timezone.utc)
        
        db.commit()
        return {
            "status": "success", 
            "message": f"Person {person_id} has been deactivated."
        }
    except Exception as e:
        db.rollback()
        print(f"Error during soft-delete: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, 
            detail="Failed to deactivate the record."
        )