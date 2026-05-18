import { C } from '../../constants/theme'

type Props = {
    treeName: string
    error?: string
    onTreeNameChange: (value: string) => void
    onCreate: () => void
    onClose: () => void
}

export default function CreateTreeModal({
    treeName,
    error,
    onTreeNameChange,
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
                <h3 style={{ margin: 0, color: '#fff', fontSize: 18 }}>Create New Tree</h3>

                <input
                    type="text"
                    placeholder="Tree Name"
                    value={treeName}
                    maxLength={100}
                    onChange={e => onTreeNameChange(e.target.value)}
                    style={{
                        padding: 8,
                        borderRadius: 4,
                        border: error
                            ? '1px solid #ff6b6b'
                            : '1px solid #4a634a',
                        background: '#122012',
                        color: '#fff',
                    }}
                />

                {error && (
                    <span style={{
                        color: '#ff6b6b',
                        fontSize: 12,
                        marginTop: -10,
                    }}>
                        {error}
                    </span>
                )}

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