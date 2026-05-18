from pydantic import BaseModel, EmailStr, Field, ConfigDict, field_validator, model_validator
from typing import List, Optional, Literal
from uuid import UUID
import re

def validate_fuzzy_date_format(v: Optional[str]) -> Optional[str]:
    if not v:
        return None
    if not re.match(r"^\d{4}(-\d{2}(-\d{2})?)?$", v):
        raise ValueError('Invalid format. Use YYYY, YYYY-MM, or YYYY-MM-DD')
    return v

MAX_AGE = 120

def extract_year(value: Optional[str]) -> Optional[int]:
    if not value:
        return None

    match = re.search(r"\d{4}", value)
    return int(match.group()) if match else None

def validate_lifespan(birth_date: Optional[str], death_date: Optional[str]) -> None:
    birth_year = extract_year(birth_date)
    death_year = extract_year(death_date)

    if birth_year and death_year:
        if death_year < birth_year:
            raise ValueError("Death date cannot be before birth date.")

        if death_year - birth_year > MAX_AGE:
            raise ValueError(f"The person cannot be older than {MAX_AGE} years.")

# --- Pydantic Models for Response Structure ---
class NetworkNode(BaseModel):
    id: str
    label: str
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    birth_date: Optional[str] = None
    death_date: Optional[str] = None
    birth_year: Optional[str] = None
    death_year: Optional[str] = None
    birth_date_estimated: Optional[bool] = False
    death_date_estimated: Optional[bool] = False
    birth_place: Optional[str] = None
    death_place: Optional[str] = None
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
    is_cycle: Optional[bool] = False
    metadata: Optional[dict] = None

class NetworkResponse(BaseModel):
    nodes: List[NetworkNode]
    edges: List[NetworkEdge]

class PersonCreate(BaseModel):
    first_name: Optional[str] = Field(None, max_length=100)
    last_name: Optional[str] = Field(None, max_length=100)
    birth_date: Optional[str] = None
    death_date: Optional[str] = None
    birth_date_estimated: Optional[bool] = False
    death_date_estimated: Optional[bool] = False
    birth_place: Optional[str] = None
    death_place: Optional[str] = None
    gender: str
    branch_id: str

    @field_validator('birth_date', 'death_date')
    @classmethod
    def check_dates(cls, v):
        return validate_fuzzy_date_format(v)

    @model_validator(mode='after')
    def check_at_least_one_name(self) -> 'PersonCreate':
        validate_lifespan(self.birth_date, self.death_date)
        # Ensure at least one name component contains visible characters
        first = self.first_name.strip() if self.first_name else ""
        last = self.last_name.strip() if self.last_name else ""
        if not first and not last:
            raise ValueError('At least one valid name (first_name or last_name) must be provided.')
        return self

class RelativeCreate(BaseModel):

    existing_person_id: Optional[str] = None

    first_name: Optional[str] = Field(None, max_length=100)
    last_name: Optional[str] = Field(None, max_length=100)
    birth_date: Optional[str] = None
    death_date: Optional[str] = None
    birth_date_estimated: Optional[bool] = False
    death_date_estimated: Optional[bool] = False
    birth_place: Optional[str] = None
    death_place: Optional[str] = None
    gender: str
    branch_id: str
    relationship: Literal['spouse', 'child', 'parent', 'sibling', 'half_sibling']
    shared_parent_id: Optional[str] = None
    coparent_id: Optional[str] = None
    child_type: Literal['Biological', 'Adopted', 'Stepchild', 'Foster'] = 'Biological'
    marriage_date: Optional[str] = None
    marriage_place: Optional[str] = None

    @field_validator('birth_date', 'death_date', 'marriage_date')
    @classmethod
    def check_dates(cls, v):
        return validate_fuzzy_date_format(v)

    @model_validator(mode='after')
    def validate_age(self) -> 'RelativeCreate':
        validate_lifespan(self.birth_date, self.death_date)
        return self
        
class PersonUpdate(BaseModel):
    first_name: Optional[str] = Field(None, max_length=100)
    last_name: Optional[str] = Field(None, max_length=100)
    birth_date: Optional[str] = None
    death_date: Optional[str] = None
    birth_date_estimated: Optional[bool] = None
    death_date_estimated: Optional[bool] = None
    birth_place: Optional[str] = None
    death_place: Optional[str] = None
    gender: Optional[str] = None
    details: Optional[dict] = None

    @field_validator('birth_date', 'death_date')
    @classmethod
    def check_dates(cls, v):
        return validate_fuzzy_date_format(v)

    @model_validator(mode='after')
    def check_names_if_provided(self) -> 'PersonUpdate':
        validate_lifespan(self.birth_date, self.death_date)

        if self.first_name is not None and self.last_name is not None:
            first = self.first_name.strip() if self.first_name else ""
            last = self.last_name.strip() if self.last_name else ""
            if not first and not last:
                raise ValueError('Cannot remove both names. At least one must remain.')

        return self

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
    name: str = Field(..., max_length=100)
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
    name: str = Field(..., max_length=100)                  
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

class PermissionCreate(BaseModel):
    """
    Schema for granting tree access to another user.
    Accepts the target user's email and the desired role.
    """
    email: EmailStr
    role: Literal['EDITOR', 'VIEWER']

class FamilyUpdate(BaseModel):
    marriage_date: Optional[str] = None
    marriage_place: Optional[str] = None

    @field_validator('marriage_date')
    @classmethod
    def check_dates(cls, v):
        return validate_fuzzy_date_format(v)

class ChildLinkUpdate(BaseModel):
    relationship_type: Literal['Biological', 'Adopted', 'Stepchild', 'Foster']

class MatchRequest(BaseModel):
    """Payload sent by the frontend when a user clicks 'Find Relatives'."""
    person_entity_id: UUID
    source_branch_id: UUID
    # Optional: If the user wants to search a specific tree, otherwise we search all.
    target_branch_id: UUID = None 

class MatchResult(BaseModel):
    """The individual suggested match returned to the frontend."""
    matched_entity_id: UUID
    first_name: str
    last_name: str
    confidence_score: float
    match_reasons: List[str] # e.g., ["Name Match", "Spouse Match"]

class MatchResponse(BaseModel):
    """The full list of suggestions."""
    matches: List[MatchResult]

class FullBranchMatchRequest(BaseModel):
    """Request to match all active people in one branch against another."""
    source_branch_id: UUID
    target_branch_id: UUID

class BulkMatchResponse(BaseModel):
    """List of all discovered links between the two branches."""
    matches: List[MatchResult]

class DiscoveryRequest(BaseModel):
    source_branch_id: UUID
