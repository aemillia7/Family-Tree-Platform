import pytest
from services.layout_service import _parse_points, calculate_layout
from schema import NetworkNode, NetworkEdge

def test_parse_points_logic():
    """
    Test _parse_points logic to ensure Graphviz spline strings are correctly parsed.
    Validates:
    - Start point ('s,') and End point ('e,') are properly extracted and placed at [0] and [-1].
    - Points are correctly scaled by 1.333.
    - Y-values are correctly inverted using the provided max_y_px.
    """
    # Arrange: Raw Graphviz pos string with 'e,' and 's,' in shuffled order among control points.
    raw_pos_str = "20,40 s,10,20 e,50,100 30,60"
    max_y_px = 200.0

    # Act
    points = _parse_points(raw_pos_str, max_y_px)

    # Assert
    # Start: x=10*1.333=13.33, y=200-(20*1.333)=173.34
    # Ctrl1: x=20*1.333=26.66, y=200-(40*1.333)=146.68
    # Ctrl2: x=30*1.333=39.99, y=200-(60*1.333)=120.02
    # End: x=50*1.333=66.65, y=200-(100*1.333)=66.7
    assert len(points) == 4
    
    assert points[0]["x"] == 13.33
    assert points[0]["y"] == 173.34
    
    assert points[1]["x"] == 26.66
    assert points[1]["y"] == 146.68
    
    assert points[2]["x"] == 39.99
    assert points[2]["y"] == 120.02
    
    assert points[3]["x"] == 66.65
    assert points[3]["y"] == 66.7

def test_calculate_layout_family_anchors():
    """
    Test calculate_layout for family anchors dynamically creating nodes and edges.
    Validates:
    - Returns correct NetworkEdge types ('MARRIED_TO', 'CHILD_OF').
    - Returns NetworkNodes with valid float x and y coordinates.
    - 'fam_id' is present on all edges.
    """
    # Arrange: Mock family with 2 parents and 3 children
    persons = [
        {"id": "p1", "given_name": "John", "surname": "Doe"},
        {"id": "p2", "given_name": "Jane", "surname": "Doe"},
        {"id": "c1", "given_name": "Child1", "surname": "Doe"},
        {"id": "c2", "given_name": "Child2", "surname": "Doe"},
        {"id": "c3", "given_name": "Child3", "surname": "Doe"},
    ]
    families = [
        {"id": "fam1", "partner1_id": "p1", "partner2_id": "p2"}
    ]
    child_links = [
        {"child_id": "c1", "fam_id": "fam1"},
        {"child_id": "c2", "fam_id": "fam1"},
        {"child_id": "c3", "fam_id": "fam1"},
    ]

    # Act
    nodes, edges = calculate_layout(persons, families, child_links)

    # Assert Nodes
    assert len(nodes) == 5
    for node in nodes:
        assert isinstance(node, NetworkNode)
        assert isinstance(node.x, float)
        assert isinstance(node.y, float)

    # Assert Edges
    assert len(edges) == 5  # 2 MARRIED_TO (p1->fam1, p2->fam1), 3 CHILD_OF (fam1->c1, fam1->c2, fam1->c3)
    married_edges = [e for e in edges if e.type == "MARRIED_TO"]
    child_edges = [e for e in edges if e.type == "CHILD_OF"]
    
    assert len(married_edges) == 2
    assert len(child_edges) == 3

    for edge in edges:
        assert isinstance(edge, NetworkEdge)
        assert edge.fam_id == "fam1"
        assert edge.points is not None

def test_calculate_layout_single_parent():
    """
    Test calculate_layout edge case: A family with only one parent and one child.
    Validates that the layout engine successfully calculates a layout without crashing.
    """
    # Arrange
    persons = [
        {"id": "sp1", "given_name": "Single", "surname": "Parent"},
        {"id": "sc1", "given_name": "Single", "surname": "Child"},
    ]
    families = [
        # partner2 is missing/None
        {"id": "fam2", "partner1_id": "sp1", "partner2_id": None}
    ]
    child_links = [
        {"child_id": "sc1", "fam_id": "fam2"},
    ]

    # Act
    nodes, edges = calculate_layout(persons, families, child_links)

    # Assert
    assert len(nodes) == 2
    for node in nodes:
        assert isinstance(node.x, float)
        assert isinstance(node.y, float)
        
    assert len(edges) == 2  # 1 MARRIED_TO (sp1->fam2), 1 CHILD_OF (fam2->sc1)
    for edge in edges:
        assert edge.fam_id == "fam2"
