from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified
from sqlalchemy import or_, desc, func
from datetime import datetime, timezone
import uuid
from uuid import UUID
from typing import List
import copy
from fastapi import HTTPException
from models import Person, Family, FamilyChildLink, User, Branch, TreePermission, Tree
from schema import PersonCreate, UserCreate, RelativeCreate, PersonUpdate, TreeCreate, BranchCreate, FamilyUpdate, ChildLinkUpdate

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

def create_person(db: Session, person: PersonCreate, transaction_id: uuid.UUID = None):
    """Insert a new person record associated with a specific branch."""
    new_person = Person(
        given_name=person.first_name,
        surname=person.last_name,
        gender=person.gender,
        branch_id=person.branch_id,
        transaction_id=transaction_id,
        json_data={
            "birth_date": person.birth_date,
            "death_date": person.death_date,
            "birth_date_estimated": person.birth_date_estimated,
            "death_date_estimated": person.death_date_estimated,
            "birth_place": person.birth_place,
            "death_place": person.death_place
        }
    )
    db.add(new_person)
    db.commit()
    db.refresh(new_person)
    return new_person

def update_person(db: Session, person_id: str, person_data: PersonUpdate, transaction_id: uuid.UUID = None) -> Person:
    """Update an existing person utilizing Slowly Changing Dimensions Type 2 (SCD2)."""
    old_person = get_active_person(db, person_id)
    if not old_person:
        raise ValueError(f"Active person record with id {person_id} not found.")

    # Determine the resulting names after applying the update
    new_given_name = person_data.first_name if person_data.first_name is not None else old_person.given_name
    new_surname = person_data.last_name if person_data.last_name is not None else old_person.surname

    # Safeguard against rendering a person nameless through a partial update
    given_clean = new_given_name.strip() if new_given_name else ""
    surname_clean = new_surname.strip() if new_surname else ""
    if not given_clean and not surname_clean:
        raise ValueError("Update operation rejected: This change would leave the person without any valid name.")

    current_json = copy.deepcopy(old_person.json_data) if old_person.json_data else {}
    
    if person_data.birth_date is not None:
        current_json["birth_date"] = person_data.birth_date
    if person_data.death_date is not None:
        current_json["death_date"] = person_data.death_date
    if person_data.birth_place is not None:
        current_json["birth_place"] = person_data.birth_place
    if person_data.death_place is not None:
        current_json["death_place"] = person_data.death_place
    if person_data.birth_date_estimated is not None:
        current_json["birth_date_estimated"] = person_data.birth_date_estimated
    if person_data.death_date_estimated is not None:
        current_json["death_date_estimated"] = person_data.death_date_estimated

    if person_data.details is not None:
        current_json.update(person_data.details)

    new_person = Person(
        entity_id=old_person.entity_id,
        given_name=new_given_name,
        surname=new_surname,
        gender=person_data.gender if person_data.gender is not None else old_person.gender,
        branch_id=old_person.branch_id,
        transaction_id=transaction_id,
        json_data=current_json
    )
    
    db.add(new_person)
    db.flush()

    old_person.transaction_id = transaction_id
    old_person.is_active = False
    old_person.valid_to = datetime.now(timezone.utc)
    old_person.superseded_by = new_person.record_id
    
    db.commit()
    db.refresh(new_person)
    return new_person

def get_active_person(db: Session, person_id: str):
    """Fetch a person record, ensuring they have not been soft-deleted."""
    return db.query(Person).filter(
        Person.entity_id == person_id, 
        Person.is_active == True
    ).first()

def soft_delete_person(db: Session, person: Person, transaction_id: uuid.UUID = None):
    """Perform a soft delete by setting is_active to False and valid_to to current UTC time."""
    person.transaction_id = transaction_id
    person.is_active = False
    person.valid_to = datetime.now(timezone.utc)
    db.commit()
    return person

