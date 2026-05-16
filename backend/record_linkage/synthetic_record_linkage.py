import pandas as pd
import numpy as np
import networkx as nx
from faker import Faker
from datetime import timedelta
from sqlalchemy import Column, Integer, String, Date, ForeignKey
from sqlalchemy.orm import declarative_base, relationship
from typing import List, Dict, Any, Tuple

# gecko-syndata is required for deterministic Record Linkage noise
from gecko import mutator

# =====================================================================
# 1. Configuration and Deterministic Seeds
# =====================================================================
# Using fixed seeds guarantees reproducibility for benchmark evaluations.
SEED = 42
fake = Faker()
Faker.seed(SEED)
rng = np.random.default_rng(SEED)

# =====================================================================
# 2. Database Schema Definition (SQLAlchemy)
# =====================================================================
Base = declarative_base()

class Person(Base):
    """
    SQLAlchemy ORM model mapping the topological DAG into a relational 
    PostgreSQL table using self-referential foreign keys.
    """
    __tablename__ = 'person'
    
    id = Column(Integer, primary_key=True, autoincrement=True)
    first_name = Column(String, nullable=False)
    last_name = Column(String, nullable=False)
    date_of_birth = Column(Date, nullable=False)
    
    # Self-Referential Foreign Keys defining the family topology
    parent_1_id = Column(Integer, ForeignKey('person.id'), nullable=True)
    parent_2_id = Column(Integer, ForeignKey('person.id'), nullable=True)
    spouse_id = Column(Integer, ForeignKey('person.id'), nullable=True)
    
    # ORM Relationships for easier querying
    parent_1 = relationship("Person", foreign_keys=[parent_1_id], remote_side=[id])
    parent_2 = relationship("Person", foreign_keys=[parent_2_id], remote_side=[id])
    spouse = relationship("Person", foreign_keys=[spouse_id], remote_side=[id])

# =====================================================================
# 3. Graph Generation & Attribute Seeding
# =====================================================================
import networkx as nx
from collections import deque

# =====================================================================
# 3. Graph Generation: Multi-Generational Trees
# =====================================================================
def generate_multiple_user_trees(master_df: pd.DataFrame, nx_graph: nx.Graph, num_users: int = 10, min_size: int = 50, max_size: int = 200, overlap_prob: float = 0.20) -> list[pd.DataFrame]:
    """
    Samples N connected subtrees from the master graph.
    Forces overlap by making subsequent users likely to start their search
    inside a subgraph that another user has already explored.
    """
    all_nodes = list(nx_graph.nodes())
    user_trees = []
    
    # Pool der bereits von irgendwem entdeckten Knoten
    already_discovered_nodes = [] 
    
    for i in range(num_users):
        # Wenn es schon entdeckte Knoten gibt, starte mit X% Wahrscheinlichkeit dort!
        if already_discovered_nodes and rng.random() < overlap_prob:
            start_node = int(rng.choice(already_discovered_nodes))
        else:
            start_node = int(rng.choice(all_nodes))
            
        target_size = rng.integers(min_size, max_size)
        subgraph_nodes = get_connected_subgraph(nx_graph, start_node, target_size)
        
        # Füge die neu entdeckten Knoten dem globalen Pool hinzu
        already_discovered_nodes.extend(list(subgraph_nodes))
        
        user_df = master_df[master_df['id'].isin(subgraph_nodes)].copy()
        
        # 2. Clean up referential integrity
        valid_nodes = set(subgraph_nodes)
        for col in ['parent_1_id', 'parent_2_id', 'spouse_id']:
            user_df[col] = user_df[col].apply(lambda x: x if pd.notna(x) and x in valid_nodes else None)
            
        # 3. Apply individual noise
        user_df = mutator.mutate_data_frame(
            user_df,
            [
                ("first_name", (0.10, mutator.with_delete(rng=rng))),
                ("last_name", (0.10, mutator.with_delete(rng=rng))),
            ]
        )
        
        mask = rng.random(len(user_df)) < 0.05
        user_df.loc[mask, 'date_of_birth'] = np.nan
        
        user_trees.append(user_df.reset_index(drop=True))
        
    return user_trees


