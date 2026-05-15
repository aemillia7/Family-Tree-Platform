import pytest
import pandas as pd
from uuid import uuid4
from unittest.mock import MagicMock, patch
from services.record_linkage import RecordLinkageService

# Note: Global dependency overrides are handled by the fixtures in conftest.py.

# --- 1. Blocking Logic Tests ---

def test_apply_blocking_reduces_search_space():
    """
    Validates that the blocking strategy accurately pairs matching records while
    filtering out candidates with non-matching decades or initials.
    """
    linkage_service = RecordLinkageService(db=None)
    id_johannes_a = uuid4()
    
    df_a = pd.DataFrame([
        {"entity_id": id_johannes_a, "first_name": "Johannes", "last_name": "Müller", "birth_date": "1985-04-12"},
        {"entity_id": uuid4(), "first_name": "Anna", "last_name": "Schmidt", "birth_date": "1972-08-30"}
    ])
    
    df_b = pd.DataFrame([
        {"entity_id": uuid4(), "first_name": "Johanes", "last_name": "Mueller", "birth_date": "1988-05-10"}
    ])

    candidate_pairs = linkage_service.apply_blocking(df_a, df_b)

    assert len(candidate_pairs) == 1
    pair_a, pair_b = candidate_pairs[0]
    assert pair_a['entity_id'] == id_johannes_a
    assert pair_b['last_name'] == "Mueller"

def test_apply_blocking_missing_data_edge_case():
    """
    Ensures that records missing crucial blocking data (like birth_date) 
    are safely excluded without crashing the vectorized engine.
    """
    linkage_service = RecordLinkageService(db=None)
    df_a = pd.DataFrame([{"entity_id": uuid4(), "first_name": "Max", "last_name": "Mustermann", "birth_date": None}])
    df_b = pd.DataFrame([{"entity_id": uuid4(), "first_name": "Max", "last_name": "Mustermann", "birth_date": "1980-01-01"}])
    
    candidate_pairs = linkage_service.apply_blocking(df_a, df_b)
    assert len(candidate_pairs) == 0

# --- 2. Similarity Scoring Tests ---

def test_calculate_text_similarity_exact_match():
    """Verifies that identical records receive a perfect similarity score of 1.0."""
    linkage_service = RecordLinkageService(db=None)
    rec = pd.Series({"first_name": "Johannes", "last_name": "Müller", "birth_date": "1985-04-12"})
    
    score = linkage_service.calculate_text_similarity(rec, rec)
    assert score == 1.0

def test_calculate_text_similarity_high_for_typos():
    """Tests that Jaro-Winkler correctly handles common genealogical typos."""
    linkage_service = RecordLinkageService(db=None)
    rec_a = pd.Series({"first_name": "Johannes", "last_name": "Müller", "birth_date": "1985-04-12"})
    rec_b = pd.Series({"first_name": "Johanes", "last_name": "Mueller", "birth_date": "1985-04-12"})
    
    score = linkage_service.calculate_text_similarity(rec_a, rec_b)
    assert 0.88 <= score < 1.0

def test_calculate_text_similarity_date_penalty():
    """Validates that differing birth dates apply a proportional penalty to the score."""
    linkage_service = RecordLinkageService(db=None)
    rec_a = pd.Series({"first_name": "Anna", "last_name": "Schmidt", "birth_date": "1980-01-01"})
    rec_b = pd.Series({"first_name": "Anna", "last_name": "Schmidt", "birth_date": "1983-01-01"})
    
    score = linkage_service.calculate_text_similarity(rec_a, rec_b)
    assert 0.80 <= score <= 0.90

def test_calculate_text_similarity_international_characters():
    """Checks that diacritics (French, Nordic, Spanish) are normalized correctly."""
    linkage_service = RecordLinkageService(db=None)
    rec_a = pd.Series({"first_name": "Søren", "last_name": "Kjær", "birth_date": "1980-01-01"})
    rec_b = pd.Series({"first_name": "Soren", "last_name": "Kjaer", "birth_date": "1980-01-01"})
    
    score = linkage_service.calculate_text_similarity(rec_a, rec_b)
    assert score > 0.95

# --- 3. Topological Boost Tests ---

def test_topological_boost_matching_relatives():
    """Confirms that matching relatives in the graph provide a confidence boost."""
    linkage_service = RecordLinkageService(db=None)
    mock_rel = pd.Series({"first_name": "Maria", "last_name": "Schmidt", "birth_date": "1985-01-01"})
    
    linkage_service._get_relatives_from_db = MagicMock(return_value=[mock_rel])
    boost = linkage_service.calculate_topological_boost(uuid4(), uuid4(), uuid4(), uuid4())
    assert boost >= 0.10

def test_topological_boost_conflicting_relatives():
    """Ensures that different relatives apply a penalty to the match score."""
    linkage_service = RecordLinkageService(db=None)
    rel_a = pd.Series({"first_name": "Maria", "last_name": "Schmidt", "birth_date": "1985-01-01"})
    rel_b = pd.Series({"first_name": "Sarah", "last_name": "Connor", "birth_date": "1990-01-01"})
    
    linkage_service._get_relatives_from_db = MagicMock(side_effect=lambda eid, bid: [rel_a] if "a" in str(eid) else [rel_b])
    boost = linkage_service.calculate_topological_boost("id_a", uuid4(), "id_b", uuid4())
    assert boost < 0.0

# --- 4. API Integration Test ---

def test_global_discovery_api_logic(client, auth_setup):
    """
    Integration Test: Verifies the discovery endpoint using real Auth and Branch fixtures.
    This prevents 404 errors by using a branch that actually exists in the test DB.
    """
    headers, branch = auth_setup
    mock_results = [{"matched_entity_id": str(uuid4()), "first_name": "Max", "last_name": "Mustermann", "confidence_score": 0.98, "match_reasons": ["Name Match"]}]
    
    with patch.object(RecordLinkageService, 'run_global_discovery', return_value=mock_results):
        response = client.post("/api/linkage/discover", json={"source_branch_id": str(branch.id)}, headers=headers)
        
        assert response.status_code == 200
        assert response.json()["matches"][0]["first_name"] == "Max"