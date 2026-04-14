from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from models import  User
import crud

def verify_branch_permission(db: Session, branch_id: str, current_user: User):
    """
    Validates if the current user holds OWNER or EDITOR rights for the specified branch.
    Raises an HTTP 403 or 404 exception if access is denied.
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
    if tree_permission and tree_permission.role in ['OWNER', 'EDITOR']:
        return branch
        
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN, 
        detail="You do not have permission to modify records in this branch."
    )