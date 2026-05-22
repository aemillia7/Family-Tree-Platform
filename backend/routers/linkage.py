from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from uuid import UUID
import logging

from database import get_db
from schema import MatchResponse, DiscoveryRequest, TreeMatchResult
from security import get_current_user
from models import User
from dependencies import verify_branch_permission
from services.record_linkage import RecordLinkageService
import crud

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
    Groups results by the target tree owner to prevent duplicate UI entries.
    """
    verify_branch_permission(db, str(request.source_branch_id), current_user)
    
    service = RecordLinkageService(db)
    try:
        raw_results = service.run_global_discovery(request.source_branch_id)
        
        grouped = {}
        for r in raw_results:
            target_branch_id = str(r["target_branch_id"])
            target_branch = crud.get_branch(db, target_branch_id)
            
            if target_branch and target_branch.owner_id:
                # Corrected method name and enforced string casting for the UUID
                owner = crud.get_user_by_id(db, str(target_branch.owner_id))
                
                if owner and owner.email:
                    target_email = owner.email
                    if target_email not in grouped:
                        grouped[target_email] = set()
                    
                    source_name = f"{r.get('source_first_name', '')} {r.get('source_last_name', '')}".strip()
                    if source_name:
                        grouped[target_email].add(source_name)
                        
        # Explicitly instantiate Pydantic models for strict type validation
        mapped_results = [
            TreeMatchResult(
                target_owner_email=email,
                matched_source_names=list(names)
            )
            for email, names in grouped.items()
        ]
        
        return MatchResponse(matches=mapped_results)
        
    except Exception as e:
        logger.error(f"Discovery failed: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Failed to find relatives.")