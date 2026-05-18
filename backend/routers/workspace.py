from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
from uuid import UUID
import uuid

from database import get_db
from schema import TreeRead, BranchRead, WorkspaceRead, TreeCreate, BranchCreate, PermissionCreate, FamilyUpdate, ChildLinkUpdate
import crud
from crud import create_tree, create_branch
from security import get_current_user
from models import User, Family, FamilyChildLink
from dependencies import verify_branch_permission
import logging

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api",
    tags=["workspace"]
)

@router.patch("/families/{family_id}", status_code=status.HTTP_200_OK)
def update_family_metadata(
    family_id: str,
    family_data: FamilyUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Updates the metadata (e.g. marriage date/place) of an existing family/marriage.
    """
    # 1. Fetch the existing record to check permissions and get the branch_id
    family = db.query(Family).filter(Family.entity_id == family_id, Family.is_active == True).first()
    if not family:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Active family record not found.")

    # 2. Verify user has permission to edit this branch (RBAC)
    verify_branch_permission(db, str(family.branch_id), current_user, require_write=True)

    tx_id = uuid.uuid4()

    # 3. Execute SCD2 update
    try:
        updated_family = crud.update_family(db, family_id, family_data, transaction_id=tx_id)
        logger.info(f"User '{current_user.username}' updated family metadata (id={family_id})")
        return {"status": "success", "json_data": updated_family.json_data}
    except Exception as e:
        logger.error(f"Failed to update family (id={family_id}): {e}", exc_info=True)
        db.rollback()
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to update family metadata.")


@router.patch("/links/{link_id}", status_code=status.HTTP_200_OK)
def update_child_link_type(
    link_id: str,
    link_data: ChildLinkUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Updates the relationship type (e.g. Biological to Adopted) of a child link.
    """
    # 1. Fetch the existing record to check permissions and get the branch_id
    link = db.query(FamilyChildLink).filter(FamilyChildLink.entity_id == link_id, FamilyChildLink.is_active == True).first()
    if not link:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Active child link record not found.")

    # 2. Verify user has permission to edit this branch (RBAC)
    verify_branch_permission(db, str(link.branch_id), current_user, require_write=True)

    tx_id = uuid.uuid4()

    # 3. Execute SCD2 update
    try:
        updated_link = crud.update_family_child_link(db, link_id, link_data, transaction_id=tx_id)
        logger.info(f"User '{current_user.username}' updated child link (id={link_id}) to type '{updated_link.relationship_type}'")
        return {"status": "success", "relationship_type": updated_link.relationship_type}
    except Exception as e:
        logger.error(f"Failed to update child link (id={link_id}): {e}", exc_info=True)
        db.rollback()
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to update relationship type.")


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

@router.get("/trees/{tree_id}/permissions/me", status_code=status.HTTP_200_OK)
def get_my_tree_role(
    tree_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Returns the current user's role for the specified tree.
    Returns OWNER if the user owns any branch in this tree directly.
    """
    permission = crud.get_tree_permission(db, tree_id, str(current_user.id))
    if not permission:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have access to this tree."
        )
    return {"role": permission.role}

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
        
        logger.info(f"User '{current_user.username}' created tree '{new_tree.name}'")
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
        logger.info(f"User '{current_user.username}' created branch '{new_branch.name}' in tree '{tree_id}'")
        return new_branch
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to create new branch: {str(e)}"
        )

@router.post("/trees/{tree_id}/permissions", status_code=status.HTTP_200_OK)
def grant_tree_permission(
    tree_id: str,
    permission_data: PermissionCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Grants or updates EDITOR or VIEWER roles for a specific user via email.
    Only the OWNER of the tree can perform this action.
    """
    # 1. Verify that the current user is the OWNER of the tree
    current_permission = crud.get_tree_permission(db, tree_id, str(current_user.id))
    if not current_permission or current_permission.role != 'OWNER':
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the tree owner can grant permissions."
        )

    # 2. Find the target user by their email address
    target_user = crud.get_user_by_email(db, permission_data.email)
    if not target_user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User with this email does not exist."
        )

    # Prevent the owner from accidentally changing their own role
    if str(target_user.id) == str(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot modify your own owner permissions."
        )

    # 3. Upsert the permission
    try:
        crud.upsert_tree_permission(db, tree_id, str(target_user.id), permission_data.role)
        logger.info(f"User '{current_user.username}' granted '{permission_data.role}' access to '{permission_data.email}' on tree '{tree_id}'")
        return {"status": "success", "message": f"Successfully granted {permission_data.role} access to {permission_data.email}"}
    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to update permissions: {str(e)}"
        )


