from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from models import User
import crud
import logging

logger = logging.getLogger(__name__)

def verify_branch_permission(db: Session, branch_id: str, current_user: User, require_write: bool = False):
    """
    Validates if the current user has access to the specified branch.
    
    - Read access (require_write=False): OWNER, EDITOR, or VIEWER
    - Write access (require_write=True): OWNER or EDITOR only
    """
    branch = crud.get_branch(db, branch_id)
    if not branch:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, 
            detail="Specified branch not found"
        )
        
    if branch.owner_id == current_user.id:
        return branch
        
    tree_permission = crud.get_tree_permission(db, str(branch.tree_id), str(current_user.id))

    if not tree_permission:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, 
            detail="You do not have permission to access this branch."
        )

    if require_write and tree_permission.role not in ['OWNER', 'EDITOR']:
        logger.warning(
            f"User '{current_user.username}' (role='{tree_permission.role}') "
            f"attempted a write operation on branch '{branch_id}' without permission."
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, 
            detail="You do not have permission to modify records in this branch."
        )

    return branch