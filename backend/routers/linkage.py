from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from uuid import UUID
import logging

from database import get_db
from schema import MatchResponse, DiscoveryRequest # Wir nutzen ein sauberes Schema
from security import get_current_user
from models import User
from dependencies import verify_branch_permission
from services.record_linkage import RecordLinkageService

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/linkage",
    tags=["linkage"]
)

@router.post("/discover", response_model=MatchResponse)
def discover_relatives(
    request: DiscoveryRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    The main 'Find Relatives' engine.
    Matches the entire source branch against all other records in the database.
    """
    # Sicherstellen, dass der User Zugriff auf seinen eigenen Branch hat
    verify_branch_permission(db, str(request.source_branch_id), current_user)
    
    service = RecordLinkageService(db)
    try:
        # Startet die globale Suche
        results = service.run_global_discovery(request.source_branch_id)
        return {"matches": results}
    except Exception as e:
        logger.error(f"Discovery failed: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Failed to find relatives.")