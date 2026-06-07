# routers/admin.py
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
import os

from database import get_db
from models import User
from security import get_current_user
import crud
import logging

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/admin", tags=["admin"])


def require_admin(current_user: User = Depends(get_current_user)) -> User:
    """Dependency that rejects any non-admin caller with 403."""
    if not current_user.is_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required."
        )
    return current_user


@router.get("/users", status_code=status.HTTP_200_OK)
def list_all_users(
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    """
    Returns all registered users with their tree and branch counts.
    Admin only.
    """
    return crud.get_all_users_with_stats(db)


@router.delete("/users/{user_id}", status_code=status.HTTP_200_OK)
def delete_user(
    user_id: str,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    """
    Deletes a user and cleans up their owned branches and permissions.
    Admin only. Cannot delete yourself.
    """
    if user_id == str(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot delete your own admin account."
        )

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    try:
        crud.delete_user_cascade(db, user_id)
        return {"status": "success", "message": f"User {user_id} deleted."}
    except Exception as e:
        logger.error(f"Failed to delete user {user_id}: {e}", exc_info=True)
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to delete user.")


@router.get("/logs", status_code=200)
def get_logs(current_user: User = Depends(require_admin)):
    """
    Returns the last 200 non-DEBUG lines of the backend log file.
    Admin only.
    """
    log_path = "/tmp/logs/app.log"
    if not os.path.exists(log_path):
        return {"lines": []}
    with open(log_path, "r", encoding="utf-8") as f:
        lines = f.readlines()
    # Filter out DEBUG noise first, then take the last 200 meaningful lines
    meaningful = [
        line.rstrip("\n") for line in lines
        if not line.startswith("[DEBUG")
    ]
    return {"lines": meaningful[-200:]}