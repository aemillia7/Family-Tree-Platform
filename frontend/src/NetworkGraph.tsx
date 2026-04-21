// NetworkGraph.tsx
import React, { useEffect, useRef, useCallback, useState, useMemo } from 'react';
import * as dagre from 'dagre';
import type { NetworkNode, NetworkEdge } from './api';
import graphBg from './assets/graph_bg.png';

const NODE_W = 148;
const NODE_H = 110;
const RANK_SEP = 80;  // Vertical distance between generations
const NODE_SEP = 30;  // Horizontal distance between siblings

// --- Types ---
interface FamilyUnit {
    id: string;
    parent1: string;
    parent2: string | null;
    children: string[];
}

interface Position {
    x: number;
    y: number;
}

interface RoutedEdge {
    id: string;
    famId: string;
    targetId: string;
    points: Position[];
    type: 'MARRIAGE' | 'DESCENT';
}

interface GraphLayout {
    positions: Map<string, Position>;
    families: Map<string, FamilyUnit>;
    edges: RoutedEdge[];
    width: number;
    height: number;
}

// --- Helper Functions ---
function wrapText(text: string, maxChars: number): string[] {
    const words = text.trim().split(/\s+/);
    const lines: string[] = [];
    let cur = '';
    for (const w of words) {
        const test = cur ? `${cur} ${w}` : w;
        if (test.length <= maxChars) { cur = test; }
        else { if (cur) lines.push(cur); cur = w; }
    }
    if (cur) lines.push(cur);
    return lines;
}

const C = {
    dot: 'rgba(120,80,30,0.18)',
    navBg: '#122012',
    navMuted: '#80a070',
    navActive: '#f5ead0',
    brown: '#7a4a1e',
    brownLight: '#a0622a',
    card: '#fffef8',
    cardBorder: '#d8c88a',
    cardSelBorder: '#7a4a1e',
    male: '#3a5c8a',
    female: '#8a3a5c',
    neutral: '#6b5520',
    linkColor: '#1a1208',
    text: '#1e1408',
    textSub: '#7a6030',
};

function genderColor(g?: string) {
    if (g === 'Male') return C.male;
    if (g === 'Female') return C.female;
    return C.neutral;
}

// --- Core Layout Algorithm ---
/**
 * Builds the Dagre graph using the "Family Anchor Pattern" with 
 * Generation Flattening and Elevated Bypass Routing for distant spouses.
 */
