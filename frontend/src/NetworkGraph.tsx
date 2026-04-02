// Tree Visualization Component

import React, { useEffect, useRef, useCallback, useState, useMemo } from 'react'
import type { NetworkNode, NetworkEdge } from './api'
import graphBg from './assets/graph_bg.png'

const NODE_W      = 148
const NODE_H      = 110
const SIBLING_GAP = 20 
const COUSIN_GAP  = 60  
const V_GAP       = 100
const PLUS_R      = 11

function wrapText(text: string, maxChars: number): string[] {
    const words = text.trim().split(/\s+/)
    const lines: string[] = []
    let cur = ''
    for (const w of words) {
        const test = cur ? `${cur} ${w}` : w
        if (test.length <= maxChars) { cur = test }
        else { if (cur) lines.push(cur); cur = w }
    }
    if (cur) lines.push(cur)
    return lines
}

export function deduplicateChildEdges(edges: NetworkEdge[]): NetworkEdge[] {
    const seen = new Set<string>()
    return edges.filter(e => {
        if (e.type !== 'CHILD_OF') return true
        if (seen.has(e.source)) return false
        seen.add(e.source)
        return true
    })
}

// Returns a string key for a node's parent pair, sorted for consistency
function parentKey(nodeId: string, parentsOf: Map<string, string[]>): string {
    const parents = (parentsOf.get(nodeId) ?? []).slice().sort()
    return parents.join('|')
}

