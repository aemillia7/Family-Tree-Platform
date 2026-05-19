// Person Management Component
// Handles Add Member and Edit Person popup forms.
// No API calls directly — delegates via onSubmit callbacks.

import { useState } from 'react'
import type { NetworkNode, NetworkEdge } from './api'
import { isUnknown } from './api'

const C = {
    sidebarBg:     '#fdf8ee',
    sidebarBorder: '#d4c8a8',
    sidebarMuted:  '#7a6840',
    text:          '#2a1e08',
    goldDark:      '#9a7030',
    gold:          '#c9a84c',
    danger:        '#8a3a3a',
    dangerBg:      'rgba(138,58,58,0.08)',
    dangerBorder:  'rgba(138,58,58,0.25)',
    unknownMuted:  '#999999',
    unknownBg:     'rgba(150,150,150,0.08)',
    unknownBorder: 'rgba(150,150,150,0.3)',
}

const inp: React.CSSProperties = {
    width: '100%', padding: '9px 11px', borderRadius: 7,
    background: '#fff', border: `1px solid ${C.sidebarBorder}`,
    color: C.text, fontSize: 14, outline: 'none', fontFamily: 'Georgia, serif',
}
const lbl: React.CSSProperties = {
    display: 'block', color: C.sidebarMuted, fontSize: 11,
    textTransform: 'uppercase', letterSpacing: '0.07em',
    marginBottom: 4, marginTop: 12, fontWeight: 700,
}

// ── Shared date/lifespan helpers ──────────────────────

/** Extract the leading year integer from a fuzzy date string like "1990-03-01" or "1990". */
function extractYear(v?: string | null | number): number | null {
    if (v == null) return null
    const m = String(v).match(/\d{3,4}/)
    return m ? parseInt(m[0], 10) : null
}

/**
 * Compare two fuzzy date strings properly.
 * Returns true if a is strictly before b.
 */
function dateBefore(a: string | null | undefined, b: string | null | undefined): boolean {
    if (!a || !b) return false
    return String(a) < String(b)
}

/**
 * Returns true if the two nodes' lifespans could overlap.
 * When either node has no dates at all, we include them.
 */
function lifespansOverlap(a: NetworkNode, b: NetworkNode): boolean {
    const aBirth = extractYear(a.birth_year)
    const aDeath = extractYear(a.death_year)
    const bBirth = extractYear(b.birth_year)
    const bDeath = extractYear(b.death_year)
    if (aBirth == null && aDeath == null) return true
    if (bBirth == null && bDeath == null) return true
    const aStart = aBirth ?? 0
    const aEnd   = aDeath ?? 9999
    const bStart = bBirth ?? 0
    const bEnd   = bDeath ?? 9999
    return aStart <= bEnd && bStart <= aEnd
}

// ── Add Member Popup ───────────────────────────────────────────────
interface AddMemberProps {
    anchorNode: NetworkNode | null
    nodes: NetworkNode[]
    edges: NetworkEdge[]
    activeBranchId: string | null
    onSubmit: (payload: {
        existing_person_id?: string
        first_name: string
        last_name: string
        birth_date: string | null
        death_date?: string | null
        birth_date_estimated?: boolean
        death_date_estimated?: boolean
        gender: string
        branch_id: string
        relationship: 'spouse' | 'child' | 'parent' | 'sibling' | 'half_sibling'
        shared_parent_id?: string
        coparent_id?: string
        child_type?: 'Biological' | 'Adopted' | 'Stepchild' | 'Foster'
    }) => Promise<void>
    onClose: () => void
}

interface AddMemberFormState {
    existing_person_id: string
    first_name: string
    last_name: string
    birth_year: string
    death_year: string
    birth_date_estimated: boolean
    death_date_estimated: boolean
    gender: string
    relationship: 'spouse' | 'child' | 'parent' | 'sibling' | 'half_sibling'
    shared_parent_id?: string
    coparent_id?: string
    child_type: 'Biological' | 'Adopted' | 'Stepchild' | 'Foster'
}

