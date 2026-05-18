"""
Security utility functions for password hashing, JWT creation, and dependency injection.
Utilizes the industry-standard bcrypt algorithm.
"""

import os
import bcrypt
import jwt
from datetime import datetime, timedelta, timezone
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

# Import database dependency and User model for token validation
from database import get_db
from models import User

SECRET_KEY = os.getenv("JWT_SECRET_KEY", "your-super-secret-development-key")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60

# This tells FastAPI to look for an 'Authorization' header containing 'Bearer <token>'
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="login")

def create_access_token(data: dict) -> str:
    """
    Generates a secure JSON Web Token (JWT) with an expiration timestamp.
    
    Args:
        data (dict): The payload to encode in the token (e.g., {"sub": user_id}).
        
    Returns:
        str: The fully encoded JWT string.
    """
    to_encode = data.copy()
    
    # Calculate the expiration time using timezone-aware UTC datetimes
    expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    
    # Generate the signed token
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    
    return encoded_jwt

def get_password_hash(password: str) -> str:
    """
    Generates a salted bcrypt hash from a plain text password.
    
    Args:
        password (str): The plain text password provided by the user.
        
    Returns:
        str: The hashed password string safe for database storage.
    """
    pwd_bytes = password.encode('utf-8')
    salt = bcrypt.gensalt()
    hashed_password = bcrypt.hashpw(pwd_bytes, salt)
    
    return hashed_password.decode('utf-8')

def verify_password(plain_password: str, hashed_password: str) -> bool:
    """
    Verifies a plain text password against the stored bcrypt hash.
    
    Args:
        plain_password (str): The password attempt provided during login.
        hashed_password (str): The correct hash retrieved from the database.
        
    Returns:
        bool: True if the password matches, False otherwise.
    """
    password_byte_enc = plain_password.encode('utf-8')
    hashed_password_byte_enc = hashed_password.encode('utf-8')
    
    return bcrypt.checkpw(password_byte_enc, hashed_password_byte_enc)

def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)):
    """
    Validates the provided JWT token and retrieves the authenticated user from the database.
    If the token is missing, expired, or invalid, it automatically rejects the request.
    """
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    
    try:
        # Decode the token using the same secret key and algorithm
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        
        # Extract the user_id ("sub") we encoded during login
        user_id: str = payload.get("sub")
        if user_id is None:
            raise credentials_exception
            
    except jwt.ExpiredSignatureError:
        # Return a distinct message so the frontend can handle token expiration
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except jwt.PyJWTError:
        # Catch all other token errors
        raise credentials_exception
        
    # Look up the user in the database
    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        raise credentials_exception
        
    return user