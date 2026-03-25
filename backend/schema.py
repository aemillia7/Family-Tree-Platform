from pydantic import BaseModel, EmailStr, Field
from typing import List

# --- Pydantic Models for Response Structure ---
class NetworkNode(BaseModel):
    id: str
    label: str

class UserLogin(BaseModel):
    """
    Schema for user authentication.
    Requires email and password for login validation.
    """
    email: EmailStr
    password: str

class NetworkEdge(BaseModel):
    source: str
    target: str
    type: str

class NetworkResponse(BaseModel):
    nodes: List[NetworkNode]
    edges: List[NetworkEdge]

class PersonCreate(BaseModel):
    first_name: str
    last_name: str
    birth_year: int
    gender: str
    branch_id: str

class UserCreate(BaseModel):
    """
    Schema for creating a new user. 
    Includes automatic email validation and length constraints.
    """
    username: str = Field(..., min_length=3, max_length=50)
    email: EmailStr
    password: str = Field(..., min_length=8)