export function computePositions(
    nodes: NetworkNode[],
    edges: NetworkEdge[]
): Map<string, { x: number; y: number }> {
    const deduped    = deduplicateChildEdges(edges)
    const childrenOf = new Map<string, string[]>()
    const parentsOf  = new Map<string, string[]>()
    const neighbours = new Map<string, Set<string>>()

    for (const n of nodes) {
        childrenOf.set(n.id, [])
        parentsOf.set(n.id, [])
        neighbours.set(n.id, new Set())
    }
    for (const e of deduped) {
        if (e.type === 'CHILD_OF') {
            childrenOf.get(e.target)?.push(e.source)
            parentsOf.get(e.source)?.push(e.target)
            neighbours.get(e.source)?.add(e.target)
            neighbours.get(e.target)?.add(e.source)
        }
    }
    for (const e of edges) {
        if (e.type === 'MARRIED_TO') {
            neighbours.get(e.source)?.add(e.target)
            neighbours.get(e.target)?.add(e.source)
        }
    }

    // Connected components
    const component = new Map<string, number>()
    let compId = 0
    for (const n of nodes) {
        if (component.has(n.id)) continue
        const q = [n.id]
        while (q.length) {
            const cur = q.shift()!
            if (component.has(cur)) continue
            component.set(cur, compId)
            for (const nb of (neighbours.get(cur) ?? [])) q.push(nb)
        }
        compId++
    }

    const compSizes = new Map<number, number>()
    for (const [, c] of component) compSizes.set(c, (compSizes.get(c) ?? 0) + 1)

    const familyComps   = new Set([...compSizes.entries()].filter(([, s]) => s > 1).map(([c]) => c))
    const isolatedComps = new Set([...compSizes.entries()].filter(([, s]) => s === 1).map(([c]) => c))

    const positions = new Map<string, { x: number; y: number }>()
    let cursorX = 0

    const familyCompIds = [...familyComps].sort((a, b) => (compSizes.get(b) ?? 0) - (compSizes.get(a) ?? 0))

    for (const cid of familyCompIds) {
        const compNodes = nodes.filter(n => component.get(n.id) === cid)

        // BFS depth
        const depth = new Map<string, number>()
        const roots = compNodes.filter(n => (parentsOf.get(n.id) ?? []).length === 0)
        const q: Array<{ id: string; d: number }> = roots.map(r => ({ id: r.id, d: 0 }))
        const vis = new Set<string>()
        while (q.length) {
            const { id, d } = q.shift()!
            if (vis.has(id)) continue
            vis.add(id); depth.set(id, d)
            for (const ch of (childrenOf.get(id) ?? [])) q.push({ id: ch, d: d + 1 })
        }
        for (const n of compNodes) if (!depth.has(n.id)) depth.set(n.id, 0)

        const gens = new Map<number, string[]>()
        for (const n of compNodes) {
            const d = depth.get(n.id) ?? 0
            if (!gens.has(d)) gens.set(d, [])
            gens.get(d)!.push(n.id)
        }
        const sortedGens = Array.from(gens.keys()).sort((a, b) => a - b)

        const local = new Map<string, { x: number; y: number }>()

        // Build ancestor-chain map: for each node, find its full ancestor path.
        // Use this to sort nodes so that entire family subtrees stay together,
        // preventing unrelated nodes from being interleaved between siblings.
        const ancestorChain = new Map<string, string[]>()
        const getChain = (id: string): string[] => {
            if (ancestorChain.has(id)) return ancestorChain.get(id)!
            const parents = parentsOf.get(id) ?? []
            if (parents.length === 0) {
                ancestorChain.set(id, [id])
                return [id]
            }
            const chain = [...getChain(parents[0]), id]
            ancestorChain.set(id, chain)
            return chain
        }
        for (const n of compNodes) getChain(n.id)

        for (const gen of sortedGens) {
            const ids = gens.get(gen)!
            // Sort by full ancestor chain so entire subtrees stay together.
            // Two nodes that share an ancestor will be adjacent in the layout.
            ids.sort((a, b) => {
                const ca = ancestorChain.get(a) ?? [a]
                const cb = ancestorChain.get(b) ?? [b]
                // Compare chain element by element
                const len = Math.min(ca.length, cb.length)
                for (let i = 0; i < len; i++) {
                    if (ca[i] !== cb[i]) return ca[i] < cb[i] ? -1 : 1
                }
                if (ca.length !== cb.length) return ca.length - cb.length
                return a < b ? -1 : 1
            })

            // Place nodes left to right
            let x = 0
            for (let i = 0; i < ids.length; i++) {
                if (i === 0) {
                    local.set(ids[i], { x, y: gen * (NODE_H + V_GAP) })
                } else {
                    const prevKey = parentKey(ids[i - 1], parentsOf)
                    const currKey = parentKey(ids[i], parentsOf)
                    const gap = prevKey === currKey ? SIBLING_GAP : COUSIN_GAP
                    x += NODE_W + gap
                    local.set(ids[i], { x, y: gen * (NODE_H + V_GAP) })
                }
            }

            // Center the row around 0
            const rowW = x + NODE_W
            const offset = rowW / 2
            for (const id of ids) {
                const pos = local.get(id)!
                local.set(id, { ...pos, x: pos.x - offset })
            }
        }

        // Center parents over their children (multiple passes)
        for (let pass = 0; pass < 8; pass++) {
            for (const gen of [...sortedGens].reverse()) {
                for (const id of (gens.get(gen) ?? [])) {
                    const ch = childrenOf.get(id) ?? []
                    if (!ch.length) continue
                    const xs = ch.map(c => (local.get(c)?.x ?? 0) + NODE_W / 2)
                    const avg = xs.reduce((a, b) => a + b, 0) / xs.length
                    local.set(id, { ...local.get(id)!, x: avg - NODE_W / 2 })
                }
            }
        }

        // Overlap resolution
        for (let pass = 0; pass < 12; pass++) {
            for (const gen of sortedGens) {
                const ids = [...(gens.get(gen) ?? [])].sort(
                    (a, b) => (local.get(a)?.x ?? 0) - (local.get(b)?.x ?? 0)
                )
                for (let i = 1; i < ids.length; i++) {
                    const prevKey = parentKey(ids[i - 1], parentsOf)
                    const currKey = parentKey(ids[i], parentsOf)
                    const gap     = prevKey === currKey ? SIBLING_GAP : COUSIN_GAP
                    const prev    = local.get(ids[i - 1])!
                    const curr    = local.get(ids[i])!
                    const minX    = prev.x + NODE_W + gap
                    if (curr.x < minX) local.set(ids[i], { ...curr, x: minX })
                }
            }
        }

        // Shift component to cursorX
        let minX = Infinity
        for (const pos of local.values()) minX = Math.min(minX, pos.x)
        const shift = cursorX - minX
        let maxX = -Infinity
        for (const [id, pos] of local) {
            const nx = pos.x + shift
            positions.set(id, { x: nx, y: pos.y })
            maxX = Math.max(maxX, nx + NODE_W)
        }
        cursorX = maxX + COUSIN_GAP * 2
    }

    // Isolated nodes below
    const isolated = nodes.filter(n => isolatedComps.has(component.get(n.id)!))
    if (isolated.length > 0) {
        let maxY = 0
        for (const pos of positions.values()) maxY = Math.max(maxY, pos.y)
        const startY   = maxY + NODE_H + V_GAP * 2
        const ROW_SIZE = 10
        isolated.forEach((node, i) => {
            const row      = Math.floor(i / ROW_SIZE)
            const col      = i % ROW_SIZE
            const rowCount = Math.min(ROW_SIZE, isolated.length - row * ROW_SIZE)
            const rowW     = rowCount * NODE_W + (rowCount - 1) * SIBLING_GAP
            positions.set(node.id, {
                x: -rowW / 2 + col * (NODE_W + SIBLING_GAP),
                y: startY + row * (NODE_H + V_GAP),
            })
        })
    }

    return positions
}