def generate_clean_master_graph(num_families: int = 5, max_generations: int = 4) -> tuple[pd.DataFrame, nx.Graph]:
    """
    Constructs a deep, multi-generational family tree.
    Returns both the DataFrame and the NetworkX Graph (undirected) for topological sampling.
    """
    records: List[Dict[str, Any]] = []
    current_id = 1
    
    # We use an undirected graph here because real users research upwards AND downwards
    nx_graph = nx.Graph()
    
    for _ in range(num_families):
        # Generate Ancestors (Generation 1)
        p1_id = current_id
        p1_dob = fake.date_of_birth(minimum_age=90, maximum_age=100)
        family_last_name = fake.last_name()
        
        records.append({
            'id': p1_id, 'first_name': fake.first_name(), 'last_name': family_last_name,
            'date_of_birth': p1_dob, 'parent_1_id': None, 'parent_2_id': None, 'spouse_id': p1_id + 1
        })
        nx_graph.add_node(p1_id)
        current_id += 1
        
        p2_id = current_id
        p2_dob = p1_dob + timedelta(days=int(rng.normal(0, 365 * 2))) 
        records.append({
            'id': p2_id, 'first_name': fake.first_name(), 'last_name': family_last_name, 
            'date_of_birth': p2_dob, 'parent_1_id': None, 'parent_2_id': None, 'spouse_id': p1_id
        })
        nx_graph.add_node(p2_id)
        nx_graph.add_edge(p1_id, p2_id, relation="spouse")
        current_id += 1
        
        # Queue for generating descendants: (parent1_id, parent2_id, parents_dob, current_generation)
        queue = deque([(p1_id, p2_id, p1_dob, 1)])
        
        while queue:
            parent_a, parent_b, p_dob, gen = queue.popleft()
            
            if gen >= max_generations:
                continue
                
            num_children = rng.integers(1, 4)
            for _ in range(num_children):
                child_dob = p_dob + timedelta(days=int(rng.uniform(20, 35) * 365))
                child_id = current_id
                
                records.append({
                    'id': child_id, 'first_name': fake.first_name(), 'last_name': family_last_name,
                    'date_of_birth': child_dob, 'parent_1_id': parent_a, 'parent_2_id': parent_b, 'spouse_id': None
                })
                nx_graph.add_node(child_id)
                nx_graph.add_edge(parent_a, child_id, relation="child")
                nx_graph.add_edge(parent_b, child_id, relation="child")
                current_id += 1
                
                # If not the last generation, give the child a spouse so they can have kids
                if gen < max_generations - 1:
                    spouse_id = current_id
                    spouse_dob = child_dob + timedelta(days=int(rng.normal(0, 365 * 2)))
                    spouse_last_name = fake.last_name() # Out-group marriage
                    
                    records.append({
                        'id': spouse_id, 'first_name': fake.first_name(), 'last_name': spouse_last_name,
                        'date_of_birth': spouse_dob, 'parent_1_id': None, 'parent_2_id': None, 'spouse_id': child_id
                    })
                    # Update child's spouse_id
                    records[-2]['spouse_id'] = spouse_id 
                    
                    nx_graph.add_node(spouse_id)
                    nx_graph.add_edge(child_id, spouse_id, relation="spouse")
                    current_id += 1
                    
                    queue.append((child_id, spouse_id, child_dob, gen + 1))
                    
    return pd.DataFrame(records), nx_graph

# =====================================================================
# 4. Realistic Subtree Splitting (Graph-Aware)
# =====================================================================
def get_connected_subgraph(graph: nx.Graph, start_node: int, target_size: int) -> set:
    """Samples a connected subgraph using Breadth-First Search (BFS)."""
    subgraph_nodes = set([start_node])
    queue = deque([start_node])
    
    while queue and len(subgraph_nodes) < target_size:
        current = queue.popleft()
        neighbors = list(graph.neighbors(current))
        rng.shuffle(neighbors) # Add randomness to the branching
        
        for neighbor in neighbors:
            if neighbor not in subgraph_nodes:
                subgraph_nodes.add(neighbor)
                queue.append(neighbor)
                if len(subgraph_nodes) >= target_size:
                    break
    return subgraph_nodes

