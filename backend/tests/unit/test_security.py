"""
Unit tests for the security utility functions.
These tests run without database dependencies and verify the bcrypt logic.
"""

import pytest
from security import get_password_hash, verify_password

def test_password_hashing_creates_different_hash():
    """
    Tests that hash is not equal to the input
    and that Hash starts with specific characters of the hash algorithm.
    """
    plain_password = "SecurePassword123!"
    hashed_password = get_password_hash(plain_password)
    
    assert hashed_password != plain_password
    assert hashed_password.startswith("$2b$")

def test_verify_password_success():
    """
    Test that the verify_password function works correctly with a valid match.
    """
    plain_password = "MySecretPassword"
    hashed_password = get_password_hash(plain_password)
    
    is_valid = verify_password(plain_password, hashed_password)
    
    assert is_valid is True

def test_verify_password_failure():
    """
    Test that an incorrect password attempt evaluates to False 
    against a valid stored hash.
    """
    correct_password = "MySecretPassword"
    false_password = "MyFalsePassword"
    hashed_password = get_password_hash(correct_password)
    
    is_valid = verify_password(false_password, hashed_password)
    
    assert is_valid is False

@pytest.mark.parametrize("invalid_password", [
    "mysecretpassword",  # Case sensitivity error
    "",                  # Empty string input
    " ",                 # Whitespace only
    "MySecretPassword!"  # Appended special character
])
def test_verify_password_edge_cases(invalid_password):
    """
    Test that various invalid string inputs (edge cases) 
    strictly evaluate to False.
    """
    correct_password = "MySecretPassword"
    hashed_password = get_password_hash(correct_password)
    
    is_valid = verify_password(invalid_password, hashed_password)
    
    assert is_valid is False