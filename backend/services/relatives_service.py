import uuid
from sqlalchemy.orm import Session
from sqlalchemy.exc import SQLAlchemyError
from schema import RelativeCreate
from models import Person, Family
import crud
import logging

logger = logging.getLogger(__name__)

def _handle_spouse_creation(db: Session, branch_uuid: uuid.UUID, target_uuid: uuid.UUID, new_uuid: uuid.UUID, relative_data: RelativeCreate, transaction_id: uuid.UUID = None):
    """Business logic to properly configure an internal partner-to-partner record."""
    crud.create_family_record(
        db=db,
        branch_id=branch_uuid,
        partner1_id=target_uuid,
        partner2_id=new_uuid,
        marriage_date=relative_data.marriage_date,
        marriage_place=relative_data.marriage_place,
        transaction_id=transaction_id
    )

def _handle_child_creation(db: Session, branch_uuid: uuid.UUID, target_uuid: uuid.UUID, new_uuid: uuid.UUID, relative_data: RelativeCreate, transaction_id: uuid.UUID = None):
    """Business logic defining how to allocate new children mapping to the target's respective single or dual-parent family."""
    families = crud.get_families_by_person(db, target_uuid)
    target_family = None
    
    if relative_data.coparent_id:
        # A co-parent was specified
        coparent_uuid = uuid.UUID(relative_data.coparent_id)
        
        # 1. Check if they ALREADY have a family together
        target_family = next(
            (f for f in families if f.partner1_id == coparent_uuid or f.partner2_id == coparent_uuid),
            None
        )
        
        # 2. If they don't have a family together yet, CREATE a new one with BOTH partners!
        if not target_family:
            target_family = crud.create_family_record(
                db=db,
                branch_id=branch_uuid,
                partner1_id=target_uuid,
                partner2_id=coparent_uuid, # <-- Der fehlende Baustein!
                transaction_id=transaction_id
            )
    else:
        # No co-parent specified
        if not families:
            # Create single parent family
            target_family = crud.create_family_record(
                db=db,
                branch_id=branch_uuid,
                partner1_id=target_uuid,
                transaction_id=transaction_id
            )
        elif len(families) == 1:
            target_family = families[0]
        else:
            raise ValueError("Target has multiple families. coparent_id is required.")

    # Only enforce birth-before-parent for biological relationships.
    # Adopted, Step and Foster children can legitimately be born before their adoptive/step parent.
    if relative_data.child_type not in ('Adopted', 'Foster', 'Stepchild'):
        parent_person = db.query(Person).filter(
            Person.entity_id == target_uuid,
            Person.is_active == True
        ).first()
        child_person = db.query(Person).filter(
            Person.entity_id == new_uuid,
            Person.is_active == True
        ).first()
        if parent_person and child_person:
            parent_birth = (parent_person.json_data or {}).get('birth_date')
            child_birth  = (child_person.json_data or {}).get('birth_date')
            if parent_birth and child_birth and str(child_birth) < str(parent_birth):
                raise ValueError(
                    f"A {relative_data.child_type.lower()} child cannot be born ({child_birth}) "
                    f"before their parent ({parent_birth}). "
                    f"Use 'Adopted' or 'Foster' if this is an adoptive relationship."
                )

        # Also validate against the coparent if one was specified
        if relative_data.coparent_id and child_person:
            coparent_person = db.query(Person).filter(
                Person.entity_id == uuid.UUID(relative_data.coparent_id),
                Person.is_active == True
            ).first()
            if coparent_person:
                coparent_birth = (coparent_person.json_data or {}).get('birth_date')
                if coparent_birth and child_birth and str(child_birth) < str(coparent_birth):
                    raise ValueError(
                        f"A {relative_data.child_type.lower()} child cannot be born ({child_birth}) "
                        f"before their co-parent ({coparent_birth}). "
                        f"Use 'Adopted' or 'Foster' if this is an adoptive relationship."
                    )

    # Add the child to the resolved family
    crud.create_family_child_link(
        db=db,
        branch_id=branch_uuid,
        family_id=target_family.entity_id,
        child_person_id=new_uuid,
        relationship_type=relative_data.child_type,
        transaction_id=transaction_id
    )

def _handle_parent_creation(db: Session, branch_uuid: uuid.UUID, target_uuid: uuid.UUID, new_uuid: uuid.UUID, relative_data: RelativeCreate, transaction_id: uuid.UUID = None):
    """Business logic defining inverse parent setup by creating a new family wrapper where new_person raises target."""
    new_family = crud.create_family_record(
        db=db,
        branch_id=branch_uuid,
        partner1_id=new_uuid,
        transaction_id=transaction_id
    )
    crud.create_family_child_link(
        db=db,
        branch_id=branch_uuid,
        family_id=new_family.entity_id,
        child_person_id=target_uuid,
        relationship_type='Biological',
        transaction_id=transaction_id
    )

