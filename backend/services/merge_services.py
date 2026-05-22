import uuid
import logging
from typing import List, Dict, Any, Literal
from pydantic import BaseModel
from sqlalchemy.orm import Session
from datetime import datetime, timezone

import crud
from models import Person, Family, FamilyChildLink
from schema import PersonUpdate

logger = logging.getLogger(__name__)

# --- Schemas ---

class DiffItem(BaseModel):
    entity_id: str
    action: Literal['CREATE', 'UPDATE', 'DELETE', 'RESTORE', 'IGNORE']
    changes: Dict[str, Any] = {}

# --- 1. Diff Logic (Preview) ---

def calculate_person_diff(db: Session, source_branch_id: str, target_branch_id: str) -> List[DiffItem]:
    """
    Calculates the required actions to merge source into target utilizing an additive 
    merge strategy with tombstone propagation.
    """
    diffs = []
    
    # Fetch states using our CRUD helpers
    source_persons = {str(p.entity_id): p for p in crud.get_latest_persons_by_branch(db, source_branch_id)}
    target_persons_all = {str(p.entity_id): p for p in crud.get_all_persons_by_branch_including_inactive(db, target_branch_id)}
    
    for entity_id, source_p in source_persons.items():
        target_p = target_persons_all.get(entity_id)
        
        if not target_p:
            if source_p.is_active:
                # Exists in source, missing in target -> Add to target
                diffs.append(DiffItem(entity_id=entity_id, action='CREATE'))
                
        else: 
            if not source_p.is_active and target_p.is_active:
                # Explicitly soft-deleted in source -> Propagate delete to target
                diffs.append(DiffItem(entity_id=entity_id, action='DELETE'))
                
            elif source_p.is_active and not target_p.is_active:
                # Active in source, but soft-deleted in target -> Resurrection needed
                diffs.append(DiffItem(entity_id=entity_id, action='RESTORE', changes={"status": "Will be restored"}))
                
            elif source_p.is_active and target_p.is_active:
                # Both active, check for data updates
                data_changed = _has_data_changed(source_p, target_p)
                edges_changed = _have_edges_changed(db, entity_id, source_branch_id, target_branch_id)
                
                if data_changed or edges_changed:
                    changes_dict = {}
                    if data_changed:
                        changes_dict.update(_extract_changed_fields(source_p, target_p))
                    if edges_changed:
                        changes_dict["topology"] = "Relationships updated"
                        
                    diffs.append(DiffItem(entity_id=entity_id, action='UPDATE', changes=changes_dict))

    return diffs

def _have_edges_changed(db: Session, entity_id: str, source_branch_id: str, target_branch_id: str) -> bool:
    """Evaluates if the structural edges (families or child links) differ between source and target."""
    source_families = {str(f.entity_id) for f in crud.get_active_families_by_person_and_branch(db, entity_id, source_branch_id)}
    target_families = {str(f.entity_id) for f in crud.get_active_families_by_person_and_branch(db, entity_id, target_branch_id)}
    
    if source_families != target_families:
        return True
        
    source_links = {str(cl.entity_id) for cl in crud.get_active_child_links_by_person_and_branch(db, entity_id, source_branch_id)}
    target_links = {str(cl.entity_id) for cl in crud.get_active_child_links_by_person_and_branch(db, entity_id, target_branch_id)}
    
    if source_links != target_links:
        return True
        
    return False

def _has_data_changed(source_p: Person, target_p: Person) -> bool:
    """Evaluates if the core attributes or json_data differ between two person records."""
    if source_p.given_name != target_p.given_name or source_p.surname != target_p.surname or source_p.gender != target_p.gender:
        return True
    return source_p.json_data != target_p.json_data

def _extract_changed_fields(source_p: Person, target_p: Person) -> Dict[str, Any]:
    """Generates a dictionary of changed values for the frontend preview."""
    changes = {}
    if source_p.given_name != target_p.given_name:
        changes['first_name'] = source_p.given_name
    if source_p.surname != target_p.surname:
        changes['last_name'] = source_p.surname
    if source_p.json_data != target_p.json_data:
        changes['details'] = "Data updated"
    return changes


# --- 2. Execute Logic (Merge) ---

def execute_branch_merge(db: Session, source_branch_id: str, target_branch_id: str, approved_diffs: List[DiffItem]):
    """
    Executes the approved merge differences in a single database transaction.
    Guarantees full compatibility with the existing undo_last_transaction logic.
    """
    merge_tx_id = uuid.uuid4()
    
    try:
        for diff in approved_diffs:
            if diff.action == 'CREATE':
                _execute_person_create(db, diff.entity_id, source_branch_id, target_branch_id, merge_tx_id)
            elif diff.action == 'UPDATE':
                _execute_person_update(db, diff.entity_id, source_branch_id, target_branch_id, merge_tx_id)
            elif diff.action == 'DELETE':
                _execute_person_delete_with_cascade(db, diff.entity_id, target_branch_id, merge_tx_id)
            elif diff.action == 'RESTORE':
                _execute_person_restore(db, diff.entity_id, source_branch_id, target_branch_id, merge_tx_id)
        
        db.commit()
        logger.info(f"Successfully merged branch {source_branch_id} into {target_branch_id} with TX ID {merge_tx_id}")
        return {"status": "success", "transaction_id": str(merge_tx_id)}
        
    except Exception as e:
        db.rollback()
        logger.error(f"Merge execution failed: {e}", exc_info=True)
        raise ValueError("Merge failed and was rolled back. No changes were applied.")


