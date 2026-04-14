from sqlalchemy.orm import Session
from sqlalchemy import or_
from datetime import datetime, timezone
import uuid
from fastapi import HTTPException
from models import Person, Family, FamilyChildLink, User, Branch, TreePermission, Tree
from schema import PersonCreate, UserCreate, RelativeCreate

# --- User & Auth ---

def get_user_by_email(db: Session, email: str):
    """Fetch a user by their email address for login validation."""
    return db.query(User).filter(User.email == email).first()

def get_user_by_id(db: Session, user_id: str):
    """Fetch a user by their UUID for JWT token validation."""
    return db.query(User).filter(User.id == user_id).first()

def create_user(db: Session, user_data: UserCreate, hashed_pw: str):
    """Insert a new user record into the database."""
    new_user = User(
        username=user_data.username,
        email=user_data.email,
        hashed_password=hashed_pw
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    return new_user


# --- Persons ---

def create_person(db: Session, person: PersonCreate):
    """Insert a new person record associated with a specific branch."""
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
    return new_person

def get_active_person(db: Session, person_id: str):
    """Fetch a person record, ensuring they have not been soft-deleted."""
    return db.query(Person).filter(
        Person.record_id == person_id, 
        Person.is_active == True
    ).first()

def soft_delete_person(db: Session, person: Person):
    """Perform a soft delete by setting is_active to False and valid_to to current UTC time."""
    person.is_active = False
    person.valid_to = datetime.now(timezone.utc)
    db.commit()
    return person

def create_person_record(db: Session, first_name: str, last_name: str, gender: str, birth_year: int, branch_id: uuid.UUID) -> Person:
    """Create a new person record without committing the transaction."""
    new_person = Person(
        given_name=first_name,
        surname=last_name,
        gender=gender,
        branch_id=branch_id,
        json_data={"birth_year": birth_year}
    )
    db.add(new_person)
    db.flush()
    return new_person

def create_family_record(db: Session, branch_id: uuid.UUID, partner1_id: uuid.UUID, partner2_id: uuid.UUID = None) -> Family:
    """Create a new family record linking one or two partners."""
    new_family = Family(
        partner1_id=partner1_id,
        partner2_id=partner2_id,
        branch_id=branch_id
    )
    db.add(new_family)
    db.flush()
    return new_family

def create_family_child_link(db: Session, branch_id: uuid.UUID, family_id: uuid.UUID, child_person_id: uuid.UUID, relationship_type: str) -> FamilyChildLink:
    """Create a new link binding a child to a specific family unit."""
    link = FamilyChildLink(
        family_id=family_id,
        child_person_id=child_person_id,
        relationship_type=relationship_type,
        branch_id=branch_id
    )
    db.add(link)
    db.flush()
    return link

def get_families_by_person(db: Session, person_id: uuid.UUID) -> list[Family]:
    """Retrieve all families where the given person is a partner."""
    return db.query(Family).filter(
        or_(Family.partner1_id == person_id, Family.partner2_id == person_id)
    ).all()

def get_child_links_by_person(db: Session, person_id: uuid.UUID) -> list[FamilyChildLink]:
    """Retrieve all links where the given person is registered as a child."""
    return db.query(FamilyChildLink).filter(
        FamilyChildLink.child_person_id == person_id
    ).all()

# --- Network Graph ---

def get_all_persons(db: Session):
    """Fetch all persons for the network graph visualization."""
    return db.query(Person).all()

def get_all_families(db: Session):
    """Fetch all family relationships (edges) for the graph."""
    return db.query(Family).all()

def get_all_child_links(db: Session):
    """Fetch all child-to-family links for the graph."""
    return db.query(FamilyChildLink).all()

def get_family_by_id(db: Session, family_id: str):
    """Fetch a specific family unit by its ID."""
    return db.query(Family).filter(Family.record_id == family_id).first()


# --- Permissions & Branches ---

def get_branch(db: Session, branch_id: str):
    """Fetch a specific branch to check ownership."""
    return db.query(Branch).filter(Branch.id == branch_id).first()

def get_tree_permission(db: Session, tree_id: str, user_id: str):
    """Fetch the specific RBAC role a user has for a given tree."""
    return db.query(TreePermission).filter(
        TreePermission.tree_id == tree_id,
        TreePermission.user_id == user_id
    ).first()

# --- Workspace Hierarchy ---

def get_user_trees(db: Session, user_id: str) -> list[Tree]:
    """
    Fetch all trees where the user has defined permissions (e.g., OWNER, EDITOR, VIEWER).
    Joins the Tree and TreePermission tables to find allowed records.
    """
    return db.query(Tree).join(TreePermission).filter(
        TreePermission.user_id == user_id
    ).all()

def get_branches_by_tree(db: Session, tree_id: str) -> list[Branch]:
    """
    Fetch all branches associated with a specific master tree.
    Returns all branches mapped to this tree's ID.
    """
    return db.query(Branch).filter(
        Branch.tree_id == tree_id
    ).all()

def get_families_by_ids(db: Session, family_ids: list[uuid.UUID]) -> list[Family]:
    """Retrieve multiple family records matching a provided list of IDs."""
    return db.query(Family).filter(Family.record_id.in_(family_ids)).all()