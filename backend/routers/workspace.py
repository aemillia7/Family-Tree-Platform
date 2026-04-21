from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
from uuid import UUID

from database import get_db
from schema import TreeRead, BranchRead, WorkspaceRead, TreeCreate, BranchCreate
import crud
from crud import create_tree, create_branch
from security import get_current_user
from models import User

router = APIRouter(
    prefix="/api",
    tags=["workspace"]
)

@router.get("/trees", response_model=List[TreeRead])
def list_user_trees(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Returns a list of all trees where the authenticated user has permissions. 
    """
    trees = crud.get_user_trees(db, str(current_user.id))
    return trees

@router.get("/trees/{tree_id}/branches", response_model=List[BranchRead])
def get_tree_branches(
    tree_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Returns a list of all branches for a specific tree, 
    but only if the user has permissions for that tree.
    """
    permission = crud.get_tree_permission(db, tree_id, str(current_user.id))
    if not permission:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have access to this tree's branches"
        )
    
    branches = crud.get_branches_by_tree(db, tree_id)
    return branches

@router.get("/", response_model=List[WorkspaceRead])
def get_all_workspaces(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Returns a unified nested view encompassing all master trees 
    and their mapped workspace branches for the authenticated user.
    """
    trees = crud.get_user_trees(db, str(current_user.id))
    workspaces = []
    
    for tree in trees:
        branches = crud.get_branches_by_tree(db, str(tree.id))
        workspaces.append({
            "id": tree.id,
            "name": tree.name,
            "description": tree.description,
            "branches": branches
        })
        
    return workspaces

@router.get("/workspaces", response_model=List[WorkspaceRead])
def get_nested_workspaces(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Returns a nested view of trees mapped to their respective branches for the current user.
    """
    trees = crud.get_user_trees(db, str(current_user.id))
    workspaces = []
    
    for tree in trees:
        # User already has access to this tree based on get_user_trees,
        # but branches need to be loaded.
        branches = crud.get_branches_by_tree(db, str(tree.id))
        workspaces.append({
            "id": tree.id,
            "name": tree.name,
            "description": tree.description,
            "branches": branches
        })
        
    return workspaces

@router.post("/trees", response_model=WorkspaceRead, status_code=201)
def create_new_tree(
    tree: TreeCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Creates a new tree along with its default 'master' branch.
    The current user is assigned the 'OWNER' role for this new tree.
    """
    try:
        new_tree = create_tree(db, tree, str(current_user.id))
        
        # Explicitly fetch branches to fulfill the WorkspaceRead schema perfectly 
        branches = crud.get_branches_by_tree(db, str(new_tree.id))
        
        return {
            "id": new_tree.id,
            "name": new_tree.name,
            "description": new_tree.description,
            "branches": branches
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to create new tree: {str(e)}"
        )

@router.post("/trees/{tree_id}/branches", response_model=BranchRead, status_code=201)
def create_new_branch(
    tree_id: UUID,
    branch: BranchCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Creates a new branch for an existing tree.
    Requires the user to hold either 'OWNER' or 'EDITOR' roles for the tree.
    """
    try:
        permission = crud.get_tree_permission(db, str(tree_id), str(current_user.id))
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error checking tree permissions: {str(e)}"
        )
        
    if not permission or permission.role not in ['OWNER', 'EDITOR']:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Insufficient permissions to create a branch in this tree"
        )
        
    try:
        new_branch = create_branch(db, branch, str(tree_id), str(current_user.id))
        return new_branch
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to create new branch: {str(e)}"
        )
