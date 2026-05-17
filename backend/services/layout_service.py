import pygraphviz
import logging
from typing import List, Dict, Any, Tuple
from schema import NetworkNode, NetworkEdge

logger = logging.getLogger(__name__)

def _parse_points(pos_str: str, max_y_px: float) -> List[Dict[str, float]]:
    """
    Parse Graphviz spline string into a list of {x, y} dictionaries.
    Convert 72 DPI points to 96 DPI pixels and invert the Y-axis for browser rendering.
    Correctly orders the start and end points to eliminate diagonal rendering artifacts.
    """
    if not pos_str:
        return []
    
    parts = pos_str.split(' ')
    
    start_pt = None
    end_pt = None
    ctrl_pts = []
    
    for p in parts:
        if not p:
            continue
        if p.startswith('s,'):
            start_pt = p[2:]
        elif p.startswith('e,'):
            end_pt = p[2:]
        else:
            ctrl_pts.append(p)
            
    ordered_pts = []
    if start_pt:
        ordered_pts.append(start_pt)
    ordered_pts.extend(ctrl_pts)
    if end_pt:
        ordered_pts.append(end_pt)
        
    points = []
    for p in ordered_pts:
        coords = p.split(',')
        if len(coords) >= 2:
            try:
                x = float(coords[0]) * 1.333
                # Invert Y-axis: Graphviz origin is bottom-left, Browser is top-left
                y = max_y_px - (float(coords[1]) * 1.333)
                points.append({'x': round(x, 2), 'y': round(y, 2)})
            except ValueError:
                continue
                
    return points

