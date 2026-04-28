// Application Shell Component
// Coordinates auth, data fetching, layout, and wires up all sub-components.

import { useState, useEffect, useCallback, useRef } from 'react'
import './App.css'
import NetworkGraph from './NetworkGraph'
import { PersonSidebar, AddMemberPopup, EditPersonPopup } from './PersonForm'
import { login, register, fetchNetwork, createPerson, updatePerson, deletePerson, anonymisePerson, fetchWorkspaces, createTree, createBranch, undoLastChange } from './api'
import type { NetworkData, NetworkNode, WorkspaceRead } from './api'
import LoginPage from './LoginPage'
import landingBg    from './assets/background.jpg'
import familyTreeImg from './assets/familyTree.png'
import treeLogo from './assets/tree_logo.png'


const C = {
    navBg:    '#122012',
    navBorder:'#0c180c',
    navMuted: '#80a070',
    navActive:'#f5ead0',
    gold:     '#c9a84c',
    goldDark: '#9a7030',
    sidebarBg:     '#fdf8ee',
    sidebarBorder: '#d4c8a8',
    text:          '#2a1e08',
    sidebarMuted:  '#7a6840',
}

// ── Fully reset app state between accounts ────────────────────────
const EMPTY_NETWORK: NetworkData = { nodes: [], edges: [] }

