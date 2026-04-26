from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified
from sqlalchemy import or_
from datetime import datetime, timezone
import uuid
import copy
from fastapi import HTTPException
from models import Person, Family, FamilyChildLink, User, Branch, TreePermission, Tree, Event
from schema import PersonCreate, UserCreate, RelativeCreate, PersonUpdate, TreeCreate, BranchCreate

# --- User & Auth ---

def get_user_by_email(db: Session, email: str):
    """Fetch a user by their email address for login validation."""
    return db.query(User).filter(User.email == email).first()

def get_user_by_id(db: Session, user_id: str):
    """Fetch a user by their UUID for JWT token validation."""
    return db.query(User).filter(User.id == user_id).first()

def create_user(db: Session, user_data: UserCreate, hashed_pw: str):
    """
    Insert a new user record and atomically grant them EDITOR access
    to the Radvila Family Tree in a single transaction.
    """
    new_user = User(
        username=user_data.username,
        email=user_data.email,
        hashed_password=hashed_pw
    )
    db.add(new_user)
    db.flush()  # Get new_user.id without committing yet

    # Auto-grant EDITOR access to the Radvila Family Tree so every signup
    # immediately sees and can edit the tree, same as the admin.
    radvila_tree = db.query(Tree).filter(Tree.name == "Radvila Family Tree").first()
    if radvila_tree:
        permission = TreePermission(
            user_id=new_user.id,
            tree_id=radvila_tree.id,
            role='EDITOR'
        )
        db.add(permission)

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
        json_data={"birth_year": person.birth_year, "death_year": person.death_year}
    )
    db.add(new_person)
    db.commit()
    db.refresh(new_person)
    return new_person

def update_person(db: Session, person_id: str, person_data: PersonUpdate):
    """Update an existing person and merge dynamic fields via json_data."""
    person = get_active_person(db, person_id)
    if not person:
        raise ValueError(f"Active person record with id {person_id} not found.")

    if person_data.first_name is not None:
        person.given_name = person_data.first_name
    if person_data.last_name is not None:
        person.surname = person_data.last_name
    if person_data.gender is not None:
        person.gender = person_data.gender

    current_json = person.json_data or {}
    
    if person_data.birth_year is not None:
        current_json["birth_year"] = person_data.birth_year
        
    if person_data.details is not None:
        current_json.update(person_data.details)

    person.json_data = current_json
    flag_modified(person, "json_data")
    
    db.commit()
    db.refresh(person)
    return person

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

def anonymise_person(db: Session, person: Person):
    """Make unknown — keeps node in graph but replaces all info with __unknown__ sentinel."""
    person.given_name = '__unknown__'
    person.surname = ''
    person.gender = None
    person.json_data = {}
    flag_modified(person, "json_data")
    db.commit()
    return person

