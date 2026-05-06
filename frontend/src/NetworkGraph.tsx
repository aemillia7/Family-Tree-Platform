// NetworkGraph.tsx
import React, { useEffect, useRef, useCallback, useState, useMemo } from 'react';
import type { NetworkNode, NetworkEdge } from './api';
import { isUnknown } from './api';
import graphBg from './assets/graph_bg.png';

const NODE_W = 148;
const NODE_H = 110;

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
    unknownCard: '#f0f0f0',
    unknownBorder: '#aaaaaa',
    unknownText: '#888888',
    linkColor: '#1a1208',
    text: '#1e1408',
    textSub: '#7a6030',
};

function genderColor(g?: string) {
    if (g === 'Male') return C.male;
    if (g === 'Female') return C.female;
    return C.neutral;
}

// --- Component ---
interface NetworkGraphProps {
    nodes: NetworkNode[];
    edges: NetworkEdge[];
    selectedId: string | null;
    focusNodeId?: string | null;
    fitTreeSignal?: number;
    isLoading?: boolean;
    onNodeSelect: (id: string | null) => void;
    onPlusClick: (id: string) => void;
    onAddFirstPerson?: () => void;
}

export default function NetworkGraph({
    nodes, edges, selectedId, focusNodeId, fitTreeSignal, isLoading, onNodeSelect, onPlusClick, onAddFirstPerson
    }: NetworkGraphProps) {
    const [hoveredFamId, setHoveredFamId] = useState<string | null>(null);
    const [lockedFamId,  setLockedFamId]  = useState<string | null>(null);
    const [view, setView] = useState({
        pan: { x: 0, y: 0 },
        scale: 0.8,
    });
    const viewRef = useRef(view)

    useEffect(() => {
        viewRef.current = view
    }, [view])
    const [dragging, setDragging] = useState(false);
    const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
    const containerRef = useRef<HTMLDivElement>(null);

    const boundingBox = useMemo(() => {
        if (nodes.length === 0) return { minX: 0, maxX: 0, width: 800 };
        const xs = nodes.map(n => n.x ?? 0);
        const minX = Math.min(...xs);
        const maxX = Math.max(...xs);
        return { minX, maxX, width: maxX - minX + NODE_W };
    }, [nodes]);

    const animateView = useCallback((targetView: { pan: { x: number; y: number }; scale: number }) => {
    const startView = viewRef.current
    const duration = 600
    const startTime = performance.now()

    const animate = (now: number) => {
        const progress = Math.min((now - startTime) / duration, 1)
        const eased = progress < 0.5
            ? 4 * progress * progress * progress
            : 1 - Math.pow(-2 * progress + 2, 3) / 2

            setView({
                scale: startView.scale + (targetView.scale - startView.scale) * eased,
                pan: {
                    x: startView.pan.x + (targetView.pan.x - startView.pan.x) * eased,
                    y: startView.pan.y + (targetView.pan.y - startView.pan.y) * eased,
                },
            })

            if (progress < 1) requestAnimationFrame(animate)
        }

        requestAnimationFrame(animate)
    }, [])

    const fitWholeTree = useCallback(() => {
        if (nodes.length === 0 || !containerRef.current) return

    const rect = containerRef.current.getBoundingClientRect()

    const xs = nodes.map(n => n.x ?? 0)
    const ys = nodes.map(n => n.y ?? 0)

    const minX = Math.min(...xs) - NODE_W / 2
    const maxX = Math.max(...xs) + NODE_W / 2
    const minY = Math.min(...ys) - NODE_H / 2
    const maxY = Math.max(...ys) + NODE_H / 2

    const treeWidth = maxX - minX
    const treeHeight = maxY - minY

    const scaleX = rect.width / treeWidth
    const scaleY = rect.height / treeHeight
    const newScale = Math.min(scaleX, scaleY, 1) * 0.85

    animateView({
        scale: newScale,
        pan: {
            x: rect.width / 2 - ((minX + treeWidth / 2) * newScale),
            y: rect.height / 2 - ((minY + treeHeight / 2) * newScale),
        },
    })
    }, [nodes, animateView])

    useEffect(() => {
        if (!fitTreeSignal) return

        requestAnimationFrame(() => {
            fitWholeTree()
        })
    }, [fitTreeSignal, fitWholeTree])

    useEffect(() => {
        if (nodes.length === 0 || !containerRef.current) return
        if (fitTreeSignal) return

        const rect = containerRef.current.getBoundingClientRect()
        const initialScale = 0.8
        const treeCenterX = boundingBox.minX + boundingBox.width / 2

        setView({
            scale: initialScale,
            pan: {
                x: rect.width / 2 - treeCenterX * initialScale,
                y: 60,
            },
        })
    }, [nodes.length, boundingBox, fitTreeSignal])

    const prevFocusRef = useRef<string | null>(null)

    useEffect(() => {
        if (!focusNodeId || focusNodeId === prevFocusRef.current || !containerRef.current) return;

        const node = nodes.find(n => n.id === focusNodeId);
        if (node == null || node.x == null || node.y == null) return;

        prevFocusRef.current = focusNodeId;

        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                if (!containerRef.current) return;
                const rect = containerRef.current.getBoundingClientRect();
                const TARGET_SCALE = 1.2;

                setView({
                    scale: TARGET_SCALE,
                    pan: {
                        x: rect.width  / 2 - node.x * TARGET_SCALE,
                        y: rect.height / 2 - node.y * TARGET_SCALE,
                    },
                });
            });
        });
    }, [focusNodeId, nodes]);

    const onWheel = useCallback((e: WheelEvent) => {
        prevFocusRef.current = null;
        e.preventDefault();
        if (!containerRef.current) return;

        const rect = containerRef.current.getBoundingClientRect();

        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;

        const factor = e.deltaY > 0 ? 0.9 : 1.1;

        setView(prev => {
            const oldScale = prev.scale;
            const newScale = Math.min(2.5, Math.max(0.1, oldScale * factor));

            const worldX = (mouseX - prev.pan.x) / oldScale;
            const worldY = (mouseY - prev.pan.y) / oldScale;

            return {
                scale: newScale,
                pan: {
                    x: mouseX - worldX * newScale,
                    y: mouseY - worldY * newScale,
                },
            };
        });
    }, []);

    useEffect(() => {
        const el = containerRef.current;
        if (!el) return;
        el.addEventListener('wheel', onWheel, { passive: false });
        return () => el.removeEventListener('wheel', onWheel);
    }, [onWheel]);

    const onMouseDown = (e: React.MouseEvent) => {
        prevFocusRef.current = null;
        if ((e.target as HTMLElement).closest('.nc')) return; 
        setDragging(true);
        setDragStart({ x: e.clientX - view.pan.x, y: e.clientY - view.pan.y });
    };
    const onMouseMove = (e: React.MouseEvent) => {
        if (!dragging) return;
        setView(prev => ({
            ...prev,
            pan: {
                x: e.clientX - dragStart.x,
                y: e.clientY - dragStart.y,
            },
        }));
    };
    const onMouseUp = () => setDragging(false);

    // --- Render SVG Edges ---
    const renderEdges = () => {
        const bgEdges: React.ReactNode[] = [];
        const fgEdges: React.ReactNode[] = []; 

        // --- Pass 1: Pre-calculate Family Anchors and Marriage Offsets ---
        const famAnchors = new Map<string, { x: number, y: number, busY: number }>();
        const marriageCount = new Map<string, number>();
        const familyParents = new Map<string, string[]>();

        // Collect parents for each family (MARRIED_TO edges connect person to family)
        edges.forEach(edge => {
            if (edge.type === 'MARRIED_TO' && edge.fam_id) {
                if (!familyParents.has(edge.fam_id)) {
                    familyParents.set(edge.fam_id, []);
                }
                familyParents.get(edge.fam_id)!.push(edge.source);
            }
        });

        // Calculate anchors for each family
        familyParents.forEach((parentIds, famId) => {
            const parents = parentIds.map(id => nodes.find(n => n.id === id)).filter(n => n && n.x != null && n.y != null) as NetworkNode[];
            if (parents.length > 0) {
                // Determine offset based on highest marriage count among parents
                const maxCount = Math.max(...parents.map(p => marriageCount.get(p.id) || 0));
                
                // Increment marriage counts
                parents.forEach(p => {
                    marriageCount.set(p.id, (marriageCount.get(p.id) || 0) + 1);
                });

                const yOffset = maxCount * -14;
                
                let centerX = parents[0].x || 0;
                let centerY = (parents[0].y || 0) + yOffset;
                let busY = (parents[0].y || 0) + (NODE_H / 2) + 24;

                if (parents.length === 2) {
                    centerX = ((parents[0].x || 0) + (parents[1].x || 0)) / 2;
                }

                famAnchors.set(famId, { x: centerX, y: centerY, busY: busY });
            }
        });

        // --- Pass 2: Draw the Edges ---
        const drawnFamilyBus = new Set<string>();

        const activeFamId = lockedFamId ?? hoveredFamId;

        edges.forEach((edge, i) => {
            const isHovered = activeFamId !== null && activeFamId === edge.fam_id;
            const isFaded = activeFamId !== null && !isHovered;
            const isMarriage = edge.type === 'MARRIED_TO';

            let pathData = '';

            if (isMarriage) {
                // Draw horizontal line from person to the family anchor
                const p1 = nodes.find(n => n.id === edge.source);
                const anchor = edge.fam_id ? famAnchors.get(edge.fam_id) : undefined;

                if (p1 && p1.x != null && anchor) {
                    // Draw horizontal line exactly from the parent's center X to the anchor's X
                    pathData = `M ${p1.x} ${anchor.y} L ${anchor.x} ${anchor.y}`;
                }
            } else if (edge.type === 'CHILD_OF') {
                // Draw orthogonal staircase for descendants
                const childNode = nodes.find(n => n.id === edge.target);
                const anchor = edge.fam_id ? famAnchors.get(edge.fam_id) : undefined;

                if (childNode && childNode.x != null && childNode.y != null && anchor && edge.fam_id) {
                    let startPath = '';
                    
                    // Draw the vertical logic from the marriage center down to the bus only once per family
                    if (!drawnFamilyBus.has(edge.fam_id)) {
                        startPath = `M ${anchor.x} ${anchor.y} L ${anchor.x} ${anchor.busY} `;
                        drawnFamilyBus.add(edge.fam_id);
                    } else {
                        // For subsequent children, just start drawing from the horizontal bus line
                        startPath = `M ${anchor.x} ${anchor.busY} `;
                    }

                    // Move across to child X, then drop to child top border
                    pathData = `${startPath}L ${childNode.x} ${anchor.busY} L ${childNode.x} ${childNode.y - NODE_H / 2}`;
                }
            }

            if (!pathData) return;

            const strokeColor = isHovered ? C.brownLight : C.linkColor;
            const strokeWidth = isMarriage ? (isHovered ? 8.5 : 7.5) : (isHovered ? 7.5 : 6.5);
            const opacity = isFaded ? 0.15 : 0.85;

            const pathElement = (
                <g key={`edge-${i}`}
                    data-edge="true"
                    onMouseEnter={() => edge.fam_id && setHoveredFamId(edge.fam_id)}
                    onMouseLeave={() => setHoveredFamId(null)}
                    onClick={(e) => {
                        e.stopPropagation();
                        if (!edge.fam_id) return;
                        // Toggle lock: clicking same family unlocks, clicking another locks it
                        setLockedFamId(prev => prev === edge.fam_id ? null : (edge.fam_id ?? null))
                    }}
                    style={{ cursor: 'pointer', transition: 'opacity 0.3s' }}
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
        const activeFamId = lockedFamId ?? hoveredFamId;
        let hoveredNodes = new Set<string>();
        if (activeFamId) {
            edges.forEach(e => {
                if (e.fam_id === activeFamId) {
                    hoveredNodes.add(e.source);
                    hoveredNodes.add(e.target);
                }
            });
        }

        return nodes.map((node, idx) => {
            const isNodeInHoveredFam = hoveredNodes.has(node.id);
            const nodeOpacity = (activeFamId && !isNodeInHoveredFam) ? 0.3 : 1;
            const isSel = selectedId === node.id;
            const nx = node.x ?? 0;
            const ny = node.y ?? 0;

            // ── Unknown node ───────────────────────────────────────────────
            if (isUnknown(node)) {
                const cardH = NODE_H;
                return (
                    <g key={node.id || `node-${idx}`} className="nc"
                        style={{ cursor: 'pointer', transition: 'opacity 0.3s' }}
                        transform={`translate(${nx - NODE_W / 2}, ${ny - NODE_H / 2})`}
                        opacity={nodeOpacity}
                    >
                        <rect x={2} y={3} width={NODE_W} height={cardH} rx={10} fill="rgba(0,0,0,0.06)" />
                        <rect x={0} y={0} width={NODE_W} height={cardH} rx={10}
                            fill={C.unknownCard}
                            stroke={isSel ? '#666666' : C.unknownBorder}
                            strokeWidth={isSel ? 2.5 : 1.5}
                            strokeDasharray="5,3"
                            onClick={() => onNodeSelect(isSel ? null : node.id)}
                        />
                        <text
                            x={NODE_W / 2} y={cardH / 2 + 6}
                            textAnchor="middle" fontSize={14} fontWeight="600"
                            fill={C.unknownText} fontFamily="Georgia,serif"
                            fontStyle="italic"
                            style={{ pointerEvents: 'none' }}
                        >
                            Unknown
                        </text>
                        {isSel && (
                            <rect x={-2} y={-2} width={NODE_W + 4} height={cardH + 4} rx={12}
                                fill="none" stroke="#666666" strokeWidth={2} opacity={0.5}
                                style={{ pointerEvents: 'none' }}
                            />
                        )}
                        <g className="nc" style={{ cursor: 'pointer' }} onClick={e => { e.stopPropagation(); onPlusClick(node.id); }}>
                            <circle cx={NODE_W / 2} cy={cardH} r={11} fill={C.unknownBorder} stroke={C.unknownCard} strokeWidth={2.5} />
                            <text x={NODE_W / 2} y={cardH + 5} textAnchor="middle" fontSize={15} fontWeight="700" fill="#fff" fontFamily="system-ui,sans-serif" style={{ pointerEvents: 'none' }}>
                                +
                            </text>
                        </g>
                    </g>
                );
            }

            // ── Normal node ───────────────────────────────────────────────
            const col = genderColor(node.gender);
            const nameLines = wrapText(node.label || '', 13);
            const extractYear = (v?: string) => { if (!v) return null; const m = v.match(/\d{3,4}/); return m ? m[0] : null; }
            const byStr = extractYear(node.birth_year)
            const dyStr = extractYear(node.death_year)
            const years = byStr ? `${byStr} — ${dyStr ?? '?'}` : null;
            
            const lineH = 13;
            const nameStartY = 56;
            const yearsY = nameStartY + nameLines.length * lineH + 6;
            const cardH = Math.max(NODE_H, yearsY + (years ? 14 : 4));

            return (
                <g key={node.id || `node-${idx}`} className="nc" 
                    style={{ cursor: 'pointer', transition: 'opacity 0.3s' }}
                    transform={`translate(${nx - NODE_W / 2}, ${ny - NODE_H / 2})`}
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
                        {node.label ? node.label.charAt(0) : '?'}
                    </text>

                    {nameLines.map((line, li) => (
                        <text key={li} x={NODE_W / 2} y={nameStartY + li * lineH}
                            textAnchor="middle" fontSize={10} fontWeight="600" fill={C.text} fontFamily="Georgia,serif"
                            style={{ pointerEvents: 'none' }}
                        >{line}</text>
                    ))}

                    {years && (
                        <text x={NODE_W / 2} y={yearsY} textAnchor="middle" fontSize={8.5} fill={C.textSub} fontFamily="Georgia,serif" style={{ pointerEvents: 'none' }}>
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
            onMouseLeave={() => {
                onMouseUp();
                setHoveredFamId(null);
            }}
            onClick={(e) => {
                const target = e.target as HTMLElement | SVGElement;
                const clickedEdge = (target as SVGElement).closest?.('g[data-edge]');
                const clickedNode = (target as SVGElement).closest?.('.nc');
                if (!clickedEdge && !clickedNode) {
                    setHoveredFamId(null);
                    setLockedFamId(null);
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
                        onMouseDown={e => e.stopPropagation()}
                        onClick={e => {
                            e.stopPropagation()
                            console.log('NetworkGraph Add First Person clicked')
                            onAddFirstPerson?.()
                        }}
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
                    onMouseLeave={() => setHoveredFamId(null)}
                >
                    <g transform={`translate(${view.pan.x},${view.pan.y}) scale(${view.scale})`}>
                        {/* Render edges first (behind) and then nodes (front) */}
                        {renderEdges()}
                        {renderNodes()}
                    </g>
                </svg>
            )}
        </div>
    );
}