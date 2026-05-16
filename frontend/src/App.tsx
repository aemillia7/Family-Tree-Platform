import { useState, useEffect } from 'react'
import './App.css'
import { AddMemberPopup, EditPersonPopup, EditRelationshipPopup } from './PersonForm'
import type { NetworkNode, NetworkEdge } from './api'
import LoginPage from './LoginPage'
import treeLogo from './assets/tree_logo.png'
import SplashPage from './components/landing/SplashPage'
import CreateTreePopup from './components/popups/CreateTreePopup'
import CreateBranchPopup from './components/popups/CreateBranchPopup'
import MergeModal from './components/nav/MergeModal'
import Navbar from './components/nav/Navbar'
import MainContent from './components/layout/MainContent'
import { useAuth } from './hooks/useAuth'
import { useNetwork } from './hooks/useNetwork'
import { useWorkspace } from './hooks/useWorkspace'
import { useLinkage } from './hooks/useLinkage'
import { DiscoveryModal } from './components/popups/DiscoveryModal'

export default function App() {
    const [showSplash,       setShowSplash]       = useState(true)
    const [selectedId,       setSelectedId]       = useState<string | null>(null)
    const [selectedEdge,     setSelectedEdge]     = useState<NetworkEdge | null>(null)
    const [showAdd,          setShowAdd]          = useState(false)
    const [showEdit,         setShowEdit]         = useState(false)
    const [showEditRel,      setShowEditRel]      = useState(false)
    const [showCreateTree,   setShowCreateTree]   = useState(false)
    const [newTreeName,      setNewTreeName]      = useState('')
    const [showCreateBranch, setShowCreateBranch] = useState(false)
    const [newBranchName,    setNewBranchName]    = useState('')
    const [branchType,       setBranchType]       = useState<'empty' | 'copy'>('copy')
    const [focusNodeId,      setFocusNodeId]      = useState<string | null>(null)
    const [showMerge,        setShowMerge]        = useState(false)
    const [showDiscovery,    setShowDiscovery]    = useState(false)
    const [fitTreeSignal,    setFitTreeSignal]    = useState(0)
    const handleFitTreeView = () => {
        setFitTreeSignal(prev => prev + 1)
    }

    useEffect(() => {
        window.history.scrollRestoration = 'manual'
        window.scrollTo(0, 0)
    }, [])

    useEffect(() => {
        if (showSplash) {
            window.scrollTo(0, 0)
        }
    }, [showSplash])

    // ── Clear all data state, called on login and logout ───────────
    const clearAppState = () => {
        setSelectedId(null)
        setSelectedEdge(null)
        setShowAdd(false)
        setShowEdit(false)
        setShowEditRel(false)
    }

    const {
        authToken,
        authEmail,
        authUsername,
        authMode,
        setAuthMode,
        handleLogin,
        handleRegister,
        handleLogout,
    } = useAuth(clearAppState)

    const {
        workspaces,
        activeBranchId,
        setActiveBranchId,
        isWorkspaceLoading,
        createTreeWorkspace,
        createBranchWorkspace,
    } = useWorkspace(authToken)

    const {
        networkData,
        isNetworkLoading,
        addPerson,
        editPerson,
        deletePersonById,
        anonymisePersonById,
        undo,
        editRelationship,
    } = useNetwork(authToken, activeBranchId)

    const {
        matches,
        isLoading: isLinkageLoading,
        error: linkageError,
        runDiscovery
    } = useLinkage(authToken)

    // ── Open Discovery Modal ───────────────────────────────────────
    const handleOpenDiscovery = () => {
        setShowDiscovery(true)
        if (activeBranchId) {
            runDiscovery(activeBranchId)
        }
    }

    const isLoading = isWorkspaceLoading || isNetworkLoading

    // ── Search select ──────────────────────────────────────────────
    const handleSearchSelect = (node: NetworkNode) => {
        setSelectedId(node.id)
        setFocusNodeId(node.id)
        setTimeout(() => setFocusNodeId(null), 500)
    }

    // ── Relationship click ─────────────────────────────────────────
    const handleRelationshipClick = (id: string) => {
        setSelectedId(id)
        setFocusNodeId(id)
        setTimeout(() => setFocusNodeId(null), 500)
    }

    // ── Add person ─────────────────────────────────────────────────
    const handleAddPerson = async (payload: any) => {
        await addPerson(payload, selectedId)
        setShowAdd(false)
    }

    // ── Edit person ────────────────────────────────────────────────
    const handleEditPerson = async (payload: any) => {
        if (!selectedId) return
        await editPerson(selectedId, payload)
        setShowEdit(false)
    }

    // ── Delete person ──────────────────────────────────────────────
    const handleDeletePerson = async () => {
        if (!selectedId) return
        await deletePersonById(selectedId)
        setSelectedId(null)
    }

    // ── Anonymise person (make unknown) ────────────────────────────
    const handleAnonymisePerson = async () => {
        if (!selectedId) return
        await anonymisePersonById(selectedId)
        setSelectedId(null)
    }

    // ── Create tree ────────────────────────────────────────────────
    const handleCreateTree = async () => {
        try {
            await createTreeWorkspace(newTreeName)
            setShowCreateTree(false)
            setNewTreeName('')
        } catch (err) {
            console.error('Failed to create tree:', err)
        }
    }

    // ── Create branch ──────────────────────────────────────────────
    const handleCreateBranch = async () => {
        try {
            await createBranchWorkspace(newBranchName, branchType)
            setShowCreateBranch(false)
            setNewBranchName('')
            setBranchType('copy')
        } catch (err: any) {
            console.error('Failed to create branch:', err)
            alert('Error: ' + err.message)
        }
    }


    // ── Undo last change ───────────────────────────────────────────
    const handleUndo = async () => {
        await undo()
    }

    const selectedNode: NetworkNode | null = networkData.nodes.find(n => n.id === selectedId) ?? null

    if (showSplash) {
        return (
            <SplashPage
                onLoginClick={() => {
                    setAuthMode('login')
                    setShowSplash(false)
                }}
                onSignupClick={() => {
                    setAuthMode('signup')
                    setShowSplash(false)
                }}
            />
        )
    }

    // ── Login / Sign up page ───────────────────────────────────────
    if (!authToken) {
        return (
            <LoginPage
                initialMode={authMode}
                onLogin={handleLogin}
                onRegister={handleRegister}
                onBack={() => setShowSplash(true)}
            />
        )
    }

    // ── Main app ───────────────────────────────────────────────────
    return (
        <div style={{
            position: 'fixed', inset: 0,
            display: 'flex', flexDirection: 'column',
            fontFamily: 'Georgia, serif',
        }}>
            
            <Navbar
                treeLogo={treeLogo}
                workspaces={workspaces}
                activeBranchId={activeBranchId}
                isLoading={isLoading}
                nodes={networkData.nodes}
                authUsername={authUsername}
                authEmail={authEmail}
                token={authToken}
                onBranchChange={setActiveBranchId}
                onCreateBranchClick={() => setShowCreateBranch(true)}
                onMergeClick={() => setShowMerge(true)}
                onUndo={handleUndo}
                onDiscoverClick={handleOpenDiscovery}
                onSearchSelect={handleSearchSelect}
                onCreateTreeClick={() => setShowCreateTree(true)}
                onTreeClick={handleFitTreeView}
                onLogout={handleLogout}
            />

            {/* Body */}
            <MainContent
                networkData={networkData}
                selectedId={selectedId}
                selectedNode={selectedNode}
                showAdd={showAdd}
                showEdit={showEdit}
                isLoading={isLoading}
                focusNodeId={focusNodeId}
                fitTreeSignal={fitTreeSignal}
                onSelectPerson={id => {
                    setSelectedId(id)
                    if (!id) {
                        setShowAdd(false)
                        setShowEdit(false)
                    }
                }}
                onRelationshipClick={handleRelationshipClick}
                onAddMember={() => setShowAdd(true)}
                onEditPerson={() => setShowEdit(true)}
                onDeletePerson={handleDeletePerson}
                onAnonymisePerson={handleAnonymisePerson}
                onPlusClick={id => {
                    setSelectedId(id)
                    setShowAdd(true)
                }}
                onAddFirstPerson={() => {
                    setSelectedId(null)
                    setShowAdd(true)
                }}
                onCloseSidebar={() => setSelectedId(null)}
                onEdgeClick={edge => {
                    setSelectedEdge(edge)
                    setShowEditRel(true)
                }}
            />

            {/* Add Member popup */}
            {showAdd && (
                <AddMemberPopup
                    anchorNode={selectedNode}
                    nodes={networkData.nodes}
                    edges={networkData.edges}
                    activeBranchId={activeBranchId}
                    onSubmit={handleAddPerson}
                    onClose={() => setShowAdd(false)}
                />
            )}

            {/* Edit Person popup */}
            {showEdit && selectedNode && (
                <EditPersonPopup
                    node={selectedNode}
                    onSubmit={handleEditPerson}
                    onClose={() => setShowEdit(false)}
                />
            )}

            {/* Edit Relationship popup */}
            {showEditRel && selectedEdge && (
                <EditRelationshipPopup
                    edge={selectedEdge}
                    onSubmit={async (payload) => {
                        await editRelationship(selectedEdge, payload)
                    }}
                    onClose={() => setShowEditRel(false)}
                />
            )}

            {/* Create Tree popup */}
            {showCreateTree && (
                <CreateTreePopup
                    treeName={newTreeName}
                    onTreeNameChange={setNewTreeName}
                    onCreate={handleCreateTree}
                    onClose={() => {
                        setShowCreateTree(false)
                        setNewTreeName('')
                    }}
                />
            )}

            {/* Create Branch popup */}
            {showCreateBranch && (
                <CreateBranchPopup
                    branchName={newBranchName}
                    branchType={branchType}
                    onBranchNameChange={setNewBranchName}
                    onBranchTypeChange={setBranchType}
                    onCreate={handleCreateBranch}
                    onClose={() => {
                        setShowCreateBranch(false)
                        setNewBranchName('')
                        setBranchType('copy')
                    }}
                />
            )}

            {/* Merge modal */}
            {showMerge && (
                <MergeModal
                    workspaces={workspaces}
                    activeBranchId={activeBranchId}
                    authToken={authToken}
                    onClose={() => setShowMerge(false)}
                    onMergeComplete={() => {
                        setShowMerge(false)
                        setActiveBranchId(activeBranchId)
                    }}
                />
            )}

            {/* Record Linkage / Discovery Modal */}
            {showDiscovery && (
                <DiscoveryModal
                    matches={matches}
                    isLoading={isLinkageLoading}
                    error={linkageError}
                    onClose={() => setShowDiscovery(false)}
                    onRunDiscovery={() => activeBranchId && runDiscovery(activeBranchId)}
                />
            )}

        </div>
    )
}
