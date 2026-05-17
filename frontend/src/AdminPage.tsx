// AdminPage.tsx
// Admin management panel — shown immediately after an admin logs in.
// Displays all registered users with their tree/branch counts and allows deletion.
import { useEffect, useState, useRef } from 'react'
import { fetchAdminUsers, deleteAdminUser } from './api'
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

interface Props {
    username: string
    email: string
    token: string
    onLogout: () => void
}

export default function AdminPage({ token, onLogout, username, email }: Props) {
    // ── Users state ────────────────────────────────────────────────
    const [users, setUsers] = useState<AdminUser[]>([])
    const [usersLoading, setUsersLoading] = useState(true)
    const [usersError, setUsersError] = useState<string | null>(null)
    const [deletingId, setDeletingId] = useState<string | null>(null)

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

    return (
        <div style={{
            minHeight: '100vh',
            background: '#faf7f0',
            fontFamily: 'Georgia, serif',
        }}>
            {/* ── Navbar — matches main app exactly ── */}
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
                {/* ── Left: logo + app name (same as main Navbar) ── */}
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
                        {/* Round avatar button — same as UserMenu in main app */}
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

                        {/* Account popup — matches UserMenu popup exactly */}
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

            {/* ── Content ── */}
            <div style={{ padding: '36px 40px' }}>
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
            </div>
        </div>
    )
}