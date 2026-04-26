from pydantic import BaseModel, EmailStr, Field, ConfigDict
from typing import List, Optional, Literal
from uuid import UUID

# --- Pydantic Models for Response Structure ---
class NetworkNode(BaseModel):
    id: str
    label: str
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    birth_year: Optional[str] = None
    death_year: Optional[str] = None
    gender: Optional[str] = None
    x: Optional[float] = None
    y: Optional[float] = None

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
    points: Optional[List[dict]] = None
    fam_id: Optional[str] = None

class NetworkResponse(BaseModel):
    nodes: List[NetworkNode]
    edges: List[NetworkEdge]

class PersonCreate(BaseModel):
    first_name: str
    last_name: str
    birth_year: Optional[str] = None
    death_year: Optional[str] = None
    gender: str
    branch_id: str

class RelativeCreate(BaseModel):
    first_name: str
    last_name: str
    birth_year: Optional[str] = None
    death_year: Optional[str] = None
    gender: str
    branch_id: str
    relationship: Literal['spouse', 'child', 'parent', 'sibling', 'half_sibling']
    shared_parent_id: Optional[str] = None
    coparent_id: Optional[str] = None
    child_type: Literal['Biological', 'Adopted', 'Stepchild', 'Foster'] = 'Biological'

class PersonUpdate(BaseModel):
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    birth_year: Optional[str] = None
    gender: Optional[str] = None
    details: Optional[dict] = None

class UserCreate(BaseModel):
    """
    Schema for creating a new user. 
    Includes automatic email validation and length constraints.
    """
    username: str = Field(..., min_length=3, max_length=50)
    email: EmailStr
    password: str = Field(..., min_length=8)

# --- Workspace & Hierarchy Models ---

class BranchCreate(BaseModel):
    """
    Schema for creating a new branch.
    Requires a name, and optionally a source branch ID to duplicate data from.
    """
    name: str
    copy_from: Optional[str] = None

class BranchRead(BaseModel):
    """
    Schema representing a specific branch or workspace.
    Provides details about the branch's ID, its associated tree, name, and merge status.
    """
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    tree_id: UUID
    name: str
    is_merged: bool


class TreeCreate(BaseModel):
    """
    Schema for creating a new core tree.
    """
    name: str
    description: Optional[str] = None

class TreeRead(BaseModel):
    """
    Schema representing a core family tree.
    Provides the master tree ID, its name, and an optional description.
    """
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    description: Optional[str] = None


class WorkspaceRead(TreeRead):
    """
    Nested schema representing a complete workspace hierarchy.
    Combines the master Tree details with a list of all its associated Branches.
    """
    branches: List[BranchRead] = []
