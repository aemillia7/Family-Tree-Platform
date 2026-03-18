"""
Security utility functions for password hashing and verification.
Utilizes the industry-standard bcrypt algorithm.
"""

import bcrypt

def get_password_hash(password: str) -> str:
    """
    Generates a salted bcrypt hash from a plain text password.
    
    Args:
        password (str): The plain text password provided by the user.
        
    Returns:
        str: The hashed password string safe for database storage.
    """
    # Convert the string to bytes, which bcrypt requires
    pwd_bytes = password.encode('utf-8')
    
    # Generate a secure random salt and hash the password
    salt = bcrypt.gensalt()
    hashed_password = bcrypt.hashpw(pwd_bytes, salt)
    
    # Decode back to a string so it can be stored in PostgreSQL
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
    
    # bcrypt automatically extracts the salt from the stored hash 
    # to accurately compare the input
    return bcrypt.checkpw(password_byte_enc, hashed_password_byte_enc)