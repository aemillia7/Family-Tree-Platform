// Application Shell Component
// Coordinates auth, data fetching, layout, and wires up all sub-components.

import { useState, useEffect, useCallback } from 'react'
import './App.css'
import NetworkGraph from './NetworkGraph'
import { PersonSidebar, AddMemberPopup, EditPersonPopup } from './PersonForm'
import { login, register, fetchNetwork, createPerson, updatePerson, fetchWorkspaces, createTree, createBranch } from './api'
import type { NetworkData, WorkspaceRead } from './api'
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
}

export default function App() {
    const [authToken,   setAuthToken]   = useState<string | null>(null)
    const [showSplash,  setShowSplash]  = useState(true)
    const [workspaces,  setWorkspaces]  = useState<WorkspaceRead[]>([])
    const [activeBranchId, setActiveBranchId] = useState<string | null>(null)
    const [networkData, setNetworkData] = useState<NetworkData>({ nodes: [], edges: [] })
    const [selectedId,  setSelectedId]  = useState<string | null>(null)
    const [showAdd,     setShowAdd]     = useState(false)
    const [showEdit,    setShowEdit]    = useState(false)
    const [showCreateTree, setShowCreateTree] = useState(false)
    const [newTreeName, setNewTreeName] = useState('')
    const [showCreateBranch, setShowCreateBranch] = useState(false)
    const [newBranchName, setNewBranchName] = useState('')
    const [branchType, setBranchType] = useState<'empty' | 'copy'>('copy')
    const [isLoading,   setIsLoading]   = useState(true)

    // ── Login ──────────────────────────────────────────────────────
    const handleLogin = async (email: string, password: string) => {
        const token = await login(email, password)
        setAuthToken(token)
    }

    // ── Register then auto-login ───────────────────────────────────
    const handleRegister = async (username: string, email: string, password: string) => {
        await register(username, email, password)
        const token = await login(email, password)
        setAuthToken(token)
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

    // ── Add person ─────────────────────────────────────────────────
    const handleAddPerson = async (payload: {
        first_name: string; last_name: string
        birth_year: number | null; gender: string; branch_id: string
        relationship: string
        shared_parent_id?: string
        coparent_id?: string
        child_type?: string
    }) => {
        if (!authToken || !activeBranchId) throw new Error('Not authenticated')
        // Automatically override branch_id with the active one ensuring context safety
        const finalPayload = { ...payload, branch_id: activeBranchId }
        await createPerson(finalPayload, selectedId, authToken)
        await loadGraph()
    }

    // ── Edit person ────────────────────────────────────────────────
    const handleEditPerson = async (payload: {
        first_name: string; last_name: string
        birth_year: number | null; gender: string
        details?: Record<string, any> 
    }) => {
        if (!authToken || !selectedId) throw new Error('Not authenticated')
        await updatePerson(selectedId, payload, authToken)
        await loadGraph()
    }

    // ── Create tree ────────────────────────────────────────────────
    const handleCreateTree = async () => {
        if (!authToken || !newTreeName.trim()) return
        try {
            const newTree = await createTree({ name: newTreeName.trim() }, authToken)
            // Append the new tree to the workspaces state
            setWorkspaces(prev => [...prev, newTree])
            
            // Instantly switch context by setting the active branch to the newly created master branch
            if (newTree.branches && newTree.branches.length > 0) {
                setActiveBranchId(newTree.branches[0].id)
            }
            
            // Close the modal and reset the input
            setShowCreateTree(false)
            setNewTreeName('')
        } catch (err) {
            console.error('Failed to create tree:', err)
        }
    }

    const handleCreateBranch = async () => {
        // 1. Check: Sind alle Daten im State vorhanden?
        if (!authToken) { alert("Fehler: Nicht eingeloggt"); return; }
        if (!activeBranchId) { alert("Fehler: Kein Branch im Dropdown ausgewählt"); return; }
        if (!newBranchName.trim()) { alert("Bitte gib einen Namen für den Branch ein"); return; }
        
        // 2. Check: Finden wir den dazugehörigen Tree?
        const currentTree = workspaces.find(ws => ws.branches.some(b => b.id === activeBranchId));
        if (!currentTree) { 
            alert("Logik-Fehler: Der aktuelle Tree zum Branch " + activeBranchId + " wurde nicht gefunden."); 
            return; 
        }

        try {
            // Log the selected branch type for future backend API integration
            console.log("Branch Type selected:", branchType, "Copying from:", activeBranchId);

            // Set up payload with optional copy_from based on user selection
            const payload: { name: string; copy_from?: string } = { name: newBranchName.trim() };
            if (branchType === 'copy') {
                payload.copy_from = activeBranchId;
            }

            // 3. API Call
            const newBranch = await createBranch(currentTree.id, payload, authToken);
            
            // Immutably update the workspaces state
            setWorkspaces(prev => prev.map(ws => 
                ws.id === currentTree.id 
                    ? { ...ws, branches: [...ws.branches, newBranch] } 
                    : ws
            ));
            
            setActiveBranchId(newBranch.id);
            setShowCreateBranch(false);
            setNewBranchName('');
            setBranchType('copy'); // Reset to default
            
        } catch (err: any) {
            // 4. Backend-Fehler sichtbar machen!
            console.error('Failed to create branch:', err);
            alert("Backend API Fehler: " + err.message);
        }
    }

    const selectedNode = networkData.nodes.find(n => n.id === selectedId) ?? null

    // ── Splash screen ──────────────────────────────────────────────
    if (showSplash) {
        return (
            <div className="splash-screen" style={{ backgroundImage: `url(${landingBg})` }}>
                <div className="top-nav">
                    <a href="#about" className="top-nav-link">About</a>
                    <a href="#guide" className="top-nav-link">Guide</a>
                    <button className="top-signup-button">Sign Up</button>
                </div>
                <div className="splash-content">
                    <div className="splash-left">
                        <h1 className="splash-title">
                            Family means no one gets left behind or forgotten...
                        </h1>
                        <p className="splash-subtitle">
                            Discover, build, and explore your family history in one place.
                        </p>
                        <button className="start-tree-button" onClick={() => setShowSplash(false)}>
                            Start Your Tree
                        </button>
                    </div>
                    <div className="splash-right">
                        <div className="tree-wrap">
                            <div className="tree-glow" />
                            <img src={familyTreeImg} alt="Family tree" className="splash-tree-image" />
                        </div>
                    </div>
                </div>
            </div>
        )
    }

    // ── Login / Sign up page ───────────────────────────────────────
    if (!authToken) {
        return (
            <LoginPage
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
                        {
                            <img src={treeLogo} style={{width:'100%',height:'100%',objectFit:'cover'}} />
                        }
                    </div>
                    <div style={{
                        fontWeight: 700, fontSize: 17, color: C.navActive,
                        display: 'flex', alignItems: 'center', gap: 12
                    }}>
                        Ancestral Heritage
                        
                        {/* Workspace Selector Dropdown */}
                        <select
                            value={activeBranchId || ''}
                            onChange={e => setActiveBranchId(e.target.value)}
                            style={{
                                background: 'transparent',
                                color: C.gold,
                                border: `1px solid ${C.navMuted}`,
                                borderRadius: 4,
                                padding: '4px 8px',
                                fontSize: 14,
                                fontFamily: 'Georgia, serif',
                                cursor: 'pointer',
                                outline: 'none'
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
                                background: 'transparent',
                                border: `1px solid ${C.navMuted}`,
                                borderRadius: 4,
                                color: C.navMuted,
                                fontSize: 12,
                                padding: '4px 8px',
                                cursor: workspaces.length === 0 ? 'not-allowed' : 'pointer',
                                fontFamily: 'Georgia, serif'
                            }}>
                            + Branch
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
                    {/* Search */}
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
                        <span style={{ fontSize: 13, color: C.navMuted }}>Search ancestors…</span>
                    </div>
                    {/* Add Tree Button */}
                    <button
                        onClick={() => setShowCreateTree(true)}
                        style={{
                            background: C.goldDark, border: 'none',
                            borderRadius: 20, color: '#fff',
                            fontSize: 12, cursor: 'pointer', padding: '6px 12px',
                            fontFamily: 'Georgia, serif', fontWeight: 'bold'
                        }}>
                        + New Tree
                    </button>
                    <span style={{ fontSize: 21, color: C.navMuted, cursor: 'pointer' }}>⚙️</span>
                    {/* Log out (temporary, will move to account popup once/if implemented) */}
                    <button
                        onClick={() => setAuthToken(null)}
                        style={{
                            background: 'none', border: `1px solid ${C.navMuted}`,
                            borderRadius: 8, color: C.navMuted,
                            fontSize: 12, cursor: 'pointer', padding: '6px 12px',
                            fontFamily: 'Georgia, serif',
                        }}>
                        Log out
                    </button>
                    <div style={{
                        width: 36, height: 36, borderRadius: '50%',
                        background: C.goldDark, display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: 15, fontWeight: 700, color: '#fff', cursor: 'pointer',
                    }}>A</div>
                </div>
            </div>

            {/* Body */}
            <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>

                {/* Person sidebar */}
                {selectedNode && !showAdd && !showEdit && (
                    <PersonSidebar
                        node={selectedNode}
                        onClose={() => setSelectedId(null)}
                        onAddMember={() => setShowAdd(true)}
                        onEdit={() => setShowEdit(true)}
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
                    onAddFirstPerson={() => { setSelectedId(null); setShowAdd(true); }}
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
                    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000
                }}>
                    <div style={{
                        background: '#1a2e1a', padding: 24, borderRadius: 8, width: 300,
                        display: 'flex', flexDirection: 'column', gap: 16, border: `1px solid ${C.goldDark}`
                    }}>
                        <h3 style={{ margin: 0, color: '#fff', fontSize: 18 }}>Create New Tree</h3>
                        <input 
                            type="text" 
                            placeholder="Tree Name" 
                            value={newTreeName}
                            onChange={e => setNewTreeName(e.target.value)}
                            style={{ 
                                padding: 8, borderRadius: 4, border: '1px solid #4a634a',
                                background: '#122012', color: '#fff'
                            }}
                        />
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                            <button 
                                onClick={() => { setShowCreateTree(false); setNewTreeName(''); }} 
                                style={{ 
                                    padding: '6px 12px', background: 'none', border: '1px solid rgba(255,255,255,0.2)', 
                                    color: '#ccc', borderRadius: 4, cursor: 'pointer' 
                                }}>
                                Cancel
                            </button>
                            <button 
                                onClick={handleCreateTree} 
                                style={{ 
                                    padding: '6px 12px', background: C.gold, color: '#fff', 
                                    border: 'none', borderRadius: 4, cursor: 'pointer', fontWeight: 'bold' 
                                }}>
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
                    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000
                }}>
                    <div style={{
                        background: '#1a2e1a', padding: 24, borderRadius: 8, width: 300,
                        display: 'flex', flexDirection: 'column', gap: 16, border: `1px solid ${C.goldDark}`
                    }}>
                        <h3 style={{ margin: 0, color: '#fff', fontSize: 18 }}>Create New Branch</h3>
                        <input 
                            type="text" 
                            placeholder="Branch Name" 
                            value={newBranchName}
                            onChange={e => setNewBranchName(e.target.value)}
                            style={{ 
                                padding: 8, borderRadius: 4, border: '1px solid #4a634a',
                                background: '#122012', color: '#fff'
                            }}
                        />

                        {/* Branch Type Selection */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
                            <div style={{ display: 'flex', gap: 16 }}>
                                <label style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#ccc', fontSize: 14, cursor: 'pointer' }}>
                                    <input 
                                        type="radio" 
                                        name="branchType" 
                                        value="copy" 
                                        checked={branchType === 'copy'} 
                                        onChange={() => setBranchType('copy')}
                                        style={{ accentColor: C.gold }}
                                    />
                                    Copy current branch
                                </label>
                                <label style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#ccc', fontSize: 14, cursor: 'pointer' }}>
                                    <input 
                                        type="radio" 
                                        name="branchType" 
                                        value="empty" 
                                        checked={branchType === 'empty'} 
                                        onChange={() => setBranchType('empty')}
                                        style={{ accentColor: C.gold }}
                                    />
                                    Start empty
                                </label>
                            </div>
                            <span style={{ fontSize: 12, color: C.navMuted, fontStyle: 'italic' }}>
                                {branchType === 'copy' 
                                    ? "Clones all people and relations into a new workspace." 
                                    : "Starts with a completely blank canvas."}
                            </span>
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                            <button 
                                onClick={() => { setShowCreateBranch(false); setNewBranchName(''); setBranchType('copy'); }} 
                                style={{ 
                                    padding: '6px 12px', background: 'none', border: '1px solid rgba(255,255,255,0.2)', 
                                    color: '#ccc', borderRadius: 4, cursor: 'pointer' 
                                }}>
                                Cancel
                            </button>
                            <button 
                                onClick={handleCreateBranch} 
                                style={{ 
                                    padding: '6px 12px', background: C.gold, color: '#fff', 
                                    border: 'none', borderRadius: 4, cursor: 'pointer', fontWeight: 'bold' 
                                }}>
                                Create
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}