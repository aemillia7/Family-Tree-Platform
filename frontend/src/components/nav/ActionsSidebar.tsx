import { C } from '../../constants/theme'

type ActionsSidebarProps = {
    open: boolean
    onClose: () => void
    onCreateTree: () => void
    onCreateBranch: () => void
    onInvite: () => void
    onMerge: () => void
    onUndo: () => void
    onDeleteTree: () => void
    onDeleteBranch: () => void
    onClearBranch: () => void
    onDiscover: () => void
    createBranchDisabled?: boolean
    inviteDisabled?: boolean
    mergeDisabled?: boolean
    undoDisabled?: boolean
    deleteBranchDisabled?: boolean
    deleteTreeDisabled?: boolean
    clearBranchDisabled?: boolean
    isDiscoverDisabled?: boolean
}

export default function ActionsSidebar({
    open,
    onClose,
    onCreateTree,
    onCreateBranch,
    onInvite,
    onMerge,
    onUndo,
    onDeleteTree,
    onDeleteBranch,
    onClearBranch,
    onDiscover,
    createBranchDisabled = false,
    inviteDisabled = false,
    mergeDisabled = false,
    undoDisabled = false,
    deleteBranchDisabled = false,
    deleteTreeDisabled = false,
    clearBranchDisabled = false,
    isDiscoverDisabled = false,
}: ActionsSidebarProps) {

    const actionButtonStyle = {
        width: '100%',
        padding: '11px',
        borderRadius: 8,
        background: 'none',
        color: C.goldDark,
        border: `1.5px solid ${C.gold}`,
        cursor: 'pointer',
        fontSize: 14,
        fontWeight: 600,
        fontFamily: 'Georgia, serif',
        textAlign: 'left' as const,
    }

    const disabledStyle = {
        opacity: 0.45,
        cursor: 'not-allowed',
    }

    return (
        <div
            style={{
                position: 'fixed',
                top: 64,
                left: 0,
                right: 0,
                bottom: 0,
                display: 'flex',
                justifyContent: 'flex-start',
                zIndex: 999,
                pointerEvents: open ? 'auto' : 'none',
                background: open ? 'rgba(0,0,0,0.12)' : 'rgba(0,0,0,0)',
                transition: 'background 0.22s ease',
            }}
            onClick={onClose}
        >
            <aside
                onClick={event => event.stopPropagation()}
                style={{
                    width: 360,
                    background: C.sidebarBg,
                    flexShrink: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    borderRight: `2px solid ${C.sidebarBorder}`,
                    boxShadow: '4px 0 20px rgba(0,0,0,0.10)',
                    overflowY: 'auto',
                    zIndex: 10,
                    transform: open ? 'translateX(0)' : 'translateX(-100%)',
                    transition: 'transform 0.24s ease',
                }}
            >
                <div
                    style={{
                        height: 6,
                        background: '#c9a84c',
                        flexShrink: 0,
                    }}
                />

                <div
                    style={{
                        padding: '18px 18px 14px',
                        borderBottom: `1px solid ${C.sidebarBorder}`,
                    }}
                >
                    <div
                        style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'flex-start',
                        }}
                    >

                        <button
                            onClick={onClose}
                            style={{
                                background: 'none',
                                border: 'none',
                                fontSize: 18,
                                cursor: 'pointer',
                                color: C.sidebarMuted,
                                padding: '2px 4px',
                            }}
                        >
                            ✕
                        </button>
                    </div>

                    <div
                        style={{
                            marginTop: 10,
                            fontSize: 16,
                            fontWeight: 700,
                            color: C.text,
                            fontFamily: 'Georgia, serif',
                            lineHeight: 1.35,
                        }}
                    >
                        Tree Actions
                    </div>

                    <div
                        style={{
                            display: 'inline-block',
                            marginTop: 6,
                            padding: '2px 10px',
                            borderRadius: 20,
                            background: `${C.goldDark}15`,
                            color: C.goldDark,
                            fontSize: 11,
                            fontWeight: 700,
                            border: `1px solid ${C.goldDark}30`,
                        }}
                    >
                        Workspace tools
                    </div>
                </div>

                <div style={{ padding: '14px 18px', flex: 1 }}>
                    {[
                        {
                            label: 'Create Tree',
                            value: 'Create a new tree',
                        },
                        {
                            label: 'Create Branch',
                            value: 'Create a new branch inside the current tree',
                        },
                        {
                            label: 'Merge',
                            value: 'Merge changes between branches',
                        },
                        {
                            label: 'Invite User',
                            value: 'Invite another user to this workspace',
                        },
                        {
                            label: 'Undo',
                            value: 'Revert the latest available action',
                        },
                        {
                            label: 'Discover Relatives',
                            value: 'Find potential matches in other trees',
                        },
                        {
                            label: 'Clear Branch',
                            value: 'Remove all data from the current branch without deleting the branch',
                        },
                        {
                            label: 'Delete Branch',
                            value: 'Delete the current branch if it is not the main branch',
                        },
                        {
                            label: 'Delete Tree',
                            value: 'Delete the entire tree and all related branches',
                        },
                    ].map(row => (
                        <div
                            key={row.label}
                            style={{
                                padding: '10px 0',
                                borderBottom: `1px solid ${C.sidebarBorder}`,
                            }}
                        >
                            <div
                                style={{
                                    fontSize: 10,
                                    color: C.sidebarMuted,
                                    textTransform: 'uppercase',
                                    letterSpacing: '0.08em',
                                    fontWeight: 700,
                                    marginBottom: 3,
                                }}
                            >
                                {row.label}
                            </div>
                            <div
                                style={{
                                    fontSize: 14,
                                    color: C.text,
                                    fontFamily: 'Georgia, serif',
                                }}
                            >
                                {row.value}
                            </div>
                        </div>
                    ))}
                </div>

                <div
                    style={{
                        padding: '14px 18px 20px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                    }}
                >
                    <button
                        onClick={() => {
                            onCreateTree()
                            onClose()
                        }}
                        style={actionButtonStyle}
                    >
                        + New Tree
                    </button>

                    <button
                        onClick={() => {
                            onCreateBranch()
                            onClose()
                        }}
                        disabled={createBranchDisabled}
                        style={{
                            ...actionButtonStyle,
                            ...(createBranchDisabled ? disabledStyle : {}),
                        }}
                    >
                        + Create Branch
                    </button>

                    <button
                        onClick={() => {
                            onMerge()
                            onClose()
                        }}
                        disabled={mergeDisabled}
                        style={{
                            ...actionButtonStyle,
                            ...(mergeDisabled ? disabledStyle : {}),
                        }}
                    >
                        ⇌ Merge Branches
                    </button>

                    <button
                        onClick={() => {
                            onInvite()
                            onClose()
                        }}
                        disabled={inviteDisabled}
                        style={{
                            ...actionButtonStyle,
                            ...(inviteDisabled ? disabledStyle : {}),
                        }}
                    >
                        + Invite User
                    </button>

                    <button
                        onClick={() => {
                            onUndo()
                            onClose()
                        }}
                        disabled={undoDisabled}
                        style={{
                            ...actionButtonStyle,
                            ...(undoDisabled ? disabledStyle : {}),
                        }}
                    >
                        ⟲ Undo
                    </button>

                    <button
                        onClick={() => {
                            onDiscover()
                            onClose()
                        }}
                        disabled={isDiscoverDisabled}
                        style={{
                            ...actionButtonStyle,
                            ...(isDiscoverDisabled ? disabledStyle : {}),
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                        }}
                    >
                        <svg width="14" height="14" viewBox="0 0 14 14" fill="none"
                            stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                            <circle cx="5.5" cy="5.5" r="4" />
                            <line x1="9" y1="9" x2="13" y2="13" />
                        </svg>
                        Discover Relatives
                    </button>

                    <button
                        onClick={() => {
                            onClearBranch()
                            onClose()
                        }}
                        disabled={clearBranchDisabled}
                        style={{
                            ...actionButtonStyle,
                            ...(clearBranchDisabled ? disabledStyle : {}),
                        }}
                    >
                        ↺ Clear Branch
                    </button>

                    <button
                        onClick={() => {
                            onDeleteBranch()
                            onClose()
                        }}
                        disabled={deleteBranchDisabled}
                        style={{
                            ...actionButtonStyle,
                            ...(deleteBranchDisabled ? disabledStyle : {}),
                        }}
                    >
                        − Delete Branch
                    </button>

                    <button
                        onClick={() => {
                            onDeleteTree()
                            onClose()
                        }}
                        disabled={deleteTreeDisabled}
                        style={{
                            ...actionButtonStyle,
                            ...(deleteTreeDisabled ? disabledStyle : {}),
                        }}
                    >
                        🗑 Delete Tree
                    </button>
                </div>
            </aside>
        </div>
    )
}