export function AddMemberPopup({ anchorNode, nodes, edges, activeBranchId, onSubmit, onClose }: AddMemberProps) {
    const isFirstPerson = !anchorNode

    const [form, setForm] = useState<AddMemberFormState>({
        existing_person_id: '',
        first_name: '',
        last_name: '',
        birth_year: '',
        death_year: '',
        birth_date_estimated: false,
        death_date_estimated: false,
        gender: 'Male',
        relationship: 'child',
        child_type: 'Biological',
    })
    const [msg,  setMsg]  = useState('')
    const [busy, setBusy] = useState(false)

    // Nodes filtered to those whose lifespan overlaps with the anchor person, sorted alphabetically
    const lifespanFilteredNodes = (anchorNode
        ? nodes.filter(n => n.id !== anchorNode.id && lifespansOverlap(n, anchorNode))
        : nodes
    ).slice().sort((a, b) => (a.label || '').localeCompare(b.label || ''))

    // Derive the anchor node's known parents from the edge graph, for the shared parent dropdown
    const anchorParentIds: Set<string> = new Set()
    if (anchorNode) {
        // Find family anchors where the anchor is a child
        const anchorParentFamIds = edges
            .filter(e => e.type === 'CHILD_OF' && e.target === anchorNode.id)
            .map(e => e.source)
        for (const famId of anchorParentFamIds) {
            edges
                .filter(e => e.target === famId && e.type === 'MARRIED_TO')
                .forEach(e => anchorParentIds.add(e.source))
        }
    }

    const save = async () => {
        if (!activeBranchId) { setMsg('Error: No active branch selected.'); return }
        
        // --- Name Validations ---
        // If an existing person is selected, we skip the name validation since we are linking, not creating.
        if (!form.existing_person_id) {
            const isAnonymizedParent = anchorNode && isUnknown(anchorNode);
            const isChildRelationship = form.relationship === 'child' || (isFirstPerson ? true : false);
            
            if (!form.first_name.trim() && !form.last_name.trim() && !(isAnonymizedParent && isChildRelationship)) {
                setMsg('Please provide at least a first or last name.'); 
                return 
            }
        }

        const birthDate = form.birth_year || null
        const deathDate = form.death_year || null

        // ── Co-parent required when anchor already has an existing family ──
        if (!isFirstPerson && form.relationship === 'child' && !form.coparent_id && anchorNode) {
            const existingFamIds = edges
                .filter(e => e.source === anchorNode.id && e.type === 'MARRIED_TO')
                .map(e => e.target)
            const hasExistingFamily = existingFamIds.some(famId =>
                edges.some(e => e.source === famId && e.type === 'CHILD_OF') &&
                edges.some(e => e.target === famId && e.type === 'MARRIED_TO' && e.source !== anchorNode.id)
            )
            if (hasExistingFamily) {
                setMsg(`${anchorNode.label.split(' ')[0]} already has children with another partner. Please select the co-parent for this child.`); return
            }
        }

        // ── Full date string comparison ──
        if (dateBefore(deathDate, birthDate)) {
            setMsg('Death date cannot be before birth date.'); return
        }

        if (anchorNode && birthDate) {
            const rel = form.relationship
            const anchorBirth = anchorNode.birth_year ?? null
            const anchorDeath = anchorNode.death_year ?? null

            // Skip birth-before-parent check for Adopted, Step and Foster children
            const isNonBiologicalChild = form.child_type === 'Adopted' || form.child_type === 'Foster' || form.child_type === 'Stepchild'

            if (rel === 'child' && !isNonBiologicalChild && anchorBirth && dateBefore(birthDate, anchorBirth)) {
                setMsg(`A ${form.child_type.toLowerCase()} child cannot be born (${birthDate}) before the parent (${anchorBirth}).`); return
            }

            if (rel === 'child' && anchorDeath && dateBefore(anchorDeath, birthDate)) {
                setMsg(`Child cannot be born (${birthDate}) after the parent ${anchorNode.label.split(' ')[0]} has already died (${anchorDeath}).`); return
            }

            if (rel === 'parent' && anchorBirth && dateBefore(anchorBirth, birthDate)) {
                setMsg(`Parent cannot be born (${birthDate}) after the child (${anchorBirth}).`); return
            }

            if (rel === 'spouse' && anchorDeath && dateBefore(anchorDeath, birthDate)) {
                setMsg(`Spouse cannot be born (${birthDate}) after ${anchorNode.label.split(' ')[0]} has already died (${anchorDeath}).`); return
            }

            if (rel === 'spouse' && deathDate && anchorBirth && dateBefore(deathDate, anchorBirth)) {
                setMsg(`${anchorNode.label.split(' ')[0]} (b. ${anchorBirth}) cannot marry someone who died in ${deathDate}.`); return
            }

            // Half sibling cannot be born before the shared parent, or after they died
            if (rel === 'half_sibling' && form.shared_parent_id) {
                const sharedParent = nodes.find(n => n.id === form.shared_parent_id)
                if (sharedParent) {
                    const sharedParentBirth = sharedParent.birth_year ?? null
                    const sharedParentDeath = sharedParent.death_year ?? null
                    const isNonBiological = form.child_type === 'Adopted' || form.child_type === 'Foster' || form.child_type === 'Stepchild'
                    if (!isNonBiological && sharedParentBirth && dateBefore(birthDate, sharedParentBirth)) {
                        setMsg(`A ${form.child_type.toLowerCase()} half sibling cannot be born (${birthDate}) before the shared parent ${sharedParent.label.split(' ')[0]} (${sharedParentBirth}).`); return
                    }
                    if (sharedParentDeath && dateBefore(sharedParentDeath, birthDate)) {
                        setMsg(`Half sibling cannot be born (${birthDate}) after the shared parent ${sharedParent.label.split(' ')[0]} has already died (${sharedParentDeath}).`); return
                    }
                }
            }

            // Sibling cannot be born after any of the anchor's parents have died
            if (rel === 'sibling') {
                const isNonBiological = form.child_type === 'Adopted' || form.child_type === 'Foster' || form.child_type === 'Stepchild'
                // Find the anchor's parent family anchors
                const anchorParentFamIds = edges
                    .filter(e => e.type === 'CHILD_OF' && e.target === anchorNode.id)
                    .map(e => e.source)
                const anchorParents = anchorParentFamIds.flatMap(famId =>
                    edges
                        .filter(e => e.target === famId && e.type === 'MARRIED_TO')
                        .map(e => nodes.find(n => n.id === e.source))
                        .filter(Boolean) as typeof nodes
                )
                for (const parent of anchorParents) {
                    const parentBirth = parent.birth_year ?? null
                    const parentDeath = parent.death_year ?? null
                    if (!isNonBiological && parentBirth && dateBefore(birthDate, parentBirth)) {
                        setMsg(`A ${form.child_type.toLowerCase()} sibling cannot be born (${birthDate}) before the parent ${parent.label.split(' ')[0]} (${parentBirth}).`); return
                    }
                    if (parentDeath && dateBefore(parentDeath, birthDate)) {
                        setMsg(`Sibling cannot be born (${birthDate}) after the parent ${parent.label.split(' ')[0]} has already died (${parentDeath}).`); return
                    }
                }
            }
            if (rel === 'child' && form.coparent_id) {
                const coparent = nodes.find(n => n.id === form.coparent_id)
                if (coparent) {
                    const coparentBirth = coparent.birth_year ?? null
                    const coparentDeath = coparent.death_year ?? null
                    const isNonBiologicalChild = form.child_type === 'Adopted' || form.child_type === 'Foster' || form.child_type === 'Stepchild'
                    if (!isNonBiologicalChild && coparentBirth && dateBefore(birthDate, coparentBirth)) {
                        setMsg(`A ${form.child_type.toLowerCase()} child cannot be born (${birthDate}) before the co-parent ${coparent.label.split(' ')[0]} (${coparentBirth}).`); return
                    }
                    if (coparentDeath && dateBefore(coparentDeath, birthDate)) {
                        setMsg(`Child cannot be born (${birthDate}) after the co-parent ${coparent.label.split(' ')[0]} has already died (${coparentDeath}).`); return
                    }
                }
            }
        }

        setBusy(true); setMsg('')
        try {
            await onSubmit({
                existing_person_id: form.existing_person_id || undefined,
                first_name:   form.first_name,
                last_name:    form.last_name,
                birth_date:   birthDate,
                death_date:   deathDate,
                birth_date_estimated: form.birth_date_estimated,
                death_date_estimated: form.death_date_estimated,
                gender:       form.gender,
                branch_id:    activeBranchId,
                relationship: isFirstPerson ? 'child' : form.relationship,
                shared_parent_id: isFirstPerson ? undefined : form.shared_parent_id,
                coparent_id:  isFirstPerson ? undefined : form.coparent_id,
                child_type:   isFirstPerson ? undefined : form.child_type,
            })
            setMsg('✓ Saved!')
                setTimeout(onClose, 900)
            } catch (err: any) {
                const detail = err?.response?.data?.detail

                let message = 'Error - try again.'

            if (Array.isArray(detail)) {
                message = detail
                    .map((e: any) => String(e.msg).replace(/^Value error,\s*/i, ''))
                    .join('\n')    } else if (typeof detail === 'string') {
                message = detail
            } else if (err?.message) {
                message = err.message
            }

            setMsg(message)
            } finally {
                setBusy(false)
            }
}

    return (
        <div style={{
            position: 'fixed', inset: 0, zIndex: 2000,
            background: 'rgba(0,0,0,0.4)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
            <div style={{
                background: C.sidebarBg, borderRadius: 14, padding: '26px 24px',
                width: 370, boxShadow: '0 12px 50px rgba(0,0,0,0.3)',
                border: `1px solid ${C.sidebarBorder}`,
                maxHeight: '90vh', overflowY: 'auto',
            }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 }}>
                    <div style={{ fontSize: 17, fontWeight: 700, color: C.text }}>
                        {isFirstPerson ? 'Add First Member' : 'Add Member'}
                    </div>
                    <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 19, cursor: 'pointer', color: C.sidebarMuted }}>✕</button>
                </div>

                {isFirstPerson ? (
                    <div style={{ fontSize: 12, color: C.sidebarMuted, marginBottom: 6, fontStyle: 'italic' }}>
                        Start your family tree by adding the first member.
                    </div>
                ) : anchorNode && (
                    <div style={{ fontSize: 12, color: C.sidebarMuted, marginBottom: 6, fontStyle: 'italic' }}>
                        Branching from: {anchorNode.label}
                    </div>
                )}

                {!isFirstPerson && (
                    <>
                        <label style={lbl}>Relationship to {anchorNode?.label.split(' ')[0] ?? 'person'}</label>
                        <select style={inp} value={form.relationship}
                            onChange={e => setForm(f => ({ ...f, relationship: e.target.value as AddMemberFormState['relationship'] }))}>
                            <option value="child">Child</option>
                            <option value="parent">Parent</option>
                            <option value="spouse">Spouse</option>
                            <option value="sibling">Sibling</option>
                            <option value="half_sibling">Half Sibling</option>
                        </select>

                        {/* Person Selection to link an existing node */}
                        <label style={lbl}>Member to add</label>
                        <select style={inp} value={form.existing_person_id}
                            onChange={e => setForm(f => ({ ...f, existing_person_id: e.target.value }))}>
                            <option value="">--- Create New Person ---</option>
                            {/* filtered to persons whose lifespan overlaps with the anchor */}
                            {lifespanFilteredNodes.map(n => (
                                <option key={n.id} value={n.id}>{n.label || 'Unknown Pessoa'}</option>
                            ))}
                        </select>

                        {form.relationship === 'child' && (
                            <>
                                <label style={lbl}>Child Type</label>
                                <select style={inp} value={form.child_type}
                                    onChange={e => setForm(f => ({ ...f, child_type: e.target.value as AddMemberFormState['child_type'] }))}>
                                    <option value="Biological">Biological</option>
                                    <option value="Adopted">Adopted</option>
                                    <option value="Stepchild">Stepchild</option>
                                    <option value="Foster">Foster</option>
                                </select>

                                <label style={lbl}>Co-parent <span style={{ fontWeight: 400, textTransform: 'none' }}>(optional)</span></label>
                                <select style={inp} value={form.coparent_id || ''}
                                    onChange={e => setForm(f => ({ ...f, coparent_id: e.target.value || undefined }))}>
                                    <option value="">Select a coparent (optional)</option>
                                    {/* filtered to persons whose lifespan overlaps with the anchor */}
                                    {lifespanFilteredNodes.map(n => (
                                        <option key={n.id} value={n.id}>{n.label}</option>
                                    ))}
                                </select>
                            </>
                        )}

                        {form.relationship === 'half_sibling' && (
                            <>
                                <label style={lbl}>Shared Parent</label>
                                <select style={inp} value={form.shared_parent_id || ''}
                                    onChange={e => setForm(f => ({ ...f, shared_parent_id: e.target.value || undefined }))}>
                                    <option value="">Select the shared parent</option>
                                    {/* Known parents of the anchor node appear first in their own group */}
                                    {lifespanFilteredNodes.filter(n => anchorParentIds.has(n.id)).length > 0 && (
                                        <optgroup label="Known parents">
                                            {lifespanFilteredNodes.filter(n => anchorParentIds.has(n.id)).map(n => (
                                                <option key={n.id} value={n.id}>{n.label}</option>
                                            ))}
                                        </optgroup>
                                    )}
                                    <optgroup label="Other persons">
                                        {lifespanFilteredNodes.filter(n => !anchorParentIds.has(n.id)).map(n => (
                                            <option key={n.id} value={n.id}>{n.label}</option>
                                        ))}
                                    </optgroup>
                                </select>
                            </>
                        )}
                    </>
                )}

                {/* Only render manual inputs if we are creating a brand new person (not linking an existing one) */}
                {!form.existing_person_id && (
                    <>
                        <label style={lbl}>First Name </label>
                        <input style={inp} value={form.first_name} maxLength={100}
                            onChange={e => setForm(f => ({ ...f, first_name: e.target.value }))} />

                        <label style={lbl}>Last Name </label>
                        <input style={inp} value={form.last_name} maxLength={100}
                            onChange={e => setForm(f => ({ ...f, last_name: e.target.value }))} />

                        <label style={lbl}>Date of Birth</label>
                        <input
                            style={inp}
                            type="text"
                            placeholder="YYYY, YYYY-MM, or YYYY-MM-DD"
                            value={form.birth_year}
                            onChange={e => setForm(f => ({ ...f, birth_year: e.target.value }))}
                        />

                        <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 }}>
                        <input
                            type="checkbox"
                            checked={form.birth_date_estimated}
                            onChange={e =>
                            setForm(f => ({
                            ...f,
                            birth_date_estimated: e.target.checked
                            }))
                        }
                        />
                            Circa
                        </label>

                        <label style={lbl}>Date of Death</label>
                        <input
                            style={inp}
                            type="text"
                            placeholder="YYYY, YYYY-MM, or YYYY-MM-DD"
                            value={form.death_year}
                            onChange={e => setForm(f => ({ ...f, death_year: e.target.value }))}
                        />

                        <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 }}>
                        <input
                            type="checkbox"
                            checked={form.death_date_estimated}
                            onChange={e =>
                            setForm(f => ({
                            ...f,
                            death_date_estimated: e.target.checked
                            }))
                            }
                        />
                            Circa
                        </label>

                        <label style={lbl}>Gender</label>
                        <select style={inp} value={form.gender}
                            onChange={e => setForm(f => ({ ...f, gender: e.target.value }))}>
                            <option>Male</option><option>Female</option><option>Other</option>
                        </select>
                    </>
                )}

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
                        fontSize: 14, fontWeight: 700,
                        opacity: busy ? 0.7 : 1,
                    }}>{busy ? 'Saving…' : 'Save'}</button>
                    <button onClick={onClose} style={{
                        flex: 1, padding: '11px', borderRadius: 8,
                        background: 'none', color: C.sidebarMuted,
                        border: `1px solid ${C.sidebarBorder}`, cursor: 'pointer',
                        fontSize: 14,
                    }}>Cancel</button>
                </div>
            </div>
        </div>
    )
}

