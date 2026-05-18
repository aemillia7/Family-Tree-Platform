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
    return (
    <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        <NetworkGraph
            nodes={networkData.nodes}
            edges={networkData.edges}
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