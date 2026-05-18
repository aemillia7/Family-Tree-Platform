from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
import crud
from database import get_db
from schema import UserLogin, UserCreate
from security import verify_password, create_access_token, get_password_hash, get_current_user
from models import User
from pydantic import BaseModel, Field, field_validator
import logging

logger = logging.getLogger(__name__)

router = APIRouter(tags=["auth"])

@router.post("/login/", status_code=status.HTTP_200_OK)
def login_user(user_data: UserLogin, db: Session = Depends(get_db)):
    """Authenticates a user and returns a JWT."""
    user = crud.get_user_by_email(db, user_data.email)

    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Incorrect email or password",
        headers={"WWW-Authenticate": "Bearer"},
    )
    
    if not user or not verify_password(user_data.password, user.hashed_password):
        logger.warning(f"Failed login attempt for email '{user_data.email}'")
        raise credentials_exception
    
    access_token = create_access_token(data={"sub": str(user.id)})
    
    return {
        "status": "success",
        "message": "Login successful",
        "user_id": str(user.id),
        "access_token": access_token,
        "token_type": "bearer",
        "is_admin": user.is_admin,
    }

@router.post("/register/", status_code=status.HTTP_201_CREATED)
def register_user(user_data: UserCreate, db: Session = Depends(get_db)):
    """Registers a new user."""
    hashed_pw = get_password_hash(user_data.password)
    
    try:
        new_user = crud.create_user(db, user_data, hashed_pw)
        return {"status": "success", "user_id": str(new_user.id)}
    except Exception as e:
        logger.error(f"Failed to register user (email={user_data.email}): {type(e).__name__}")
        db.rollback()
        raise HTTPException(
            status_code=400, 
            detail="Registration failed. Username or email might already be taken."
        )

class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str = Field(..., min_length=8)

    @field_validator('new_password')
    @classmethod
    def check_complexity(cls, v):
        if not any(c.isdigit() for c in v):
            raise ValueError('Password must contain at least one number.')
        if not any(c in '!@#$%^&*()_+-=[]{}|;:,.<>?/~`' for c in v):
            raise ValueError('Password must contain at least one symbol.')
        return v

@router.post("/auth/change-password", status_code=status.HTTP_200_OK)
def change_password(
    data: ChangePasswordRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Allows an authenticated user to change their own password."""
    if not verify_password(data.current_password, current_user.hashed_password):
        logger.warning(f"User '{current_user.username}' provided incorrect current password during password change.")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect."
        )

    if data.current_password == data.new_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password must be different from your current password."
        )

    current_user.hashed_password = get_password_hash(data.new_password)
    db.commit()
    logger.info(f"User '{current_user.username}' successfully changed their password.")
    return {"status": "success", "message": "Password changed successfully."}