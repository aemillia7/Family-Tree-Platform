import { useEffect, useRef, useState } from 'react'
import { C } from '../../constants/theme'
import { changePassword } from '../../api'

type Props = {
    username: string
    email: string
    token: string
    onLogout: () => void
}

function EyeIcon({ open }: { open: boolean }) {
    return open ? (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
            <circle cx="12" cy="12" r="3" />
        </svg>
    ) : (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
            <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
            <line x1="1" y1="1" x2="23" y2="23" />
        </svg>
    )
}

export default function UserMenu({ username, email, token, onLogout }: Props) {
    const [showUserPopup,      setShowUserPopup]      = useState(false)
    const [showChangePassword, setShowChangePassword] = useState(false)
    const [currentPassword,    setCurrentPassword]    = useState('')
    const [newPassword,        setNewPassword]        = useState('')
    const [confirmPassword,    setConfirmPassword]    = useState('')
    const [showCurrent,        setShowCurrent]        = useState(false)
    const [showNew,            setShowNew]            = useState(false)
    const [showConfirm,        setShowConfirm]        = useState(false)
    const [pwMsg,              setPwMsg]              = useState('')
    const [pwBusy,             setPwBusy]             = useState(false)
    const userPopupRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (userPopupRef.current && !userPopupRef.current.contains(e.target as Node)) {
                setShowUserPopup(false)
                setShowChangePassword(false)
                setPwMsg('')
                setCurrentPassword('')
                setNewPassword('')
                setConfirmPassword('')
                setShowCurrent(false)
                setShowNew(false)
                setShowConfirm(false)
            }
        }

        document.addEventListener('mousedown', handler)
        return () => document.removeEventListener('mousedown', handler)
    }, [])

    const displayName = username || email.split('@')[0]
    const initial = displayName ? displayName.charAt(0).toUpperCase() : 'A'

    const handleChangePassword = async () => {
        setPwMsg('')
        if (!currentPassword || !newPassword || !confirmPassword) {
            setPwMsg('Please fill in all fields.')
            return
        }
        if (newPassword.length < 8) {
            setPwMsg('New password must be at least 8 characters.')
            return
        }
        if (!/[0-9]/.test(newPassword)) {
            setPwMsg('New password must contain at least one number.')
            return
        }
        if (!/[^a-zA-Z0-9]/.test(newPassword)) {
            setPwMsg('New password must contain at least one symbol.')
            return
        }
        if (newPassword !== confirmPassword) {
            setPwMsg('New passwords do not match.')
            return
        }
        if (newPassword === currentPassword) {
            setPwMsg('New password must be different from your current password.')
            return
        }
        setPwBusy(true)
        try {
            await changePassword(currentPassword, newPassword, token)
            setPwMsg('✓ Password changed successfully.')
            setCurrentPassword('')
            setNewPassword('')
            setConfirmPassword('')
            setTimeout(() => {
                setShowChangePassword(false)
                setPwMsg('')
            }, 1500)
        } catch (err: any) {
            const msg = err?.message ?? ''
            if (msg.toLowerCase().includes('session expired')) {
                setPwMsg('Your session has expired. Please log in again.')
            } else {
                setPwMsg(msg || 'Failed to change password.')
            }
        } finally {
            setPwBusy(false)
        }
    }

    const eyeBtnStyle: React.CSSProperties = {
        background: 'none',
        border: 'none',
        cursor: 'pointer',
        color: '#999',
        padding: '0 4px',
        display: 'flex',
        alignItems: 'center',
        flexShrink: 0,
    }

    const fieldWrap: React.CSSProperties = {
        display: 'flex',
        alignItems: 'center',
        border: `1px solid ${C.sidebarBorder}`,
        borderRadius: 5,
        background: '#fff',
        overflow: 'hidden',
    }

    const innerInput: React.CSSProperties = {
        flex: 1,
        padding: '6px 8px',
        border: 'none',
        fontSize: 12,
        fontFamily: 'Georgia, serif',
        background: 'transparent',
        color: '#2a1e08',
        outline: 'none',
        minWidth: 0,
    }

    return (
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
                {initial}
            </div>

            {showUserPopup && (
                <div style={{
                    position: 'absolute',
                    top: '120%',
                    right: 0,
                    background: C.sidebarBg,
                    borderRadius: 12,
                    boxShadow: '0 8px 30px rgba(0,0,0,0.25)',
                    border: `1px solid ${C.sidebarBorder}`,
                    width: 240,
                    zIndex: 100,
                    overflow: 'hidden',
                }}>
                    <div style={{ height: 4, background: C.gold }} />

                    <div style={{ padding: '16px 16px 8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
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
                                {initial}
                            </div>

                            <div>
                                <div style={{
                                    fontSize: 14,
                                    color: '#000000',
                                    fontWeight: 700,
                                    
                                }}>
                                    {displayName}
                                </div>

                                <div style={{
                                    fontSize: 12,
                                    color: C.goldDark,
                                    
                                    marginTop: 2,
                                }}>
                                    {email}
                                </div>
                            </div>
                        </div>
                    </div>

                    <div style={{ height: 1, background: C.sidebarBorder, margin: '8px 0' }} />

                    <div style={{ padding: '4px 8px 12px', display: 'flex', flexDirection: 'column', gap: 6 }}>

                        {/* Change password toggle button */}
                        <button
                            onClick={() => {
                                setShowChangePassword(v => !v)
                                setPwMsg('')
                                setCurrentPassword('')
                                setNewPassword('')
                                setConfirmPassword('')
                                setShowCurrent(false)
                                setShowNew(false)
                                setShowConfirm(false)
                            }}
                            style={{
                                width: '100%',
                                padding: '7px 10px',
                                borderRadius: 6,
                                fontSize: 12,
                                
                                background: 'rgba(201,168,76,0.10)',
                                color: C.goldDark,
                                border: `1px solid rgba(201,168,76,0.35)`,
                                cursor: 'pointer',
                                textAlign: 'left',
                                fontWeight: 700,
                            }}
                        >
                            🔑 Change Password
                        </button>

                        {/* Inline change password form */}
                        {showChangePassword && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, paddingTop: 2 }}>

                                {/* Current password */}
                                <div style={fieldWrap}>
                                    <input
                                        type={showCurrent ? 'text' : 'password'}
                                        placeholder="Current password"
                                        value={currentPassword}
                                        onChange={e => setCurrentPassword(e.target.value)}
                                        style={innerInput}
                                    />
                                    <button style={eyeBtnStyle} onClick={() => setShowCurrent(v => !v)}>
                                        <EyeIcon open={showCurrent} />
                                    </button>
                                </div>

                                {/* New password */}
                                <div style={fieldWrap}>
                                    <input
                                        type={showNew ? 'text' : 'password'}
                                        placeholder="New password"
                                        value={newPassword}
                                        onChange={e => setNewPassword(e.target.value)}
                                        style={innerInput}
                                    />
                                    <button style={eyeBtnStyle} onClick={() => setShowNew(v => !v)}>
                                        <EyeIcon open={showNew} />
                                    </button>
                                </div>

                                {/* Static requirements list */}
                                <div style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 2,
                                    padding: '2px 2px',
                                    fontSize: 10,
                                    
                                    color: '#999999',
                                    lineHeight: 1.4,
                                }}>
                                    <div>• At least 8 characters</div>
                                    <div>• At least one number</div>
                                    <div>• At least one symbol</div>
                                </div>

                                {/* Confirm password */}
                                <div style={fieldWrap}>
                                    <input
                                        type={showConfirm ? 'text' : 'password'}
                                        placeholder="Confirm new password"
                                        value={confirmPassword}
                                        onChange={e => setConfirmPassword(e.target.value)}
                                        style={innerInput}
                                    />
                                    <button style={eyeBtnStyle} onClick={() => setShowConfirm(v => !v)}>
                                        <EyeIcon open={showConfirm} />
                                    </button>
                                </div>

                                {pwMsg && (
                                    <div style={{
                                        fontSize: 11,
                                        padding: '5px 8px',
                                        borderRadius: 5,
                                        background: pwMsg.startsWith('✓') ? 'rgba(58,110,58,0.1)' : 'rgba(138,58,58,0.1)',
                                        color: pwMsg.startsWith('✓') ? '#3a6e3a' : '#8a3a3a',
                                        border: `1px solid ${pwMsg.startsWith('✓') ? '#a8c8a8' : '#c8a8a8'}`,
                                        
                                    }}>
                                        {pwMsg}
                                    </div>
                                )}

                                <button
                                    onClick={handleChangePassword}
                                    disabled={pwBusy}
                                    style={{
                                        width: '100%',
                                        padding: '7px 10px',
                                        borderRadius: 6,
                                        fontSize: 12,
                                        
                                        background: C.goldDark,
                                        color: '#fff',
                                        border: 'none',
                                        cursor: pwBusy ? 'not-allowed' : 'pointer',
                                        fontWeight: 700,
                                        opacity: pwBusy ? 0.7 : 1,
                                    }}
                                >
                                    {pwBusy ? 'Saving…' : 'Save Password'}
                                </button>
                            </div>
                        )}

                        <button
                            onClick={onLogout}
                            style={{
                                marginTop: 24,
                                width: '100%',
                                padding: '7px 10px',
                                borderRadius: 6,
                                fontSize: 12,
                                
                                background: 'rgba(138,58,58,0.10)',
                                color: '#8a3a3a',
                                border: '1px solid rgba(138,58,58,0.35)',
                                cursor: 'pointer',
                                textAlign: 'left',
                                fontWeight: 700,
                            }}
                        >
                            ← Log out
                        </button>
                    </div>
                </div>
            )}
        </div>
    )
}