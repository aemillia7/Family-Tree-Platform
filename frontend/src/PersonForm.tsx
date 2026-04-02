// Person Management Component
// Handles Add Member and Edit Person popup forms.
// No API calls directly — delegates via onSubmit callbacks.

import { useState } from 'react'
import type { NetworkNode } from './api'

const BRANCH_ID = '5c03cc2c-8909-49d2-97ed-2142b5b19f25'

const C = {
    sidebarBg:     '#fdf8ee',
    sidebarBorder: '#d4c8a8',
    sidebarMuted:  '#7a6840',
    text:          '#2a1e08',
    goldDark:      '#9a7030',
    gold:          '#c9a84c',
}

const inp: React.CSSProperties = {
    width: '100%', padding: '9px 11px', borderRadius: 7,
    background: '#fff', border: `1px solid ${C.sidebarBorder}`,
    color: C.text, fontSize: 14, fontFamily: 'Georgia, serif', outline: 'none',
}
const lbl: React.CSSProperties = {
    display: 'block', color: C.sidebarMuted, fontSize: 11,
    textTransform: 'uppercase', letterSpacing: '0.07em',
    marginBottom: 4, marginTop: 12, fontWeight: 700,
}

// ── Add Member Popup ───────────────────────────────────────────────
interface AddMemberProps {
    anchorNode: NetworkNode | null
    onSubmit: (payload: {
        first_name: string
        last_name: string
        birth_year: number | null
        gender: string
        branch_id: string
    }) => Promise<void>
    onClose: () => void
}

export function AddMemberPopup({ anchorNode, onSubmit, onClose }: AddMemberProps) {
    const [form, setForm] = useState({
        first_name: '', last_name: '', birth_year: '',
        gender: 'Male', relationship: 'Child',
    })
    const [msg,  setMsg]  = useState('')
    const [busy, setBusy] = useState(false)

    const save = async () => {
        if (!form.first_name || !form.last_name) { setMsg('Please fill in name fields.'); return }
        setBusy(true); setMsg('')
        try {
            await onSubmit({
                first_name: form.first_name,
                last_name:  form.last_name,
                birth_year: form.birth_year ? parseInt(form.birth_year) : null,
                gender:     form.gender,
                branch_id:  BRANCH_ID,
            })
            setMsg('✓ Saved!')
            setTimeout(onClose, 900)
        } catch { setMsg('Error — try again.') }
        finally { setBusy(false) }
    }

    return (
        <div style={{
            position: 'fixed', inset: 0, zIndex: 2000,
            background: 'rgba(0,0,0,0.4)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
        }} onClick={onClose}>
            <div style={{
                background: C.sidebarBg, borderRadius: 14, padding: '26px 24px',
                width: 370, boxShadow: '0 12px 50px rgba(0,0,0,0.3)',
                border: `1px solid ${C.sidebarBorder}`,
            }} onClick={e => e.stopPropagation()}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 }}>
                    <div style={{ fontSize: 17, fontWeight: 700, color: C.text, fontFamily: 'Georgia, serif' }}>Add Member</div>
                    <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 19, cursor: 'pointer', color: C.sidebarMuted }}>✕</button>
                </div>
                {anchorNode && (
                    <div style={{ fontSize: 12, color: C.sidebarMuted, marginBottom: 6, fontStyle: 'italic' }}>
                        Branching from: {anchorNode.label}
                    </div>
                )}

                <label style={lbl}>Relationship to {anchorNode?.label.split(' ')[0] ?? 'person'}</label>
                <select style={inp} value={form.relationship}
                    onChange={e => setForm(f => ({ ...f, relationship: e.target.value }))}>
                    <option>Child</option>
                    <option>Parent</option>
                    <option>Spouse</option>
                </select>

                <label style={lbl}>First Name</label>
                <input style={inp} value={form.first_name}
                    onChange={e => setForm(f => ({ ...f, first_name: e.target.value }))}
                    placeholder="e.g. Mikalojus" />

                <label style={lbl}>Last Name</label>
                <input style={inp} value={form.last_name}
                    onChange={e => setForm(f => ({ ...f, last_name: e.target.value }))}
                    placeholder="e.g. Radvila" />

                <label style={lbl}>Birth Year</label>
                <input style={inp} type="number" value={form.birth_year}
                    onChange={e => setForm(f => ({ ...f, birth_year: e.target.value }))}
                    placeholder="e.g. 1515" />

                <label style={lbl}>Gender</label>
                <select style={inp} value={form.gender}
                    onChange={e => setForm(f => ({ ...f, gender: e.target.value }))}>
                    <option>Male</option><option>Female</option><option>Other</option>
                </select>

                {msg && (
                    <div style={{
                        marginTop: 10, padding: '8px 12px', borderRadius: 7, fontSize: 13,
                        background: msg.startsWith('✓') ? 'rgba(58,110,58,0.1)' : 'rgba(138,58,58,0.1)',
                        color: msg.startsWith('✓') ? '#3a6e3a' : '#8a3a3a',
                        border: `1px solid ${msg.startsWith('✓') ? '#a8c8a8' : '#c8a8a8'}`,
                    }}>{msg}</div>
                )}
                <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
                    <button onClick={save} disabled={busy} style={{
                        flex: 1, padding: '11px', borderRadius: 8,
                        background: C.goldDark, color: '#fff', border: 'none',
                        cursor: busy ? 'not-allowed' : 'pointer',
                        fontSize: 14, fontWeight: 700, fontFamily: 'Georgia, serif',
                        opacity: busy ? 0.7 : 1,
                    }}>{busy ? 'Saving…' : 'Save'}</button>
                    <button onClick={onClose} style={{
                        flex: 1, padding: '11px', borderRadius: 8,
                        background: 'none', color: C.sidebarMuted,
                        border: `1px solid ${C.sidebarBorder}`, cursor: 'pointer',
                        fontSize: 14, fontFamily: 'Georgia, serif',
                    }}>Cancel</button>
                </div>
            </div>
        </div>
    )
}