def calculate_layout(persons: List[Any], families: List[Any], child_links: List[Any]) -> Tuple[List[NetworkNode], List[NetworkEdge]]:
    """
    Calculate visually appealing graph layout using pygraphviz and the dot engine.
    Ensures robust logic for Data Science record linkage tasks.
    """
    G = pygraphviz.AGraph(directed=True, strict=False, rankdir="TB")
    
    # Global attributes for compactness
    G.graph_attr.update(nodesep="0.6", ranksep="0.8", splines="ortho")
    
    # Helper to handle both Dicts and Objects (SQLAlchemy models) safely
    def get_val(obj, key, default=None):
        return obj.get(key, default) if isinstance(obj, dict) else getattr(obj, key, default)
    
    # Add persons (Nodes)
    for p in persons:
        # Check for record_id (SQLAlchemy) or id (Dict/Pydantic)
        p_id = str(get_val(p, 'entity_id', get_val(p, 'id')))
        
        # Explicitly set label="" to suppress Graphviz "size too small for label" warnings,
        # since the backend only calculates geometric layout and the frontend handles text rendering.
        G.add_node(p_id, label="", shape="box", width="1.5", height="1.1")
    
    # Adjacency Mapping & Cycle Detection (Pedigree Collapse)
    adj: Dict[str, List[str]] = {}
    
    for fam in families:
        fam_id = str(get_val(fam, 'entity_id', get_val(fam, 'id')))
        p1_id = str(get_val(fam, 'partner1_id'))
        p2_id = str(get_val(fam, 'partner2_id', None))
        
        if p1_id and p1_id != "None":
            adj.setdefault(p1_id, []).append(fam_id)
        if p2_id and p2_id != "None":
            adj.setdefault(p2_id, []).append(fam_id)
            
    for cl in child_links:
        fam_id = str(get_val(cl, 'family_id', get_val(cl, 'fam_id')))
        child_id = str(get_val(cl, 'child_person_id', get_val(cl, 'child_id')))
        adj.setdefault(fam_id, []).append(child_id)
        
    visited_state: Dict[str, int] = {}
    back_edges = set()
    
    def dfs(node: str):
        visited_state[node] = 1 # Visiting
        for neighbor in adj.get(node, []):
            state = visited_state.get(neighbor, 0)
            if state == 1:
                # Cycle detected
                back_edges.add((node, neighbor))
            elif state == 0:
                dfs(neighbor)
        visited_state[node] = 2 # Visited
        
    for node in list(adj.keys()):
        if visited_state.get(node, 0) == 0:
            dfs(node)

    added_edges_info = []
    network_edges: List[NetworkEdge] = []

    # Add family units as invisible anchor nodes, then connect parents and children
    for fam in families:
        fam_id = str(get_val(fam, 'entity_id', get_val(fam, 'id')))
        p1_id = str(get_val(fam, 'partner1_id'))
        p2_id = str(get_val(fam, 'partner2_id', None))

        G.add_node(fam_id, shape="point", width="0.01", height="0.01", label="")

        # Connect Partner 1 to family anchor
        if p1_id and p1_id != "None":
            is_cycle = (p1_id, fam_id) in back_edges
            # Cycle-breaking logic: setting constraint='false' prevents the cycle from impacting the hierarchical rank layout
            constraint = "false" if is_cycle else "true"
            weight = "0" if is_cycle else "10" 
            G.add_edge(p1_id, fam_id, style="invis", weight=weight, constraint=constraint, is_cycle=str(is_cycle).lower())
            added_edges_info.append({
                "source": p1_id, "target": fam_id, "type": "MARRIED_TO", "fam_id": fam_id,
                "is_cycle": is_cycle,
                "metadata": get_val(fam, 'json_data', {}) 
            })
            
        # Connect Partner 2 to family anchor (if exists)
        if p2_id and p2_id != "None":
            is_cycle = (p2_id, fam_id) in back_edges
            constraint = "false" if is_cycle else "true"
            G.add_edge(p2_id, fam_id, style="invis", weight="10", constraint=constraint, is_cycle=str(is_cycle).lower())
            added_edges_info.append({
                "source": p2_id, "target": fam_id, "type": "MARRIED_TO", "fam_id": fam_id,
                "is_cycle": is_cycle,
                "metadata": get_val(fam, 'json_data', {}) 
            })
            
    # Add child links
    for cl in child_links:
        fam_id = str(get_val(cl, 'family_id', get_val(cl, 'fam_id')))
        child_id = str(get_val(cl, 'child_person_id', get_val(cl, 'child_id')))

        is_cycle = (fam_id, child_id) in back_edges
        constraint = "false" if is_cycle else "true"
        G.add_edge(fam_id, child_id, weight="5", constraint=constraint, is_cycle=str(is_cycle).lower())
        added_edges_info.append({
            "source": fam_id, "target": child_id, "type": "CHILD_OF", "fam_id": fam_id,
            "is_cycle": is_cycle,
            "metadata": {
                "relationship_type": get_val(cl, 'relationship_type', 'Biological'),
                "link_id": str(get_val(cl, 'entity_id', get_val(cl, 'id')))
            }
        })

    # Execute graph layout using Dot
    G.layout(prog="dot")
    
    # Determine maximum Y value to invert the Y-axis correctly
    bb = G.graph_attr.get("bb", "0,0,0,0")  # format: "llx,lly,urx,ury"
    bb_parts = bb.split(',')
    max_y_px = float(bb_parts[3]) * 1.333 if len(bb_parts) == 4 else 0.0
    
    # Parse calculated coordinates and populate output structures
    network_nodes: List[NetworkNode] = []
    for p in persons:
        p_id = str(get_val(p, 'entity_id', get_val(p, 'id')))
        node = G.get_node(p_id)
        pos_str = node.attr.get("pos", "0,0")
        
        coords = pos_str.split(',')
        x = float(coords[0]) * 1.333 if len(coords) >= 2 else 0.0
        # Invert Y-axis
        y = (max_y_px + 20) - (float(coords[1]) * 1.333) if len(coords) >= 2 else 0.0
        
        json_data = get_val(p, 'json_data', {})
        
        def raw_date(val):
            """Return value as string, or None."""
            return str(val) if val is not None else None

        if isinstance(json_data, dict):
            raw_birth = json_data.get('birth_date') or json_data.get('birth_year') or json_data.get('birth')
            raw_death = json_data.get('death_date') or json_data.get('death_year') or json_data.get('death')
            birth_date = raw_date(raw_birth)
            death_date = raw_date(raw_death)
        else:
            birth_date = death_date = None

        network_nodes.append(NetworkNode(
            id=p_id,
            label=f"{get_val(p, 'given_name', '')} {get_val(p, 'surname', '')}".strip() or "Unknown Person",
            first_name=get_val(p, 'given_name'),
            last_name=get_val(p, 'surname'),
            gender=get_val(p, 'gender'),
            birth_date=birth_date,
            death_date=death_date,
            birth_year=birth_date,
            death_year=death_date,
            birth_date_estimated=json_data.get('birth_date_estimated', False),
            death_date_estimated=json_data.get('death_date_estimated', False),
            x=round(x, 2),
            y=round(y, 2)
        ))
        
    for e_info in added_edges_info:
        src = e_info["source"]
        tgt = e_info["target"]
        
        edge = G.get_edge(src, tgt)
        points = _parse_points(edge.attr.get("pos", ""), max_y_px)
        
        network_edges.append(NetworkEdge(
            source=src,
            target=tgt,
            type=e_info["type"],
            points=points,
            fam_id=e_info["fam_id"],
            is_cycle=e_info.get("is_cycle", False),
            metadata=e_info.get("metadata", {})
        ))
        
    return network_nodes, network_edges