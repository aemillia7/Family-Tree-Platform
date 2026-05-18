import { useState } from 'react'
import { C } from '../../constants/theme'
import { useMerge } from '../../hooks/useMerge'
import type { WorkspaceRead, DiffItem } from '../../api'

interface MergeModalProps {
    workspaces: WorkspaceRead[]
    activeBranchId: string | null
    authToken: string | null
    onClose: () => void
    onMergeComplete: () => void
}

function buildSummary(diffs: DiffItem[]): string {
    const counts: Record<string, number> = {}
    for (const d of diffs) {
        if (d.action === 'IGNORE') continue
        counts[d.action] = (counts[d.action] ?? 0) + 1
    }

    const parts: string[] = []
    if (counts.CREATE)  parts.push(`${counts.CREATE} person${counts.CREATE  > 1 ? 's' : ''} added`)
    if (counts.UPDATE)  parts.push(`${counts.UPDATE} person${counts.UPDATE  > 1 ? 's' : ''} updated`)
    if (counts.DELETE)  parts.push(`${counts.DELETE} person${counts.DELETE  > 1 ? 's' : ''} removed`)
    if (counts.RESTORE) parts.push(`${counts.RESTORE} person${counts.RESTORE > 1 ? 's' : ''} restored`)

    if (parts.length === 0) return 'Branches are identical — nothing to merge.'
    return parts.join(', ') + '.'
}

const MAX_BRANCH_LABEL = 28

function truncate(name: string): string {
    return name.length > MAX_BRANCH_LABEL ? name.slice(0, MAX_BRANCH_LABEL - 1) + '…' : name
}

const primaryBtn: React.CSSProperties = {
    padding: '9px 18px', borderRadius: 6,
    background: `linear-gradient(180deg, #c9a84c 0%, #9a7030 100%)`,
    color: '#fff', border: 'none', cursor: 'pointer',
    fontSize: 13, fontWeight: 700, fontFamily: 'Georgia, serif',
    boxShadow: '0 3px 10px rgba(154,112,48,0.35)',
}

const ghostBtn: React.CSSProperties = {
    padding: '9px 18px', borderRadius: 6,
    background: 'none', color: '#aaa',
    border: '1px solid rgba(255,255,255,0.15)',
    cursor: 'pointer', fontSize: 13, fontFamily: 'Georgia, serif',
}