// ── Edit Person Popup ──────────────────────────────────────────────
interface EditPersonProps {
    node: NetworkNode
    onSubmit: (payload: {
        first_name: string
        last_name: string
        birth_year: number | null
        gender: string
    }) => Promise<void>
    onClose: () => void
}

export function EditPersonPopup({ node, onSubmit, onClose }: EditPersonProps) {
    const parts = node.label.split(' ')
    const [form, setForm] = useState({
        first_name:  parts[0] ?? '',
        middle_name: parts.length > 2 ? parts.slice(1, -1).join(' ') : '',
        last_name:   parts.length > 1 ? parts[parts.length - 1] : '',
        birth_year:  node.birth_year?.toString() ?? '',
        death_year:  node.death_year?.toString() ?? '',
        gender:      node.gender ?? 'Other',
    })
    const [msg,  setMsg]  = useState('')
    const [busy, setBusy] = useState(false)

    const save = async () => {
        if (!form.first_name) { setMsg('First name is required.'); return }
        setBusy(true); setMsg('')
        try {
            await onSubmit({
                first_name: form.first_name,
                last_name:  form.last_name,
                birth_year: form.birth_year ? parseInt(form.birth_year) : null,
                gender:     form.gender,
            })
            setMsg('✓ Updated!')
            setTimeout(onClose, 900)
        } catch (err: any) {
            setMsg(err.message ?? 'Error — try again.')
        }
        finally { setBusy(false) }
    }

    return (
        <div style={{
            position: 'fixed', inset: 0, zIndex: 2000,
            background: 'rgba(0,0,0,0.4)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
        }} onClick={onClose}>
            <div style={{
                background: C.sidebarBg, borderRadius: 14, padding: '26px 24px',
                width: 370, boxShadow: '0 12px 50px rgba(0,0,0,0.3)',
                border: `1px solid ${C.sidebarBorder}`,
            }} onClick={e => e.stopPropagation()}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                    <div style={{ fontSize: 17, fontWeight: 700, color: C.text, fontFamily: 'Georgia, serif' }}>Edit Member</div>
                    <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 19, cursor: 'pointer', color: C.sidebarMuted }}>✕</button>
                </div>

                <label style={lbl}>First Name</label>
                <input style={inp} value={form.first_name}
                    onChange={e => setForm(f => ({ ...f, first_name: e.target.value }))} />

                <label style={lbl}>Middle Name</label>
                <input style={inp} value={form.middle_name}
                    onChange={e => setForm(f => ({ ...f, middle_name: e.target.value }))}
                    placeholder="--" />

                <label style={lbl}>Last Name</label>
                <input style={inp} value={form.last_name}
                    onChange={e => setForm(f => ({ ...f, last_name: e.target.value }))} />

                <label style={lbl}>Birth Year</label>
                <input style={inp} type="number" value={form.birth_year}
                    onChange={e => setForm(f => ({ ...f, birth_year: e.target.value }))} />

                <label style={lbl}>Death Year</label>
                <input style={inp} type="number" value={form.death_year}
                    onChange={e => setForm(f => ({ ...f, death_year: e.target.value }))} />

                <label style={lbl}>Gender</label>
                <select style={inp} value={form.gender}
                    onChange={e => setForm(f => ({ ...f, gender: e.target.value }))}>
                    <option>Male</option><option>Female</option><option>Other</option>
                </select>

                {msg && (
                    <div style={{
                        marginTop: 10, padding: '8px 12px', borderRadius: 7, fontSize: 13,
                        background: msg.startsWith('✓') ? 'rgba(58,110,58,0.1)' : 'rgba(200,160,40,0.1)',
                        color: msg.startsWith('✓') ? '#3a6e3a' : '#7a5a10',
                        border: `1px solid ${msg.startsWith('✓') ? '#a8c8a8' : '#c8b060'}`,
                    }}>{msg}</div>
                )}
                <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
                    <button onClick={save} disabled={busy} style={{
                        flex: 1, padding: '11px', borderRadius: 8,
                        background: C.goldDark, color: '#fff', border: 'none',
                        cursor: busy ? 'not-allowed' : 'pointer',
                        fontSize: 14, fontWeight: 700, fontFamily: 'Georgia, serif',
                        opacity: busy ? 0.7 : 1,
                    }}>{busy ? 'Saving…' : 'Save Changes'}</button>
                    <button onClick={onClose} style={{
                        flex: 1, padding: '11px', borderRadius: 8,
                        background: 'none', color: C.sidebarMuted,
                        border: `1px solid ${C.sidebarBorder}`, cursor: 'pointer',
                        fontSize: 14, fontFamily: 'Georgia, serif',
                    }}>Cancel</button>
                </div>
            </div>
        </div>
    )
}

