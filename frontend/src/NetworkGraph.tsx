import { useEffect, useState, useRef } from 'react';
import ForceGraph2D from 'react-force-graph-2d';

// Define types that match the backend but also allow for D3 internal props (x, y, etc.)
interface GraphNode {
    id: string;
    label: string;
    x?: number;
    y?: number;
    [key: string]: any; // Allow other D3 properties
}

interface GraphLink {
    source: string | GraphNode; // D3/ForceGraph replaces string ID with object reference
    target: string | GraphNode;
    type: string;
}

interface GraphData {
    nodes: GraphNode[];
    links: GraphLink[];
}

interface ForceGraphInstance {
    d3Force(force: string, forceFn?: any): any;
    zoomToFit(durationMs?: number, padding?: number, filterOp?: (node: any) => boolean): void;
    centerAt(x?: number, y?: number, durationMs?: number): void;
    pauseAnimation(): void;
    resumeAnimation(): void;
}

interface NetworkGraphProps {
    refreshTrigger: number;
    token: string | null;
}

const NetworkGraph = ({ refreshTrigger, token }: NetworkGraphProps) => {
    const [graphData, setGraphData] = useState<GraphData>({ nodes: [], links: [] });
    const fgRef = useRef<ForceGraphInstance | undefined>(undefined);

    useEffect(() => {
        // Rule: Only attempt to fetch if the token is available
        if (!token) return;

        fetch('http://localhost:8000/api/network', {
            headers: {
                // Attach the JWT to the request headers
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        })
        .then(res => {
            if (!res.ok) throw new Error("Authentication failed or network error");
            return res.json();
        })
        .then(data => {
            // Map backend NetworkResponse nodes to D3-compatible nodes
            const nodes = data.nodes.map((node: any) => ({ 
                id: node.id, 
                label: node.label 
            }));
            
            // Map backend NetworkResponse edges to D3-compatible links
            const links = data.edges.map((edge: any) => ({
                source: edge.source,
                target: edge.target,
                type: edge.type
            }));
            
            console.log(`Loaded ${nodes.length} nodes and ${links.length} links`);
            setGraphData({ nodes, links });
        })
        .catch(err => console.error("Error fetching graph data:", err));
        
    // Dependency array ensures the graph refreshes when a new person is added
    // or when the authentication token changes
    }, [refreshTrigger, token]);

    return (
        <div style={{ border: "1px solid #ccc", marginTop: "20px", borderRadius: "8px", overflow: "hidden" }}>
            <h3 style={{ margin: "10px" }}>
                Family Network Graph
                {graphData.nodes.length > 0 && ` (${graphData.nodes.length} nodes, ${graphData.links.length} links)`}
            </h3>
            {graphData.nodes.length > 0 ? (
                <ForceGraph2D
                    ref={fgRef}
                    graphData={graphData}
                    nodeLabel="label"
                    width={800}
                    height={600}
                    nodeCanvasObject={(node: any, ctx: any, globalScale: number) => {
                        const label = node.label || node.id;
                        const fontSize = 14/globalScale;
                        ctx.font = `${fontSize}px Sans-Serif`;
                        const textWidth = ctx.measureText(label).width;
                        const bckgDimensions = [textWidth, fontSize].map(n => n + fontSize * 0.2); 

                        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
                        if (typeof node.x === 'number' && typeof node.y === 'number') {
                            ctx.fillRect(node.x - bckgDimensions[0] / 2, node.y - bckgDimensions[1] / 2, bckgDimensions[0], bckgDimensions[1]);
                            ctx.textAlign = 'center';
                            ctx.textBaseline = 'middle';
                            ctx.fillStyle = '#000'; 
                            ctx.fillText(label, node.x, node.y);
                        }
                    }}
                    linkColor={() => '#000000'}
                    linkWidth={2}
                    linkDirectionalArrowLength={5}
                    linkDirectionalArrowRelPos={1}
                />
            ) : (
                <p style={{ padding: "20px" }}>
                    {token ? "Loading graph data..." : "Please wait for authentication..."}
                </p>
            )}
        </div>
    );
};

export default NetworkGraph;