from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
import logging

from database import get_db
from models import User
from security import get_current_user
from dependencies import verify_branch_permission
from services import merge_services

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/branches",
    tags=["merge"]
)

@router.get("/{source_branch_id}/merge/{target_branch_id}/diff", response_model=List[merge_services.DiffItem])
def preview_merge_diff(
    source_branch_id: str,
    target_branch_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Generates a read-only preview of structural differences between two branches.
    Requires read access to the source branch and write access to the target branch.
    """
    # 1. Verify permissions using your centralized dependency
    verify_branch_permission(db, source_branch_id, current_user, require_write=False)
    verify_branch_permission(db, target_branch_id, current_user, require_write=True)
    
    try:
        # 2. Delegate to the service layer
        diffs = merge_services.calculate_person_diff(db, source_branch_id, target_branch_id)
        return diffs
    except Exception as e:
        logger.error(f"Failed to calculate diff: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, 
            detail="Failed to generate merge preview."
        )


@router.post("/{source_branch_id}/merge/{target_branch_id}", status_code=status.HTTP_200_OK)
def execute_merge(
    source_branch_id: str,
    target_branch_id: str,
    approved_diffs: List[merge_services.DiffItem],
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Executes the approved merge inside a single database transaction.
    """
    # 1. Verify permissions
    verify_branch_permission(db, source_branch_id, current_user, require_write=False)
    verify_branch_permission(db, target_branch_id, current_user, require_write=True)
    
    # 2. Prevent merging a branch into itself
    if source_branch_id == target_branch_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Source and target branches cannot be the same."
        )

    try:
        # 3. Delegate execution to the service layer
        result = merge_services.execute_branch_merge(
            db=db, 
            source_branch_id=source_branch_id, 
            target_branch_id=target_branch_id, 
            approved_diffs=approved_diffs
        )
        return result
    except ValueError as ve:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(ve))
    except Exception as e:
        logger.error(f"Failed to execute merge: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, 
            detail="Merge execution failed."
        )