// ── Person Sidebar ─────────────────────────────────────────────────
interface PersonSidebarProps {
    node: NetworkNode
    onClose: () => void
    onAddMember: () => void
    onEdit: () => void
}

function genderColor(g?: string) {
    if (g === 'Male')   return '#3a5c8a'
    if (g === 'Female') return '#8a3a5c'
    return '#6b5520'
}

export function PersonSidebar({ node, onClose, onAddMember, onEdit }: PersonSidebarProps) {
    const col   = genderColor(node.gender)
    const parts = node.label.split(' ')
    const firstName  = parts[0] ?? '—'
    const middleName = parts.length > 2 ? parts.slice(1, -1).join(' ') : '--'
    const lastName   = parts.length > 1 ? parts[parts.length - 1] : '—'

    return (
        <div style={{
            width: 310, background: C.sidebarBg, flexShrink: 0,
            display: 'flex', flexDirection: 'column',
            borderRight: `2px solid ${C.sidebarBorder}`,
            boxShadow: '4px 0 20px rgba(0,0,0,0.10)',
            overflowY: 'auto', zIndex: 10,
        }}>
            {/* Gold top strip */}
            <div style={{ height: 6, background: '#c9a84c', flexShrink: 0 }} />

            {/* Header */}
            <div style={{ padding: '18px 18px 14px', borderBottom: `1px solid ${C.sidebarBorder}` }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div style={{
                        width: 50, height: 50, borderRadius: '50%',
                        background: `${col}18`, border: `2px solid ${col}`,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: 20, fontWeight: 700, color: col, fontFamily: 'Georgia, serif',
                    }}>
                        {node.label.charAt(0)}
                    </div>
                    <button onClick={onClose} style={{
                        background: 'none', border: 'none', fontSize: 18,
                        cursor: 'pointer', color: C.sidebarMuted, padding: '2px 4px',
                    }}>✕</button>
                </div>
                <div style={{ marginTop: 10, fontSize: 16, fontWeight: 700, color: C.text, fontFamily: 'Georgia, serif', lineHeight: 1.35 }}>
                    {node.label}
                </div>
                {node.gender && (
                    <div style={{
                        display: 'inline-block', marginTop: 6,
                        padding: '2px 10px', borderRadius: 20,
                        background: `${col}15`, color: col,
                        fontSize: 11, fontWeight: 700, border: `1px solid ${col}30`,
                    }}>{node.gender}</div>
                )}
            </div>

            {/* Fields */}
            <div style={{ padding: '4px 18px', flex: 1 }}>
                {[
                    { label: 'First Name',    value: firstName },
                    { label: 'Middle Name',   value: middleName },
                    { label: 'Last Name',     value: lastName },
                    { label: 'Date of Birth', value: node.birth_year != null ? String(node.birth_year) : '—' },
                    { label: 'Date of Death', value: node.death_year != null ? String(node.death_year) : '—' },
                ].map(row => (
                    <div key={row.label} style={{ padding: '10px 0', borderBottom: `1px solid ${C.sidebarBorder}` }}>
                        <div style={{ fontSize: 10, color: C.sidebarMuted, textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700, marginBottom: 3 }}>
                            {row.label}
                        </div>
                        <div style={{ fontSize: 14, color: C.text, fontFamily: 'Georgia, serif' }}>{row.value}</div>
                    </div>
                ))}
                <div style={{ padding: '10px 0', borderBottom: `1px solid ${C.sidebarBorder}` }}>
                    <div style={{ fontSize: 10, color: C.sidebarMuted, textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700, marginBottom: 3 }}>Description</div>
                    <div style={{ fontSize: 13, color: C.sidebarMuted, fontStyle: 'italic' }}>No description recorded.</div>
                </div>
            </div>

            {/* Actions */}
            <div style={{ padding: '14px 18px 20px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <button onClick={onEdit} style={{
                    width: '100%', padding: '11px', borderRadius: 8,
                    background: C.goldDark, color: '#fff', border: 'none',
                    cursor: 'pointer', fontSize: 14, fontWeight: 600, fontFamily: 'Georgia, serif',
                }}>✎ Edit Info</button>
                <button onClick={onAddMember} style={{
                    width: '100%', padding: '11px', borderRadius: 8,
                    background: 'none', color: C.goldDark,
                    border: `1.5px solid ${C.gold}`, cursor: 'pointer',
                    fontSize: 14, fontWeight: 600, fontFamily: 'Georgia, serif',
                }}>+ Add Related Member</button>
            </div>
        </div>
    )
}