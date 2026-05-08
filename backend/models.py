"""
Database models for the Family Tree Platform using SQLAlchemy and PostgreSQL.
This module defines the relational schema, enforcing strict version control,
record linkage for data science tasks, and user-based access control.
"""

import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, DateTime, Boolean, ForeignKey, Numeric, Enum
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import declarative_base, relationship, declared_attr
from sqlalchemy.schema import Index
import logging

logger = logging.getLogger(__name__)

# Initialize the declarative base
Base = declarative_base()

# --- 1. ACCESS CONTROL & WORKSPACE MANAGEMENT ---

class User(Base):
    """
    Represents an authenticated user of the platform.
    """
    __tablename__ = 'users'

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    username = Column(String(100), unique=True, nullable=False)
    email = Column(String(255), unique=True, nullable=False)

    hashed_password = Column(String(255), nullable=False)
    is_admin = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    # Relationships
    permissions = relationship("TreePermission", back_populates="user")
    owned_branches = relationship("Branch", back_populates="owner")


class Tree(Base):
    """
    Represents a master family tree (e.g., 'Radvila Family Tree').
    """
    __tablename__ = 'tree'

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String(255), nullable=False)
    description = Column(String(500))
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    # Relationships
    permissions = relationship("TreePermission", back_populates="tree")
    branches = relationship("Branch", back_populates="tree")


class TreePermission(Base):
    """
    Association table determining which User has access to which Tree,
    and what level of modification rights they hold.
    """
    __tablename__ = 'tree_permission'

    user_id = Column(UUID(as_uuid=True), ForeignKey('users.id'), primary_key=True)
    tree_id = Column(UUID(as_uuid=True), ForeignKey('tree.id'), primary_key=True)
    
    # Restrict roles mathematically at the database level
    role = Column(Enum('OWNER', 'EDITOR', 'VIEWER', name='role_types'), nullable=False)

    # Relationships
    user = relationship("User", back_populates="permissions")
    tree = relationship("Tree", back_populates="permissions")


class Branch(Base):
    """
    A sub-tree or workspace belonging to a specific Tree, owned by a specific User.
    Users make edits here before proposing a merge to the 'master' branch.
    """
    __tablename__ = 'branch'

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tree_id = Column(UUID(as_uuid=True), ForeignKey('tree.id'), nullable=False)
    owner_id = Column(UUID(as_uuid=True), ForeignKey('users.id'), nullable=False)
    
    name = Column(String(100), nullable=False) # e.g., 'master', 'johns_proposal'
    is_merged = Column(Boolean, default=False, nullable=False)

    # Relationships
    tree = relationship("Tree", back_populates="branches")
    owner = relationship("User", back_populates="owned_branches")


# --- 2. CORE GENEALOGICAL DATA ---

class VersionedMixin:
    """
    Abstract Mixin class to provide Slowly Changing Dimension Type 2 (SCD2) 
    version control and branch isolation to all inherited models.
    """
    record_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    entity_id = Column(UUID(as_uuid=True), default=uuid.uuid4, index=True, nullable=False)

    
    # Dynamically inject the Foreign Key to the Branch table for all subclasses
    @declared_attr
    def branch_id(cls):
        return Column(UUID(as_uuid=True), ForeignKey('branch.id'), nullable=False)
    
    valid_from = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    valid_to = Column(DateTime(timezone=True), default=datetime.max.replace(tzinfo=timezone.utc), nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    
    # Tracks the lineage of the record if it gets merged or updated
    superseded_by = Column(UUID(as_uuid=True), nullable=True)

    # Groups all changes belonging to a single user action
    transaction_id = Column(UUID(as_uuid=True), index=True, nullable=True)


class Person(VersionedMixin, Base):
    """
    Represents an individual in the family tree.
    The json_data JSONB column now handles birth_date, birth_place, death_date, death_place.
    """
    __tablename__ = 'person'

    gramps_id = Column(String(50), index=True)
    given_name = Column(String(255), index=True)
    surname = Column(String(255), index=True)
    image_url = Column(String(512), nullable=True)
    # Strict enum for database consistency
    gender = Column(Enum('Male', 'Female', 'Unknown', 'Other', name='gender_types'))
    
    json_data = Column(JSONB)

    # GIN index for lightning-fast JSON queries
    __table_args__ = (
        Index('idx_person_json_data', 'json_data', postgresql_using='gin'),
    )

    # Note: explicit joins filtered by is_active == True should be used for linkages.
    linkages_as_canonical = relationship(
        "PersonLinkageAssertion", 
        primaryjoin="Person.entity_id == foreign(PersonLinkageAssertion.canonical_person_id)"
    )
    linkages_as_source = relationship(
        "PersonLinkageAssertion", 
        primaryjoin="Person.entity_id == foreign(PersonLinkageAssertion.source_person_id)"
    )


class PersonLinkageAssertion(Base):
    """
    Entity Resolution table for Data Science record linkage tasks.
    """
    __tablename__ = 'person_linkage_assertion'

    assertion_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    canonical_person_id = Column(UUID(as_uuid=True), index=True, nullable=False)
    source_person_id = Column(UUID(as_uuid=True), index=True, nullable=False)
    
    confidence_score = Column(Numeric(5, 4))
    match_algorithm = Column(String(100))
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


class Family(VersionedMixin, Base):
    """
    Represents a relationship (marriage, partnership) between two individuals.
    The json_data JSONB column now handles marriage_date, marriage_place.
    """
    __tablename__ = 'family'

    gramps_id = Column(String(50), index=True)
    partner1_id = Column(UUID(as_uuid=True), index=True)
    partner2_id = Column(UUID(as_uuid=True), index=True)
    
    json_data = Column(JSONB)


class FamilyChildLink(VersionedMixin, Base):
    """
    Associative table linking children to a specific Family structure.
    """
    __tablename__ = 'family_child_link'

    family_id = Column(UUID(as_uuid=True), index=True, nullable=False)
    child_person_id = Column(UUID(as_uuid=True), index=True, nullable=False)
    relationship_type = Column(Enum('Biological', 'Adopted', 'Stepchild', 'Foster', name='relationship_types')) 




if __name__ == '__main__':
    from eralchemy2 import render_er
    render_er(Base, 'family_tree_schema.png')
    logger.info("Schema successfully generated as 'family_tree_schema.png'")
   