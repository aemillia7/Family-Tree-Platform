import { C } from '../../constants/theme'

type BranchType = 'empty' | 'copy'

type Props = {
    branchName: string
    branchType: BranchType
    onBranchNameChange: (value: string) => void
    onBranchTypeChange: (value: BranchType) => void
    onCreate: () => void
    onClose: () => void
}

export default function CreateBranchPopup({
    branchName,
    branchType,
    onBranchNameChange,
    onBranchTypeChange,
    onCreate,
    onClose,
}: Props) {
    return (
        <div style={{
            position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.6)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
        }}>
            <div style={{
                background: '#1a2e1a', padding: 24, borderRadius: 8, width: 300,
                display: 'flex', flexDirection: 'column', gap: 16, border: `1px solid ${C.goldDark}`,
            }}>
                <h3 style={{ margin: 0, color: '#fff', fontSize: 18 }}>Create New Branch</h3>

                <input
                    type="text"
                    placeholder="Branch Name"
                    value={branchName}
                    maxLength={100}
                    onChange={e => onBranchNameChange(e.target.value)}
                    style={{
                        padding: 8,
                        borderRadius: 4,
                        border: '1px solid #4a634a',
                        background: '#122012',
                        color: '#fff',
                    }}
                />

                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ display: 'flex', gap: 16 }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#ccc', fontSize: 14, cursor: 'pointer' }}>
                            <input
                                type="radio"
                                name="branchType"
                                value="copy"
                                checked={branchType === 'copy'}
                                onChange={() => onBranchTypeChange('copy')}
                                style={{ accentColor: C.gold }}
                            />
                            Copy current branch
                        </label>

                        <label style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#ccc', fontSize: 14, cursor: 'pointer' }}>
                            <input
                                type="radio"
                                name="branchType"
                                value="empty"
                                checked={branchType === 'empty'}
                                onChange={() => onBranchTypeChange('empty')}
                                style={{ accentColor: C.gold }}
                            />
                            Start empty
                        </label>
                    </div>

                    <span style={{ fontSize: 12, color: C.navMuted, fontStyle: 'italic' }}>
                        {branchType === 'copy'
                            ? 'Clones all people and relations into a new workspace.'
                            : 'Starts with a completely blank canvas.'}
                    </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                    <button
                        onClick={onClose}
                        style={{
                            padding: '6px 12px',
                            background: 'none',
                            border: '1px solid rgba(255,255,255,0.2)',
                            color: '#ccc',
                            borderRadius: 4,
                            cursor: 'pointer',
                        }}
                    >
                        Cancel
                    </button>

                    <button
                        onClick={onCreate}
                        style={{
                            padding: '6px 12px',
                            background: C.gold,
                            color: '#fff',
                            border: 'none',
                            borderRadius: 4,
                            cursor: 'pointer',
                            fontWeight: 'bold',
                        }}
                    >
                        Create
                    </button>
                </div>
            </div>
        </div>
    )
}