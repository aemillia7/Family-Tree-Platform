// Authentication Component
// Handles login and sign up forms.
// Sign up creates the account and auto-logs in.
// NOTE: After sign up, the user has no TreePermission yet.
// The workspace screen (to be implemented) should handle the empty-workspace
// case and create a TreePermission record for the new user once they create a tree.

import { useState } from 'react'
import landingBg from './assets/background.jpg'
import treeLogo from './assets/tree_logo.png'

// ── Eye icon SVG ───────────────────────────────────────────────────
function EyeIcon({ open }: { open: boolean }) {
    return open ? (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
            <circle cx="12" cy="12" r="3"/>
        </svg>
    ) : (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>
            <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
            <line x1="1" y1="1" x2="23" y2="23"/>
        </svg>
    )
}

// ── Password field with eye toggle ─────────────────────────────────
interface PasswordFieldProps {
    field: string
    value: string
    onChange: (v: string) => void
    show: boolean
    onToggle: () => void
    placeholder?: string
    fieldErrors: Record<string, string>
    setFieldErrors: React.Dispatch<React.SetStateAction<Record<string, string>>>
}

function PasswordField({
    field, value, onChange, show, onToggle, placeholder, fieldErrors, setFieldErrors,
}: PasswordFieldProps) {
    return (
        <>
            <div style={{
                display: 'flex', alignItems: 'center',
                border: `1.5px solid ${fieldErrors[field] ? '#c0392b' : '#d4c8a8'}`,
                borderRadius: 8,
                background: fieldErrors[field] ? 'rgba(192,57,43,0.04)' : '#fff',
                overflow: 'hidden',
            }}>
                <input
                    type={show ? 'text' : 'password'}
                    value={value}
                    onChange={e => { onChange(e.target.value); setFieldErrors(f => ({ ...f, [field]: '' })) }}
                    placeholder={placeholder}
                    autoComplete="new-password"
                    style={{
                        flex: 1, padding: '11px 14px', border: 'none', outline: 'none',
                        fontSize: 15, fontFamily: 'Georgia, serif',
                        color: '#1e1408', background: 'transparent',
                    }}
                />
                <button
                    type="button"
                    onClick={onToggle}
                    style={{
                        padding: '0 12px', background: 'none', border: 'none',
                        cursor: 'pointer', color: '#7a6840', display: 'flex', alignItems: 'center',
                    }}
                >
                    <EyeIcon open={show} />
                </button>
            </div>
            {fieldErrors[field] && (
                <div style={{ fontSize: 11, color: '#c0392b', marginTop: 4 }}>
                    {fieldErrors[field]}
                </div>
            )}
        </>
    )
}

interface LoginPageProps {
    initialMode: 'login' | 'signup'
    onLogin: (email: string, password: string) => Promise<void>
    onRegister: (username: string, email: string, password: string) => Promise<void>
    onBack: () => void
}

