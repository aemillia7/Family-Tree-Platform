import { useState } from 'react'
import { C } from '../../constants/theme'
import { inviteUserToTree, revokeUserFromTree } from '../../api'

type Role = 'VIEWER' | 'EDITOR'
type Step = 'idle' | 'submitting' | 'done' | 'error'
type Tab = 'invite' | 'revoke'

type Props = {
    treeId: string
    token: string
    open: boolean
    onClose: () => void
}

const primaryBtn: React.CSSProperties = {
    padding: '9px 18px',
    borderRadius: 6,
    background: `linear-gradient(180deg, #c9a84c 0%, #9a7030 100%)`,
    color: '#fff',
    border: 'none',
    cursor: 'pointer',
    fontSize: 13,
    fontWeight: 700,
    fontFamily: 'Georgia, serif',
    boxShadow: '0 3px 10px rgba(154,112,48,0.35)',
}

const ghostBtn: React.CSSProperties = {
    padding: '9px 18px',
    borderRadius: 6,
    background: 'none',
    color: '#aaa',
    border: '1px solid rgba(255,255,255,0.15)',
    cursor: 'pointer',
    fontSize: 13,
    fontFamily: 'Georgia, serif',
}

const dangerBtn: React.CSSProperties = {
    padding: '9px 18px',
    borderRadius: 6,
    background: 'rgba(138,40,40,0.15)',
    color: '#c06060',
    border: '1px solid rgba(138,40,40,0.3)',
    cursor: 'pointer',
    fontSize: 13,
    fontWeight: 700,
    fontFamily: 'Georgia, serif',
}