// ── Edit Person Popup ──────────────────────────────────────────────
interface EditPersonProps {
    node: NetworkNode & { first_name?: string; last_name?: string }
    onSubmit: (payload: {
        first_name: string
        last_name: string
        birth_date: string | null
        death_date?: string | null
        birth_date_estimated?: boolean
        death_date_estimated?: boolean
        gender: string
        details?: Record<string, any>
    }) => Promise<void>
    onClose: () => void
}

export function EditPersonPopup({ node, onSubmit, onClose }: EditPersonProps) {
    const [form, setForm] = useState({
        first_name: isUnknown(node) ? '' : (node.first_name ?? ''),
        last_name:  isUnknown(node) ? '' : (node.last_name ?? ''),
        birth_year: node.birth_year ?? '',
        death_year: node.death_year ?? '',
        birth_date_estimated: node.birth_date_estimated ?? false,
        death_date_estimated: node.death_date_estimated ?? false,
        gender:     node.gender ?? 'Other',
    })
    const [msg,  setMsg]  = useState('')
    const [busy, setBusy] = useState(false)

    const save = async () => {
        if (!form.first_name) { setMsg('First name is required.'); return }

        const birthDate = form.birth_year || null
        const deathDate = form.death_year || null

        // ── Full date string comparison ──
        if (dateBefore(deathDate, birthDate)) {
            setMsg('Death date cannot be before birth date.'); return
        }

        setBusy(true); setMsg('')
        try {
            await onSubmit({
                first_name: form.first_name,
                last_name:  form.last_name,
                birth_date: birthDate,
                death_date: deathDate,
                birth_date_estimated: form.birth_date_estimated,
                death_date_estimated: form.death_date_estimated,
                gender:     form.gender,
            })

            setMsg('✓ Updated!')
            setTimeout(onClose, 900)

        } catch (err: any) {
            const detail = err?.response?.data?.detail

            let message = 'Error — try again.'

        if (Array.isArray(detail)) {
            message = detail
            .map((e: any) => String(e.msg).replace(/^Value error,\s*/i, ''))
            .join('\n')
        } else if (typeof detail === 'string') {
            message = detail
        } else if (err?.message) {
            message = err.message
        }

        setMsg(message)

    } finally {
        setBusy(false)
    }
}

    return (
        <div style={{
            position: 'fixed', inset: 0, zIndex: 2000,
            background: 'rgba(0,0,0,0.4)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
            <div style={{
                background: C.sidebarBg, borderRadius: 14, padding: '26px 24px',
                width: 370, boxShadow: '0 12px 50px rgba(0,0,0,0.3)',
                border: `1px solid ${C.sidebarBorder}`,
                maxHeight: '90vh', overflowY: 'auto',
            }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                    <div style={{ fontSize: 17, fontWeight: 700, color: C.text }}>Edit Member</div>
                    <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 19, cursor: 'pointer', color: C.sidebarMuted }}>✕</button>
                </div>

                <label style={lbl}>First Name <span style={{ color: '#d9534f' }}>*</span></label>
                <input style={inp} value={form.first_name} maxLength={100}
                    onChange={e => setForm(f => ({ ...f, first_name: e.target.value }))} />

                <label style={lbl}>Last Name <span style={{ color: '#d9534f' }}>*</span></label>
                <input style={inp} value={form.last_name} maxLength={100}
                    onChange={e => setForm(f => ({ ...f, last_name: e.target.value }))} />

                <label style={lbl}>Date of Birth</label>
                <input
                    style={inp}
                    type="text"
                    placeholder="YYYY, YYYY-MM, or YYYY-MM-DD"
                    value={form.birth_year}
                    onChange={e => setForm(f => ({ ...f, birth_year: e.target.value }))}
                />

                <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 }}>
                <input
                    type="checkbox"
                    checked={form.birth_date_estimated}
                    onChange={e =>
                    setForm(f => ({
                    ...f,
                    birth_date_estimated: e.target.checked
                    }))
                }
                />
                    Circa
                </label>

                <label style={lbl}>Date of Death</label>
                <input
                    style={inp}
                    type="text"
                    placeholder="YYYY, YYYY-MM, or YYYY-MM-DD"
                    value={form.death_year}
                    onChange={e => setForm(f => ({ ...f, death_year: e.target.value }))}
                />
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 }}>
                <input
                    type="checkbox"
                    checked={form.death_date_estimated}
                    onChange={e =>
                    setForm(f => ({
                        ...f,
                    death_date_estimated: e.target.checked
                    }))
                    }
                />
                    Circa
                </label>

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
                        fontSize: 14, fontWeight: 700,
                        opacity: busy ? 0.7 : 1,
                    }}>{busy ? 'Saving…' : 'Save Changes'}</button>
                    <button onClick={onClose} style={{
                        flex: 1, padding: '11px', borderRadius: 8,
                        background: 'none', color: C.sidebarMuted,
                        border: `1px solid ${C.sidebarBorder}`, cursor: 'pointer',
                        fontSize: 14,
                    }}>Cancel</button>
                </div>
            </div>
        </div>
    )
}

