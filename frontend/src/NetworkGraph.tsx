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
}

const NetworkGraph = ({ refreshTrigger }: NetworkGraphProps) => {
    const [graphData, setGraphData] = useState<GraphData>({ nodes: [], links: [] });
    // Use a ref to access the graph instance if needed
    const fgRef = useRef<ForceGraphInstance | undefined>(undefined);

    useEffect(() => {
        // Fetch data from the backend
        fetch('http://localhost:8000/api/network')
            .then(res => res.json())
            .then(data => {
                // Ensure nodes and links are new arrays/objects
                // Explicitly simple mapping
                const nodes = data.nodes.map((node: any) => ({ 
                    id: node.id, 
                    label: node.label 
                }));
                
                const links = data.edges.map((edge: any) => ({
                    source: edge.source,
                    target: edge.target,
                    type: edge.type
                }));
                
                console.log(`Loaded ${nodes.length} nodes and ${links.length} links`);
                setGraphData({ nodes, links });
            })
            .catch(err => console.error("Error fetching graph data:", err));
    }, [refreshTrigger]);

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
                    // Nodes
                    nodeLabel="label"
                    width={800}
                    height={600}
                    // Custom node paint
                    nodeCanvasObject={(node: any, ctx: any, globalScale: number) => {
                        const label = node.label || node.id;
                        const fontSize = 14/globalScale;
                        ctx.font = `${fontSize}px Sans-Serif`;
                        const textWidth = ctx.measureText(label).width;
                        const bckgDimensions = [textWidth, fontSize].map(n => n + fontSize * 0.2); 

                        // Draw white background behind text
                        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
                        if (typeof node.x === 'number' && typeof node.y === 'number') {
                            ctx.fillRect(node.x - bckgDimensions[0] / 2, node.y - bckgDimensions[1] / 2, bckgDimensions[0], bckgDimensions[1]);
                            ctx.textAlign = 'center';
                            ctx.textBaseline = 'middle';
                            ctx.fillStyle = '#000'; // Text color
                            ctx.fillText(label, node.x, node.y);
                        }
                    }}
                    // Links - SIMPLIFIED STYLING FOR MAXIMUM VISIBILITY
                    linkColor={() => '#000000'} // Explicit Black
                    linkWidth={2}
                    linkDirectionalArrowLength={5} // Longer arrows
                    linkDirectionalArrowRelPos={1}
                />
            ) : (
                <p style={{ padding: "20px" }}>Loading graph data...</p>
            )}
        </div>
    );
};

export default NetworkGraph;
