from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
import crud
from database import get_db
from schema import NetworkResponse, NetworkNode, NetworkEdge
from models import User
from security import get_current_user
from dependencies import verify_branch_permission
from services import layout_service
import logging

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/network", tags=["network"])

@router.get("", response_model=NetworkResponse)
def get_network_graph(
    branch_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Returns the nodes and edges for the graph visualization for a specific branch."""
    try:
        # Centralized explicit validation verifying RBAC scopes
        verify_branch_permission(db, branch_id, current_user)
        
        persons = crud.get_all_persons(db, branch_id=branch_id)
        families = crud.get_all_families(db, branch_id=branch_id)
        child_links = crud.get_all_child_links(db, branch_id=branch_id)

        # Calculate graph layout and get populated nodes/edges
        network_nodes, network_edges = layout_service.calculate_layout(persons, families, child_links)

        return NetworkResponse(
            nodes=network_nodes,
            edges=network_edges
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to get network graph: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))