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
    G.graph_attr.update(nodesep="0.3", ranksep="0.5", splines="ortho")
    
    # Helper to handle both Dicts and Objects (SQLAlchemy models) safely
    def get_val(obj, key, default=None):
        return obj.get(key, default) if isinstance(obj, dict) else getattr(obj, key, default)
    
    # Add persons (Nodes)
    for p in persons:
        # Check for record_id (SQLAlchemy) or id (Dict/Pydantic)
        p_id = str(get_val(p, 'record_id', get_val(p, 'id')))
        
        # Explicitly set label="" to suppress Graphviz "size too small for label" warnings,
        # since the backend only calculates geometric layout and the frontend handles text rendering.
        G.add_node(p_id, width="1.54", height="1.14", shape="box", fixedsize="true", label="")
        
    network_edges: List[NetworkEdge] = []
    added_edges_info = []
    
    # Family Anchors and alignments
    for fam in families:
        fam_id = get_val(fam, 'record_id', get_val(fam, 'id'))
        if fam_id is None:
            continue
        fam_id = str(fam_id)
        anchor_id = f"fam_{fam_id}"
        
        G.add_node(anchor_id, shape="point", width="0")
        
        # Safely extract parents depending on your data structure
        partner1 = get_val(fam, 'partner1_id')
        partner2 = get_val(fam, 'partner2_id')
        
        parent_ids = []
        if partner1 is not None:
            parent_ids.append(str(partner1))
        if partner2 is not None:
            parent_ids.append(str(partner2))
        
        # Spouse Alignment: Force spouses onto the same horizontal level
        if len(parent_ids) == 2:
            G.add_subgraph([parent_ids[0], parent_ids[1], anchor_id], rank="same", name=f"cluster_{fam_id}")
            
        for p_id in parent_ids:
            G.add_edge(p_id, anchor_id, weight=1000, dir="none")
            # Changed type to MARRIED_TO to match Frontend expectations
            added_edges_info.append({"source": p_id, "target": anchor_id, "type": "MARRIED_TO", "fam_id": fam_id})

    # Connect children to their respective family anchors
    for link in child_links:
        child_id = get_val(link, 'child_person_id', get_val(link, 'child_id'))
        fam_id = get_val(link, 'family_id', get_val(link, 'fam_id'))
        
        if child_id is not None and fam_id is not None:
            child_id = str(child_id)
            fam_id = str(fam_id)
            anchor_id = f"fam_{fam_id}"
            
            G.add_edge(anchor_id, child_id, weight=10)
            # Changed type to CHILD_OF to match Frontend expectations
            added_edges_info.append({"source": anchor_id, "target": child_id, "type": "CHILD_OF", "fam_id": fam_id})

    # Verify that added_edges_info captured all expected links before routing
    expected_edge_count = sum(len([p for p in (get_val(f, 'partner1_id'), get_val(f, 'partner2_id')) if p is not None]) for f in families) + len(child_links)
    logger.info(f"Graph Layout generated {len(added_edges_info)} total edges (Expected: {expected_edge_count}).")

    # Execute graph layout using Dot
    G.layout(prog="dot")
    
    # Determine maximum Y value to invert the Y-axis correctly
    bb = G.graph_attr.get("bb", "0,0,0,0")  # format: "llx,lly,urx,ury"
    bb_parts = bb.split(',')
    max_y_px = float(bb_parts[3]) * 1.333 if len(bb_parts) == 4 else 0.0
    
    # Parse calculated coordinates and populate output structures
    network_nodes: List[NetworkNode] = []
    for p in persons:
        p_id = str(get_val(p, 'record_id', get_val(p, 'id')))
        node = G.get_node(p_id)
        pos_str = node.attr.get("pos", "0,0")
        
        coords = pos_str.split(',')
        x = float(coords[0]) * 1.333 if len(coords) >= 2 else 0.0
        # Invert Y-axis
        y = max_y_px - (float(coords[1]) * 1.333) if len(coords) >= 2 else 0.0
        
        json_data = get_val(p, 'json_data', {})
        
        network_nodes.append(NetworkNode(
            id=p_id,
            label=f"{get_val(p, 'given_name', '')} {get_val(p, 'surname', '')}".strip() or "Unknown Person",
            first_name=get_val(p, 'given_name'),
            last_name=get_val(p, 'surname'),
            gender=get_val(p, 'gender'),
            birth_year=json_data.get('birth_year') if isinstance(json_data, dict) else None,
            death_year=json_data.get('death_year') if isinstance(json_data, dict) else None,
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
            fam_id=e_info["fam_id"] 
        ))
        
    return network_nodes, network_edges