def anonymise_person(db: Session, person: Person, transaction_id: uuid.UUID = None) -> Person:
    """Make unknown — implements SCD2 keeping node in graph but replacing all info with __unknown__ sentinel."""
    new_person = Person(
        entity_id=person.entity_id,
        given_name='__unknown__',
        surname='',
        gender=None,
        branch_id=person.branch_id,
        transaction_id=transaction_id,
        json_data={}
    )
    db.add(new_person)
    db.flush()

    person.transaction_id = transaction_id
    person.is_active = False
    person.valid_to = datetime.now(timezone.utc)
    person.superseded_by = new_person.record_id

    db.commit()
    db.refresh(new_person)
    return new_person

def create_person_record(
    db: Session, 
    first_name: str, 
    last_name: str, 
    gender: str, 
    branch_id: uuid.UUID, 
    birth_date: str = None, 
    death_date: str = None,
    birth_date_estimated: bool = False,
    death_date_estimated: bool = False,
    birth_place: str = None,
    death_place: str = None,
    transaction_id: uuid.UUID = None
) -> Person:
    """Create a new person record without committing the transaction."""
    new_person = Person(
        given_name=first_name,
        surname=last_name,
        gender=gender,
        branch_id=branch_id,
        transaction_id=transaction_id,
        json_data={
            "birth_date": birth_date, 
            "death_date": death_date,
            "birth_date_estimated": birth_date_estimated,
            "death_date_estimated": death_date_estimated,
            "birth_place": birth_place,
            "death_place": death_place
        }
    )
    db.add(new_person)
    db.flush()
    return new_person

def create_family_record(
    db: Session, 
    branch_id: uuid.UUID, 
    partner1_id: uuid.UUID, 
    partner2_id: uuid.UUID = None,
    marriage_date: str = None,
    marriage_place: str = None,
    transaction_id: uuid.UUID = None
) -> Family:
    """Create a new family record linking one or two partners."""
    new_family = Family(
        partner1_id=partner1_id,
        partner2_id=partner2_id,
        branch_id=branch_id,
        transaction_id=transaction_id,
        json_data={
            "marriage_date": marriage_date,
            "marriage_place": marriage_place
        }
    )
    db.add(new_family)
    db.flush()
    return new_family

def create_family_child_link(db: Session, branch_id: uuid.UUID, family_id: uuid.UUID, child_person_id: uuid.UUID, relationship_type: str, transaction_id: uuid.UUID = None) -> FamilyChildLink:
    """Create a new link binding a child to a specific family unit."""
    link = FamilyChildLink(
        family_id=family_id,
        child_person_id=child_person_id,
        relationship_type=relationship_type,
        branch_id=branch_id,
        transaction_id=transaction_id
    )
    db.add(link)
    db.flush()
    return link

def get_families_by_person(db: Session, person_id: uuid.UUID) -> list[Family]:
    """Retrieve all families where the given person is a partner."""
    return db.query(Family).filter(
        or_(Family.partner1_id == person_id, Family.partner2_id == person_id),
        Family.is_active == True
    ).all()

