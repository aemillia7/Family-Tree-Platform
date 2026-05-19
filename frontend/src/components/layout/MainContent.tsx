import { useMemo, useState } from 'react'
import NetworkGraph from '../../NetworkGraph'
import { PersonSidebar } from '../../PersonForm'
import type { NetworkData, NetworkNode, NetworkEdge } from '../../api'

type Props = {
    networkData: NetworkData
    selectedId: string | null
    selectedNode: NetworkNode | null
    showAdd: boolean
    showEdit: boolean
    isLoading: boolean
    fitTreeSignal: number
    focusNodeId?: string | null
    onSelectPerson: (id: string | null) => void
    onRelationshipClick: (id: string) => void
    onEditRelationship: (edge: NetworkEdge) => void
    onAddMember: () => void
    onEditPerson: () => void
    onDeletePerson: () => Promise<void>
    onAnonymisePerson: () => Promise<void>
    onPlusClick: (id: string) => void
    onAddFirstPerson: () => void
    onCloseSidebar: () => void
    onEdgeClick?: (edge: NetworkEdge) => void
}

function filterByGenerationDepth(
    networkData: NetworkData,
    selectedId: string | null,
    depth: number | null
): NetworkData {
    if (!selectedId || depth === null) return networkData

        console.log(networkData.edges)

    const maxLevel = depth * 2 - 1

    const connected = new Map<string, string[]>()

    for (const edge of networkData.edges) {
        const isPartner = edge.type === 'MARRIED_TO'

        if (isPartner) {
            if (!connected.has(edge.source)) connected.set(edge.source, [])
            if (!connected.has(edge.target)) connected.set(edge.target, [])

            connected.get(edge.source)!.push(edge.target)
            connected.get(edge.target)!.push(edge.source)
            continue
        }

        if (!connected.has(edge.source)) connected.set(edge.source, [])

        connected.get(edge.source)!.push(edge.target)
    }

    const visibleIds = new Set<string>([selectedId])
    const queue: { id: string; level: number }[] = [{ id: selectedId, level: 1 }]

    while (queue.length > 0) {
        const current = queue.shift()!

        if (current.level >= maxLevel) continue

        for (const nextId of connected.get(current.id) ?? []) {
            if (!visibleIds.has(nextId)) {
                visibleIds.add(nextId)
                queue.push({ id: nextId, level: current.level + 1 })
            }
        }
    }

    return {
        nodes: networkData.nodes.filter(node => visibleIds.has(node.id)),
        edges: networkData.edges.filter(
            edge => visibleIds.has(edge.source) && visibleIds.has(edge.target)
        ),
    }
}

export default function MainContent({
    networkData,
    selectedId,
    selectedNode,
    showAdd,
    showEdit,
    isLoading,
    focusNodeId,
    fitTreeSignal,
    onSelectPerson,
    onRelationshipClick,
    onEditRelationship,
    onAddMember,
    onEditPerson,
    onDeletePerson,
    onAnonymisePerson,
    onPlusClick,
    onAddFirstPerson,
    onCloseSidebar,
    onEdgeClick,
}: Props) {

    const [generationDepth, setGenerationDepth] = useState<number | null>(null)

    const visibleNetworkData = useMemo(
        () => filterByGenerationDepth(networkData, selectedId, generationDepth),
        [networkData, selectedId, generationDepth]
    )

    
    return (
    <div style={{ display: 'flex', flex: 1, overflow: 'hidden', position: 'relative' }}>

    {selectedId && (
        <div style={{
            position: 'absolute',
            top: 565,
            right: selectedNode && !showAdd && !showEdit ? 380 : 24,
            zIndex: 10,
            display: 'flex',
            gap: 6,
            alignItems: 'center',
            background: 'white',
            padding: '8px 10px',
            borderRadius: 10,
            boxShadow: '0 2px 8px rgba(0,0,0,0.12)',
            fontSize: 13,
            fontWeight: 600,
        }}>
            <span>Generations depth:</span>

            {[1, 2, 3, 4, 5, 6].map(depth => (
                <button
                    key={depth}
                    onClick={() => setGenerationDepth(depth)}
                    style={{
                        padding: '4px 8px',
                        borderRadius: 6,
                        border: '1px solid #c9a76a',
                        background: generationDepth === depth ? '#c9a76a' : 'white',
                        cursor: 'pointer',
                    }}
                >
                    {depth}
                </button>
            ))}

            <button
                onClick={() => setGenerationDepth(null)}
                style={{
                    padding: '4px 8px',
                    borderRadius: 6,
                    border: '1px solid #c9a76a',
                    background: generationDepth === null ? '#c9a76a' : 'white',
                    cursor: 'pointer',
                }}
            >
                7+
            </button>
        </div>
    )}

        <NetworkGraph
            nodes={visibleNetworkData.nodes}
            edges={visibleNetworkData.edges}
            selectedId={selectedId}
            focusNodeId={focusNodeId}
            fitTreeSignal={fitTreeSignal}
            isLoading={isLoading}
            onNodeSelect={onSelectPerson}
            onPlusClick={onPlusClick}
            onAddFirstPerson={onAddFirstPerson}
            onEdgeClick={onEdgeClick}
        />

        {selectedNode && !showAdd && !showEdit && (
            <PersonSidebar
                key={selectedNode.id}
                node={selectedNode}
                edges={networkData.edges}
                nodes={networkData.nodes}
                onClose={onCloseSidebar}
                onAddMember={onAddMember}
                onEdit={onEditPerson}
                onDelete={onDeletePerson}
                onAnonymise={onAnonymisePerson}
                onSelectPerson={onRelationshipClick}
                onEditRelationship={onEditRelationship}
            />
        )}
    </div>
)
}