function computeLayout(nodes: NetworkNode[], edges: NetworkEdge[]): GraphLayout {
    const g = new dagre.graphlib.Graph({ compound: true });
    g.setGraph({
        rankdir: 'TB',
        nodesep: NODE_SEP,
        ranksep: RANK_SEP,
        edgesep: 20,
        align: 'UL',
        marginx: 50,
        marginy: 50
    });
    g.setDefaultEdgeLabel(() => ({}));

    const families = new Map<string, FamilyUnit>();
    const childToParents = new Map<string, string[]>();

    // 1. Map all basic nodes
    nodes.forEach(n => {
        g.setNode(n.id, { width: NODE_W, height: NODE_H });
    });

    // 2. Identify Marriages (Family Units)
    edges.forEach(e => {
        if (e.type === 'MARRIED_TO') {
            const [p1, p2] = [e.source, e.target].sort();
            const famId = `fam_${p1}_${p2}`;
            if (!families.has(famId)) {
                families.set(famId, { id: famId, parent1: p1, parent2: p2, children: [] });
            }
        } else if (e.type === 'CHILD_OF') {
            const childrenArr = childToParents.get(e.source) || [];
            childrenArr.push(e.target);
            childToParents.set(e.source, childrenArr);
        }
    });

    childToParents.forEach((parents, childId) => {
    if (parents.length >= 2) {
        const [p1, p2] = parents.slice(0, 2).sort();
            const famId = `fam_${p1}_${p2}`;
            
            if (!families.has(famId)) {
                families.set(famId, { id: famId, parent1: p1, parent2: p2, children: [] });
            }
            families.get(famId)!.children.push(childId);
    } else if (parents.length === 1) {
        const p1 = parents[0];
        // We create a stable famId for single parents too
        const famId = `fam_single_${p1}`; 
        if (!families.has(famId)) {
            families.set(famId, { id: famId, parent1: p1, parent2: null, children: [] });
        }
        families.get(famId)!.children.push(childId);
    }
});

    // 4. Inject Anchors and Routing Edges into Dagre
    families.forEach(fam => {
        g.setNode(fam.id, { width: 1, height: 1 });

        if (fam.parent2) {
            const clusterId = `cluster_${fam.id}`;
            g.setNode(clusterId, {});
            g.setParent(fam.parent1, clusterId);
            g.setParent(fam.parent2, clusterId);
            g.setParent(fam.id, clusterId);

            g.setEdge(fam.parent1, fam.id, { weight: 100, minlen: 0 });
            g.setEdge(fam.parent2, fam.id, { weight: 100, minlen: 0 });
        } else {
            g.setEdge(fam.parent1, fam.id, { weight: 10, minlen: 0 });
        }

        fam.children.forEach(child => {
            g.setEdge(fam.id, child, { weight: 1, minlen: 1 });
        });
    });

    // 5. Execute Layout
    // Temporarily replace Math.random with a seeded generator for deterministic dagre layout
    const originalRandom = Math.random;
    let seed = 42;
    Math.random = () => {
        const x = Math.sin(seed++) * 10000;
        return x - Math.floor(x);
    };
    try {
        dagre.layout(g);
    } finally {
        Math.random = originalRandom;
    }

    // 6. Extract Positions
    const positions = new Map<string, Position>();
    
    g.nodes().forEach(nId => {
        const node = g.node(nId);
        if (node && !nId.startsWith('cluster_')) {
            if (nId.startsWith('fam_')) {
                positions.set(nId, { x: node.x, y: node.y });
            } else {
                positions.set(nId, { x: node.x - NODE_W / 2, y: node.y - NODE_H / 2 });
            }
        }
    });

    // 7. Generation Flattening (Fixes sub-rank deviations)
    const nodesArr = Array.from(positions.entries()).filter(([id]) => !id.startsWith('fam_'));
    if (nodesArr.length > 0) {
        nodesArr.sort((a, b) => a[1].y - b[1].y);
        
        let currentMaxY = nodesArr[0][1].y;
        let currentGroup = [nodesArr[0][0]];

        for (let i = 1; i < nodesArr.length; i++) {
            const [id, pos] = nodesArr[i];
            if (Math.abs(pos.y - currentMaxY) < 100) {
                currentGroup.push(id);
                currentMaxY = Math.max(currentMaxY, pos.y);
            } else {
                currentGroup.forEach(gId => positions.get(gId)!.y = currentMaxY);
                currentMaxY = pos.y;
                currentGroup = [id];
            }
        }
        currentGroup.forEach(gId => positions.get(gId)!.y = currentMaxY);
    }

    // 8. Re-Center Family Anchors & Apply "Elevated Bypass"
    families.forEach(fam => {
        const anchor = positions.get(fam.id);
        if (!anchor) return;

        if (fam.parent2) {
            const p1 = positions.get(fam.parent1);
            const p2 = positions.get(fam.parent2);
            if (p1 && p2) {
                // Determine if this is a "long-distance" marriage (spanning other nodes)
                const distanceX = Math.abs(p1.x - p2.x);
                const isLongDistance = distanceX > (NODE_W + NODE_SEP + 10);
                
                // If long distance, elevate the line by 24px so it runs distinctly behind the upper part of cards
                const elevationOffset = isLongDistance ? 24 : 0;
                
                anchor.y = p1.y + NODE_H / 2 - elevationOffset;
                anchor.x = (p1.x + p2.x + NODE_W) / 2;
            }
        } else {
            const p1 = positions.get(fam.parent1);
            if (p1) {
                anchor.y = p1.y + NODE_H;
                anchor.x = p1.x + NODE_W / 2;
            }
        }
    });

    // 9. Extract and Patch Edges
    const routedEdges: RoutedEdge[] = [];
    g.edges().forEach(e => {
        const edge = g.edge(e);
        if (edge && edge.points) {
            const isMarriage = !e.v.startsWith('fam_') && e.w.startsWith('fam_');
            const famId = e.v.startsWith('fam_') ? e.v : e.w;
            const pts = [...edge.points];

            if (!isMarriage) {
                const childId = e.w;
                const anchorPos = positions.get(famId);
                const childPos = positions.get(childId);
                
                if (anchorPos && childPos) {
                    // Force the first waypoint to perfectly match our mathematical anchor
                    pts[0] = { x: anchorPos.x, y: anchorPos.y };
                    pts[pts.length - 1] = { x: childPos.x + NODE_W / 2, y: childPos.y };
                }
            }

            routedEdges.push({
                id: `${e.v}-${e.w}`,
                famId: famId,
                targetId: e.w,
                points: pts,
                type: isMarriage ? 'MARRIAGE' : 'DESCENT'
            });
        }
    });

    const graphExtents = g.graph();

    return { 
        positions, 
        families,
        edges: routedEdges,
        width: graphExtents.width || 800,
        height: graphExtents.height || 600
    };
}

