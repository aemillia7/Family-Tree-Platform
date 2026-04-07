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
    
    # Dynamically inject the Foreign Key to the Branch table for all subclasses
    @declared_attr
    def branch_id(cls):
        return Column(UUID(as_uuid=True), ForeignKey('branch.id'), nullable=False)
    
    valid_from = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    valid_to = Column(DateTime(timezone=True), default=datetime.max.replace(tzinfo=timezone.utc), nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    
    # Tracks the lineage of the record if it gets merged or updated
    superseded_by = Column(UUID(as_uuid=True), nullable=True)


class Person(VersionedMixin, Base):
    """
    Represents an individual in the family tree.
    """
    __tablename__ = 'person'

    gramps_id = Column(String(50), index=True)
    given_name = Column(String(255), index=True)
    surname = Column(String(255), index=True)
    
    # Strict enum for database consistency
    gender = Column(Enum('Male', 'Female', 'Unknown', 'Other', name='gender_types'))
    
    json_data = Column(JSONB)

    # GIN index for lightning-fast JSON queries
    __table_args__ = (
        Index('idx_person_json_data', 'json_data', postgresql_using='gin'),
    )

    linkages_as_canonical = relationship("PersonLinkageAssertion", foreign_keys="[PersonLinkageAssertion.canonical_person_id]")
    linkages_as_source = relationship("PersonLinkageAssertion", foreign_keys="[PersonLinkageAssertion.source_person_id]")


class PersonLinkageAssertion(Base):
    """
    Entity Resolution table for Data Science record linkage tasks.
    """
    __tablename__ = 'person_linkage_assertion'

    assertion_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    canonical_person_id = Column(UUID(as_uuid=True), ForeignKey('person.record_id'), nullable=False)
    source_person_id = Column(UUID(as_uuid=True), ForeignKey('person.record_id'), nullable=False)
    
    confidence_score = Column(Numeric(5, 4))
    match_algorithm = Column(String(100))
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


class Family(VersionedMixin, Base):
    """
    Represents a relationship (marriage, partnership) between two individuals.
    """
    __tablename__ = 'family'

    gramps_id = Column(String(50), index=True)
    partner1_id = Column(UUID(as_uuid=True), ForeignKey('person.record_id'))
    partner2_id = Column(UUID(as_uuid=True), ForeignKey('person.record_id'))
    
    json_data = Column(JSONB)


class FamilyChildLink(VersionedMixin, Base):
    """
    Associative table linking children to a specific Family structure.
    """
    __tablename__ = 'family_child_link'

    family_id = Column(UUID(as_uuid=True), ForeignKey('family.record_id'), nullable=False)
    child_person_id = Column(UUID(as_uuid=True), ForeignKey('person.record_id'), nullable=False)
    relationship_type = Column(Enum('Biological', 'Adopted', 'Stepchild', 'Foster', name='relationship_types')) 


class Place(VersionedMixin, Base):
    """
    Represents a geographical location associated with historical events.
    """
    __tablename__ = 'place'

    gramps_id = Column(String(50), index=True)
    title = Column(String(255), index=True)
    latitude = Column(Numeric(9, 6))
    longitude = Column(Numeric(9, 6))
    json_data = Column(JSONB)


class Event(VersionedMixin, Base):
    """
    Represents a historical occurrence tying a Person or Family to a Date and Place.
    """
    __tablename__ = 'event'

    event_type = Column(String(100), nullable=False) # e.g., 'Birth', 'Death', 'Marriage'
    
    # Polymorphic logic: An event belongs to a Person OR a Family
    person_id = Column(UUID(as_uuid=True), ForeignKey('person.record_id'), nullable=True)
    family_id = Column(UUID(as_uuid=True), ForeignKey('family.record_id'), nullable=True)
    
    place_id = Column(UUID(as_uuid=True), ForeignKey('place.record_id'), nullable=True)
    
    date_parsed = Column(DateTime(timezone=True), nullable=True)
    date_raw = Column(String(100)) # e.g., "Circa 1540"
    
    json_data = Column(JSONB)


if __name__ == '__main__':
    try:
        from eralchemy2 import render_er
        render_er(Base, 'family_tree_schema.png')
        logger.info("Schema successfully generated as 'family_tree_schema.png'")
    except ImportError:
        logger.warning("Error: eralchemy2 is not installed. Run 'pip install eralchemy2' to use this feature.")
    except Exception as e:
        logger.error(f"An error occurred while generating schema: {e}", exc_info=True)