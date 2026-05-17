"""
This script connects to a PostgreSQL database, clears existing data,
and populates it with historical family tree data parsed from a JSON file.
It translates raw graph edges into a normalized, RBAC-compliant relational schema.
"""

import os
import json
from sqlalchemy import create_engine, MetaData
from sqlalchemy.orm import sessionmaker
from models import Base, Person, Family, FamilyChildLink, User, Tree, Branch, TreePermission
from security import get_password_hash
import logging
from logger import setup_logging


setup_logging()
logger = logging.getLogger(__name__)

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://postgres:password123@postgres:5432/family_tree")

def get_db_session():
    try:
        engine = create_engine(DATABASE_URL)
        SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
        
        # Reflect all current tables in the database (including deleted models like 'event' and 'place')
        meta = MetaData()
        meta.reflect(bind=engine)
        # Drop all recognized tables, ensuring cascades drop foreign constraints 
        meta.drop_all(bind=engine)
        
        # Instantiate the new schema
        Base.metadata.create_all(bind=engine)
        
        logger.info(f"Successfully connected to PostgreSQL at {DATABASE_URL}")
        return SessionLocal()
    except Exception as e:
        logger.error(f"Failed to connect to PostgreSQL: {e}", exc_info=True)
        return None

def clear_database(session):
    """
    Deletes all tables content in the correct Foreign Key order to avoid constraint errors.
    """
    session.query(TreePermission).delete()
    session.query(FamilyChildLink).delete()
    session.query(Family).delete()
    session.query(Person).delete()
    session.query(Branch).delete()
    session.query(Tree).delete()
    session.query(User).delete()
    session.commit()
    logger.info("Database cleared.")

def import_from_json(session, filepath):
    with open(filepath, 'r', encoding='utf-8') as f:
        data = json.load(f)

    # --- 1. SET UP THE REQUIRED HIERARCHY (USER -> TREE -> BRANCH) ---
    logger.info("Setting up System User, Tree, and Branch...")

    # --- Admin account (has full admin panel access) ---
    admin_hashed_pw = get_password_hash("SecurePassword123!")
    real_admin = User(
        username="admin",
        email="admin@admin.com",
        hashed_password=admin_hashed_pw,
        is_admin=True,
    )
    session.add(real_admin)
    session.flush()

    # --- Tree data owner account (owns the Radvila tree, regular user for testing) ---
    valid_password = "SecurePassword123!"
    hashed_pw = get_password_hash(valid_password)
    
    # Create a dummy admin user (using a dummy hash for the prototype)
    admin_user = User(
        username="admin1", 
        email="admin@radvila-history.com", 
        hashed_password=hashed_pw
    )
    session.add(admin_user)
    session.flush() # Flush generates the ID without committing

    master_tree = Tree(name="Radvila Family Tree", description="Historical graph import")
    session.add(master_tree)
    session.flush()

    master_branch = Branch(tree_id=master_tree.id, owner_id=admin_user.id, name="main")
    session.add(master_branch)
    session.flush()
    logger.info(f"--- ATTENTION FRONTEND DEVS ---")
    logger.info(f"Use this Branch ID in App.tsx: {master_branch.id}")
    
    # We will pass this ID to every genealogical record
    active_branch_id = master_branch.id 

    # --- 2. IMPORT PERSONS ---
    uuid_map = {}
    logger.info("Importing Persons...")
    
    for node in data["nodes"]:
        name_parts = node["name"].split(" ", 1)
        given_name = name_parts[0]
        surname = name_parts[1] if len(name_parts) > 1 else ""

        p = Person(
            branch_id=active_branch_id, # STRICT REQUIREMENT ADDED
            given_name=given_name,
            surname=surname,
            json_data={
                "birth_date": node.get("birth"), 
                "death_date": node.get("death"),
                "birth_place": node.get("birth_place"),
                "death_place": node.get("death_place")
            }
        )
        session.add(p)
        session.flush() 
        uuid_map[node["id"]] = p.entity_id

    # --- 3. IMPORT FAMILIES (Marriages) ---
    family_map = {} 
    logger.info("Importing Marriages...")
    
    for edge in data["edges"]:
        if edge["type"] == "spouse":
            p1_uuid = uuid_map[edge["from"]]
            p2_uuid = uuid_map[edge["to"]]
            
            parent_key = tuple(sorted([str(p1_uuid), str(p2_uuid)]))
            
            if parent_key not in family_map:
                fam = Family(
                    branch_id=active_branch_id, # STRICT REQUIREMENT ADDED
                    partner1_id=p1_uuid, 
                    partner2_id=p2_uuid,
                    json_data={
                        "marriage_date": edge.get("marriage_date"),
                        "marriage_place": edge.get("marriage_place")
                    }
                )
                session.add(fam)
                session.flush()
                family_map[parent_key] = fam.entity_id

    # --- 4. IMPORT CHILDREN ---
    logger.info("Importing Parent-Child links...")
    child_parents = {}
    
    for edge in data["edges"]:
        if edge["type"] == "parent":
            parent_uuid = uuid_map[edge["from"]]
            child_uuid = uuid_map[edge["to"]]
            
            if child_uuid not in child_parents:
                child_parents[child_uuid] = []
            child_parents[child_uuid].append(parent_uuid)

    for child_uuid, parents in child_parents.items():
        if len(parents) == 2:
            parent_key = tuple(sorted([str(parents[0]), str(parents[1])]))
            
            if parent_key not in family_map:
                fam = Family(
                    branch_id=active_branch_id, # STRICT REQUIREMENT ADDED
                    partner1_id=parents[0], 
                    partner2_id=parents[1]
                )
                session.add(fam)
                session.flush()
                family_map[parent_key] = fam.entity_id
                
            fam_id = family_map[parent_key]
            
        elif len(parents) == 1:
            parent_key = tuple([str(parents[0])])
            
            if parent_key not in family_map:
                fam = Family(
                    branch_id=active_branch_id, # STRICT REQUIREMENT ADDED
                    partner1_id=parents[0]
                )
                session.add(fam)
                session.flush()
                family_map[parent_key] = fam.entity_id
                
            fam_id = family_map[parent_key]
        else:
            continue 

        # Add child link
        link = FamilyChildLink(
            branch_id=active_branch_id, # STRICT REQUIREMENT ADDED
            family_id=fam_id, 
            child_person_id=child_uuid,
            relationship_type='Biological'
        )
        session.add(link)

    permission = TreePermission(
    user_id=admin_user.id,
    tree_id=master_tree.id,
    role='OWNER'
    )
    session.add(permission)

    # Grant the real admin EDITOR access to the Radvila tree so they can also view it
    admin_permission = TreePermission(
        user_id=real_admin.id,
        tree_id=master_tree.id,
        role='EDITOR'
    )
    session.add(admin_permission)
    session.flush()

    # Finally, write everything to the database
    session.commit()
    logger.info("Successfully imported all nodes and edges into PostgreSQL!")

if __name__ == "__main__":
    db_session = get_db_session()
    if db_session:
        try:
            clear_database(db_session)
            # Make sure your radvila_family.json file is in the backend folder
            import_from_json(db_session, "radvila_family.json")
        except Exception as e:
            db_session.rollback()
            logger.error(f"An error occurred: {e}", exc_info=True)
        finally:
            db_session.close()