def get_child_links_by_person(db: Session, person_id: uuid.UUID) -> list[FamilyChildLink]:
    """Retrieve all links where the given person is registered as a child."""
    return db.query(FamilyChildLink).filter(
        FamilyChildLink.child_person_id == person_id,
        FamilyChildLink.is_active == True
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
    return query.order_by(Person.entity_id.asc()).all()

def get_all_persons_except_branch(db: Session, exclude_branch_id: str):
    """Fetch all active persons excluding a specific branch."""
    return db.query(Person).filter(
        Person.is_active == True,
        Person.branch_id != exclude_branch_id
    ).order_by(Person.entity_id.asc()).all()

def get_all_persons_except_tree(db: Session, exclude_tree_id: str):
    """Fetch all active persons belonging to different trees (exclude all branches associated with the current tree_id)."""
    return db.query(Person).join(Branch, Person.branch_id == Branch.id).filter(
        Person.is_active == True,
        Branch.tree_id != exclude_tree_id
    ).order_by(Person.entity_id.asc()).all()

def get_all_families(db: Session, branch_id: str = None):
    """Fetch all family relationships (edges) for the graph, optionally filtered by branch."""
    query = db.query(Family).filter(Family.is_active == True)
    if branch_id:
        query = query.filter(Family.branch_id == branch_id)
    return query.all()

def get_all_child_links(db: Session, branch_id: str = None):
    """Fetch all child-to-family links for the graph, optionally filtered by branch."""
    query = db.query(FamilyChildLink).filter(FamilyChildLink.is_active == True)
    if branch_id:
        query = query.filter(FamilyChildLink.branch_id == branch_id)
    return query.all()

def get_family_by_id(db: Session, family_id: str):
    """Fetch a specific family unit by its ID."""
    return db.query(Family).filter(
        Family.entity_id == family_id, 
        Family.is_active == True
    ).first()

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
        name='main'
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
        
        # 2. Duplicate Persons with the new branch_id
        for p in persons:
            new_p = Person(
                entity_id=p.entity_id,
                given_name=p.given_name,
                surname=p.surname,
                gender=p.gender,
                branch_id=new_branch.id,
                json_data=copy.deepcopy(p.json_data)
            )
            db.add(new_p)
            
        # 3. Duplicate Families directly reusing IDs
        for f in families:
            new_f = Family(
                entity_id=f.entity_id,
                partner1_id=f.partner1_id,
                partner2_id=f.partner2_id,
                branch_id=new_branch.id,
                json_data=copy.deepcopy(f.json_data)
            )
            db.add(new_f)
            
        # 4. Duplicate Child Links directly reusing IDs
        for cl in child_links:
            new_cl = FamilyChildLink(
                entity_id=cl.entity_id,
                family_id=cl.family_id,
                child_person_id=cl.child_person_id,
                relationship_type=cl.relationship_type,
                branch_id=new_branch.id,
            )
            db.add(new_cl)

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
    return db.query(Family).filter(
        Family.entity_id.in_(family_ids),
        Family.is_active == True
        ).all()

def upsert_tree_permission(db: Session, tree_id: str, user_id: str, role: str) -> TreePermission:
    """
    Grants or updates a user's role on a specific tree.
    If a permission record already exists, it updates the role. 
    Otherwise, it creates a new record.
    """
    permission = db.query(TreePermission).filter(
        TreePermission.tree_id == tree_id,
        TreePermission.user_id == user_id
    ).first()

    if permission:
        permission.role = role
    else:
        permission = TreePermission(
            user_id=uuid.UUID(user_id),
            tree_id=uuid.UUID(tree_id),
            role=role
        )
        db.add(permission)
    
    db.commit()
    db.refresh(permission)
    return permission

def remove_tree_permission(db: Session, tree_id: str, user_id: str) -> bool:
    """
    Revokes a user's access to a specific tree by completely 
    deleting their permission record from the database.
    """
    permission = db.query(TreePermission).filter(
        TreePermission.tree_id == tree_id,
        TreePermission.user_id == user_id
    ).first()
    
    if permission:
        db.delete(permission)
        db.commit()
        return True
    return False

def _apply_hard_revert(db: Session, records: list):
    """
    Corrected Hard Revert Logic: 
    Evaluates the initial state of all records before mutating them to avoid 
    cascading deletion bugs caused by SQLAlchemy's identity map updates.
    All records inherit from VersionedMixin, allowing polymorphic operations.
    """
    # 1. Snapshot the initial states before any database modifications occur
    records_to_delete = [r for r in records if r.is_active]
    records_to_restore = [r for r in records if not r.is_active]
    
    # 2. Delete the new records that were generated by this transaction
    for r in records_to_delete:
        db.delete(r)
        
    # 3. Reactivate the predecessor records that were deactivated by this transaction
    for r in records_to_restore:
        r.is_active = True
        r.valid_to = datetime.max.replace(tzinfo=timezone.utc)
        r.superseded_by = None
        r.transaction_id = None # Clear the stamp so it's excluded from future undos


def undo_last_transaction(db: Session, branch_id: str):
    """
    Finds the latest transaction and performs a destructive revert
    to allow the user to click 'Undo' multiple times in a row.
    """
    # 1. Find the latest transaction ID
    latest_person = db.query(Person).filter(Person.branch_id == branch_id, Person.transaction_id != None)\
                      .order_by(desc(Person.valid_from)).first()

    if not latest_person or not latest_person.transaction_id:
        raise ValueError("No valid transaction history found to undo.")

    target_txn_id = latest_person.transaction_id

    # 2. Fetch all records tied to this transaction
    persons_to_revert = db.query(Person).filter(Person.transaction_id == target_txn_id).all()
    families_to_revert = db.query(Family).filter(Family.transaction_id == target_txn_id).all()
    links_to_revert = db.query(FamilyChildLink).filter(FamilyChildLink.transaction_id == target_txn_id).all()

    # 3. Apply Revert logic in bulk to avoid identity map mutation bugs
    _apply_hard_revert(db, persons_to_revert)
    _apply_hard_revert(db, families_to_revert)
    _apply_hard_revert(db, links_to_revert)

    db.commit()
    
def get_latest_persons_by_branch(db: Session, branch_id: str):
    """Fetch the latest record (active or inactive) for each entity in a branch."""
    subquery = db.query(
        Person.entity_id, 
        func.max(Person.valid_from).label('max_date') 
    ).filter(Person.branch_id == branch_id).group_by(Person.entity_id).subquery()
    
    return db.query(Person).join(
        subquery, 
        (Person.entity_id == subquery.c.entity_id) & (Person.valid_from == subquery.c.max_date)
    ).filter(Person.branch_id == branch_id).all()

def get_all_persons_by_branch_including_inactive(db: Session, branch_id: str):
    """Fetch all latest persons (used to detect soft-deletes in target)."""
    return get_latest_persons_by_branch(db, branch_id)

def get_active_person_by_branch(db: Session, entity_id: str, branch_id: str):
    """Fetch a specific active person within a precise branch."""
    return db.query(Person).filter(
        Person.entity_id == entity_id, 
        Person.branch_id == branch_id,
        Person.is_active == True
    ).first()

def get_active_families_by_person_and_branch(db: Session, entity_id: str, branch_id: str):
    return db.query(Family).filter(
        or_(Family.partner1_id == entity_id, Family.partner2_id == entity_id),
        Family.branch_id == branch_id,
        Family.is_active == True
    ).all()

def get_active_child_links_by_person_and_branch(db: Session, entity_id: str, branch_id: str):
    return db.query(FamilyChildLink).filter(
        FamilyChildLink.child_person_id == entity_id,
        FamilyChildLink.branch_id == branch_id,
        FamilyChildLink.is_active == True
    ).all()


def update_family(db: Session, family_id: str, data: FamilyUpdate, transaction_id: uuid.UUID = None) -> Family:
    """Updates a marriage/family record utilizing SCD2."""
    old_family = db.query(Family).filter(
        Family.entity_id == family_id, 
        Family.is_active == True
    ).first()
    
    if not old_family:
        raise ValueError(f"Active family record with id {family_id} not found.")

    # Preserve existing JSON data and update requested fields
    current_json = copy.deepcopy(old_family.json_data) if old_family.json_data else {}
    if data.marriage_date is not None:
        current_json["marriage_date"] = data.marriage_date
    if data.marriage_place is not None:
        current_json["marriage_place"] = data.marriage_place

    new_family = Family(
        entity_id=old_family.entity_id,
        partner1_id=old_family.partner1_id,
        partner2_id=old_family.partner2_id,
        branch_id=old_family.branch_id,
        transaction_id=transaction_id,
        json_data=current_json
    )
    
    db.add(new_family)
    db.flush()

    old_family.transaction_id = transaction_id
    old_family.is_active = False
    old_family.valid_to = datetime.now(timezone.utc)
    old_family.superseded_by = new_family.record_id
    
    db.commit()
    db.refresh(new_family)
    return new_family

def update_family_child_link(db: Session, link_id: str, data: ChildLinkUpdate, transaction_id: uuid.UUID = None) -> FamilyChildLink:
    """Updates a child's relationship type utilizing SCD2."""
    old_link = db.query(FamilyChildLink).filter(
        FamilyChildLink.entity_id == link_id,
        FamilyChildLink.is_active == True
    ).first()
    
    if not old_link:
        raise ValueError(f"Active child link record with id {link_id} not found.")

    new_link = FamilyChildLink(
        entity_id=old_link.entity_id,
        family_id=old_link.family_id,
        child_person_id=old_link.child_person_id,
        relationship_type=data.relationship_type,
        branch_id=old_link.branch_id,
        transaction_id=transaction_id
    )
    
    db.add(new_link)
    db.flush()

    old_link.transaction_id = transaction_id
    old_link.is_active = False
    old_link.valid_to = datetime.now(timezone.utc)
    old_link.superseded_by = new_link.record_id
    
    db.commit()
    db.refresh(new_link)
    return new_link

def delete_branch_cascade(db: Session, branch_id: str):
    """
    Safely deletes a branch and cascades the deletion to all associated 
    graph nodes (persons) and edges (families, links) to prevent orphaned records.
    """
    # 1. Delete all graph entities associated with this specific branch
    db.query(Person).filter(Person.branch_id == branch_id).delete(synchronize_session=False)
    db.query(FamilyChildLink).filter(FamilyChildLink.branch_id == branch_id).delete(synchronize_session=False)
    db.query(Family).filter(Family.branch_id == branch_id).delete(synchronize_session=False)
    
    # 2. Delete the branch itself
    db.query(Branch).filter(Branch.id == branch_id).delete(synchronize_session=False)
    db.commit()


def delete_tree_cascade(db: Session, tree_id: str):
    """
    Completely removes a master tree by iterating through and deleting 
    all its branches, followed by all permission records, and finally the tree itself.
    """
    # 1. Fetch and delete all associated branches first
    branches = db.query(Branch).filter(Branch.tree_id == tree_id).all()
    for branch in branches:
        delete_branch_cascade(db, str(branch.id))
        
    # 2. Remove all RBAC permission records for this tree
    db.query(TreePermission).filter(TreePermission.tree_id == tree_id).delete(synchronize_session=False)
    
    # 3. Delete the master tree record
    db.query(Tree).filter(Tree.id == tree_id).delete(synchronize_session=False)
    db.commit()

def clear_branch(db: Session, branch_id: str, transaction_id: uuid.UUID = None):
    """
    Clears all graph data from a branch without deleting the branch itself.
    Uses soft-delete so the action can be undone.
    """
    now = datetime.now(timezone.utc)

    persons = db.query(Person).filter(
        Person.branch_id == branch_id,
        Person.is_active == True
    ).all()

    links = db.query(FamilyChildLink).filter(
        FamilyChildLink.branch_id == branch_id,
        FamilyChildLink.is_active == True
    ).all()

    families = db.query(Family).filter(
        Family.branch_id == branch_id,
        Family.is_active == True
    ).all()

    for person in persons:
        person.transaction_id = transaction_id
        person.is_active = False
        person.valid_to = now

    for link in links:
        link.transaction_id = transaction_id
        link.is_active = False
        link.valid_to = now

    for family in families:
        family.transaction_id = transaction_id
        family.is_active = False
        family.valid_to = now

    db.commit()
    
def get_immediate_relatives(db: Session, entity_id: UUID, branch_id: UUID) -> List[Person]:
    """
    Traverses the graph topology to fetch all immediate relatives 
    (spouses, parents, children) for a given person.
    Returns a list of SQLAlchemy Person ORM models.
    """
    relative_ids = set()

    # 1. Find all families where the person is a partner (fetches spouses and children)
    families_as_partner = db.query(Family).filter(
        Family.branch_id == branch_id,
        Family.is_active == True,
        or_(Family.partner1_id == entity_id, Family.partner2_id == entity_id)
    ).all()

    for fam in families_as_partner:
        # Add the spouse
        if fam.partner1_id and fam.partner1_id != entity_id:
            relative_ids.add(fam.partner1_id)
        if fam.partner2_id and fam.partner2_id != entity_id:
            relative_ids.add(fam.partner2_id)

        # Add the children of this marriage
        children_links = db.query(FamilyChildLink).filter(
            FamilyChildLink.family_id == fam.entity_id,
            FamilyChildLink.is_active == True
        ).all()
        
        for link in children_links:
            relative_ids.add(link.child_person_id)

    # 2. Find families where the person is a child (fetches parents)
    links_as_child = db.query(FamilyChildLink).filter(
        FamilyChildLink.child_person_id == entity_id,
        FamilyChildLink.branch_id == branch_id,
        FamilyChildLink.is_active == True
    ).all()

    for link in links_as_child:
        parent_fam = db.query(Family).filter(Family.entity_id == link.family_id).first()
        if parent_fam:
            if parent_fam.partner1_id: 
                relative_ids.add(parent_fam.partner1_id)
            if parent_fam.partner2_id: 
                relative_ids.add(parent_fam.partner2_id)

    # 3. Fast-fail if no relatives exist
    if not relative_ids:
        return []

    # 4. Fetch the actual Person records in one batch query
    relatives = db.query(Person).filter(
        Person.entity_id.in_(relative_ids),
        Person.branch_id == branch_id,
        Person.is_active == True
    ).all()

    return relatives

def get_active_persons_by_branch(db: Session, branch_id: str):
    return db.query(Person).filter(Person.branch_id == branch_id, Person.is_active == True).all()

def get_active_persons_excluding_branch(db: Session, branch_id: str):
    return db.query(Person).filter(Person.branch_id != branch_id, Person.is_active == True).all()


# --- Admin ---

def get_all_users_with_stats(db: Session):
    """
    Returns all users with a count of their owned trees and branches.
    Used by the admin management panel.
    """
    users = db.query(User).order_by(User.created_at.desc()).all()
    result = []
    for user in users:
        # Count trees where this user is OWNER
        tree_count = (
            db.query(TreePermission)
            .filter(TreePermission.user_id == user.id, TreePermission.role == 'OWNER')
            .count()
        )
        # Count branches directly owned by this user
        branch_count = (
            db.query(Branch)
            .filter(Branch.owner_id == user.id)
            .count()
        )
        result.append({
            "id": str(user.id),
            "username": user.username,
            "email": user.email,
            "is_admin": user.is_admin,
            "created_at": user.created_at.isoformat() if user.created_at else None,
            "tree_count": tree_count,
            "branch_count": branch_count,
        })
    return result


def delete_user_cascade(db: Session, user_id: str):
    """
    Deletes a user and removes all their tree permissions.
    Branches are preserved but their owner_id is set to NULL.
    Trees and genealogical data are kept intact for other users.
    """
    # 1. Nullify owner_id on all branches owned by this user
    db.query(Branch).filter(Branch.owner_id == user_id).update(
        {"owner_id": None}, synchronize_session=False
    )

    # 2. Remove all tree permissions for this user
    db.query(TreePermission).filter(TreePermission.user_id == user_id).delete(synchronize_session=False)

    # 3. Delete the user record
    db.query(User).filter(User.id == user_id).delete(synchronize_session=False)
    db.commit()