def _handle_sibling_creation(db: Session, branch_uuid: uuid.UUID, target_uuid: uuid.UUID, new_uuid: uuid.UUID, relative_data: RelativeCreate, transaction_id: uuid.UUID = None):
    """Logic tracking sibling alignment demanding target origin links exist prior to assignment."""
    links = crud.get_child_links_by_person(db, target_uuid)
    if not links:
        raise ValueError("Parents must be defined before adding siblings")
    
    target_family_id = links[0].family_id
    crud.create_family_child_link(
        db=db,
        branch_id=branch_uuid,
        family_id=target_family_id,
        child_person_id=new_uuid,
        relationship_type=relative_data.child_type,
        transaction_id=transaction_id
    )

def _handle_half_sibling_creation(db: Session, branch_uuid: uuid.UUID, target_uuid: uuid.UUID, new_uuid: uuid.UUID, relative_data: RelativeCreate, transaction_id: uuid.UUID = None):
    """Logic separating half-siblings defining distinct unique Families under one unified shared parent."""
    if not relative_data.shared_parent_id:
        raise ValueError("shared_parent_id is required for half sibling")
    
    shared_parent_uuid = uuid.UUID(relative_data.shared_parent_id)
    
    # Verify target is a child of the specified shared parent
    links = crud.get_child_links_by_person(db, target_uuid)
    family_ids = [l.family_id for l in links]
    
    if not family_ids:
        raise ValueError("Target has no defined families")
        
    parent_families = crud.get_families_by_ids(db, family_ids)
    is_child = any(f.partner1_id == shared_parent_uuid or f.partner2_id == shared_parent_uuid for f in parent_families)
    
    if not is_child:
        raise ValueError("Target is not a child of the specified shared parent")
        
    new_family = crud.create_family_record(
        db=db,
        branch_id=branch_uuid,
        partner1_id=shared_parent_uuid,
        transaction_id=transaction_id
    )
    
    crud.create_family_child_link(
        db=db,
        branch_id=branch_uuid,
        family_id=new_family.entity_id,
        child_person_id=new_uuid,
        relationship_type=relative_data.child_type,
        transaction_id=transaction_id
    )

def process_new_relative(db: Session, target_id: str, relative_data: RelativeCreate, transaction_id: uuid.UUID = None) -> Person:
    """
    Main orchestrator for wrapping creation business logic dynamically responding 
    to precise tree relationship definitions effectively mapped within single transactions.
    """
    target = crud.get_active_person(db, target_id)
    if not target:
        raise ValueError(f"Target person with id {target_id} not found or inactive")

    try:
        branch_uuid = uuid.UUID(relative_data.branch_id)
        target_entity_id = target.entity_id
        
        # Check if we are linking an existing node (to enable graph cycles/pedigree collapse)
        # or creating a new person record from scratch.
        if getattr(relative_data, 'existing_person_id', None):
            # Linking existing node
            new_person = crud.get_active_person(db, relative_data.existing_person_id)
            if not new_person:
                raise ValueError(f"Existing person with id {relative_data.existing_person_id} not found or inactive")
            new_entity_id = new_person.entity_id
        else:
            # Creating new node
            # --- Dynamic Name Validation (Edge case: Anonymized Nodes) ---
            # We enforce name presence here instead of Pydantic. This allows us to bypass 
            # the strict check if the target parent is anonymized (__unknown__) and we are adding a child.
            first = relative_data.first_name.strip() if relative_data.first_name else ""
            last = relative_data.last_name.strip() if relative_data.last_name else ""

            if not first and not last:
                is_anonymized_parent = target.given_name == "__unknown__"
                is_child_relationship = relative_data.relationship == "child"
                
                # Throw validation error ONLY if it's not our allowed edge case
                if not (is_anonymized_parent and is_child_relationship):
                    raise ValueError("At least one valid name (first_name or last_name) must be provided.")

            # Leverage generalized atomic DB access creation
            new_person = crud.create_person_record(
                db=db,
                first_name=relative_data.first_name,
                last_name=relative_data.last_name,
                gender=relative_data.gender,
                branch_id=branch_uuid,
                birth_date=relative_data.birth_date,
                death_date=relative_data.death_date,
                birth_date_estimated=relative_data.birth_date_estimated,
                death_date_estimated=relative_data.death_date_estimated,
                birth_place=relative_data.birth_place,
                death_place=relative_data.death_place,
                transaction_id=transaction_id
            )
            new_entity_id = new_person.entity_id
        
        if relative_data.relationship == 'spouse':
            _handle_spouse_creation(db, branch_uuid, target_entity_id, new_entity_id, relative_data, transaction_id=transaction_id)
            
        elif relative_data.relationship == 'child':
            _handle_child_creation(db, branch_uuid, target_entity_id, new_entity_id, relative_data, transaction_id=transaction_id)
            
        elif relative_data.relationship == 'parent':
            _handle_parent_creation(db, branch_uuid, target_entity_id, new_entity_id, relative_data, transaction_id=transaction_id)
            
        elif relative_data.relationship == 'sibling':
            _handle_sibling_creation(db, branch_uuid, target_entity_id, new_entity_id, relative_data, transaction_id=transaction_id)
            
        elif relative_data.relationship == 'half_sibling':
            _handle_half_sibling_creation(db, branch_uuid, target_entity_id, new_entity_id, relative_data, transaction_id=transaction_id)

        db.commit()
        return new_person

    except Exception:
        db.rollback()
        raise