def _execute_person_create(db: Session, entity_id: str, source_branch_id: str, target_branch_id: str, tx_id: uuid.UUID):
    """Duplicates the person and their active structural edges to the target branch."""
    source_person = crud.get_active_person_by_branch(db, entity_id, source_branch_id)
    if not source_person:
        return

    new_person = Person(
        entity_id=source_person.entity_id,
        given_name=source_person.given_name,
        surname=source_person.surname,
        gender=source_person.gender,
        branch_id=uuid.UUID(target_branch_id),
        transaction_id=tx_id,
        json_data=source_person.json_data
    )
    db.add(new_person)
    _copy_active_edges(db, entity_id, source_branch_id, target_branch_id, tx_id)


def _execute_person_update(db: Session, entity_id: str, source_branch_id: str, target_branch_id: str, tx_id: uuid.UUID):
    """Applies an SCD2 update explicitly ensuring strict branch isolation."""
    source_person = crud.get_active_person_by_branch(db, entity_id, source_branch_id)
    target_person = crud.get_active_person_by_branch(db, entity_id, target_branch_id)
    
    if not source_person or not target_person:
        return

    # 1. Create the new active record based on source data, injected into the target branch
    new_person = Person(
        entity_id=source_person.entity_id,
        given_name=source_person.given_name,
        surname=source_person.surname,
        gender=source_person.gender,
        branch_id=uuid.UUID(target_branch_id),
        transaction_id=tx_id,
        json_data=source_person.json_data
    )
    db.add(new_person)
    db.flush() # Flush to get the new record_id

    # 2. Close the old target record properly (SCD2 Lineage)
    target_person.is_active = False
    target_person.valid_to = datetime.now(timezone.utc)
    target_person.transaction_id = tx_id
    target_person.superseded_by = new_person.record_id

    # 3. Handle edges
    _copy_active_edges(db, entity_id, source_branch_id, target_branch_id, tx_id)

def _execute_person_delete_with_cascade(db: Session, entity_id: str, target_branch_id: str, tx_id: uuid.UUID):
    """Safely soft-deletes a person and cascades to all connected edges in the target branch."""
    target_person = crud.get_active_person_by_branch(db, entity_id, target_branch_id)
    if target_person:
        crud.soft_delete_person(db, target_person, transaction_id=tx_id)
        
    families = crud.get_active_families_by_person_and_branch(db, entity_id, target_branch_id)
    for fam in families:
        fam.is_active = False
        fam.valid_to = datetime.now(timezone.utc)
        fam.transaction_id = tx_id
        
    links = crud.get_active_child_links_by_person_and_branch(db, entity_id, target_branch_id)
    for link in links:
        link.is_active = False
        link.valid_to = datetime.now(timezone.utc)
        link.transaction_id = tx_id


def _execute_person_restore(db: Session, entity_id: str, source_branch_id: str, target_branch_id: str, tx_id: uuid.UUID):
    """Implements SCD2 compliant restore logic, resurrecting the node and its edges."""
    source_person = crud.get_active_person_by_branch(db, entity_id, source_branch_id)
    inactive_target = db.query(Person).filter(
        Person.entity_id == entity_id, 
        Person.branch_id == target_branch_id,
        Person.is_active == False
    ).order_by(Person.valid_to.desc()).first()

    if not source_person or not inactive_target:
        return

    resurrected_person = Person(
        entity_id=source_person.entity_id,
        given_name=source_person.given_name,
        surname=source_person.surname,
        gender=source_person.gender,
        branch_id=uuid.UUID(target_branch_id),
        transaction_id=tx_id,
        json_data=source_person.json_data
    )
    db.add(resurrected_person)
    db.flush()
    
    inactive_target.superseded_by = resurrected_person.record_id
    _copy_active_edges(db, entity_id, source_branch_id, target_branch_id, tx_id)


def _copy_active_edges(db: Session, entity_id: str, source_branch_id: str, target_branch_id: str, tx_id: uuid.UUID):
    """
    Piggybacks the structural graph edges. Deletes old edges in target 
    and copies the current active edges from the source.
    """
    # 1. Clean slate for edges in target to avoid duplicates
    _execute_person_delete_with_cascade(db, entity_id, target_branch_id, tx_id)
    
    # 2. Copy Families
    source_families = crud.get_active_families_by_person_and_branch(db, entity_id, source_branch_id)
    for f in source_families:
        new_f = Family(
            entity_id=f.entity_id,
            partner1_id=f.partner1_id,
            partner2_id=f.partner2_id,
            branch_id=uuid.UUID(target_branch_id),
            transaction_id=tx_id,
            json_data=f.json_data
        )
        db.add(new_f)
        
    # 3. Copy Child Links
    source_links = crud.get_active_child_links_by_person_and_branch(db, entity_id, source_branch_id)
    for cl in source_links:
        new_cl = FamilyChildLink(
            entity_id=cl.entity_id,
            family_id=cl.family_id,
            child_person_id=cl.child_person_id,
            relationship_type=cl.relationship_type,
            branch_id=uuid.UUID(target_branch_id),
            transaction_id=tx_id
        )
        db.add(new_cl)