import pandas as pd
import logging
from typing import List, Tuple
from uuid import UUID
import unicodedata
import jellyfish
import crud

logger = logging.getLogger(__name__)

class RecordLinkageService:
    """
    Core Entity Resolution service.
    Implements a tri-partite architecture: Blocking, Probabilistic Scoring, and Topological Boost.
    """

    def __init__(self, db=None):
        self.db = db
        self.match_threshold = 0.85
        self.review_threshold = 0.70

    def apply_blocking(self, df_a: pd.DataFrame, df_b: pd.DataFrame) -> List[Tuple[pd.Series, pd.Series]]:
        """
        Reduces the O(N x M) Cartesian product space using strict constraints.
        Strategy: Exact match on the first letter of 'last_name' AND the birth decade.
        
        Records missing a birth date or last name are excluded from this initial 
        blocking phase to ensure high precision and avoid NaN-related crashes.
        """
        logger.info("Starting Blocking phase...")
        
        # 1. Create working copies to prevent SettingWithCopyWarning
        work_a = df_a.copy()
        work_b = df_b.copy()

        # 2. Drop records missing crucial data for our blocking strategy
        work_a = work_a.dropna(subset=['last_name', 'birth_date'])
        work_b = work_b.dropna(subset=['last_name', 'birth_date'])

        # Fast return if either dataframe is empty after dropping NaNs
        if work_a.empty or work_b.empty:
            return []

        def create_blocking_key(df: pd.DataFrame) -> pd.Series:
            """
            Helper function to generate the deterministic blocking key.
            Example: Last name 'Mueller', born '1985-04-12' -> Key: 'M1980'
            """
            # Extract the first letter of the last name, capitalized
            initial = df['last_name'].astype(str).str[0].str.upper()
            
            # Extract the decade from the birth_date string (e.g., '198' from '1985').
            # Appending '0' completes the decade string.
            decade = df['birth_date'].astype(str).str[:3] + '0'
            
            return initial + decade

        # 3. Assign blocking keys using vectorized string operations
        work_a['block_key'] = create_blocking_key(work_a)
        work_b['block_key'] = create_blocking_key(work_b)

        # 4. Perform an inner join on the blocking key
        # This effectively filters out all pairs that do not share the same block key
        merged_df = pd.merge(
            work_a, 
            work_b, 
            on='block_key', 
            suffixes=('_a', '_b')
        )

        candidate_pairs = []
        
        # 5. Reconstruct the original pandas Series objects for the downstream scoring pipeline
        for _, row in merged_df.iterrows():
            rec_a = pd.Series({
                'entity_id': row['entity_id_a'],
                'branch_id': row.get('branch_id_a', None),
                'first_name': row['first_name_a'],
                'last_name': row['last_name_a'],
                'birth_date': row['birth_date_a']
            })
            
            rec_b = pd.Series({
                'entity_id': row['entity_id_b'],
                'branch_id': row.get('branch_id_b', None),
                'first_name': row['first_name_b'],
                'last_name': row['last_name_b'],
                'birth_date': row['birth_date_b']
            })
            
            candidate_pairs.append((rec_a, rec_b))
            
        logger.info(f"Blocking completed. Reduced search space to {len(candidate_pairs)} candidate pairs.")
        
        # Crucial: Return the list so len() can be called in the tests!
        return candidate_pairs

    def _normalize_international_string(self, text: str) -> str:
        """
        Normalizes international strings by transliterating special characters to plain ASCII.
        Handles umlauts, accents, and ligatures across multiple languages (French, Spanish, Nordic, etc.).
        """
        if pd.isna(text) or not text:
            return ""
            
        text = str(text).lower().strip()
        
        # 1. Expand specific linguistic ligatures/umlauts that don't decompose gracefully
        # This preserves phonetic meaning before we strip accents (e.g. ø -> oe instead of just o)
        replacements = {
            'ä': 'ae', 'ö': 'oe', 'ü': 'ue', 'ß': 'ss',
            'æ': 'ae', 'œ': 'oe', 'ø': 'oe', 'å': 'aa'
        }
        for old, new in replacements.items():
            text = text.replace(old, new)
            
        # 2. Unicode Decomposition (NFD)
        # This separates characters from their diacritics (e.g., 'é' becomes 'e' + '´')
        # We then filter out all characters that belong to the 'Mark, Nonspacing' (Mn) category.
        text = ''.join(
            char for char in unicodedata.normalize('NFD', text)
            if unicodedata.category(char) != 'Mn'
        )
        
        # 3. Final cleanup (remove any remaining non-alphanumeric characters except spaces)
        # Optional: text = re.sub(r'[^a-z0-9\s]', '', text)
        
        return text

    def calculate_text_similarity(self, record_a: pd.Series, record_b: pd.Series) -> float:
        """
        Calculates the probabilistic similarity score using Jaro-Winkler for nomenclature
        and an absolute integer distance penalty for dates.
        """
        # 1. Normalize strings internationally
        fn_a = self._normalize_international_string(record_a.get('first_name'))
        fn_b = self._normalize_international_string(record_b.get('first_name'))
        ln_a = self._normalize_international_string(record_a.get('last_name'))
        ln_b = self._normalize_international_string(record_b.get('last_name'))
        
        # ... (der Rest der Funktion bleibt exakt identisch) ...
        first_name_score = jellyfish.jaro_winkler_similarity(fn_a, fn_b) if fn_a and fn_b else 0.0
        last_name_score = jellyfish.jaro_winkler_similarity(ln_a, ln_b) if ln_a and ln_b else 0.0
        
        base_score = (first_name_score * 0.4) + (last_name_score * 0.6)
        
        date_penalty = 0.0
        dob_a = record_a.get('birth_date')
        dob_b = record_b.get('birth_date')
        
        if pd.notna(dob_a) and pd.notna(dob_b) and dob_a and dob_b:
            try:
                year_a = int(str(dob_a)[:4])
                year_b = int(str(dob_b)[:4])
                year_diff = abs(year_a - year_b)
                date_penalty = year_diff * 0.05
            except ValueError:
                pass 
                
        final_score = base_score - date_penalty
        return max(0.0, min(final_score, 1.0))

    def _get_relatives_from_db(self, entity_id: UUID, branch_id: UUID) -> List[pd.Series]:
        """
        Delegates the database traversal to the CRUD layer and transforms
        the ORM models into Pandas Series for vectorized scoring.
        """
        if not self.db:
            return []
            
        # Strict separation of concerns: The service does not write SQL.
        orm_relatives = crud.get_immediate_relatives(self.db, entity_id, branch_id)
        
        relatives_series = []
        for rel in orm_relatives:
            # Extract the birth date cleanly from the JSONB column
            dob = rel.json_data.get('birth_date') if rel.json_data else None
            
            relatives_series.append(pd.Series({
                'entity_id': rel.entity_id,
                'first_name': rel.given_name,
                'last_name': rel.surname,
                'birth_date': dob
            }))
            
        return relatives_series

    def calculate_topological_boost(self, entity_a_id: UUID, branch_a_id: UUID, entity_b_id: UUID, branch_b_id: UUID) -> float:
        """
        Evaluates the graph neighborhood (Parents, Spouses, Children) of two candidate entities.
        Compares their relatives to apply a confidence modifier (boost or penalty).
        """
        # Fetch relatives using the dedicated branch IDs
        rels_a = self._get_relatives_from_db(entity_a_id, branch_a_id)
        rels_b = self._get_relatives_from_db(entity_b_id, branch_b_id)
        
        # If either entity has no relatives documented, we cannot apply graph topology
        if not rels_a or not rels_b:
            return 0.0 
            
        total_boost = 0.0
        
        # O(N x M) comparison of relatives (extremely fast due to small graph size per person)
        for rel_a in rels_a:
            best_match_score = 0.0
            
            for rel_b in rels_b:
                score = self.calculate_text_similarity(rel_a, rel_b)
                if score > best_match_score:
                    best_match_score = score
                    
            # 1. Positive Boost: We found a relative that matches extremely well
            if best_match_score >= self.match_threshold:
                total_boost += 0.10  
                
            # 2. Negative Penalty: The closest relative is completely different
            elif best_match_score < 0.40:
                total_boost -= 0.05
                
        # Clamp the total modifier to a safe range (max +0.30, max -0.20)
        return max(-0.20, min(total_boost, 0.30))

    def run_global_discovery(self, source_branch_id: UUID) -> List[dict]:
        """
        Executes the global entity resolution pipeline.
        Matches all active records from the source branch against the rest of the database, 
        specifically scoped to avoid matching within the same tree.
        """
        # Fetch the source branch to determine its tree_id
        source_branch = crud.get_branch(self.db, str(source_branch_id))
        if not source_branch:
            return []
            
        tree_id = source_branch.tree_id

        # Fetch all active persons from the source branch
        source_persons = crud.get_all_persons(self.db, str(source_branch_id))
        # Fetch all active persons belonging to different trees
        other_persons = crud.get_all_persons_except_tree(self.db, str(tree_id))

        if not source_persons or not other_persons:
            return []

        def to_dataframe(persons) -> pd.DataFrame:
            records = []
            for p in persons:
                dob = p.json_data.get('birth_date') if p.json_data else None
                records.append({
                    'entity_id': p.entity_id,
                    'branch_id': p.branch_id,
                    'first_name': p.given_name,
                    'last_name': p.surname,
                    'birth_date': dob
                })
            return pd.DataFrame(records)

        df_source = to_dataframe(source_persons)
        df_other = to_dataframe(other_persons)

        candidate_pairs = self.apply_blocking(df_source, df_other)

        results = []
        for rec_a, rec_b in candidate_pairs:
            score = self.calculate_text_similarity(rec_a, rec_b)
            
            topological_boost = self.calculate_topological_boost(
                rec_a['entity_id'], rec_a.get('branch_id', source_branch_id),
                rec_b['entity_id'], rec_b['branch_id']
            )

            final_score = score + topological_boost

            if final_score >= self.match_threshold:
                match_reasons = []
                if score >= 0.8:
                    match_reasons.append("High textual similarity")
                if topological_boost > 0:
                    match_reasons.append("Graph topology matched")
                if not match_reasons:
                    match_reasons.append("Score above threshold")

                results.append({
                    "matched_entity_id": rec_b['entity_id'],
                    "first_name": rec_b.get('first_name', ''),
                    "last_name": rec_b.get('last_name', ''),
                    "confidence_score": min(float(final_score), 1.0),
                    "match_reasons": match_reasons,
                    "source_first_name": rec_a.get('first_name', ''),
                    "source_last_name": rec_a.get('last_name', ''),
                    "target_branch_id": rec_b['branch_id']
                })

        return results