// Application Shell Component
// Coordinates auth, data fetching, layout, and wires up all sub-components.

import { useState, useEffect, useCallback } from 'react'
import './App.css'
import NetworkGraph from './NetworkGraph'
import { PersonSidebar, AddMemberPopup, EditPersonPopup } from './PersonForm'
import { login, fetchNetwork, createPerson, updatePerson } from './api'
import type { NetworkNode, NetworkData } from './api'
import landingBg    from './assets/background.jpg'
import familyTreeImg from './assets/familyTree.png'
import treeLogo from './assets/tree_logo.png'


//const TARGET_BRANCH_ID = '5c03cc2c-8909-49d2-97ed-2142b5b19f25'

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
    const [authStatus,  setAuthStatus]  = useState('Initializing authentication...')
    const [showSplash,  setShowSplash]  = useState(true)
    const [networkData, setNetworkData] = useState<NetworkData>({ nodes: [], edges: [] })
    const [selectedId,  setSelectedId]  = useState<string | null>(null)
    const [showAdd,     setShowAdd]     = useState(false)
    const [showEdit,    setShowEdit]    = useState(false)

    // ── Auth  ──────────────────────────────────────────────────────
    useEffect(() => {
        const performLogin = async () => {
            try {
                const token = await login('admin@radvila-history.com', 'SecurePassword123!')
                setAuthToken(token)
                setAuthStatus('Ready. Logged in as Admin.')
            } catch (err) {
                console.error('Auth Error:', err)
                setAuthStatus('Authentication failed. Did you run populate_db.py?')
            }
        }
        performLogin()
    }, [])

    // ── Fetch graph ────────────────────────────────────────────────
    const loadGraph = useCallback(async () => {
        if (!authToken) return
        try {
            const data = await fetchNetwork(authToken)
            setNetworkData(data)
        } catch (err) {
            console.error('Failed to fetch network:', err)
        }
    }, [authToken])

    useEffect(() => { loadGraph() }, [loadGraph])

    // ── Add person ─────────────────────────────────────────────────
    const handleAddPerson = async (payload: {
        first_name: string; last_name: string
        birth_year: number | null; gender: string; branch_id: string
    }) => {
        if (!authToken) throw new Error('Not authenticated')
        await createPerson(payload, authToken)
        await loadGraph()
    }

    // ── Edit person ────────────────────────────────────────────────
    const handleEditPerson = async (payload: {
        first_name: string; last_name: string
        birth_year: number | null; gender: string
    }) => {
        if (!authToken || !selectedId) throw new Error('Not authenticated')
        await updatePerson(selectedId, payload, authToken)
        await loadGraph()
    }

    const selectedNode = networkData.nodes.find(n => n.id === selectedId) ?? null

    // ── Splash screen ────────────────────────────────────────────────────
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
                        display: 'flex', alignItems: 'center',
                    }}>
                        Ancestral Heritage
                    </div>
                </div>

                <button style={{
                    background: 'none', border: 'none', cursor: 'pointer',
                    color: C.navActive, fontSize: 14, fontWeight: 600,
                    borderBottom: `2px solid ${C.gold}`,
                    padding: '20px 6px', fontFamily: 'Georgia, serif',
                }}>Tree</button>

                <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 14 }}>
                    {!authToken && (
                        <div style={{ fontSize: 12, color: '#c8a060', fontStyle: 'italic' }}>
                            {authStatus}
                        </div>
                    )}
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
                    <span style={{ fontSize: 21, color: C.navMuted, cursor: 'pointer' }}>⚙️</span>
                    <div style={{
                        width: 36, height: 36, borderRadius: '50%',
                        background: C.goldDark, display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: 15, fontWeight: 700, color: '#fff', cursor: 'pointer',
                    }}>A</div>
                </div>
            </div>

            {/* Body */}
            <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>

                {/* Person sidebar — only when a node is selected */}
                {selectedNode && !showAdd && !showEdit && (
                    <PersonSidebar
                        node={selectedNode}
                        onClose={() => setSelectedId(null)}
                        onAddMember={() => setShowAdd(true)}
                        onEdit={() => setShowEdit(true)}
                    />
                )}

                {/* Graph canvas — treeUI */}
                <NetworkGraph
                    nodes={networkData.nodes}
                    edges={networkData.edges}
                    selectedId={selectedId}
                    onNodeSelect={id => {
                        setSelectedId(id)
                        if (!id) { setShowAdd(false); setShowEdit(false) }
                    }}
                    onPlusClick={id => { setSelectedId(id); setShowAdd(true) }}
                />
            </div>

            {/* Add Member popup */}
            {showAdd && (
                <AddMemberPopup
                    anchorNode={selectedNode}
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
        </div>
    )
}