export default function InviteUserPopup({ treeId, token, open, onClose }: Props) {
    const [tab, setTab] = useState<Tab>('invite')

    // Invite state
    const [email, setEmail] = useState('')
    const [role, setRole] = useState<Role>('VIEWER')
    const [inviteStep, setInviteStep] = useState<Step>('idle')
    const [inviteError, setInviteError] = useState<string | null>(null)

    // Revoke state
    const [revokeEmail, setRevokeEmail] = useState('')
    const [revokeStep, setRevokeStep] = useState<Step>('idle')
    const [revokeError, setRevokeError] = useState<string | null>(null)

    const handleClose = () => {
        setEmail('')
        setRole('VIEWER')
        setInviteStep('idle')
        setInviteError(null)
        setRevokeEmail('')
        setRevokeStep('idle')
        setRevokeError(null)
        setTab('invite')
        onClose()
    }

    async function handleInvite() {
        setInviteStep('submitting')
        setInviteError(null)
        try {
            await inviteUserToTree(treeId, { email, role }, token)
            setInviteStep('done')
        } catch (err) {
            setInviteError(err instanceof Error ? err.message : 'Failed to invite user')
            setInviteStep('error')
        }
    }

    async function handleRevoke() {
        setRevokeStep('submitting')
        setRevokeError(null)
        try {
            await revokeUserFromTree(treeId, revokeEmail, token)
            setRevokeStep('done')
        } catch (err) {
            setRevokeError(err instanceof Error ? err.message : 'Failed to revoke access')
            setRevokeStep('error')
        }
    }

    if (!open) return null

    const tabStyle = (active: boolean): React.CSSProperties => ({
        flex: 1,
        padding: '8px',
        background: active ? 'rgba(201,168,76,0.12)' : 'none',
        color: active ? C.gold : '#aaa',
        border: 'none',
        borderBottom: active ? `2px solid ${C.gold}` : '2px solid transparent',
        cursor: 'pointer',
        fontSize: 13,
        fontWeight: active ? 700 : 400,
        fontFamily: 'Georgia, serif',
    })

    return (
        <div style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 2000,
        }}>
            <div style={{
                background: '#1a2e1a',
                border: `1px solid ${C.goldDark}`,
                borderRadius: 10,
                width: 480,
                maxWidth: '95vw',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                boxShadow: '0 24px 64px rgba(0,0,0,0.6)',
            }}>
                {/* Header */}
                <div style={{
                    padding: '18px 24px',
                    borderBottom: `1px solid rgba(255,255,255,0.08)`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                }}>
                    <div style={{ textAlign: 'left' }}>
                        <div style={{
                            fontSize: 17,
                            fontWeight: 700,
                            color: C.navActive,
                            fontFamily: 'Georgia, serif',
                        }}>
                            Manage Access
                        </div>
                        <div style={{ fontSize: 12, color: C.navMuted, marginTop: 2 }}>
                            Invite or remove users from this tree.
                        </div>
                    </div>
                    <button onClick={handleClose} style={{
                        background: 'none',
                        border: 'none',
                        color: C.navMuted,
                        fontSize: 20,
                        cursor: 'pointer',
                        lineHeight: 1,
                        padding: 4,
                    }}>
                        ✕
                    </button>
                </div>

                {/* Tabs */}
                <div style={{ display: 'flex', borderBottom: `1px solid rgba(255,255,255,0.08)` }}>
                    <button style={tabStyle(tab === 'invite')} onClick={() => setTab('invite')}>
                        Invite User
                    </button>
                    <button style={tabStyle(tab === 'revoke')} onClick={() => setTab('revoke')}>
                        Remove User
                    </button>
                </div>

                {/* Body */}
                <div style={{ padding: '20px 24px' }}>

                    {/* ── Invite tab ── */}
                    {tab === 'invite' && (
                        <>
                            {(inviteStep === 'idle' || inviteStep === 'error') && (
                                <>
                                    <label style={{
                                        display: 'block', fontSize: 11, fontWeight: 700,
                                        color: C.navMuted, textTransform: 'uppercase',
                                        letterSpacing: '0.06em', marginBottom: 8,
                                    }}>
                                        User email
                                    </label>
                                    <input
                                        type="email"
                                        value={email}
                                        onChange={e => setEmail(e.target.value)}
                                        placeholder="user@example.com"
                                        style={{
                                            width: '100%', padding: '10px 12px',
                                            background: '#122012', color: C.navActive,
                                            border: `1px solid ${C.navMuted}`,
                                            borderRadius: 6, fontSize: 14,
                                            fontFamily: 'Georgia, serif', outline: 'none',
                                            marginBottom: 16,
                                        }}
                                    />
                                    <label style={{
                                        display: 'block', fontSize: 11, fontWeight: 700,
                                        color: C.navMuted, textTransform: 'uppercase',
                                        letterSpacing: '0.06em', marginBottom: 8,
                                    }}>
                                        Permission
                                    </label>
                                    <select
                                        value={role}
                                        onChange={e => setRole(e.target.value as Role)}
                                        style={{
                                            width: '100%', padding: '10px 12px',
                                            background: '#122012', color: C.navActive,
                                            border: `1px solid ${C.navMuted}`,
                                            borderRadius: 6, fontSize: 14,
                                            fontFamily: 'Georgia, serif', cursor: 'pointer', outline: 'none',
                                        }}
                                    >
                                        <option value="VIEWER" style={{ background: '#122012' }}>Viewer</option>
                                        <option value="EDITOR" style={{ background: '#122012' }}>Editor</option>
                                    </select>
                                    {inviteError && (
                                        <div style={{
                                            marginTop: 12, padding: '10px 14px', borderRadius: 6, fontSize: 13,
                                            background: 'rgba(138,40,40,0.12)', color: '#c06060',
                                            border: '1px solid rgba(138,40,40,0.3)',
                                        }}>
                                            {inviteError}
                                        </div>
                                    )}
                                </>
                            )}
                            {inviteStep === 'submitting' && (
                                <div style={{ textAlign: 'center', padding: '24px 0', color: C.navMuted }}>
                                    <div style={{ fontSize: 14 }}>Sending invite…</div>
                                </div>
                            )}
                            {inviteStep === 'done' && (
                                <div style={{ textAlign: 'center', padding: '24px 0' }}>
                                    <div style={{ fontSize: 15, color: C.navActive, fontWeight: 700 }}>Invite sent!</div>
                                </div>
                            )}
                        </>
                    )}

                    {/* ── Revoke tab ── */}
                    {tab === 'revoke' && (
                        <>
                            {(revokeStep === 'idle' || revokeStep === 'error') && (
                                <>
                                    <label style={{
                                        display: 'block', fontSize: 11, fontWeight: 700,
                                        color: C.navMuted, textTransform: 'uppercase',
                                        letterSpacing: '0.06em', marginBottom: 8,
                                    }}>
                                        User email to remove
                                    </label>
                                    <input
                                        type="email"
                                        value={revokeEmail}
                                        onChange={e => setRevokeEmail(e.target.value)}
                                        placeholder="user@example.com"
                                        style={{
                                            width: '100%', padding: '10px 12px',
                                            background: '#122012', color: C.navActive,
                                            border: `1px solid ${C.navMuted}`,
                                            borderRadius: 6, fontSize: 14,
                                            fontFamily: 'Georgia, serif', outline: 'none',
                                        }}
                                    />
                                    {revokeError && (
                                        <div style={{
                                            marginTop: 12, padding: '10px 14px', borderRadius: 6, fontSize: 13,
                                            background: 'rgba(138,40,40,0.12)', color: '#c06060',
                                            border: '1px solid rgba(138,40,40,0.3)',
                                        }}>
                                            {revokeError}
                                        </div>
                                    )}
                                </>
                            )}
                            {revokeStep === 'submitting' && (
                                <div style={{ textAlign: 'center', padding: '24px 0', color: C.navMuted }}>
                                    <div style={{ fontSize: 14 }}>Removing access…</div>
                                </div>
                            )}
                            {revokeStep === 'done' && (
                                <div style={{ textAlign: 'center', padding: '24px 0' }}>
                                    <div style={{ fontSize: 15, color: '#c06060', fontWeight: 700 }}>Access removed.</div>
                                </div>
                            )}
                        </>
                    )}
                </div>

                {/* Footer */}
                <div style={{
                    padding: '14px 24px',
                    borderTop: `1px solid rgba(255,255,255,0.08)`,
                    display: 'flex', gap: 8, justifyContent: 'flex-end',
                }}>
                    {/* Invite tab footer */}
                    {tab === 'invite' && inviteStep === 'done' && (
                        <button onClick={handleClose} style={primaryBtn}>Close</button>
                    )}
                    {tab === 'invite' && (inviteStep === 'idle' || inviteStep === 'error') && (
                        <>
                            <button onClick={handleClose} style={ghostBtn}>Cancel</button>
                            <button
                                onClick={handleInvite}
                                disabled={!email}
                                style={{ ...primaryBtn, opacity: !email ? 0.45 : 1, cursor: !email ? 'not-allowed' : 'pointer' }}
                            >
                                Invite
                            </button>
                        </>
                    )}
                    {tab === 'invite' && inviteStep === 'submitting' && (
                        <button style={{ ...ghostBtn, cursor: 'not-allowed', opacity: 0.5 }} disabled>Cancel</button>
                    )}

                    {/* Revoke tab footer */}
                    {tab === 'revoke' && revokeStep === 'done' && (
                        <button onClick={handleClose} style={primaryBtn}>Close</button>
                    )}
                    {tab === 'revoke' && (revokeStep === 'idle' || revokeStep === 'error') && (
                        <>
                            <button onClick={handleClose} style={ghostBtn}>Cancel</button>
                            <button
                                onClick={handleRevoke}
                                disabled={!revokeEmail}
                                style={{ ...dangerBtn, opacity: !revokeEmail ? 0.45 : 1, cursor: !revokeEmail ? 'not-allowed' : 'pointer' }}
                            >
                                Remove Access
                            </button>
                        </>
                    )}
                    {tab === 'revoke' && revokeStep === 'submitting' && (
                        <button style={{ ...ghostBtn, cursor: 'not-allowed', opacity: 0.5 }} disabled>Cancel</button>
                    )}
                </div>
            </div>
        </div>
    )
}