// --- Component ---
interface NetworkGraphProps {
    nodes: NetworkNode[];
    edges: NetworkEdge[];
    selectedId: string | null;
    isLoading?: boolean;
    onNodeSelect: (id: string | null) => void;
    onPlusClick: (id: string) => void;
    onAddFirstPerson?: () => void;
}

export default function NetworkGraph({
    nodes, edges, selectedId, isLoading, onNodeSelect, onPlusClick, onAddFirstPerson
}: NetworkGraphProps) {
    const [hoveredFamId, setHoveredFamId] = useState<string | null>(null);
    const [pan, setPan] = useState({ x: 0, y: 0 });
    const [scale, setScale] = useState(0.8);
    const [dragging, setDragging] = useState(false);
    const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
    const containerRef = useRef<HTMLDivElement>(null);

    const layout = useMemo(() => computeLayout(nodes, edges), [nodes, edges]);

    useEffect(() => {
        if (!layout.positions.size || !containerRef.current) return;
        const rect = containerRef.current.getBoundingClientRect();
        const treeCenterX = layout.width / 2;
        setPan({ x: rect.width / 2 - treeCenterX * scale, y: 60 });
    }, [layout, scale]);

    const onWheel = useCallback((e: WheelEvent) => {
        e.preventDefault();
        if (!containerRef.current) return;
        const rect = containerRef.current.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;
        const factor = e.deltaY > 0 ? 0.95 : 1.05;
        
        setScale(prev => {
            const next = Math.min(2.5, Math.max(0.1, prev * factor));
            setPan(p => ({
                x: mouseX - (mouseX - p.x) * (next / prev),
                y: mouseY - (mouseY - p.y) * (next / prev),
            }));
            return next;
        });
    }, []);

    useEffect(() => {
        const el = containerRef.current;
        if (!el) return;
        el.addEventListener('wheel', onWheel, { passive: false });
        return () => el.removeEventListener('wheel', onWheel);
    }, [onWheel]);

    const onMouseDown = (e: React.MouseEvent) => {
        if ((e.target as HTMLElement).closest('.nc')) return; 
        setDragging(true);
        setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
    };
    const onMouseMove = (e: React.MouseEvent) => {
        if (!dragging) return;
        setPan({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
    };
    const onMouseUp = () => setDragging(false);

    // --- Render SVG Edges ---
    const renderEdges = () => {
        const bgEdges: React.ReactNode[] = [];
        const fgEdges: React.ReactNode[] = []; 

        layout.edges.forEach(edge => {
            if (edge.points.length === 0) return;

            const isHovered = hoveredFamId === edge.famId;
            const isFaded = hoveredFamId && !isHovered;

            let pathData = '';

            if (edge.type === 'MARRIAGE') {
                const fam = layout.families.get(edge.famId);
                if (!fam || !fam.parent2) return;
                const p1 = layout.positions.get(fam.parent1);
                const p2 = layout.positions.get(fam.parent2);
                const anchor = layout.positions.get(fam.id);
                if (!p1 || !p2 || !anchor) return;

                // Draw a straight line using the anchor's Y (which is already elevated if long-distance)
                const startX = Math.min(p1.x, p2.x) + NODE_W;
                const endX = Math.max(p1.x, p2.x);
                pathData = `M ${startX} ${anchor.y} L ${endX} ${anchor.y}`;
                
            } else {
                // DESCENT LINE
                pathData = edge.points.map((p, i, arr) => {
                    if (i === 0) return `M ${p.x} ${p.y}`;
                    
                    // BUGFIX: Force strict vertical drop for the very first step.
                    // This ignores any horizontal drifting Dagre might have introduced at the start.
                    const prev = arr[i - 1];
                    const startX = i === 1 ? arr[0].x : prev.x; 
                    
                    return `L ${startX} ${p.y} L ${p.x} ${p.y}`;
                }).join(' ');
            }

            const strokeColor = isHovered ? C.brownLight : C.linkColor;
            const strokeWidth = edge.type === 'MARRIAGE' ? (isHovered ? 8.5 : 7.5) : (isHovered ? 7.5 : 6.5);
            const opacity = isFaded ? 0.15 : 0.85;

            const pathElement = (
                <g key={edge.id}
                    onMouseEnter={() => setHoveredFamId(edge.famId)}
                    onMouseLeave={() => setHoveredFamId(null)}
                    style={{ cursor: edge.type === 'MARRIAGE' ? 'pointer' : 'default', transition: 'opacity 0.3s' }}
                    opacity={opacity}
                >
                    {/* Edge Halo to cleanly cut out intersecting lines */}
                    {!isFaded && (
                        <path d={pathData} stroke="#f5e9cc" strokeWidth={strokeWidth + 4} fill="none" strokeLinejoin="round" strokeLinecap="round" />
                    )}
                    <path d={pathData} stroke={strokeColor} strokeWidth={strokeWidth} fill="none" strokeLinejoin="round" strokeLinecap="round" />
                </g>
            );

            if (isHovered) {
                fgEdges.push(pathElement);
            } else {
                bgEdges.push(pathElement);
            }
        });

        return [...bgEdges, ...fgEdges];
    };

    // --- Render SVG Nodes ---
    const renderNodes = () => {
        return nodes.map(node => {
            const pos = layout.positions.get(node.id);
            if (!pos) return null;

            // Focus + Context dimming
            let isNodeInHoveredFam = false;
            if (hoveredFamId) {
                const fam = layout.families.get(hoveredFamId);
                if (fam) {
                    // Node is highlighted if it's Parent 1, Parent 2, or any of the children
                    isNodeInHoveredFam = 
                        fam.parent1 === node.id || 
                        fam.parent2 === node.id || 
                        fam.children.includes(node.id);
                }
            }
            const nodeOpacity = (hoveredFamId && !isNodeInHoveredFam) ? 0.3 : 1;

            const isSel = selectedId === node.id;
            const col = genderColor(node.gender);
            const nameLines = wrapText(node.label, 13);
            const years = node.birth_year != null ? `${node.birth_year} — ${node.death_year ?? '?'}` : null;
            
            const lineH = 13;
            const nameStartY = 56;
            const yearsY = nameStartY + nameLines.length * lineH + 6;
            const cardH = Math.max(NODE_H, yearsY + (years ? 14 : 4));

            return (
                <g key={node.id} className="nc" 
                    style={{ cursor: 'pointer', transition: 'opacity 0.3s' }}
                    transform={`translate(${pos.x},${pos.y})`}
                    opacity={nodeOpacity}
                >
                    <rect x={2} y={3} width={NODE_W} height={cardH} rx={10} fill="rgba(0,0,0,0.10)" />
                    <rect x={0} y={0} width={NODE_W} height={cardH} rx={10}
                        fill={C.card}
                        stroke={isSel ? C.cardSelBorder : C.cardBorder}
                        strokeWidth={isSel ? 2.5 : 1.5}
                        onClick={() => onNodeSelect(isSel ? null : node.id)}
                    />
                   
                    <rect x={1} y={0} width={NODE_W - 2} height={8} rx={5} fill={C.brown} style={{ pointerEvents: 'none' }} />
                    <rect x={1} y={5} width={NODE_W - 2} height={5} fill={C.brown} style={{ pointerEvents: 'none' }} />

                    <circle cx={NODE_W / 2} cy={28} r={16} fill={`${col}18`} onClick={() => onNodeSelect(isSel ? null : node.id)} />
                    <circle cx={NODE_W / 2} cy={28} r={10} fill={`${col}30`} onClick={() => onNodeSelect(isSel ? null : node.id)} />
                    <text x={NODE_W / 2} y={33} textAnchor="middle" fontSize={11} fontWeight="700" fill={col} fontFamily="Georgia,serif" style={{ pointerEvents: 'none' }}>
                        {node.label.charAt(0)}
                    </text>

                    {nameLines.map((line, li) => (
                        <text key={li} x={NODE_W / 2} y={nameStartY + li * lineH}
                            textAnchor="middle" fontSize={10} fontWeight="600" fill={C.text} fontFamily="Georgia,serif"
                            style={{ pointerEvents: 'none' }}
                        >{line}</text>
                    ))}

                    {years && (
                        <text x={NODE_W / 2} y={yearsY} textAnchor="middle" fontSize={8.5} fill={C.textSub} fontFamily="'Courier New',monospace" style={{ pointerEvents: 'none' }}>
                            {years}
                        </text>
                    )}

                    {isSel && (
                        <rect x={-2} y={-2} width={NODE_W + 4} height={cardH + 4} rx={12}
                            fill="none" stroke={C.brown} strokeWidth={2} opacity={0.5} style={{ pointerEvents: 'none' }}
                        />
                    )}

                    <g className="nc" style={{ cursor: 'pointer' }} onClick={e => { e.stopPropagation(); onPlusClick(node.id); }}>
                        <circle cx={NODE_W / 2} cy={cardH} r={11} fill={C.brownLight} stroke={C.card} strokeWidth={2.5} />
                        <text x={NODE_W / 2} y={cardH + 5} textAnchor="middle" fontSize={15} fontWeight="700" fill="#fff" fontFamily="system-ui,sans-serif" style={{ pointerEvents: 'none' }}>
                            +
                        </text>
                    </g>
                </g>
            );
        });
    };
    return (
        <div ref={containerRef}
            style={{
                flex: 1, position: 'relative', overflow: 'hidden',
                cursor: dragging ? 'grabbing' : 'grab',
                background: `url('${graphBg}') center/cover no-repeat, #f5e9cc`,
            }}
            onMouseDown={onMouseDown}
            onMouseMove={onMouseMove}
            onMouseUp={onMouseUp}
            // Safety net: resets dragging and hover when the mouse leaves the entire component
            onMouseLeave={() => {
                onMouseUp();
                setHoveredFamId(null);
            }}
            // Resets selection and hover when clicking purely on the background
            onClick={(e) => {
                if (e.target === e.currentTarget) {
                    setHoveredFamId(null);
                    onNodeSelect(null);
                }
            }}
        >
            {/* Decorative background pattern (non-interactive) */}
            <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
                <defs>
                    <pattern id="dots" width="24" height="24" patternUnits="userSpaceOnUse">
                        <circle cx="1" cy="1" r="0.8" fill={C.dot} />
                    </pattern>
                </defs>
                <rect width="100%" height="100%" fill="url(#dots)" />
            </svg>

            {isLoading ? (
                <div style={{
                    position: 'absolute', inset: 0, display: 'flex', 
                    flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: C.brown 
                }}>
                    <div style={{ fontSize: 50 }}>🌿</div>
                    <div style={{ fontSize: 16, fontFamily: 'Georgia, serif' }}>Loading family tree…</div>
                </div>
            ) : nodes.length === 0 ? (
                <div style={{
                    position: 'absolute', inset: 0, display: 'flex', 
                    flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: C.brown 
                }}>
                    <div style={{ fontSize: 50 }}>🌱</div>
                    <div style={{ fontSize: 20, fontFamily: 'Georgia, serif', marginBottom: 16 }}>Your tree is empty</div>
                    <button 
                        onClick={onAddFirstPerson}
                        style={{
                            padding: '10px 20px', 
                            fontSize: 14, 
                            fontFamily: 'Georgia, serif',
                            backgroundColor: C.brown, 
                            color: '#fff', 
                            border: 'none', 
                            borderRadius: 8, 
                            cursor: 'pointer'
                        }}
                    >
                        Add First Person
                    </button>
                </div>
            ) : (
                <svg 
                    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} 
                    overflow="visible"
                    // Correctly placed attribute to clear hover when leaving the graph area
                    onMouseLeave={() => setHoveredFamId(null)}
                >
                    <g transform={`translate(${pan.x},${pan.y}) scale(${scale})`}>
                        {/* Render edges first (behind) and then nodes (front) */}
                        {renderEdges()}
                        {renderNodes()}
                    </g>
                </svg>
            )}
        </div>
    );
}