export default function MergeModal({
    workspaces,
    activeBranchId,
    authToken,
    onClose,
    onMergeComplete,
}: MergeModalProps) {
    const { step, diffs, error, previewDiff, confirmMerge, reset } = useMerge(authToken)

    const currentTree = workspaces.find(ws =>
        ws.branches.some(b => b.id === activeBranchId)
    )
    const sourceBranch = currentTree?.branches.find(b => b.id === activeBranchId)

    const otherBranches = (currentTree?.branches ?? []).filter(b => b.id !== activeBranchId)
    const [targetBranchId, setTargetBranchId] = useState<string>(otherBranches[0]?.id ?? '')

    const hasChanges = diffs.some(d => d.action !== 'IGNORE')

    const handleClose = () => {
        reset()
        onClose()
    }

    return (
        <div style={{
            position: 'fixed', inset: 0,
            background: 'rgba(0,0,0,0.65)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 2000,
        }}>
            <div style={{
                background: '#1a2e1a',
                border: `1px solid ${C.goldDark}`,
                borderRadius: 10,
                width: 480, maxWidth: '95vw',
                display: 'flex', flexDirection: 'column',
                overflow: 'hidden',
                boxShadow: '0 24px 64px rgba(0,0,0,0.6)',
            }}>
                {/* Header */}
                <div style={{
                    padding: '18px 24px',
                    borderBottom: `1px solid rgba(255,255,255,0.08)`,
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                }}>
                    <div style={{ minWidth: 0, flex: 1, marginRight: 12 }}>
                        <div style={{ fontSize: 17, fontWeight: 700, color: C.navActive, fontFamily: 'Georgia, serif' }}>
                            Merge Branch
                        </div>
                        {sourceBranch && (
                            <div style={{ fontSize: 12, color: C.navMuted, marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                merging <strong style={{ color: C.gold }} title={sourceBranch.name}>{truncate(sourceBranch.name)}</strong> into…
                            </div>
                        )}
                    </div>
                    <button onClick={handleClose} style={{
                        background: 'none', border: 'none', color: C.navMuted,
                        fontSize: 20, cursor: 'pointer', lineHeight: 1, padding: 4, flexShrink: 0,
                    }}>✕</button>
                </div>

                {/* Body */}
                <div style={{ padding: '20px 24px' }}>

                    {/* Step 1: Pick target */}
                    {(step === 'idle' || step === 'error') && (
                        <>
                            <label style={{
                                display: 'block', fontSize: 11, fontWeight: 700,
                                color: C.navMuted, textTransform: 'uppercase',
                                letterSpacing: '0.06em', marginBottom: 8,
                            }}>
                                Merge into
                            </label>

                            {otherBranches.length === 0 ? (
                                <p style={{ color: C.navMuted, fontSize: 13 }}>
                                    No other branches available to merge into.
                                </p>
                            ) : (
                                <select
                                    value={targetBranchId}
                                    onChange={e => setTargetBranchId(e.target.value)}
                                    style={{
                                        width: '100%', padding: '10px 12px',
                                        background: '#122012', color: C.navActive,
                                        border: `1px solid ${C.navMuted}`,
                                        borderRadius: 6, fontSize: 14,
                                        fontFamily: 'Georgia, serif', cursor: 'pointer',
                                        outline: 'none',
                                    }}
                                >
                                    {otherBranches.map(b => (
                                        <option key={b.id} value={b.id} title={b.name} style={{ background: '#122012' }}>
                                            {truncate(b.name)}
                                        </option>
                                    ))}
                                </select>
                            )}

                            {error && (
                                <div style={{
                                    marginTop: 12, padding: '10px 14px', borderRadius: 6, fontSize: 13,
                                    background: 'rgba(138,40,40,0.12)', color: '#c06060',
                                    border: '1px solid rgba(138,40,40,0.3)',
                                }}>
                                    {error}
                                </div>
                            )}
                        </>
                    )}

                    {/* Step 2: Loading */}
                    {step === 'loadingDiff' && (
                        <div style={{ textAlign: 'center', padding: '24px 0', color: C.navMuted }}>
                            <div style={{ fontSize: 14 }}>Comparing branches…</div>
                        </div>
                    )}

                    {/* Step 3: Review */}
                    {step === 'reviewing' && (
                        <div style={{
                            padding: '14px 16px', borderRadius: 6,
                            background: 'rgba(255,255,255,0.04)',
                            border: '1px solid rgba(255,255,255,0.08)',
                            fontSize: 14, color: C.navActive,
                        }}>
                            {buildSummary(diffs)}
                        </div>
                    )}

                    {/* Step 4: Executing */}
                    {step === 'executing' && (
                        <div style={{ textAlign: 'center', padding: '24px 0', color: C.navMuted }}>
                            <div style={{ fontSize: 14 }}>Applying merge…</div>
                        </div>
                    )}

                    {/* Step 5: Done */}
                    {step === 'done' && (
                        <div style={{ textAlign: 'center', padding: '24px 0' }}>
                            <div style={{ fontSize: 15, color: '#3a8a4a', fontWeight: 700 }}>
                                Merge complete!
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div style={{
                    padding: '14px 24px',
                    borderTop: `1px solid rgba(255,255,255,0.08)`,
                    display: 'flex', gap: 8, justifyContent: 'flex-end',
                }}>
                    {step === 'done' && (
                        <button onClick={handleClose} style={primaryBtn}>Close</button>
                    )}

                    {step === 'reviewing' && (
                        <>
                            <button onClick={reset} style={ghostBtn}>← Back</button>
                            <button
                                onClick={() => confirmMerge(activeBranchId!, targetBranchId).then(onMergeComplete)}
                                disabled={!hasChanges}
                                style={{ ...primaryBtn, opacity: !hasChanges ? 0.45 : 1, cursor: !hasChanges ? 'not-allowed' : 'pointer' }}
                            >
                                Confirm Merge
                            </button>
                        </>
                    )}

                    {(step === 'idle' || step === 'error') && (
                        <>
                            <button onClick={handleClose} style={ghostBtn}>Cancel</button>
                            <button
                                onClick={() => previewDiff(activeBranchId!, targetBranchId)}
                                disabled={!targetBranchId || otherBranches.length === 0}
                                style={{ ...primaryBtn, opacity: !targetBranchId ? 0.45 : 1, cursor: !targetBranchId ? 'not-allowed' : 'pointer' }}
                            >
                                Preview →
                            </button>
                        </>
                    )}

                    {(step === 'loadingDiff' || step === 'executing') && (
                        <button style={{ ...ghostBtn, cursor: 'not-allowed', opacity: 0.5 }} disabled>Cancel</button>
                    )}
                </div>
            </div>
        </div>
    )
}