@router.delete("/trees/{tree_id}/permissions/{target_email}", status_code=status.HTTP_200_OK)
def revoke_tree_permission(
    tree_id: str,
    target_email: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Revokes a user's access to the tree completely.
    Only the OWNER of the tree can perform this action.
    """
    # 1. Verify that the current user is the OWNER of the tree
    current_permission = crud.get_tree_permission(db, tree_id, str(current_user.id))
    if not current_permission or current_permission.role != 'OWNER':
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the tree owner can revoke permissions."
        )

    # 2. Find the target user by their email address
    target_user = crud.get_user_by_email(db, target_email)
    if not target_user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User with this email does not exist."
        )
        
    # Prevent the owner from revoking their own access
    if str(target_user.id) == str(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot revoke your own ownership."
        )

    # 3. Remove the permission record
    try:
        crud.remove_tree_permission(db, tree_id, str(target_user.id))
        logger.info(f"User '{current_user.username}' revoked access for '{target_email}' on tree '{tree_id}'")
        return {"status": "success", "message": f"Successfully revoked access for {target_email}"}
    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to revoke permissions: {str(e)}"
        )

# network.py (or another appropriate router)
@router.post("/{branch_id}/undo")
def undo_last_change(
    branch_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Reverts the most recent transaction on the specified branch."""
    # Verify permissions first
    verify_branch_permission(db, branch_id, current_user)
    
    try:
        crud.undo_last_transaction(db, branch_id)
        logger.info(f"User '{current_user.username}' undid last action on branch '{branch_id}'")
        return {"status": "success", "message": "Last action undone successfully."}
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        logger.error(f"Failed to undo last action: {e}", exc_info=True)
        db.rollback()
        raise HTTPException(status_code=500, detail="Internal server error during undo.")

@router.delete("/trees/{tree_id}/branches/{branch_id}", status_code=status.HTTP_200_OK)
def delete_workspace_branch(
    tree_id: str,
    branch_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Deletes a specific branch. 
    Requires the current user to be the OWNER of the parent tree (or a global admin).
    """

    branch = crud.get_branch(db, branch_id)

    if not branch:
        raise HTTPException(status_code=404, detail="Branch not found.")

    if str(branch.tree_id) != str(tree_id):
        raise HTTPException(
            status_code=400,
            detail="Branch does not belong to this tree."
        )

    if branch.name.lower() in ["main", "master"]:
        raise HTTPException(
            status_code=400,
            detail="Main branch cannot be deleted. Use clear branch instead."
        )

    # 1. Verify that the user has OWNER privileges for this tree
    permission = crud.get_tree_permission(db, tree_id, str(current_user.id))
    if not current_user.is_admin and (not permission or permission.role != 'OWNER'):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the tree owner or an admin can delete branches."
        )

    # 2. Execute cascading deletion
    try:
        crud.delete_branch_cascade(db, branch_id)
        logger.info(f"User '{current_user.username}' deleted branch '{branch_id}' from tree '{tree_id}'")
        return {"status": "success", "message": f"Branch {branch_id} successfully deleted."}
    except Exception as e:
        logger.error(f"Failed to delete branch {branch_id}: {e}", exc_info=True)
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to delete the branch due to a server error."
        )

@router.delete("/trees/{tree_id}/branches/{branch_id}/clear", status_code=status.HTTP_200_OK)
def clear_workspace_branch(
    tree_id: str,
    branch_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Clears all data from a branch without deleting the branch itself.
    """

    branch = crud.get_branch(db, branch_id)

    if not branch:
        raise HTTPException(status_code=404, detail="Branch not found.")

    if str(branch.tree_id) != str(tree_id):
        raise HTTPException(
            status_code=400,
            detail="Branch does not belong to this tree."
        )

    permission = crud.get_tree_permission(db, tree_id, str(current_user.id))
    if not current_user.is_admin and (not permission or permission.role not in ['OWNER', 'EDITOR']):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the tree owner, editor or admin can clear branches."
        )

    try:
        tx_id = uuid.uuid4()
        crud.clear_branch(db, branch_id, transaction_id=tx_id)
        logger.info(f"User '{current_user.username}' cleared branch '{branch_id}' from tree '{tree_id}'")
        return {"status": "success", "message": f"Branch {branch_id} successfully cleared."}
    except Exception as e:
        logger.error(f"Failed to clear branch {branch_id}: {e}", exc_info=True)
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to clear the branch due to a server error."
        )

@router.delete("/trees/{tree_id}", status_code=status.HTTP_200_OK)
def delete_workspace_tree(
    tree_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Completely deletes a master tree, including all nested branches and permissions.
    Requires the current user to be the OWNER of the tree (or a global admin).
    """
    # 1. Verify that the user has OWNER privileges for this tree
    permission = crud.get_tree_permission(db, tree_id, str(current_user.id))
    if not current_user.is_admin and (not permission or permission.role != 'OWNER'):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the tree owner or an admin can delete the entire tree."
        )

    # 2. Execute full cascading deletion
    try:
        crud.delete_tree_cascade(db, tree_id)
        logger.info(f"User '{current_user.username}' deleted tree '{tree_id}'")
        return {"status": "success", "message": f"Tree {tree_id} successfully deleted."}
    except Exception as e:
        logger.error(f"Failed to delete tree {tree_id}: {e}", exc_info=True)
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to delete the tree due to a server error."
        )