export default function App() {
    const [authToken,        setAuthToken]        = useState<string | null>(null)
    const [authEmail,        setAuthEmail]        = useState<string>('')
    const [authUsername,     setAuthUsername]     = useState<string>('')
    const [showSplash,       setShowSplash]       = useState(true)
    const [workspaces,       setWorkspaces]       = useState<WorkspaceRead[]>([])
    const [activeBranchId,   setActiveBranchId]   = useState<string | null>(null)
    const [networkData,      setNetworkData]      = useState<NetworkData>(EMPTY_NETWORK)
    const [selectedId,       setSelectedId]       = useState<string | null>(null)
    const [showAdd,          setShowAdd]          = useState(false)
    const [showEdit,         setShowEdit]         = useState(false)
    const [showCreateTree,   setShowCreateTree]   = useState(false)
    const [newTreeName,      setNewTreeName]      = useState('')
    const [showCreateBranch, setShowCreateBranch] = useState(false)
    const [newBranchName,    setNewBranchName]    = useState('')
    const [branchType,       setBranchType]       = useState<'empty' | 'copy'>('copy')
    const [isLoading,        setIsLoading]        = useState(true)
    const [authMode, setAuthMode] = useState<'login' | 'signup'>('login')

    // ── Account popup and search state ─────────────────────────────
    const [showUserPopup,  setShowUserPopup]  = useState(false)
    const [searchQuery,    setSearchQuery]    = useState('')
    const [searchResults,  setSearchResults]  = useState<NetworkNode[]>([])
    const searchRef = useRef<HTMLDivElement>(null)
    const userPopupRef = useRef<HTMLDivElement>(null)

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
        setNetworkData(EMPTY_NETWORK)
        setWorkspaces([])
        setActiveBranchId(null)
        setSelectedId(null)
        setShowAdd(false)
        setShowEdit(false)
        setSearchQuery('')
        setSearchResults([])
        setShowUserPopup(false)
        setAuthUsername('')
    }

    // ── Login ──────────────────────────────────────────────────────
    const handleLogin = async (email: string, password: string) => {
        clearAppState()
        const token = await login(email, password)
        setAuthToken(token)
        setAuthEmail(email)
        setAuthUsername(email.split('@')[0])
    }

    // ── Register then auto-login ───────────────────────────────────
    const handleRegister = async (username: string, email: string, password: string) => {
        clearAppState()
        await register(username, email, password)
        const token = await login(email, password)
        setAuthToken(token)
        setAuthEmail(email)
        setAuthUsername(username)
    }

    // ── Logout ─────────────────────────────────────────────────────
    const handleLogout = () => {
        clearAppState()
        setAuthToken(null)
        setAuthEmail('')
        setAuthUsername('')
    }

    // ── Fetch workspaces ───────────────────────────────────────────
    useEffect(() => {
        if (!authToken) {
            setWorkspaces([])
            setActiveBranchId(null)
            setIsLoading(false)
            return
        }
        async function loadWorkspaces() {
            try {
                const ws = await fetchWorkspaces(authToken!)
                setWorkspaces(ws)
                if (ws.length > 0 && ws[0].branches.length > 0) {
                    setActiveBranchId(ws[0].branches[0].id)
                }
            } catch (err) {
                console.error('Failed to fetch workspaces:', err)
            } finally {
                setIsLoading(false)
            }
        }
        loadWorkspaces()
    }, [authToken])

    // ── Fetch graph ────────────────────────────────────────────────
    const loadGraph = useCallback(async () => {
        if (!authToken || !activeBranchId) return
        setIsLoading(true)
        try {
            const data = await fetchNetwork(authToken, activeBranchId)
            setNetworkData(data)
        } catch (err) {
            console.error('Failed to fetch network:', err)
        } finally {
            setIsLoading(false)
        }
    }, [authToken, activeBranchId])

    useEffect(() => { loadGraph() }, [loadGraph])

    // ── Search ─────────────────────────────────────────────────────
    useEffect(() => {
        if (!searchQuery.trim()) { setSearchResults([]); return }
        const q = searchQuery.toLowerCase()
        setSearchResults(
            networkData.nodes.filter(n => n.label.toLowerCase().includes(q)).slice(0, 8)
        )
    }, [searchQuery, networkData.nodes])

    // Close search dropdown when clicking outside
    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
                setSearchResults([])
                setSearchQuery('')
            }
        }
        document.addEventListener('mousedown', handler)
        return () => document.removeEventListener('mousedown', handler)
    }, [])

    // Close user popup when clicking outside
    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (userPopupRef.current && !userPopupRef.current.contains(e.target as Node)) {
                setShowUserPopup(false)
            }
        }
        document.addEventListener('mousedown', handler)
        return () => document.removeEventListener('mousedown', handler)
    }, [])

    const handleSearchSelect = (node: NetworkNode) => {
        setSelectedId(node.id)
        setSearchResults([])
        setSearchQuery('')
    }

    // ── Add person ─────────────────────────────────────────────────
    const handleAddPerson = async (payload: {
        first_name: string; last_name: string
        birth_date: string | null; death_date?: string | null
        gender: string; branch_id: string
        relationship: 'spouse' | 'child' | 'parent' | 'sibling' | 'half_sibling'
        shared_parent_id?: string
        coparent_id?: string
        child_type?: 'Biological' | 'Adopted' | 'Stepchild' | 'Foster'
    }) => {
        if (!authToken || !activeBranchId) throw new Error('Not authenticated')
        const finalPayload = { ...payload, branch_id: activeBranchId }
        await createPerson(finalPayload, selectedId, authToken)
        await loadGraph()
    }

    // ── Edit person ────────────────────────────────────────────────
    const handleEditPerson = async (payload: {
        first_name: string; last_name: string
        birth_date: string | null; death_date?: string | null; gender: string
        details?: Record<string, any>
    }) => {
        if (!authToken || !selectedId) throw new Error('Not authenticated')
        await updatePerson(selectedId, payload, authToken)
        await loadGraph()
    }

    // ── Delete person ──────────────────────────────────────────────
    const handleDeletePerson = async () => {
        if (!authToken || !selectedId) return
        try {
            await deletePerson(selectedId, authToken)
            setSelectedId(null)
            await loadGraph()
        } catch (err) {
            console.error('Failed to delete person:', err)
        }
    }

    // ── Anonymise person (make unknown) ────────────────────────────
    const handleAnonymisePerson = async () => {
        if (!authToken || !selectedId) return
        try {
            await anonymisePerson(selectedId, authToken)
            setSelectedId(null)
            await loadGraph()
        } catch (err) {
            console.error('Failed to anonymise person:', err)
        }
    }

    // ── Create tree ────────────────────────────────────────────────
    const handleCreateTree = async () => {
        if (!authToken || !newTreeName.trim()) return
        try {
            const newTree = await createTree({ name: newTreeName.trim() }, authToken)
            setWorkspaces(prev => [...prev, newTree])
            if (newTree.branches && newTree.branches.length > 0) {
                setActiveBranchId(newTree.branches[0].id)
            }
            setShowCreateTree(false)
            setNewTreeName('')
        } catch (err) {
            console.error('Failed to create tree:', err)
        }
    }

    // ── Create branch ──────────────────────────────────────────────
    const handleCreateBranch = async () => {
        if (!authToken) { alert('Error: Not logged in'); return }
        if (!activeBranchId) { alert('Error: No branch selected'); return }
        if (!newBranchName.trim()) { alert('Please enter a name for the branch'); return }

        const currentTree = workspaces.find(ws => ws.branches.some(b => b.id === activeBranchId))
        if (!currentTree) { alert('Could not find the current tree'); return }

        try {
            const payload: { name: string; copy_from?: string } = { name: newBranchName.trim() }
            if (branchType === 'copy') payload.copy_from = activeBranchId

            const newBranch = await createBranch(currentTree.id, payload, authToken)
            setWorkspaces(prev => prev.map(ws =>
                ws.id === currentTree.id
                    ? { ...ws, branches: [...ws.branches, newBranch] }
                    : ws
            ))
            setActiveBranchId(newBranch.id)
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
        if (!authToken || !activeBranchId) return
        try {
            await undoLastChange(activeBranchId, authToken)
            await loadGraph()
        } catch (err: any) {
            alert('Could not undo: ' + err.message)
        }
    }

    const selectedNode: NetworkNode | null = networkData.nodes.find(n => n.id === selectedId) ?? null

    // ── Splash screen ──────────────────────────────────────────────
    if (showSplash) {
    return (
        <div className="splash-page" style={{ backgroundImage: `url(${landingBg})` }}>
            <div className="top-nav">
                <a href="#about" className="top-nav-link">About</a>
                <a href="#guide" className="top-nav-link">Guide</a>

                <button
                    className="top-signup-button"
                    onClick={() => {
                        setAuthMode('login')
                        setShowSplash(false)
                    }}
                >
                    Log In
                </button>
            </div>

            <section className="splash-content">
                <div className="splash-left">
                    <h1 className="splash-title">
                        Family means no one gets left behind or forgotten...
                    </h1>

                    <p className="splash-subtitle">
                        Discover, build and explore your family history in one place.
                    </p>

                    <button
                        className="start-tree-button"
                        onClick={() => {
                            setAuthMode('signup')
                            setShowSplash(false)
                        }}
                    >
                        Start Your Tree
                    </button>
                </div>

                <div className="splash-right">
                    <div className="tree-wrap">
                        <div className="tree-glow" />
                        <img
                            src={familyTreeImg}
                            alt="Family tree"
                            className="splash-tree-image"
                        />
                    </div>
                </div>
            </section>

            <section id="about" className="about-section">
                <div className="about-card">
                    <h2>About Ancestral Heritage</h2>

                    <p>
                        Ancestral Heritage is a family tree platform designed to help users create,
                        explore and maintain their family history in a simple and visual way.
                        The system allows users to build family trees, add relatives, manage
                        personal information and represent family relationships clearly.
                    </p>

                    <p>
                        The platform focuses on flexibility, because real family histories are often
                        incomplete or complex. Users can work with missing or unknown information, create
                        different branches, copy existing branches and continue developing their
                        tree without losing previous versions.
                    </p>

                    <p>
                        The main goal of the system is to provide a convenient digital space where
                        people can organize family trees, understand connections between
                        generations and keep important information available for the future.
                    </p>
                </div>
            </section>

            <section id="guide" className="guide-section">
                <div className="guide-card">
                    <h2>How to Use the Platform</h2>

                    <p>
                        To begin, create an account or log in to your existing profile. Once inside,
                        you can create a new family tree and start adding people to it.
                    </p>

                    <p>
                        Each person can be connected through relationships such as parent, child,
                        spouse, sibling, half-sibling. You can edit, update or remove individuals at any time.
                    </p>

                    <p>
                        The platform also allows you to create multiple branches. You can copy
                        existing branches or start new ones from scratch, making it easier to
                        explore different versions of your family history.  Users can also work on separate 
                        sub-trees independently and later merge them into one complete family tree.
                        This is useful when different parts of the family are researched separately or when
                        users want to organize complex family information step by step.
                    </p>

                    <p>
                        Use the search bar to quickly find individuals in your tree and navigate
                        through generations more efficiently. Click on a person in the tree to open a side panel with all available
                        information. From this panel, users can view personal details, edit information,
                        add relatives, anonymise a person or remove them from the tree.
                    </p>
                </div>
            </section>
            <a href="#" className="back-to-top-button" aria-label="Back to top">
               ↑
            </a>
        </div>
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
            {/* NAVBAR */}
            <div style={{
                background: C.navBg, flexShrink: 0,
                padding: '0 28px', height: 64,
                display: 'flex', alignItems: 'center', gap: 28,
                borderBottom: `2px solid ${C.navBorder}`,
                boxShadow: '0 3px 14px rgba(0,0,0,0.5)', zIndex: 20,
            }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginRight: 20 }}>
                    <div style={{
                        width: 40, height: 40, borderRadius: 8, overflow: 'hidden',
                        border: `1px solid ${C.gold}`,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        background: C.goldDark,
                    }}>
                        <img src={treeLogo} style={{width:'100%',height:'100%',objectFit:'cover'}} />
                    </div>
                    <div style={{
                        fontWeight: 700, fontSize: 17, color: C.navActive,
                        display: 'flex', alignItems: 'center', gap: 12,
                    }}>
                        Ancestral Heritage

                        {/* Workspace Selector Dropdown */}
                        <select
                            value={activeBranchId || ''}
                            onChange={e => setActiveBranchId(e.target.value)}
                            style={{
                                background: 'transparent', color: C.gold,
                                border: `1px solid ${C.navMuted}`, borderRadius: 4,
                                padding: '4px 8px', fontSize: 14,
                                fontFamily: 'Georgia, serif', cursor: 'pointer', outline: 'none',
                            }}
                            disabled={isLoading || workspaces.length === 0}
                        >
                            {workspaces.length === 0 ? (
                                <option value="" disabled>
                                    {isLoading ? 'Loading workspaces...' : 'No Tree Available'}
                                </option>
                            ) : (
                                workspaces.map(ws => (
                                    <optgroup key={ws.id} label={ws.name}>
                                        {ws.branches.map(b => (
                                            <option key={b.id} value={b.id} style={{ background: C.navBg, color: C.navActive }}>
                                                {b.name}
                                            </option>
                                        ))}
                                    </optgroup>
                                ))
                            )}
                        </select>

                        {/* Create Branch Button */}
                        <button
                            onClick={() => setShowCreateBranch(true)}
                            disabled={workspaces.length === 0}
                            style={{
                                background: 'transparent', border: `1px solid ${C.navMuted}`,
                                borderRadius: 4, color: C.navMuted, fontSize: 12,
                                padding: '4px 8px', cursor: workspaces.length === 0 ? 'not-allowed' : 'pointer',
                                fontFamily: 'Georgia, serif',
                            }}>
                            + Branch
                        </button>

                        <button
                            onClick={handleUndo}
                            disabled={isLoading || !activeBranchId}
                            style={{
                                background: 'transparent', border: `1px solid ${C.navMuted}`,
                                borderRadius: 4, color: C.navMuted, fontSize: 12,
                                padding: '4px 8px', cursor: (isLoading || !activeBranchId) ? 'not-allowed' : 'pointer',
                                fontFamily: 'Georgia, serif',
                            }}>
                            ⟲ Undo
                        </button>
                    </div>
                </div>

                <button style={{
                    background: 'none', border: 'none', cursor: 'pointer',
                    color: C.navActive, fontSize: 14, fontWeight: 600,
                    borderBottom: `2px solid ${C.gold}`,
                    padding: '20px 6px', fontFamily: 'Georgia, serif',
                }}>Tree</button>

                <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 14 }}>

                    {/* Search bar with dropdown */}
                    <div ref={searchRef} style={{ position: 'relative' }}>
                        <div style={{
                            display: 'flex', alignItems: 'center', gap: 8,
                            background: 'rgba(0,0,0,0.3)', borderRadius: 20, padding: '6px 16px',
                            border: '1px solid rgba(255,255,255,0.08)',
                        }}>
                            <svg width="14" height="14" viewBox="0 0 14 14" fill="none"
                                stroke={C.navMuted} strokeWidth="1.6" strokeLinecap="round">
                                <circle cx="5.5" cy="5.5" r="4" />
                                <line x1="9" y1="9" x2="13" y2="13" />
                            </svg>
                            <input
                                value={searchQuery}
                                onChange={e => setSearchQuery(e.target.value)}
                                placeholder="Search ancestors…"
                                style={{
                                    background: 'none', border: 'none', outline: 'none',
                                    color: C.navActive, fontSize: 13, width: 160,
                                    fontFamily: 'Georgia, serif',
                                }}
                            />
                            {searchQuery && (
                                <button onClick={() => { setSearchQuery(''); setSearchResults([]) }}
                                    style={{ background: 'none', border: 'none', color: C.navMuted, cursor: 'pointer', fontSize: 14, padding: 0 }}>
                                    ✕
                                </button>
                            )}
                        </div>

                        {/* Search results dropdown */}
                        {searchResults.length > 0 && (
                            <div style={{
                                position: 'absolute', top: '110%', right: 0,
                                background: C.sidebarBg, borderRadius: 10,
                                boxShadow: '0 8px 30px rgba(0,0,0,0.25)',
                                border: `1px solid ${C.sidebarBorder}`,
                                minWidth: 240, zIndex: 100, overflow: 'hidden',
                            }}>
                                {searchResults.map(node => (
                                    <div key={node.id}
                                        onClick={() => handleSearchSelect(node)}
                                        style={{
                                            padding: '10px 14px', cursor: 'pointer',
                                            borderBottom: `1px solid ${C.sidebarBorder}`,
                                            color: C.text, fontSize: 14,
                                            fontFamily: 'Georgia, serif',
                                        }}
                                        onMouseEnter={e => (e.currentTarget.style.background = '#f0e8d8')}
                                        onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                                    >
                                        <div style={{ fontWeight: 600 }}>{node.label}</div>
                                        {node.birth_year && (
                                            <div style={{ fontSize: 11, color: C.sidebarMuted, marginTop: 2 }}>
                                                b. {node.birth_year}{node.death_year ? ` — d. ${node.death_year}` : ''}
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Add Tree Button */}
                    <button
                        onClick={() => setShowCreateTree(true)}
                        style={{
                            background: C.goldDark, border: 'none',
                            borderRadius: 20, color: '#fff',
                            fontSize: 12, cursor: 'pointer', padding: '6px 12px',
                            fontFamily: 'Georgia, serif', fontWeight: 'bold',
                        }}>
                        + New Tree
                    </button>

                    {/* User avatar that opens account popup */}
                    <div ref={userPopupRef} style={{ position: 'relative' }}>
                        <div
                            onClick={() => setShowUserPopup(v => !v)}
                            style={{
                                width: 36, height: 36, borderRadius: '50%',
                                background: C.goldDark, display: 'flex', alignItems: 'center', justifyContent: 'center',
                                fontSize: 15, fontWeight: 700, color: '#fff', cursor: 'pointer',
                                border: showUserPopup ? `2px solid ${C.gold}` : '2px solid transparent',
                            }}>
                            {authUsername ? authUsername.charAt(0).toUpperCase() : 'A'}
                        </div>

                        {/* Account popup */}
                        {showUserPopup && (
                            <div style={{
                                position: 'absolute', top: '120%', right: 0,
                                background: C.sidebarBg, borderRadius: 12,
                                boxShadow: '0 8px 30px rgba(0,0,0,0.25)',
                                border: `1px solid ${C.sidebarBorder}`,
                                width: 220, zIndex: 100, overflow: 'hidden',
                            }}>
                                <div style={{ height: 4, background: C.gold }} />
                                <div style={{ padding: '16px 16px 8px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                        <div style={{
                                            width: 44, height: 44, borderRadius: '50%',
                                            background: C.goldDark, flexShrink: 0,
                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                            fontSize: 18, fontWeight: 700, color: '#fff',
                                        }}>
                                            {authUsername ? authUsername.charAt(0).toUpperCase() : 'A'}
                                        </div>
                                        <div>
                                            <div style={{ fontSize: 14, color: '#000000', fontWeight: 700, fontFamily: 'Georgia, serif' }}>
                                                {authUsername || authEmail.split('@')[0]}
                                            </div>
                                            <div style={{ fontSize: 12, color: C.goldDark, fontFamily: 'Georgia, serif', marginTop: 2 }}>
                                                {authEmail}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                <div style={{ height: 1, background: C.sidebarBorder, margin: '8px 0' }} />
                                <div style={{ padding: '4px 8px 12px' }}>
                                    <button
                                        onClick={handleLogout}
                                        style={{
                                            width: '100%', padding: '7px 10px', borderRadius: 6, fontSize: 12,
                                            fontFamily: 'Georgia, serif', background: 'rgba(138,58,58,0.10)',
                                            color: '#8a3a3a', border: '1px solid rgba(138,58,58,0.35)',
                                            cursor: 'pointer', textAlign: 'left', fontWeight: 700,
                                        }}>
                                        ← Log out
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Body */}
            <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>

                {/* Person sidebar */}
                {selectedNode && !showAdd && !showEdit && (
                    <PersonSidebar
                        key={selectedNode.id}
                        node={selectedNode}
                        onClose={() => setSelectedId(null)}
                        onAddMember={() => setShowAdd(true)}
                        onEdit={() => setShowEdit(true)}
                        onDelete={handleDeletePerson}
                        onAnonymise={handleAnonymisePerson}
                    />
                )}

                {/* treeUI */}
                <NetworkGraph
                    nodes={networkData.nodes}
                    edges={networkData.edges}
                    selectedId={selectedId}
                    isLoading={isLoading}
                    onNodeSelect={id => {
                        setSelectedId(id)
                        if (!id) { setShowAdd(false); setShowEdit(false) }
                    }}
                    onPlusClick={id => { setSelectedId(id); setShowAdd(true) }}
                    onAddFirstPerson={() => { setSelectedId(null); setShowAdd(true) }}
                />
            </div>

            {/* Add Member popup */}
            {showAdd && (
                <AddMemberPopup
                    anchorNode={selectedNode}
                    nodes={networkData.nodes}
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

            {/* Create Tree popup */}
            {showCreateTree && (
                <div style={{
                    position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.6)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
                }}>
                    <div style={{
                        background: '#1a2e1a', padding: 24, borderRadius: 8, width: 300,
                        display: 'flex', flexDirection: 'column', gap: 16, border: `1px solid ${C.goldDark}`,
                    }}>
                        <h3 style={{ margin: 0, color: '#fff', fontSize: 18 }}>Create New Tree</h3>
                        <input
                            type="text" placeholder="Tree Name" value={newTreeName}
                            onChange={e => setNewTreeName(e.target.value)}
                            style={{ padding: 8, borderRadius: 4, border: '1px solid #4a634a', background: '#122012', color: '#fff' }}
                        />
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                            <button onClick={() => { setShowCreateTree(false); setNewTreeName('') }}
                                style={{ padding: '6px 12px', background: 'none', border: '1px solid rgba(255,255,255,0.2)', color: '#ccc', borderRadius: 4, cursor: 'pointer' }}>
                                Cancel
                            </button>
                            <button onClick={handleCreateTree}
                                style={{ padding: '6px 12px', background: C.gold, color: '#fff', border: 'none', borderRadius: 4, cursor: 'pointer', fontWeight: 'bold' }}>
                                Create
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Create Branch popup */}
            {showCreateBranch && (
                <div style={{
                    position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.6)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
                }}>
                    <div style={{
                        background: '#1a2e1a', padding: 24, borderRadius: 8, width: 300,
                        display: 'flex', flexDirection: 'column', gap: 16, border: `1px solid ${C.goldDark}`,
                    }}>
                        <h3 style={{ margin: 0, color: '#fff', fontSize: 18 }}>Create New Branch</h3>
                        <input
                            type="text" placeholder="Branch Name" value={newBranchName}
                            onChange={e => setNewBranchName(e.target.value)}
                            style={{ padding: 8, borderRadius: 4, border: '1px solid #4a634a', background: '#122012', color: '#fff' }}
                        />
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            <div style={{ display: 'flex', gap: 16 }}>
                                <label style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#ccc', fontSize: 14, cursor: 'pointer' }}>
                                    <input type="radio" name="branchType" value="copy" checked={branchType === 'copy'} onChange={() => setBranchType('copy')} style={{ accentColor: C.gold }} />
                                    Copy current branch
                                </label>
                                <label style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#ccc', fontSize: 14, cursor: 'pointer' }}>
                                    <input type="radio" name="branchType" value="empty" checked={branchType === 'empty'} onChange={() => setBranchType('empty')} style={{ accentColor: C.gold }} />
                                    Start empty
                                </label>
                            </div>
                            <span style={{ fontSize: 12, color: C.navMuted, fontStyle: 'italic' }}>
                                {branchType === 'copy' ? 'Clones all people and relations into a new workspace.' : 'Starts with a completely blank canvas.'}
                            </span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                            <button onClick={() => { setShowCreateBranch(false); setNewBranchName(''); setBranchType('copy') }}
                                style={{ padding: '6px 12px', background: 'none', border: '1px solid rgba(255,255,255,0.2)', color: '#ccc', borderRadius: 4, cursor: 'pointer' }}>
                                Cancel
                            </button>
                            <button onClick={handleCreateBranch}
                                style={{ padding: '6px 12px', background: C.gold, color: '#fff', border: 'none', borderRadius: 4, cursor: 'pointer', fontWeight: 'bold' }}>
                                Create
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}