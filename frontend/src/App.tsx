import { useState, useEffect } from 'react'
import './App.css'
import { AddMemberPopup, EditPersonPopup, EditRelationshipPopup } from './PersonForm'
import { deleteBranch, deleteTree, clearBranch } from './api'
import type { NetworkNode, NetworkEdge } from './api'
import LoginPage from './LoginPage'
import treeLogo from './assets/tree_logo.png'
import SplashPage from './components/landing/SplashPage'
import CreateTreePopup from './components/popups/CreateTreePopup'
import CreateBranchPopup from './components/popups/CreateBranchPopup'
import MergeModal from './components/nav/MergeModal'
import Navbar from './components/nav/Navbar'
import MainContent from './components/layout/MainContent'
import AdminPage from './AdminPage'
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
    const [treeError,        setTreeError]        = useState('')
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
        isAdmin,
        authMode,
        setAuthMode,
        handleLogin,
        handleRegister,
        handleLogout,
    } = useAuth(clearAppState)

    // ── Session expiry check ───────────────────────────────────────
    useEffect(() => {
        if (!authToken) return
        const checkExpiry = () => {
            try {
                const payload = JSON.parse(atob(authToken.split('.')[1]))
                if (payload.exp * 1000 < Date.now()) {
                    handleLogout()
                }
            } catch {
                handleLogout()
            }
        }
        checkExpiry()
        const interval = setInterval(checkExpiry, 30000)
        return () => clearInterval(interval)
    }, [authToken])

    const {
        workspaces,
        activeBranchId,
        setActiveBranchId,
        isWorkspaceLoading,
        userRole,
        createTreeWorkspace,
        createBranchWorkspace,
        reloadWorkspaces,
    } = useWorkspace(authToken)

    const {
        networkData,
        isNetworkLoading,
        reloadNetwork,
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

    // ── Admin redirect ─────────────────────────────────────────────
    if (authToken && isAdmin) {
        return <AdminPage token={authToken} onLogout={handleLogout} username={authUsername} email={authEmail} />
    }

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
        if (!newTreeName.trim()) {
            setTreeError('Tree name is required')
            return
        }

        try {
            await createTreeWorkspace(newTreeName.trim())
            setShowCreateTree(false)
            setNewTreeName('')
            setTreeError('')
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

    const handleDeleteBranch = async () => {
    if (!activeWorkspace || !activeBranchId || !authToken) return

    if (!confirm('Are you sure you want to delete this branch?')) return

    try {
        const nextBranch =
            activeWorkspace.branches.find(
                branch =>
                    branch.id !== activeBranchId &&
                    ['main', 'master'].includes(branch.name.toLowerCase())
            ) ??
            activeWorkspace.branches.find(branch => branch.id !== activeBranchId)

        await deleteBranch(activeWorkspace.id, activeBranchId, authToken)
        await reloadWorkspaces(nextBranch?.id ?? null)
    } catch (err: any) {
        console.error('Failed to delete branch:', err)
        alert('Error: ' + err.message)
    }
}

    const handleClearBranch = async () => {
        if (!activeWorkspace || !activeBranchId || !authToken) return

        if (!confirm('Are you sure you want to clear this branch?')) return

        try {
            await clearBranch(activeWorkspace.id, activeBranchId, authToken)
            await reloadWorkspaces(activeBranchId)
            await reloadNetwork()
        } catch (err: any) {
            console.error('Failed to clear branch:', err)
            alert('Error: ' + err.message)
        }
    }

    const handleDeleteTree = async () => {
        if (!activeWorkspace || !authToken) return

        if (!confirm('Are you sure you want to delete this tree?')) return

        try {
            await deleteTree(activeWorkspace.id, authToken)
            await reloadWorkspaces(null)
        } catch (err: any) {
            console.error('Failed to delete tree:', err)
            alert('Error: ' + err.message)
        }
    }

    const activeWorkspace = workspaces.find(workspace =>
        workspace.branches.some(branch => branch.id === activeBranchId)
    )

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
                userRole={userRole}
                onBranchChange={setActiveBranchId}
                onCreateBranchClick={() => setShowCreateBranch(true)}
                onMergeClick={() => setShowMerge(true)}
                onUndo={handleUndo}
                onDeleteBranch={handleDeleteBranch}
                onClearBranch={handleClearBranch}
                onDeleteTree={handleDeleteTree}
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

                onEditRelationship={(edge) => {
                    setSelectedEdge(edge)
                    setShowEditRel(true)
                }}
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
                    error={treeError}
                    onTreeNameChange={(value) => {
                        setNewTreeName(value)
                        setTreeError('')
                    }}
                    onCreate={handleCreateTree}
                    onClose={() => {
                        setShowCreateTree(false)
                        setNewTreeName('')
                        setTreeError('')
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