def split_into_subtrees(master_df: pd.DataFrame, nx_graph: nx.Graph, branch_size: int = 300, overlap_size: int = 100) -> tuple[pd.DataFrame, pd.DataFrame]:
    """
    Creates two connected research branches that naturally overlap.
    """
    all_nodes = list(nx_graph.nodes())
    
    # 1. Pick a random starting point for User A and grow a connected tree
    start_a = int(rng.choice(all_nodes))
    nodes_a = get_connected_subgraph(nx_graph, start_a, branch_size)
    
    # 2. To ensure overlap, User B starts at a node that User A has already discovered
    overlap_candidates = list(nodes_a)
    start_b = int(rng.choice(overlap_candidates))
    
    # User B grows their own tree. Because they start in A's territory, there will be overlap.
    nodes_b = get_connected_subgraph(nx_graph, start_b, branch_size)
    
    branch_a_df = master_df[master_df['id'].isin(nodes_a)].copy()
    branch_b_df = master_df[master_df['id'].isin(nodes_b)].copy()
    
    # Clean up referential integrity (if a parent wasn't selected, set to None)
    def cleanup_fks(df: pd.DataFrame, valid_nodes: set) -> pd.DataFrame:
        for col in ['parent_1_id', 'parent_2_id', 'spouse_id']:
            df[col] = df[col].apply(lambda x: x if pd.notna(x) and x in valid_nodes else None)
        return df

    branch_a_df = cleanup_fks(branch_a_df, nodes_a)
    branch_b_df = cleanup_fks(branch_b_df, nodes_b)
    
    return branch_a_df.reset_index(drop=True), branch_b_df.reset_index(drop=True)

# =====================================================================
# 5. Error Injection (Record Linkage Mutator)
# =====================================================================
def generate_dirty_branch(clean_df: pd.DataFrame) -> pd.DataFrame:
    """
    Derives the 'Dirty' evaluation branch utilizing gecko-syndata's mutator engine.
    Injects deterministic Record Linkage noise while preserving primary key ground-truth.
    """
    dirty_df = clean_df.copy()
    
    # FIX: mutator_lst must be a LIST of tuples, not a dictionary.
    dirty_df = mutator.mutate_data_frame(
        dirty_df,
        [
            ("first_name", (0.15, mutator.with_delete(rng=rng))),
            ("last_name", (0.20, mutator.with_delete(rng=rng))),
        ]
    )
    
    # Inject Missing Data
    mask = rng.random(len(dirty_df)) < 0.05
    dirty_df.loc[mask, 'date_of_birth'] = np.nan
    
    return dirty_df
# =====================================================================
# Pipeline Execution
# =====================================================================
if __name__ == "__main__":
    # 1. Instantiate the Baseline Master DAG (e.g., 50 families = ~200 records)
    print("Generating Master Truth Graph...")
    master_df = generate_clean_master_graph(num_families=500)
    
    # 2. Split into two subtrees simulating User A and User B (40% Overlap)
    print("Splitting into User Subtrees (Branch A and Branch B)...")
    branch_a_clean, branch_b_clean = split_into_subtrees(master_df, overlap_ratio=0.40)
    
    # 3. Corrupt Branch B to simulate historical data entry errors
    print("Injecting noise into Branch B...")
    branch_b_dirty = generate_dirty_branch(branch_b_clean)
    
    # 4. Generate the Absolute Ground Truth Mapping
    # Only records that actually exist in BOTH branches form the positive Ground Truth
    overlap_ids = list(set(branch_a_clean['id']).intersection(set(branch_b_dirty['id'])))
    ground_truth_df = pd.DataFrame({
        'branch_a_id': overlap_ids,
        'branch_b_id': overlap_ids
    })
    
    # --- Results ---
    print("\n=== PIPELINE RESULTS ===")
    print(f"Total Master Records: {len(master_df)}")
    print(f"Branch A Records (Clean): {len(branch_a_clean)}")
    print(f"Branch B Records (Dirty): {len(branch_b_dirty)}")
    print(f"Ground Truth Matches (Overlap): {len(ground_truth_df)}\n")
    
    print("Sample Branch A (Source):")
    print(branch_a_clean[['id', 'first_name', 'last_name', 'parent_1_id']].head(3))
    
    print("\nSample Branch B (Target / Dirty):")
    print(branch_b_dirty[['id', 'first_name', 'last_name', 'parent_1_id']].head(3))
    
    # Optional: Save to CSV for the database importer
    branch_a_clean.to_csv("branch_a_clean.csv", index=False)
    branch_b_dirty.to_csv("branch_b_dirty.csv", index=False)
    ground_truth_df.to_csv("ground_truth.csv", index=False)