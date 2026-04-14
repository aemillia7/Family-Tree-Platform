from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
import crud
from database import get_db
from schema import PersonCreate, RelativeCreate
from models import User
from security import get_current_user
import logging
from services import relatives_service
from dependencies import verify_branch_permission

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/persons", tags=["persons"])

@router.post("/")
def create_person(
    person: PersonCreate, 
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Creates a new person record."""
    try:
        new_person = crud.create_person(db, person)
        full_name = f"{new_person.given_name} {new_person.surname}"
        return {"status": "success", "id": str(new_person.record_id), "name": full_name}
    except Exception as e:
        logger.error(f"Failed to create person: {e}", exc_info=True)
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))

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
    verify_branch_permission(db, str(relative_data.branch_id), current_user)
        
    # 2. Execute business logic
    try:
        new_person = relatives_service.process_new_relative(db, target_id, relative_data)
        full_name = f"{new_person.given_name} {new_person.surname}"
        return {"status": "success", "id": str(new_person.record_id), "name": full_name}
    except ValueError as ve:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(ve))
    except Exception as e:
        logger.error(f"Failed to create relative logic: {e}", exc_info=True)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Transaction failed.")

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

    branch = crud.get_branch(db, str(person.branch_id))
    has_permission = False
    
    if branch and branch.owner_id == current_user.id:
        has_permission = True
    else:
        tree_permission = crud.get_tree_permission(db, str(branch.tree_id), str(current_user.id))
        if tree_permission and tree_permission.role in ['OWNER', 'EDITOR']:
            has_permission = True

    if not has_permission:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, 
            detail="You do not have permission to delete records in this branch."
        )

    try:
        crud.soft_delete_person(db, person)
        return {"status": "success", "message": f"Person {person_id} has been deactivated."}
    except Exception as e:
        logger.error(f"Failed to deactivate person (id={person_id}): {e}", exc_info=True)
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to deactivate the record.")