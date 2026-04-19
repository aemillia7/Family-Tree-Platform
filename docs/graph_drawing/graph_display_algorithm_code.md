graph TD
    %% Phase 1: Input & Logic
    Start([Input: Nodes & Edges]) --> IdentifyFamilies[Identify Marriage Units & Single Parents]
    
    %% Phase 2: Structural Setup
    subgraph DagreSetup [Phase 1: Dagre Construction]
        direction TB
        Nodes[Add Person Nodes]
        Anchors[Create Hidden Family Anchors]
        Clusters[Group Spouses into Clusters]
        Constraints[Set Constraints: <br/>MinLen 0 for Spouses / MinLen 1 for Children]
    end

    IdentifyFamilies --> Nodes
    Nodes --> Anchors
    Anchors --> Clusters
    Clusters --> Constraints
    Constraints --> RunDagre[Execute Dagre Layout Calculation]

    %% Phase 3: Geometric Patching
    subgraph PostProcess [Phase 2: Geometry Correction]
        Flatten[Generation Flattening: <br/>Force Strict Y-Alignment per Rank]
        Bypass[Elevated Bypass: <br/>Lift Marriage Lines if Distant]
        Patch[Edge Patching: <br/>Force Vertical Drops & Orthogonal Routing]
    end

    RunDagre --> Flatten
    Flatten --> Bypass
    Bypass --> Patch
    Patch --> Render([Final Render: SVG with Edge Halos])

    %% Styling
    style Anchors fill:#f9f,stroke:#333,stroke-width:2px
    style Flatten fill:#bbf,stroke:#333,stroke-width:2px
    style Bypass fill:#fb1,stroke:#333,stroke-width:2px
    style DagreSetup fill:#f5f5f5,stroke:#999
    style PostProcess fill:#f0f7ff,stroke:#005cc5