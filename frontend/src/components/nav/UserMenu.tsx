import { useEffect, useRef, useState } from 'react'
import { C } from '../../constants/theme'

type Props = {
    username: string
    email: string
    onLogout: () => void
}

export default function UserMenu({ username, email, onLogout }: Props) {
    const [showUserPopup, setShowUserPopup] = useState(false)
    const userPopupRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (userPopupRef.current && !userPopupRef.current.contains(e.target as Node)) {
                setShowUserPopup(false)
            }
        }

        document.addEventListener('mousedown', handler)
        return () => document.removeEventListener('mousedown', handler)
    }, [])

    const displayName = username || email.split('@')[0]
    const initial = displayName ? displayName.charAt(0).toUpperCase() : 'A'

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
                    width: 220,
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
                                    fontFamily: 'Georgia, serif',
                                }}>
                                    {displayName}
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

                    <div style={{ height: 1, background: C.sidebarBorder, margin: '8px 0' }} />

                    <div style={{ padding: '4px 8px 12px' }}>
                        <button
                            onClick={onLogout}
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
                            ← Log out
                        </button>
                    </div>
                </div>
            )}
        </div>
    )
}