// ── Edit Relationship Popup ──────────────────────────────────────────────
interface EditRelationshipProps {
    edge: NetworkEdge
    onSubmit: (payload: any) => Promise<void>
    onClose: () => void
}

export function EditRelationshipPopup({ edge, onSubmit, onClose }: EditRelationshipProps) {
    const isMarriage = edge.type === 'MARRIED_TO';
    const isChild = edge.type === 'CHILD_OF';

    const [form, setForm] = useState({
        marriage_date: edge.metadata?.marriage_date || '',
        marriage_place: edge.metadata?.marriage_place || '',
        child_type: edge.metadata?.child_type || 'Biological',
    });
    const [msg, setMsg] = useState('');
    const [busy, setBusy] = useState(false);

    const save = async () => {
        setBusy(true); setMsg('');
        try {
            let payload: any = {};
            if (isMarriage) {
                payload = {
                    marriage_date: form.marriage_date || null,
                    marriage_place: form.marriage_place || null,
                };
            } else if (isChild) {
                payload = { relationship_type: form.child_type };
            }
            await onSubmit(payload);
            setMsg('✓ Updated!');
            setTimeout(onClose, 900);
        } catch (err: any) {
            setMsg(err?.message ?? 'Error — try again.');
        } finally {
            setBusy(false);
        }
    };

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
                maxHeight: '90vh', overflowY: 'auto',
            }} onClick={e => e.stopPropagation()}>
                <h3 style={{ margin: '0 0 16px', color: C.goldDark, fontSize: 18, fontWeight: 'normal' }}>
                    Edit Relationship
                </h3>

                {msg && (
                    <div style={{
                        padding: '10px 12px', marginBottom: 14, borderRadius: 6,
                        background: msg.includes('✓') ? '#e6f4ea' : '#fdf2f2',
                        color: msg.includes('✓') ? '#1e4620' : '#8a3a3a',
                        fontSize: 13, border: `1px solid ${msg.includes('✓') ? '#c3e6cb' : '#f5c6cb'}`
                    }}>
                        {msg}
                    </div>
                )}

                {isMarriage && (
                    <>
                        <label style={lbl}>Marriage Date</label>
                        <input style={inp} type="date" value={form.marriage_date}
                               onChange={e => setForm(f => ({ ...f, marriage_date: e.target.value }))} />

                        <label style={lbl}>Marriage Place</label>
                        <input style={inp} value={form.marriage_place}
                               onChange={e => setForm(f => ({ ...f, marriage_place: e.target.value }))} />
                    </>
                )}

                {isChild && (
                    <>
                        <label style={lbl}>Child Type</label>
                        <select style={inp} value={form.child_type}
                                onChange={e => setForm(f => ({ ...f, child_type: e.target.value }))}>
                            <option value="Biological">Biological</option>
                            <option value="Adopted">Adopted</option>
                            <option value="Stepchild">Stepchild</option>
                            <option value="Foster">Foster</option>
                        </select>
                    </>
                )}

                <div style={{ display: 'flex', gap: 10, marginTop: 24 }}>
                    <button onClick={save} disabled={busy} style={{
                        flex: 1, padding: '10px', borderRadius: 7,
                        background: C.goldDark, color: '#fff', border: 'none', cursor: 'pointer',
                        fontSize: 14,
                    }}>
                        {busy ? 'Saving...' : 'Save'}
                    </button>
                    <button onClick={onClose} disabled={busy} style={{
                        flex: 1, padding: '10px', borderRadius: 7,
                        background: '#fdf8ee', color: C.goldDark,
                        border: `1px solid ${C.sidebarBorder}`, cursor: 'pointer',
                        fontSize: 14,
                    }}>Cancel</button>
                </div>
            </div>
        </div>
    );
}

