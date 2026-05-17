// AdminPage.tsx
// Admin management panel - shown immediately after an admin logs in.
// Displays all registered users with their tree/branch counts and allows deletion.
// Also provides a log viewer tab for inspecting backend logs.
import { useEffect, useState, useRef } from 'react'
import { fetchAdminUsers, deleteAdminUser, fetchAdminLogs } from './api'
import type { AdminUser } from './api'
import treeLogo from './assets/tree_logo.png'

// ── Colours matching the main app navbar and sidebar ──────────────
const C = {
    navBg:        '#122012',
    navBorder:    '#0c180c',
    navMuted:     '#80a070',
    navActive:    '#f5ead0',
    gold:         '#c9a84c',
    goldDark:     '#9a7030',
    sidebarBg:    '#fdf8ee',
    sidebarBorder:'#d4c8a8',
    text:         '#2a1e08',
    sidebarMuted: '#7a6840',
}

type Tab = 'users' | 'logs'
type LogLevel = 'ALL' | 'INFO' | 'WARNING' | 'ERROR'

interface Props {
    username: string
    email: string
    token: string
    onLogout: () => void
}

export default function AdminPage({ token, onLogout, username, email }: Props) {
    // ── Tab state ──────────────────────────────────────────────────
    const [activeTab, setActiveTab] = useState<Tab>('users')

    // ── Users state ────────────────────────────────────────────────
    const [users, setUsers] = useState<AdminUser[]>([])
    const [usersLoading, setUsersLoading] = useState(true)
    const [usersError, setUsersError] = useState<string | null>(null)
    const [deletingId, setDeletingId] = useState<string | null>(null)

    // ── Logs state ─────────────────────────────────────────────────
    const [logLines, setLogLines] = useState<string[]>([])
    const [logsLoading, setLogsLoading] = useState(false)
    const [logsError, setLogsError] = useState<string | null>(null)
    const [logFilter, setLogFilter] = useState<LogLevel>('ALL')
    const logsEndRef = useRef<HTMLDivElement>(null)

    // ── Account popup ──────────────────────────────────────────────
    const [showUserPopup, setShowUserPopup] = useState(false)
    const userPopupRef = useRef<HTMLDivElement>(null)

    // ── Load users on mount ────────────────────────────────────────
    const loadUsers = async () => {
        try {
            setUsersLoading(true)
            setUsersError(null)
            setUsers(await fetchAdminUsers(token))
        } catch {
            setUsersError('Failed to load users.')
        } finally {
            setUsersLoading(false)
        }
    }

    useEffect(() => { loadUsers() }, [])

    // ── Load logs when switching to logs tab ───────────────────────
    const loadLogs = async () => {
        try {
            setLogsLoading(true)
            setLogsError(null)
            const data = await fetchAdminLogs(token)
            setLogLines(data.lines)
        } catch {
            setLogsError('Failed to load logs.')
        } finally {
            setLogsLoading(false)
        }
    }

    useEffect(() => {
        if (activeTab === 'logs') loadLogs()
    }, [activeTab])

    // ── Scroll to bottom of logs when loaded ──────────────────────
    useEffect(() => {
        if (activeTab === 'logs' && !logsLoading) {
            logsEndRef.current?.scrollIntoView({ behavior: 'smooth' })
        }
    }, [logLines, logsLoading])

    // ── Close popup when clicking outside ─────────────────────────
    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (userPopupRef.current && !userPopupRef.current.contains(e.target as Node)) {
                setShowUserPopup(false)
            }
        }
        document.addEventListener('mousedown', handler)
        return () => document.removeEventListener('mousedown', handler)
    }, [])

    const handleDelete = async (user: AdminUser) => {
        if (!confirm(`Delete user "${user.username}" (${user.email})?\n\nThis will remove all their branches and data. This cannot be undone.`)) return
        setDeletingId(user.id)
        try {
            await deleteAdminUser(user.id, token)
            setUsers(prev => prev.filter(u => u.id !== user.id))
        } catch {
            alert('Failed to delete user. Please try again.')
        } finally {
            setDeletingId(null)
        }
    }

    // ── Filter log lines by level ──────────────────────────────────
    const filteredLines = logFilter === 'ALL'
        ? logLines
        : logLines.filter(line => line.includes(`[${logFilter}|`))

    // ── Log line colour by level ───────────────────────────────────
    const logLineColor = (line: string): string => {
        if (line.includes('[ERROR|'))   return '#e07070'
        if (line.includes('[WARNING|')) return '#e0c060'
        if (line.includes('[INFO|'))    return '#80c080'
        return '#c0c8b8'
    }

    return (
        <div style={{
            minHeight: '100vh',
            background: '#faf7f0',
            fontFamily: 'Georgia, serif',
        }}>
            {/* ── Navbar ───────────────────── */}
            <div style={{
                background: C.navBg,
                flexShrink: 0,
                padding: '0 28px',
                height: 64,
                display: 'flex',
                alignItems: 'center',
                gap: 28,
                borderBottom: `2px solid ${C.navBorder}`,
                boxShadow: '0 3px 14px rgba(0,0,0,0.5)',
                zIndex: 20,
            }}>
                {/* ── Left: logo + app name ─── */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginRight: 20 }}>
                    <div style={{
                        width: 40,
                        height: 40,
                        borderRadius: 8,
                        overflow: 'hidden',
                        border: `1px solid ${C.gold}`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: C.goldDark,
                    }}>
                        <img
                            src={treeLogo}
                            alt="Tree logo"
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                    </div>
                    <div style={{
                        fontWeight: 700,
                        fontSize: 17,
                        color: C.navActive,
                        fontFamily: 'Georgia, serif',
                        letterSpacing: '0.01em',
                    }}>
                        Ancestral Heritage
                    </div>
                </div>

                {/* ── Right: user avatar + popup ── */}
                <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 14 }}>
                    <div ref={userPopupRef} style={{ position: 'relative' }}>
                        <div
                            onClick={() => setShowUserPopup(v => !v)}
                            style={{
                                width: 36,
                                height: 36,
                                borderRadius: '50%',
                                background: C.goldDark,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: 15,
                                fontWeight: 700,
                                color: '#fff',
                                cursor: 'pointer',
                                border: showUserPopup ? `2px solid ${C.gold}` : '2px solid transparent',
                            }}
                        >
                            {username.charAt(0).toUpperCase()}
                        </div>

                        {/* Account popup ──────────── */}
                        {showUserPopup && (
                            <div style={{
                                position: 'absolute',
                                top: '120%',
                                right: 0,
                                background: C.sidebarBg,
                                borderRadius: 12,
                                boxShadow: '0 8px 30px rgba(0,0,0,0.25)',
                                border: `1px solid ${C.sidebarBorder}`,
                                width: 220,
                                zIndex: 100,
                                overflow: 'hidden',
                            }}>
                                {/* Gold strip at top */}
                                <div style={{ height: 4, background: C.gold }} />

                                <div style={{ padding: '16px 16px 8px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                        {/* Large avatar */}
                                        <div style={{
                                            width: 44,
                                            height: 44,
                                            borderRadius: '50%',
                                            background: C.goldDark,
                                            flexShrink: 0,
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            fontSize: 18,
                                            fontWeight: 700,
                                            color: '#fff',
                                        }}>
                                            {username.charAt(0).toUpperCase()}
                                        </div>

                                        <div>
                                            <div style={{
                                                fontSize: 14,
                                                color: '#000000',
                                                fontWeight: 700,
                                                fontFamily: 'Georgia, serif',
                                            }}>
                                                {username}
                                            </div>
                                            <div style={{
                                                fontSize: 12,
                                                color: C.goldDark,
                                                fontFamily: 'Georgia, serif',
                                                marginTop: 2,
                                            }}>
                                                {email}
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Divider */}
                                <div style={{ height: 1, background: C.sidebarBorder, margin: '8px 0' }} />

                                {/* Logout button */}
                                <div style={{ padding: '4px 8px 12px' }}>
                                    <button
                                        onClick={() => { setShowUserPopup(false); onLogout() }}
                                        style={{
                                            width: '100%',
                                            padding: '7px 10px',
                                            borderRadius: 6,
                                            fontSize: 12,
                                            fontFamily: 'Georgia, serif',
                                            background: 'rgba(138,58,58,0.10)',
                                            color: '#8a3a3a',
                                            border: '1px solid rgba(138,58,58,0.35)',
                                            cursor: 'pointer',
                                            textAlign: 'left',
                                            fontWeight: 700,
                                        }}
                                    >
                                        Log Out
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* ── Tab bar ── */}
            <div style={{
                display: 'flex',
                gap: 0,
                borderBottom: `1px solid ${C.sidebarBorder}`,
                background: '#fff',
                padding: '0 40px',
            }}>
                {(['users', 'logs'] as Tab[]).map(tab => (
                    <button
                        key={tab}
                        onClick={() => setActiveTab(tab)}
                        style={{
                            padding: '14px 24px',
                            background: 'none',
                            border: 'none',
                            borderBottom: activeTab === tab ? `2px solid ${C.goldDark}` : '2px solid transparent',
                            color: activeTab === tab ? C.goldDark : C.sidebarMuted,
                            fontWeight: activeTab === tab ? 700 : 400,
                            fontSize: 14,
                            fontFamily: 'Georgia, serif',
                            cursor: 'pointer',
                            marginBottom: -1,
                            transition: 'color 0.15s',
                        }}
                    >
                        {tab === 'users' ? 'User Management' : 'Logs'}
                    </button>
                ))}
            </div>

            {/* ── Content ── */}
            <div style={{ padding: '36px 40px' }}>

                {/* ── Users tab ── */}
                {activeTab === 'users' && (
                    <>
                        <h2 style={{ color: '#5a3e1b', margin: '0 0 6px', fontWeight: 'normal', fontSize: 22 }}>
                            User Management
                        </h2>
                        <p style={{ color: '#7a6840', margin: '0 0 28px', fontSize: 14 }}>
                            All registered accounts. Deleting a user removes their branches and tree access.
                        </p>

                        {usersLoading && (
                            <p style={{ color: '#888', fontStyle: 'italic' }}>Loading users…</p>
                        )}

                        {usersError && (
                            <p style={{ color: '#c0392b', background: '#fdf2f2', padding: '10px 14px', borderRadius: 7, border: '1px solid #f5c6cb' }}>
                                {usersError}
                            </p>
                        )}

                        {!usersLoading && !usersError && (
                            <div style={{ overflowX: 'auto' }}>
                                <table style={{
                                    width: '100%',
                                    borderCollapse: 'collapse',
                                    background: '#fff',
                                    borderRadius: 10,
                                    overflow: 'hidden',
                                    boxShadow: '0 2px 16px rgba(0,0,0,0.07)',
                                }}>
                                    <thead>
                                        <tr style={{ background: '#5a3e1b' }}>
                                            {/* All headers centered */}
                                            {['Username', 'Email', 'Trees Owned', 'Branches', 'Joined', 'Role', ''].map(h => (
                                                <th key={h} style={{
                                                    padding: '13px 18px',
                                                    textAlign: 'center',
                                                    color: '#f5ead0',
                                                    fontWeight: 'normal',
                                                    fontSize: 13,
                                                    letterSpacing: '0.04em',
                                                    whiteSpace: 'nowrap',
                                                }}>
                                                    {h}
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {users.length === 0 && (
                                            <tr>
                                                <td colSpan={7} style={{ padding: '24px 18px', color: '#aaa', fontStyle: 'italic', textAlign: 'center' }}>
                                                    No users found.
                                                </td>
                                            </tr>
                                        )}
                                        {users.map((user, i) => (
                                            <tr key={user.id} style={{
                                                background: i % 2 === 0 ? '#fff' : '#faf7f0',
                                                borderBottom: '1px solid #ede8dd',
                                            }}>
                                                <td style={{ padding: '12px 18px', color: '#3a2a10', fontWeight: 600, textAlign: 'center' }}>
                                                    {user.username}
                                                </td>
                                                <td style={{ padding: '12px 18px', color: '#5a4020', fontSize: 14, textAlign: 'center' }}>
                                                    {user.email}
                                                </td>
                                                <td style={{ padding: '12px 18px', textAlign: 'center', color: '#3a2a10' }}>
                                                    {user.tree_count}
                                                </td>
                                                <td style={{ padding: '12px 18px', textAlign: 'center', color: '#3a2a10' }}>
                                                    {user.branch_count}
                                                </td>
                                                <td style={{ padding: '12px 18px', color: '#888', fontSize: 13, whiteSpace: 'nowrap', textAlign: 'center' }}>
                                                    {user.created_at
                                                        ? new Date(user.created_at).toLocaleDateString()
                                                        : '—'}
                                                </td>
                                                <td style={{ padding: '12px 18px', textAlign: 'center' }}>
                                                    <span style={{
                                                        background: user.is_admin ? '#5a3e1b' : '#e8e0cc',
                                                        color: user.is_admin ? '#f5ead0' : '#7a6040',
                                                        padding: '3px 11px',
                                                        borderRadius: 12,
                                                        fontSize: 12,
                                                        letterSpacing: '0.03em',
                                                    }}>
                                                        {user.is_admin ? 'Admin' : 'User'}
                                                    </span>
                                                </td>
                                                <td style={{ padding: '12px 18px', textAlign: 'center' }}>
                                                    {/* Admins cannot be deleted from this panel */}
                                                    {!user.is_admin && (
                                                        <button
                                                            disabled={deletingId === user.id}
                                                            onClick={() => handleDelete(user)}
                                                            style={{
                                                                padding: '6px 16px',
                                                                background: deletingId === user.id ? '#e8a0a0' : '#c0392b',
                                                                color: '#fff',
                                                                border: 'none',
                                                                borderRadius: 6,
                                                                cursor: deletingId === user.id ? 'not-allowed' : 'pointer',
                                                                fontSize: 13,
                                                                fontFamily: 'Georgia, serif',
                                                                opacity: deletingId === user.id ? 0.7 : 1,
                                                                whiteSpace: 'nowrap',
                                                            }}
                                                        >
                                                            {deletingId === user.id ? 'Deleting…' : 'Delete'}
                                                        </button>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </>
                )}

                {/* ── Logs tab ── */}
                {activeTab === 'logs' && (
                    <>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
                            <div>
                                <h2 style={{ color: '#5a3e1b', margin: '0 0 4px', fontWeight: 'normal', fontSize: 22 }}>
                                    Backend Logs
                                </h2>
                                <p style={{ color: '#7a6840', margin: 0, fontSize: 14 }}>
                                    Last 200 lines from the server log file.
                                </p>
                            </div>

                            {/* ── Controls ── */}
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                {/* Level filter */}
                                <select
                                    value={logFilter}
                                    onChange={e => setLogFilter(e.target.value as LogLevel)}
                                    style={{
                                        padding: '7px 12px',
                                        borderRadius: 6,
                                        border: `1px solid ${C.sidebarBorder}`,
                                        background: '#fff',
                                        color: C.text,
                                        fontSize: 13,
                                        fontFamily: 'Georgia, serif',
                                        cursor: 'pointer',
                                        outline: 'none',
                                    }}
                                >
                                    <option value="ALL">All levels</option>
                                    <option value="INFO">INFO</option>
                                    <option value="WARNING">WARNING</option>
                                    <option value="ERROR">ERROR</option>
                                </select>

                                {/* Refresh button */}
                                <button
                                    onClick={loadLogs}
                                    disabled={logsLoading}
                                    style={{
                                        padding: '7px 16px',
                                        borderRadius: 6,
                                        border: `1px solid ${C.sidebarBorder}`,
                                        background: C.goldDark,
                                        color: '#fff',
                                        fontSize: 13,
                                        fontFamily: 'Georgia, serif',
                                        cursor: logsLoading ? 'not-allowed' : 'pointer',
                                        opacity: logsLoading ? 0.6 : 1,
                                    }}
                                >
                                    {logsLoading ? 'Loading…' : '↻ Refresh'}
                                </button>
                            </div>
                        </div>

                        {logsError && (
                            <p style={{ color: '#c0392b', background: '#fdf2f2', padding: '10px 14px', borderRadius: 7, border: '1px solid #f5c6cb' }}>
                                {logsError}
                            </p>
                        )}

                        {/* ── Log output box ── */}
                        <div style={{
                            background: '#1a1e1a',
                            borderRadius: 10,
                            padding: '18px 20px',
                            boxShadow: '0 2px 16px rgba(0,0,0,0.15)',
                            height: '60vh',
                            overflowY: 'auto',
                            border: '1px solid #2a3a2a',
                        }}>
                            {logsLoading && (
                                <p style={{ color: '#80a070', fontStyle: 'italic', margin: 0 }}>Loading logs…</p>
                            )}

                            {!logsLoading && filteredLines.length === 0 && (
                                <p style={{ color: '#666', fontStyle: 'italic', margin: 0 }}>No log entries found.</p>
                            )}

                            {!logsLoading && filteredLines.map((line, i) => (
                                <div key={i} style={{
                                    fontFamily: 'monospace',
                                    fontSize: 12,
                                    color: logLineColor(line),
                                    lineHeight: 1.7,
                                    whiteSpace: 'pre-wrap',
                                    wordBreak: 'break-all',
                                    borderBottom: '1px solid rgba(255,255,255,0.03)',
                                    padding: '1px 0',
                                }}>
                                    {line}
                                </div>
                            ))}
                            {/* Scroll anchor */}
                            <div ref={logsEndRef} />
                        </div>
                    </>
                )}

            </div>
        </div>
    )
}