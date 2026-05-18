from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
import crud
from database import get_db
from schema import PersonCreate, RelativeCreate, PersonUpdate, FamilyUpdate, ChildLinkUpdate
from models import User, Family, FamilyChildLink
from security import get_current_user
import logging
from services import relatives_service
from dependencies import verify_branch_permission
import uuid

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/persons", tags=["persons"])


@router.post("/")
def create_person(
    person: PersonCreate, 
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # 2. Verify user has write permission to edit this branch
    verify_branch_permission(db, str(person.branch_id), current_user, require_write=True)

    tx_id = uuid.uuid4()

    try:
        new_person = crud.create_person(db, person, transaction_id=tx_id)
        full_name = f"{new_person.given_name} {new_person.surname}"
        logger.info(f"User '{current_user.username}' created person '{full_name}' in branch '{person.branch_id}'")
        return {"status": "success", "id": str(new_person.entity_id), "name": full_name}
    except ValueError as ve:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        logger.error(f"Failed to create person: {e}", exc_info=True)
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to create person.")

# routers/persons.py
@router.post("/{target_id}/relatives", status_code=status.HTTP_201_CREATED)
def create_relative(
    target_id: str,
    relative_data: RelativeCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Creates a new person and immediately links them to a target person
    in a single transactional workflow based on relationship intent.
    """
    # 1. Centralized permission check
    verify_branch_permission(db, str(relative_data.branch_id), current_user, require_write=True)

    tx_id = uuid.uuid4()
        
    # 2. Execute business logic
    try:
        new_person = relatives_service.process_new_relative(db, target_id, relative_data, transaction_id=tx_id)
        full_name = f"{new_person.given_name} {new_person.surname}"
        logger.info(f"User '{current_user.username}' added relative '{full_name}' ({relative_data.relationship}) linked to person '{target_id}'")
        return {"status": "success", "id": str(new_person.entity_id), "name": full_name}
    except ValueError as ve:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(ve))
    except Exception as e:
        logger.error(f"Failed to create relative logic: {e}", exc_info=True)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Transaction failed.")


@router.patch("/{person_id}", status_code=status.HTTP_200_OK)
def update_person(
    person_id: str,
    person_data: PersonUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Updates an existing person record via partial payload after verifying permissions."""
    # 1. Fetch person to check existence and get their branch_id
    person = crud.get_active_person(db, person_id)
    if not person:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Active person record not found.")

    # 2. Verify user has write permission to edit this branch
    verify_branch_permission(db, str(person.branch_id), current_user, require_write=True)

    tx_id = uuid.uuid4()

    # 3. Execute update
    try:
        updated_person = crud.update_person(db, person_id, person_data, transaction_id=tx_id)
        logger.info(f"User '{current_user.username}' updated person '{person_id}'")
        return updated_person
    except ValueError as ve:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        logger.error(f"Failed to update person (id={person_id}): {e}", exc_info=True)
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to update person.")

@router.post("/{person_id}/anonymise", status_code=status.HTTP_200_OK)
def anonymise_person(
    person_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Make unknown — replaces all person info with __unknown__ sentinel, keeps node in graph."""
    person = crud.get_active_person(db, person_id)
    if not person:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Active person record not found.")

    # Verify user has write permission to edit this branch
    verify_branch_permission(db, str(person.branch_id), current_user, require_write=True)

    tx_id = uuid.uuid4()

    try:
        crud.anonymise_person(db, person, transaction_id=tx_id)
        logger.info(f"User '{current_user.username}' anonymised person '{person_id}'")
        return {"status": "success", "message": f"Person {person_id} has been anonymised."}
    except Exception as e:
        logger.error(f"Failed to anonymise person (id={person_id}): {e}", exc_info=True)
        db.rollback()
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to anonymise person.")

@router.delete("/{person_id}", status_code=status.HTTP_200_OK)
def delete_person(
    person_id: str, 
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Soft-deletes a person record if the user has permission."""
    person = crud.get_active_person(db, person_id)
    if not person:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Active person record not found.")

    # 2. Verify user has write permission to edit this branch
    verify_branch_permission(db, str(person.branch_id), current_user, require_write=True)

    tx_id = uuid.uuid4()

    try:
        crud.soft_delete_person(db, person, tx_id)
        logger.info(f"User '{current_user.username}' deleted person '{person_id}'")
        return {"status": "success", "message": f"Person {person_id} has been deactivated."}
    except Exception as e:
        logger.error(f"Failed to deactivate person (id={person_id}): {e}", exc_info=True)
        db.rollback()
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to deactivate the record.")