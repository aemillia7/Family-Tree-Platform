from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
import crud
from database import get_db
from schema import NetworkResponse, NetworkNode, NetworkEdge
from models import User
from security import get_current_user
import logging

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/network", tags=["network"])

@router.get("", response_model=NetworkResponse)
def get_network_graph(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Returns the nodes and edges for the graph visualization."""
    try:
        persons = crud.get_all_persons(db)
        families = crud.get_all_families(db)
        child_links = crud.get_all_child_links(db)

        nodes_dict = {}
        for p in persons:
            label = f"{p.given_name or ''} {p.surname or ''}".strip() or "Unknown Person"
            nodes_dict[str(p.record_id)] = NetworkNode(id=str(p.record_id), label=label)

        edges_list = []
        for f in families:
            if f.partner1_id and f.partner2_id:
                edges_list.append(NetworkEdge(
                    source=str(f.partner1_id),
                    target=str(f.partner2_id),
                    type="MARRIED_TO"
                ))

        for link in child_links:
            family = crud.get_family_by_id(db, str(link.family_id))
            if family:
                if family.partner1_id:
                    edges_list.append(NetworkEdge(
                        source=str(link.child_person_id),
                        target=str(family.partner1_id),
                        type="CHILD_OF"
                    ))
                if family.partner2_id:
                    edges_list.append(NetworkEdge(
                        source=str(link.child_person_id),
                        target=str(family.partner2_id),
                        type="CHILD_OF"
                    ))

        return NetworkResponse(
            nodes=list(nodes_dict.values()),
            edges=edges_list
        )
    except Exception as e:
        logger.error(f"Failed to get network graph: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))