// ── Person Sidebar ─────────────────────────────────────────────────
interface PersonSidebarProps {
    node: NetworkNode & { first_name?: string; last_name?: string }
    edges: { source: string; target: string; type: string }[]
    nodes: NetworkNode[]
    onClose: () => void
    onAddMember: () => void
    onEdit: () => void
    onDelete: () => Promise<void>
    onAnonymise: () => Promise<void>
    onSelectPerson: (id: string) => void
    onEditRelationship: (edge: NetworkEdge) => void
}

function genderColor(g?: string) {
    if (g === 'Male')   return '#3a5c8a'
    if (g === 'Female') return '#8a3a5c'
    return '#6b5520'
}

export function PersonSidebar({ node, edges, nodes, onClose, onAddMember, onEdit, onDelete, onAnonymise, onSelectPerson, onEditRelationship }: PersonSidebarProps) {
    const unknown   = isUnknown(node)
    const col       = unknown ? C.unknownMuted : genderColor(node.gender)
    const firstName = unknown ? '—' : (node.first_name || node.label || '—')
    const lastName  = unknown ? '—' : (node.last_name || '—')

    const [confirmState, setConfirmState] = useState<null | 'anonymise' | 'delete'>(null)
    const [errMsg, setErrMsg] = useState('')

    const handleAnonymise = async () => {
        try {
            await onAnonymise()
        } catch (err: any) {
            setConfirmState(null)
            setErrMsg(err?.message ?? 'Failed to anonymise person.')
        }
    }

    const handleDelete = async () => {
        try {
            await onDelete()
        } catch (err: any) {
            setConfirmState(null)
            setErrMsg(err?.message ?? 'Failed to delete person.')
        }
    }

    // ── Resolve relationships by traversing family anchor nodes ────
    const safeEdges = edges ?? []
    const safeNodes = nodes ?? []
    const relationships: { label: string; name: string; id: string; edge: NetworkEdge }[] = []

    // Partners and children: find fam anchors where this person is a partner
    const partnerFamIds = safeEdges
        .filter(e => e.source === node.id && e.type === 'MARRIED_TO')
        .map(e => e.target)

    for (const famId of partnerFamIds) {
        // Other partners in this family
        safeEdges
            .filter(e => e.target === famId && e.type === 'MARRIED_TO' && e.source !== node.id)
            .forEach(e => {
                const p = safeNodes.find(n => n.id === e.source)
                if (p) relationships.push({ label: 'Partner', name: p.label, id: p.id, edge: e })
            })

        // Children of this family
        safeEdges
            .filter(e => e.source === famId && e.type === 'CHILD_OF')
            .forEach(e => {
                const c = safeNodes.find(n => n.id === e.target)
                if (c) relationships.push({ label: 'Child', name: c.label, id: c.id, edge: e })
            })
    }

    // Parents: find fam anchors where this person is a child
    const parentFamIds = safeEdges
        .filter(e => e.type === 'CHILD_OF' && e.target === node.id)
        .map(e => e.source)

    for (const famId of parentFamIds) {
        safeEdges
            .filter(e => e.target === famId && e.type === 'MARRIED_TO')
            .forEach(e => {
                const p = safeNodes.find(n => n.id === e.source)
                if (p) relationships.push({ label: 'Parent', name: p.label, id: p.id, edge: e })
            })
    }

    return (
        <div style={{
            width: 370, background: C.sidebarBg, flexShrink: 0,
            display: 'flex', flexDirection: 'column',
            borderLeft: `2px solid ${C.sidebarBorder}`,
            boxShadow: '-4px 0 20px rgba(0,0,0,0.10)',
            overflowY: 'auto', zIndex: 10,
        }}>
            {/* Gold top strip, gray for unknown nodes */}
            <div style={{ height: 6, background: unknown ? '#aaaaaa' : '#c9a84c', flexShrink: 0 }} />

            <div style={{ padding: '18px 18px 14px', borderBottom: `1px solid ${C.sidebarBorder}` }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div style={{
                        width: 50, height: 50, borderRadius: '50%',
                        background: `${col}18`, border: `2px solid ${col}`,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: 20, fontWeight: 700, color: col,
                    }}>
                        {unknown ? '?' : node.label.charAt(0)}
                    </div>
                    <button onClick={onClose} style={{
                        background: 'none', border: 'none', fontSize: 18,
                        cursor: 'pointer', color: C.sidebarMuted, padding: '2px 4px',
                    }}>✕</button>
                </div>
                <div style={{ marginTop: 10, fontSize: 16, fontWeight: 700, color: unknown ? C.unknownMuted : C.text, lineHeight: 1.35, fontStyle: unknown ? 'italic' : 'normal', wordBreak: 'break-word' }}>
                    {unknown ? 'Unknown Person' : node.label}
                </div>
                {!unknown && node.gender && (
                    <div style={{
                        display: 'inline-block', marginTop: 6,
                        padding: '2px 10px', borderRadius: 20,
                        background: `${col}15`, color: col,
                        fontSize: 11, fontWeight: 700, border: `1px solid ${col}30`,
                    }}>{node.gender}</div>
                )}
            </div>

            <div style={{ padding: '4px 18px', flex: 1 }}>
                {[
                    { label: 'First Name',    value: firstName },
                    { label: 'Last Name',     value: lastName },
                    {
                        label: 'Date of Birth',
                        value: unknown
                        ? '—'
                        : node.birth_year
                        ? `${node.birth_date_estimated ? 'c. ' : ''}${node.birth_year}`
                        : '—'
                    },
                    {
                        label: 'Date of Death',
                        value: unknown
                        ? '—'
                        : node.death_year
                        ? `${node.death_date_estimated ? 'c. ' : ''}${node.death_year}`
                        : '—'
                    },
                ].map(row => (
                    <div key={row.label} style={{ padding: '10px 0', borderBottom: `1px solid ${C.sidebarBorder}` }}>
                        <div style={{ fontSize: 10, color: C.sidebarMuted, textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700, marginBottom: 3 }}>
                            {row.label}
                        </div>
                        <div style={{ fontSize: 14, color: C.text, wordBreak: 'break-word' }}>{row.value}</div>
                    </div>
                ))}

                {/* Relationships section */}
                {relationships.length > 0 && (
                    <div style={{ padding: '10px 0', borderBottom: `1px solid ${C.sidebarBorder}` }}>
                        <div style={{ fontSize: 10, color: C.sidebarMuted, textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700, marginBottom: 6 }}>
                            Relationships
                        </div>
                        {relationships.map((r, i) => (
                        <div
                            key={i}
                            style={{
                                display: 'grid',
                                gridTemplateColumns: '62px minmax(0, 1fr) auto',
                                alignItems: 'center',
                                gap: 6,
                                fontSize: 14,
                                color: C.text,
                                marginBottom: 6,
                                minWidth: 0,
                            }}
                        >
                        <span style={{ color: C.sidebarMuted, fontSize: 12 }}>
                            {r.label}
                        </span>

                        <span
                            onClick={() => onSelectPerson(r.id)}
                            style={{
                                cursor: 'pointer',
                                color: C.goldDark,
                                textDecoration: 'underline',
                                textDecorationStyle: 'dotted',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                                minWidth: 0,
                            }}
                        >
                            {r.name}
                        </span>

                        <button
                            onClick={() => onEditRelationship(r.edge)}
                            style={{
                                padding: '3px 7px',
                                borderRadius: 6,
                                border: `1px solid ${C.gold}`,
                                background: 'transparent',
                                color: C.goldDark,
                                cursor: 'pointer',
                                fontSize: 11,
                                fontWeight: 700,
                            }}
                        >
                            Edit
                        </button>
                    </div>
                ))}
                    </div>
                )}
            </div>

            <div style={{ padding: '14px 18px 20px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <button onClick={onEdit} style={{
                    width: '100%', padding: '11px', borderRadius: 8,
                    background: C.goldDark, color: '#fff', border: 'none',
                    cursor: 'pointer', fontSize: 14, fontWeight: 600,
                }}>✎ Edit Info</button>
                <button onClick={onAddMember} style={{
                    width: '100%', padding: '11px', borderRadius: 8,
                    background: 'none', color: C.goldDark,
                    border: `1.5px solid ${C.gold}`, cursor: 'pointer',
                    fontSize: 14, fontWeight: 600,
                }}>+ Add Related Member</button>

                {confirmState === null && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {/* Make Unknown */}
                        {!unknown && (
                            <button onClick={() => { setConfirmState('anonymise'); setErrMsg('') }} style={{
                                width: '100%', padding: '11px', borderRadius: 8,
                                background: C.dangerBg, color: '#444444',
                                border: `1px solid ${C.dangerBorder}`, cursor: 'pointer',
                                fontSize: 14, fontWeight: 700,
                            }}>
                                {/* Outline person head icon */}
                                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" style={{ marginRight: 6, verticalAlign: 'middle' }}>
                                    <circle cx="7" cy="4.5" r="2.5" />
                                    <path d="M2 13c0-2.761 2.239-5 5-5s5 2.239 5 5" />
                                </svg>
                                Make Unknown
                            </button>
                        )}
                        {/* Remove Completely */}
                        <button onClick={() => { setConfirmState('delete'); setErrMsg('') }} style={{
                            width: '100%', padding: '11px', borderRadius: 8,
                            background: C.dangerBg, color: C.danger,
                            border: `1px solid ${C.dangerBorder}`, cursor: 'pointer',
                            fontSize: 14, fontWeight: 700,
                        }}>
                            {/* Trash icon */}
                            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: 6, verticalAlign: 'middle' }}>
                                <polyline points="1,3 13,3" />
                                <path d="M5 3V2h4v1" />
                                <rect x="2" y="3" width="10" height="9" rx="1" />
                                <line x1="5" y1="6" x2="5" y2="10" />
                                <line x1="9" y1="6" x2="9" y2="10" />
                            </svg>
                            Remove Completely
                        </button>
                    </div>
                )}

                {/* Error message from failed delete/anonymise */}
                {errMsg && (
                    <div style={{
                        padding: '8px 12px', borderRadius: 7, fontSize: 13,
                        background: C.dangerBg, color: C.danger,
                        border: `1px solid ${C.dangerBorder}`,
                    }}>
                        {errMsg}
                    </div>
                )}

                {/* Anonymise confirmation */}
                {confirmState === 'anonymise' && (
                    <div style={{
                        padding: '12px', borderRadius: 8,
                        background: C.dangerBg, border: `1px solid ${C.dangerBorder}`,
                    }}>
                        <div style={{ fontSize: 13, color: '#444444', marginBottom: 10, textAlign: 'center' }}>
                            Replace all info with "Unknown"? The node stays in the tree.
                        </div>
                        <div style={{ display: 'flex', gap: 8 }}>
                            <button onClick={handleAnonymise} style={{
                                flex: 1, padding: '9px', borderRadius: 7,
                                background: C.dangerBg, color: '#444444', border: `1px solid ${C.dangerBorder}`,
                                cursor: 'pointer', fontSize: 13, fontWeight: 700,
                            }}>Yes, make unknown</button>
                            <button onClick={() => setConfirmState(null)} style={{
                                flex: 1, padding: '9px', borderRadius: 7,
                                background: 'none', color: C.sidebarMuted,
                                border: `1px solid ${C.sidebarBorder}`, cursor: 'pointer',
                                fontSize: 13,
                            }}>Cancel</button>
                        </div>
                    </div>
                )}

                {/* Delete confirmation */}
                {confirmState === 'delete' && (
                    <div style={{
                        padding: '12px', borderRadius: 8,
                        background: C.dangerBg, border: `1px solid ${C.dangerBorder}`,
                    }}>
                        <div style={{ fontSize: 13, color: C.danger, marginBottom: 10, textAlign: 'center' }}>
                            Remove completely from the tree? This cannot be undone.
                        </div>
                        <div style={{ display: 'flex', gap: 8 }}>
                            <button onClick={handleDelete} style={{
                                flex: 1, padding: '9px', borderRadius: 7,
                                background: C.danger, color: '#fff', border: 'none',
                                cursor: 'pointer', fontSize: 13,
                            }}>Yes, remove</button>
                            <button onClick={() => setConfirmState(null)} style={{
                                flex: 1, padding: '9px', borderRadius: 7,
                                background: 'none', color: C.sidebarMuted,
                                border: `1px solid ${C.sidebarBorder}`, cursor: 'pointer',
                                fontSize: 13,
                            }}>Cancel</button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    )
}