def create_person_record(db: Session, first_name: str, last_name: str, gender: str, birth_year: str, branch_id: uuid.UUID, death_year: str = None) -> Person:
    """Create a new person record without committing the transaction."""
    new_person = Person(
        given_name=first_name,
        surname=last_name,
        gender=gender,
        branch_id=branch_id,
        json_data={"birth_year": birth_year, "death_year": death_year}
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

def get_all_persons(db: Session, branch_id: str = None):
    """Fetch all active persons for the network graph visualization, optionally filtered by branch.
    Unknown persons (__unknown__ sentinel) remain active so they stay visible in the graph."""
    query = db.query(Person).filter(Person.is_active == True)
    if branch_id:
        query = query.filter(Person.branch_id == branch_id)
        
    # Order deterministically (surname, given name, gender) to ensure consistent graph layout 
    # across deep-copied branches without relying on mutable UUIDs
    return query.order_by(Person.surname.asc(), Person.given_name.asc(), Person.gender.asc()).all()

def get_all_families(db: Session, branch_id: str = None):
    """Fetch all family relationships (edges) for the graph, optionally filtered by branch."""
    query = db.query(Family)
    if branch_id:
        query = query.filter(Family.branch_id == branch_id)
    return query.all()

def get_all_child_links(db: Session, branch_id: str = None):
    """Fetch all child-to-family links for the graph, optionally filtered by branch."""
    query = db.query(FamilyChildLink)
    if branch_id:
        query = query.filter(FamilyChildLink.branch_id == branch_id)
    return query.all()

def get_family_by_id(db: Session, family_id: str):
    """Fetch a specific family unit by its ID."""
    return db.query(Family).filter(Family.record_id == family_id).first()


# --- Permissions & Branches ---

def get_branch(db: Session, branch_id: str):
    """Fetch a specific branch to check ownership."""
    return db.query(Branch).filter(Branch.id == branch_id).first()

def create_tree(db: Session, tree_data: TreeCreate, user_id: str) -> Tree:
    """Create a new master tree and automatically grant the user OWNER permission."""
    new_tree = Tree(
        name=tree_data.name,
        description=tree_data.description
    )
    db.add(new_tree)
    db.flush()  # Gain access to new_tree.id
    
    # User who creates the tree becomes an OWNER
    permission = TreePermission(
        user_id=uuid.UUID(user_id),
        tree_id=new_tree.id,
        role='OWNER'
    )
    db.add(permission)
    
    # Automatically bootstrap a master branch for editing
    master_branch = Branch(
        tree_id=new_tree.id,
        owner_id=uuid.UUID(user_id),
        name='master'
    )
    db.add(master_branch)
    
    db.commit()
    db.refresh(new_tree)
    return new_tree

def create_branch(db: Session, branch_data: BranchCreate, tree_id: str, owner_id: str) -> Branch:
    """Create a new branch under a given tree, optionally deep-copying data from a source branch."""
    new_branch = Branch(
        tree_id=uuid.UUID(tree_id),
        owner_id=uuid.UUID(owner_id),
        name=branch_data.name
    )
    db.add(new_branch)
    db.flush()
    
    if branch_data.copy_from:
        source_branch_id = uuid.UUID(branch_data.copy_from)
        
        # 1. Fetch active target records from the source branch
        persons = db.query(Person).filter(Person.branch_id == source_branch_id, Person.is_active == True).all()
        families = db.query(Family).filter(Family.branch_id == source_branch_id, Family.is_active == True).all()
        child_links = db.query(FamilyChildLink).filter(FamilyChildLink.branch_id == source_branch_id, FamilyChildLink.is_active == True).all()
        events = db.query(Event).filter(Event.branch_id == source_branch_id, Event.is_active == True).all()
        
        # 2. Duplicate Persons with the new branch_id and track mappings
        person_map = {}
        for p in persons:
            new_p = Person(
                given_name=p.given_name,
                surname=p.surname,
                gender=p.gender,
                branch_id=new_branch.id,
                json_data=p.json_data
            )
            db.add(new_p)
            db.flush()
            person_map[p.record_id] = new_p.record_id
            
        # 3. Duplicate Families using internal mapped Person IDs
        family_map = {}
        for f in families:
            new_f = Family(
                partner1_id=person_map.get(f.partner1_id),
                partner2_id=person_map.get(f.partner2_id) if f.partner2_id else None,
                branch_id=new_branch.id,
                json_data=f.json_data
            )
            db.add(new_f)
            db.flush()
            family_map[f.record_id] = new_f.record_id
            
        # 4. Duplicate Child Links using Family and Person ID mappings
        for cl in child_links:
            new_cl = FamilyChildLink(
                family_id=family_map.get(cl.family_id),
                child_person_id=person_map.get(cl.child_person_id),
                relationship_type=cl.relationship_type,
                branch_id=new_branch.id,
            )
            db.add(new_cl)
            db.flush()

        # 5. Duplicate Events tracking historical points using mapped Person ID
        for e in events:
            new_person_id = person_map.get(e.person_id)
            if e.person_id and not new_person_id:
                continue
            
            new_e = Event(
                branch_id=new_branch.id,
                person_id=new_person_id,
                event_type=e.event_type,
                date_raw=e.date_raw,
                date_parsed=e.date_parsed,
                place_id=e.place_id,
                json_data=copy.deepcopy(e.json_data) if e.json_data else {}
            )
            db.add(new_e)

    db.commit()
    db.refresh(new_branch)
    return new_branch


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