export default function LoginPage({ initialMode, onLogin, onRegister, onBack }: LoginPageProps) {
    const [mode, setMode] = useState<'login' | 'signup'>(initialMode)
    const [username, setUsername] = useState('')
    const [email,    setEmail]    = useState('admin@radvila-history.com')
    const [password, setPassword] = useState('SecurePassword123!')
    const [confirm,  setConfirm]  = useState('')
    const [error,    setError]    = useState('')
    const [loading,  setLoading]  = useState(false)

    // ── Password visibility toggles ────────────────────────────────
    const [showPassword, setShowPassword] = useState(false)
    const [showConfirm,  setShowConfirm]  = useState(false)

    // ── Field-level validation errors ─────────────────────────────
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

    const switchMode = (m: 'login' | 'signup') => {
        setMode(m)
        setError('')
        setFieldErrors({})
        setUsername('')
        setEmail('')
        setPassword('')
        setConfirm('')
        setShowPassword(false)
        setShowConfirm(false)
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setError('')
        setFieldErrors({})

        if (mode === 'login') {
            if (!email || !password) { setError('Please enter your email and password.'); return }
            setLoading(true)
            try {
                await onLogin(email, password)
            } catch {
                setError('Incorrect email or password.')
            } finally {
                setLoading(false)
            }
        } else {
            // ── Collect all field errors at once ───────────────────
            const errors: Record<string, string> = {}
            if (!username)                errors.username = 'Username is required.'
            else if (username.length < 3)  errors.username = 'Must be at least 3 characters.'
            if (!email)                    errors.email = 'Email is required.'
            else if (!/^[^@]+@[^@]+\.[^@]+$/.test(email)) errors.email = 'Please enter a valid email.'
            if (!password)                 errors.password = 'Password is required.'
            else if (password.length < 8)  errors.password = 'Must be at least 8 characters.'
            else if (!/[0-9]/.test(password)) errors.password = 'Must contain at least one number.'
            else if (!/[^a-zA-Z0-9]/.test(password)) errors.password = 'Must contain at least one symbol.'
            if (!confirm)                  errors.confirm = 'Please confirm your password.'
            else if (confirm !== password) errors.confirm = 'Passwords do not match.'

            if (Object.keys(errors).length > 0) {
                setFieldErrors(errors)
                return
            }

            setLoading(true)
            try {
                await onRegister(username, email, password)
            } catch (err: any) {
                setError(err.message ?? 'Registration failed. Email or username may already be taken.')
            } finally {
                setLoading(false)
            }
        }
    }

    // ── Input style ───────────────────────────────────────────────
    const inputStyle = (field: string): React.CSSProperties => ({
        width: '100%', padding: '11px 14px',
        borderRadius: 8, fontSize: 15,
        border: `1.5px solid ${fieldErrors[field] ? '#c0392b' : '#d4c8a8'}`,
        fontFamily: 'Georgia, serif',
        color: '#1e1408', outline: 'none',
        background: fieldErrors[field] ? 'rgba(192,57,43,0.04)' : '#fff',
        boxSizing: 'border-box',
    })

    const labelStyle: React.CSSProperties = {
        display: 'block', fontSize: 11, fontWeight: 700,
        color: '#7a6840', textTransform: 'uppercase',
        letterSpacing: '0.07em', marginBottom: 6,
    }

    return (
        <div style={{
            minHeight: '100vh',
            background: `url(${landingBg}) center/cover no-repeat`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontFamily: 'Georgia, "Times New Roman", serif',
            position: 'relative',
        }}>
            {/* Dark overlay matching splash page */}
            <div style={{
                position: 'absolute', inset: 0,
                background: 'linear-gradient(135deg, rgba(10,14,8,0.72) 0%, rgba(20,28,14,0.55) 100%)',
            }} />

            <div style={{
                position: 'relative', zIndex: 1,
                background: 'rgba(253, 248, 238, 0.97)',
                borderRadius: 16, overflow: 'hidden',
                padding: '48px 44px', width: 400,
                boxShadow: '0 20px 60px rgba(0,0,0,0.45)',
                border: '1px solid rgba(201,168,76,0.3)',
            }}>
                {/* Gold top strip */}
                <div style={{
                    position: 'absolute', top: 0, left: 0, right: 0,
                    height: 5, background: '#c9a84c',
                }} />

                {/* Logo + title */}
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: 28 }}>
                    <div style={{
                        width: 52, height: 52, borderRadius: 10, overflow: 'hidden',
                        border: '1px solid #c9a84c', background: '#9a7030', marginBottom: 12,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                        <img src={treeLogo} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    </div>
                    <div style={{ fontSize: 22, fontWeight: 700, color: '#1e1408', textAlign: 'center' }}>
                        Ancestral Heritage
                    </div>
                    <div style={{ fontSize: 13, color: '#7a6840', marginTop: 4, textAlign: 'center' }}>
                        {mode === 'login' ? 'Log in to your account' : 'Create a new account'}
                    </div>
                </div>

                <form onSubmit={handleSubmit} autoComplete="off">
                    {mode === 'signup' && (
                        <div style={{ marginBottom: 14 }}>
                            <label style={labelStyle}>Username</label>
                            <input
                                value={username}
                                onChange={e => { setUsername(e.target.value); setFieldErrors(f => ({ ...f, username: '' })) }}
                                placeholder="3–50 characters"
                                maxLength={50}
                                autoComplete="off"
                                style={inputStyle('username')}
                            />
                            {fieldErrors.username && (
                                <div style={{ fontSize: 11, color: '#c0392b', marginTop: 4 }}>{fieldErrors.username}</div>
                            )}
                        </div>
                    )}

                    <div style={{ marginBottom: 14 }}>
                        <label style={labelStyle}>Email</label>
                        <input
                            type="text"
                            value={email}
                            onChange={e => { setEmail(e.target.value); setFieldErrors(f => ({ ...f, email: '' })) }}
                            placeholder="your@email.com"
                            autoComplete="off"
                            style={inputStyle('email')}
                        />
                        {fieldErrors.email && (
                            <div style={{ fontSize: 11, color: '#c0392b', marginTop: 4 }}>{fieldErrors.email}</div>
                        )}
                    </div>

                    <div style={{ marginBottom: 14 }}>
                        <label style={labelStyle}>
                            Password
                            {mode === 'signup' && (
                                <span style={{ fontWeight: 400, textTransform: 'none', marginLeft: 6, fontSize: 10 }}>
                                    (min. 8 chars, 1 number, 1 symbol)
                                </span>
                            )}
                        </label>
                        <PasswordField
                            field="password" value={password}
                            onChange={setPassword}
                            show={showPassword} onToggle={() => setShowPassword(v => !v)}
                            placeholder="••••••••"
                            fieldErrors={fieldErrors}
                            setFieldErrors={setFieldErrors}
                        />
                    </div>

                    {mode === 'signup' && (
                        <div style={{ marginBottom: 24 }}>
                            <label style={labelStyle}>Confirm Password</label>
                            <PasswordField
                                field="confirm" value={confirm}
                                onChange={setConfirm}
                                show={showConfirm} onToggle={() => setShowConfirm(v => !v)}
                                placeholder="••••••••"
                                fieldErrors={fieldErrors}
                                setFieldErrors={setFieldErrors}
                            />
                        </div>
                    )}

                    {/* General error from backend */}
                    {error && (
                        <div style={{
                            marginBottom: 16, padding: '10px 14px', borderRadius: 8, fontSize: 13,
                            background: 'rgba(138,58,58,0.08)', color: '#8a3a3a',
                            border: '1px solid rgba(138,58,58,0.2)',
                        }}>{error}</div>
                    )}

                    {/* Primary action button */}
                    <button type="submit" disabled={loading} style={{
                        width: '100%', padding: '13px', borderRadius: 8,
                        fontSize: 15, fontWeight: 700, fontFamily: 'Georgia, serif',
                        background: loading ? '#b8983a' : 'linear-gradient(180deg, #c9a84c 0%, #9a7030 100%)',
                        color: '#fff', border: 'none',
                        cursor: loading ? 'not-allowed' : 'pointer',
                        boxShadow: '0 4px 14px rgba(154,112,48,0.35)',
                        opacity: loading ? 0.8 : 1, marginBottom: 12,
                    }}>
                        {loading
                            ? (mode === 'login' ? 'Logging in…' : 'Creating account…')
                            : (mode === 'login' ? 'Log In' : 'Create Account')
                        }
                    </button>

                    {/* Switch between log in and sign up */}
                    <button type="button" onClick={() => switchMode(mode === 'login' ? 'signup' : 'login')} style={{
                        width: '100%', padding: '11px', borderRadius: 8, fontSize: 14,
                        fontFamily: 'Georgia, serif', background: 'none', color: '#9a7030',
                        border: '1.5px solid #d4c8a8', cursor: 'pointer', marginBottom: 12,
                    }}>
                        {mode === 'login' ? 'Sign Up' : 'Log In'}
                    </button>

                    {/* Back to splash page */}
                    <button type="button" onClick={onBack} style={{
                        width: '100%', padding: '8px', background: 'none', border: 'none',
                        color: '#7a6840', fontSize: 13, cursor: 'pointer', fontFamily: 'Georgia, serif',
                    }}>
                        ← Back to home
                    </button>
                </form>
            </div>
        </div>
    )
}