const C = {
    dot:           'rgba(120,80,30,0.18)',
    navBg:         '#122012',
    navMuted:      '#80a070',
    navActive:     '#f5ead0',
    brown:         '#7a4a1e',
    brownLight:    '#a0622a',
    card:          '#fffef8',
    cardBorder:    '#d8c88a',
    cardSelBorder: '#7a4a1e',
    male:          '#3a5c8a',
    female:        '#8a3a5c',
    neutral:       '#6b5520',
    linkColor:     '#1a1208',
    text:          '#1e1408',
    textSub:       '#7a6030',
}

function genderColor(g?: string) {
    if (g === 'Male')   return C.male
    if (g === 'Female') return C.female
    return C.neutral
}

interface NetworkGraphProps {
    nodes: NetworkNode[]
    edges: NetworkEdge[]
    selectedId: string | null
    onNodeSelect: (id: string | null) => void
    onPlusClick: (id: string) => void
}

export default function NetworkGraph({
    nodes, edges, selectedId, onNodeSelect, onPlusClick,
}: NetworkGraphProps) {
    const [pan,       setPan]       = useState({ x: 0, y: 0 })
    const [scale,     setScale]     = useState(0.55)
    const [dragging,  setDragging]  = useState(false)
    const [dragStart, setDragStart] = useState({ x: 0, y: 0 })
    const containerRef              = useRef<HTMLDivElement>(null)

    const positions = useMemo(() => computePositions(nodes, edges), [nodes, edges])

    // Center on bounding box
    useEffect(() => {
        if (!positions.size || !containerRef.current) return
        const r = containerRef.current.getBoundingClientRect()
        let minX = Infinity, maxX = -Infinity
        for (const pos of positions.values()) {
            minX = Math.min(minX, pos.x)
            maxX = Math.max(maxX, pos.x + NODE_W)
        }
        const treeCenterX = (minX + maxX) / 2
        setPan({ x: r.width / 2 - treeCenterX * scale, y: 60 })
    }, [nodes.length])

    // Zoom towards mouse
    const onWheel = useCallback((e: WheelEvent) => {
        e.preventDefault()
        if (!containerRef.current) return
        const rect   = containerRef.current.getBoundingClientRect()
        const mouseX = e.clientX - rect.left
        const mouseY = e.clientY - rect.top
        const factor = e.deltaY > 0 ? 0.97 : 1.03
        setScale(prev => {
            const next = Math.min(2.5, Math.max(0.08, prev * factor))
            setPan(p => ({
                x: mouseX - (mouseX - p.x) * (next / prev),
                y: mouseY - (mouseY - p.y) * (next / prev),
            }))
            return next
        })
    }, [])

    useEffect(() => {
        const el = containerRef.current
        if (!el) return
        el.addEventListener('wheel', onWheel, { passive: false })
        return () => el.removeEventListener('wheel', onWheel)
    }, [onWheel])

    const onMouseDown = (e: React.MouseEvent) => {
        if ((e.target as HTMLElement).closest('.nc')) return
        setDragging(true)
        setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y })
    }
    const onMouseMove = (e: React.MouseEvent) => {
        if (!dragging) return
        setPan({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y })
    }
    const onMouseUp = () => setDragging(false)

    const deduped = deduplicateChildEdges(edges)

    const childrenByParent = new Map<string, string[]>()
    for (const edge of deduped) {
        if (edge.type !== 'CHILD_OF') continue
        if (!positions.get(edge.target) || !positions.get(edge.source)) continue
        if (!childrenByParent.has(edge.target)) childrenByParent.set(edge.target, [])
        childrenByParent.get(edge.target)!.push(edge.source)
    }

    const edgeSVG: React.ReactNode[] = []
    let edgeKey = 0

    for (const [parentId, childIds] of childrenByParent) {
        const pp = positions.get(parentId)
        if (!pp) continue

        const px = pp.x + NODE_W / 2
        const py = pp.y + NODE_H

        const validChildren = childIds
            .map(id => ({ id, pos: positions.get(id) }))
            .filter(c => c.pos != null) as { id: string; pos: { x: number; y: number } }[]

        if (validChildren.length === 0) continue

        const cy = validChildren[0].pos.y
        const ym = py + (cy - py) * 0.5

        const childXs = validChildren.map(c => c.pos.x + NODE_W / 2)
        const leftX   = Math.min(...childXs)
        const rightX  = Math.max(...childXs)

        if (validChildren.length === 1) {
            edgeSVG.push(
                <line key={edgeKey++}
                    x1={px} y1={py} x2={px} y2={ym}
                    stroke={C.linkColor} strokeWidth={1.6} opacity={0.85}
                />,
                <line key={edgeKey++}
                    x1={px} y1={ym} x2={childXs[0]} y2={ym}
                    stroke={C.linkColor} strokeWidth={1.6} opacity={0.85}
                />,
                <line key={edgeKey++}
                    x1={childXs[0]} y1={ym} x2={childXs[0]} y2={cy}
                    stroke={C.linkColor} strokeWidth={1.6} opacity={0.85}
                />
            )
        } else {
            edgeSVG.push(
                <line key={edgeKey++}
                    x1={px} y1={py} x2={px} y2={ym}
                    stroke={C.linkColor} strokeWidth={1.6} opacity={0.85}
                />
            )
            edgeSVG.push(
                <line key={edgeKey++}
                    x1={leftX + 1} y1={ym} x2={rightX - 1} y2={ym}
                    stroke={C.linkColor} strokeWidth={1.6} opacity={0.85}
                />
            )
            const clampedPx = Math.max(leftX, Math.min(rightX, px))
            if (Math.abs(clampedPx - px) > 1) {
                edgeSVG.push(
                    <line key={edgeKey++}
                        x1={px} y1={ym} x2={clampedPx} y2={ym}
                        stroke={C.linkColor} strokeWidth={1.6} opacity={0.85}
                    />
                )
            }
            for (const cx of childXs) {
                edgeSVG.push(
                    <line key={edgeKey++}
                        x1={cx} y1={ym} x2={cx} y2={cy}
                        stroke={C.linkColor} strokeWidth={1.6} opacity={0.85}
                    />
                )
            }
        }
    }

    const nodeSVG = nodes.map(node => {
        const pos   = positions.get(node.id)
        if (!pos)   return null
        const isSel = selectedId === node.id
        const col   = genderColor(node.gender)

        const nameLines  = wrapText(node.label, 13)
        const years      = node.birth_year != null
            ? `${node.birth_year} — ${node.death_year ?? '?'}`
            : null
        const nameStartY = 56
        const lineH      = 13
        const yearsY     = nameStartY + nameLines.length * lineH + 6
        const cardH      = Math.max(NODE_H, yearsY + (years ? 14 : 4))
        const plusCY     = cardH

        return (
            <g key={node.id} className="nc" style={{ cursor: 'pointer' }}
                transform={`translate(${pos.x},${pos.y})`}
            >
                <rect x={2} y={3} width={NODE_W} height={cardH} rx={10}
                    fill="rgba(0,0,0,0.10)" />
                <rect x={0} y={0} width={NODE_W} height={cardH} rx={10}
                    fill={C.card}
                    stroke={isSel ? C.cardSelBorder : C.cardBorder}
                    strokeWidth={isSel ? 2.5 : 1.5}
                    onClick={() => onNodeSelect(isSel ? null : node.id)}
                />
               
                <rect x={1} y={0} width={NODE_W - 2} height={8} rx={5}
                    fill={C.brown} style={{ pointerEvents: 'none' }} />
                <rect x={1} y={5} width={NODE_W - 2} height={5}
                    fill={C.brown} style={{ pointerEvents: 'none' }} />

                <circle cx={NODE_W / 2} cy={28} r={16} fill={`${col}18`}
                    onClick={() => onNodeSelect(isSel ? null : node.id)} />
                <circle cx={NODE_W / 2} cy={28} r={10} fill={`${col}30`}
                    onClick={() => onNodeSelect(isSel ? null : node.id)} />
                <text x={NODE_W / 2} y={33} textAnchor="middle"
                    fontSize={11} fontWeight="700" fill={col} fontFamily="Georgia,serif"
                    style={{ pointerEvents: 'none' }}>
                    {node.label.charAt(0)}
                </text>

                {nameLines.map((line, li) => (
                    <text key={li} x={NODE_W / 2} y={nameStartY + li * lineH}
                        textAnchor="middle" fontSize={10} fontWeight="600"
                        fill={C.text} fontFamily="Georgia,serif"
                        style={{ pointerEvents: 'none' }}
                        onClick={() => onNodeSelect(isSel ? null : node.id)}
                    >{line}</text>
                ))}

                {years && (
                    <text x={NODE_W / 2} y={yearsY} textAnchor="middle"
                        fontSize={8.5} fill={C.textSub}
                        fontFamily="'Courier New',monospace"
                        style={{ pointerEvents: 'none' }}
                        onClick={() => onNodeSelect(isSel ? null : node.id)}
                    >{years}</text>
                )}

                {isSel && (
                    <rect x={-2} y={-2} width={NODE_W + 4} height={cardH + 4} rx={12}
                        fill="none" stroke={C.brown} strokeWidth={2} opacity={0.5}
                        style={{ pointerEvents: 'none' }}
                    />
                )}

                <g className="nc" style={{ cursor: 'pointer' }}
                    onClick={e => { e.stopPropagation(); onPlusClick(node.id) }}>
                    <circle cx={NODE_W / 2} cy={plusCY} r={PLUS_R}
                        fill={C.brownLight} stroke={C.card} strokeWidth={2.5} />
                    <text x={NODE_W / 2} y={plusCY + 5} textAnchor="middle"
                        fontSize={15} fontWeight="700" fill="#fff"
                        fontFamily="system-ui,sans-serif"
                        style={{ pointerEvents: 'none' }}>+</text>
                </g>
            </g>
        )
    })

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
            onMouseLeave={onMouseUp}
        >
            <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
                <defs>
                    <pattern id="dots" width="24" height="24" patternUnits="userSpaceOnUse">
                        <circle cx="1" cy="1" r="0.8" fill={C.dot} />
                    </pattern>
                </defs>
                <rect width="100%" height="100%" fill="url(#dots)" />
            </svg>

            <div style={{ position: 'absolute', bottom: 20, left: 20, zIndex: 10, display: 'flex', flexDirection: 'column', gap: 5 }}>
                {[
                    { l: '+', a: () => {
                        if (!containerRef.current) return
                        const r = containerRef.current.getBoundingClientRect()
                        const cx = r.width / 2, cy = r.height / 2
                        setScale(prev => {
                            const next = Math.min(2.5, prev * 1.1)
                            setPan(p => ({
                                x: cx - (cx - p.x) * (next / prev),
                                y: cy - (cy - p.y) * (next / prev),
                            }))
                            return next
                        })
                    }},
                    { l: '−', a: () => {
                        if (!containerRef.current) return
                        const r = containerRef.current.getBoundingClientRect()
                        const cx = r.width / 2, cy = r.height / 2
                        setScale(prev => {
                            const next = Math.max(0.08, prev * 0.9)
                            setPan(p => ({
                                x: cx - (cx - p.x) * (next / prev),
                                y: cy - (cy - p.y) * (next / prev),
                            }))
                            return next
                        })
                    }},
                    { l: '⊙', a: () => {
                        if (!containerRef.current) return
                        const r = containerRef.current.getBoundingClientRect()
                        let minX = Infinity, maxX = -Infinity
                        for (const pos of positions.values()) {
                            minX = Math.min(minX, pos.x)
                            maxX = Math.max(maxX, pos.x + NODE_W)
                        }
                        const s = 0.55
                        setPan({ x: r.width / 2 - ((minX + maxX) / 2) * s, y: 60 })
                        setScale(s)
                    }},
                ].map(b => (
                    <button key={b.l} onClick={b.a} style={{
                        width: 36, height: 36, borderRadius: 7,
                        background: C.navBg, color: C.navActive,
                        border: '1px solid rgba(255,255,255,0.1)',
                        cursor: 'pointer', fontSize: 17,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.25)',
                    }}>{b.l}</button>
                ))}
            </div>

            <div style={{
                position: 'absolute', bottom: 20, right: 20, zIndex: 10,
                background: C.navBg, color: C.navMuted,
                padding: '4px 12px', borderRadius: 12, fontSize: 12,
                boxShadow: '0 2px 8px rgba(0,0,0,0.25)',
            }}>{Math.round(scale * 100)}%</div>

            {nodes.length === 0 ? (
                <div style={{
                    position: 'absolute', inset: 0, display: 'flex',
                    flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                    color: C.brown, gap: 12,
                }}>
                    <div style={{ fontSize: 50 }}>🌿</div>
                    <div style={{ fontSize: 16, fontFamily: 'Georgia, serif' }}>Loading family tree…</div>
                </div>
            ) : (
                <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} overflow="visible">
                    <g transform={`translate(${pan.x},${pan.y}) scale(${scale})`}>
                        {edgeSVG}
                        {nodeSVG}
                    </g>
                </svg>
            )}
        </div>
    )
}