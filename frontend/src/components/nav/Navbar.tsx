import type { NetworkNode, WorkspaceRead } from '../../api'
import { C } from '../../constants/theme'
import SearchBar from './SearchBar'
import UserMenu from './UserMenu'
import { useState } from 'react'
import InviteUserPopup from '../popups/InviteUserPopup'

type Props = {
    treeLogo: string
    workspaces: WorkspaceRead[]
    activeBranchId: string | null
    isLoading: boolean
    nodes: NetworkNode[]
    authUsername: string
    authEmail: string
    token: string
    onBranchChange: (branchId: string) => void
    onCreateBranchClick: () => void
    onMergeClick: () => void
    onUndo: () => void
    onSearchSelect: (node: NetworkNode) => void
    onCreateTreeClick: () => void
    onLogout: () => void
    onTreeClick: () => void
}

export default function Navbar({
    treeLogo,
    workspaces,
    activeBranchId,
    isLoading,
    nodes,
    authUsername,
    authEmail,
    token,
    onBranchChange,
    onCreateBranchClick,
    onMergeClick,
    onUndo,
    onSearchSelect,
    onCreateTreeClick,
    onLogout,
    onTreeClick,
}: Props) {
    const [inviteOpen, setInviteOpen] = useState(false)

    const activeWorkspace = workspaces.find(ws =>
        ws.branches.some(b => b.id === activeBranchId)
    )

    return (
    <>
        <div style={{
            background: C.navBg,
            flexShrink: 0,
            padding: '0 28px',
            height: 64,
            display: 'flex',
            alignItems: 'center',
            gap: 28,
            borderBottom: `2px solid ${C.navBorder}`,
            boxShadow: '0 3px 14px rgba(0,0,0,0.5)',
            zIndex: 20,
        }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginRight: 20 }}>
                <div style={{
                    width: 40,
                    height: 40,
                    borderRadius: 8,
                    overflow: 'hidden',
                    border: `1px solid ${C.gold}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: C.goldDark,
                }}>
                    <img
                        src={treeLogo}
                        alt="Tree logo"
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                </div>

                <div style={{
                    fontWeight: 700,
                    fontSize: 17,
                    color: C.navActive,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                }}>
                    Ancestral Heritage

                    <select
                        value={activeBranchId || ''}
                        onChange={e => onBranchChange(e.target.value)}
                        style={{
                            background: 'transparent',
                            color: C.gold,
                            border: `1px solid ${C.navMuted}`,
                            borderRadius: 4,
                            padding: '4px 8px',
                            fontSize: 14,
                            fontFamily: 'Georgia, serif',
                            cursor: 'pointer',
                            outline: 'none',
                        }}
                        disabled={isLoading || workspaces.length === 0}
                    >
                        {workspaces.length === 0 ? (
                            <option value="" disabled>
                                {isLoading ? 'Loading workspaces...' : 'No Tree Available'}
                            </option>
                        ) : (
                            workspaces.map(ws => (
                                <optgroup key={ws.id} label={ws.name}>
                                    {ws.branches.map(b => (
                                        <option
                                            key={b.id}
                                            value={b.id}
                                            style={{ background: C.navBg, color: C.navActive }}
                                        >
                                            {b.name}
                                        </option>
                                    ))}
                                </optgroup>
                            ))
                        )}
                    </select>

                    <button
                        onClick={onCreateBranchClick}
                        disabled={workspaces.length === 0}
                        style={{
                            background: 'transparent',
                            border: `1px solid ${C.navMuted}`,
                            borderRadius: 4,
                            color: C.navMuted,
                            fontSize: 12,
                            padding: '4px 8px',
                            cursor: workspaces.length === 0 ? 'not-allowed' : 'pointer',
                            fontFamily: 'Georgia, serif',
                        }}
                    >
                        + Branch
                    </button>

                    <button
                        onClick={() => setInviteOpen(true)}
                        disabled={!activeWorkspace}
                        style={{
                            background: 'transparent',
                            border: `1px solid ${C.navMuted}`,
                            borderRadius: 4,
                            color: C.navMuted,
                            fontSize: 12,
                            padding: '4px 8px',
                            cursor: !activeWorkspace ? 'not-allowed' : 'pointer',
                            fontFamily: 'Georgia, serif',
                        }}
                    >
                        + Invite
                    </button>


                    <button
                        onClick={onMergeClick}
                        disabled={workspaces.length === 0 || !activeBranchId}
                        style={{
                            background: 'transparent',
                            border: `1px solid ${C.navMuted}`,
                            borderRadius: 4,
                            color: C.navMuted,
                            fontSize: 12,
                            padding: '4px 8px',
                            cursor: (workspaces.length === 0 || !activeBranchId) ? 'not-allowed' : 'pointer',
                            fontFamily: 'Georgia, serif',
                        }}
                    >
                        ⇌ Merge
                    </button>

                    <button
                        onClick={onUndo}
                        disabled={isLoading || !activeBranchId}
                        style={{
                            background: 'transparent',
                            border: `1px solid ${C.navMuted}`,
                            borderRadius: 4,
                            color: C.navMuted,
                            fontSize: 12,
                            padding: '4px 8px',
                            cursor: (isLoading || !activeBranchId) ? 'not-allowed' : 'pointer',
                            fontFamily: 'Georgia, serif',
                        }}
                    >
                        ⟲ Undo
                    </button>
                </div>
            </div>

                    <button
                        onClick={onTreeClick}
                        style={{
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                            color: C.navActive,
                            fontSize: 14,
                            fontWeight: 600,
                            borderBottom: `2px solid ${C.gold}`,
                            padding: '20px 6px',
                            fontFamily: 'Georgia, serif',
                        }}
                    >
                        Tree
                    </button>

            <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 14 }}>
                <SearchBar
                    nodes={nodes}
                    onSelect={onSearchSelect}
                />

                <button
                    onClick={onCreateTreeClick}
                    style={{
                        background: C.goldDark,
                        border: 'none',
                        borderRadius: 20,
                        color: '#fff',
                        fontSize: 12,
                        cursor: 'pointer',
                        padding: '6px 12px',
                        fontFamily: 'Georgia, serif',
                        fontWeight: 'bold',
                    }}
                >
                    + New Tree
                </button>

                    <UserMenu
                    username={authUsername}
                    email={authEmail}
                    onLogout={onLogout}
                />
            </div>
        </div>

        {activeWorkspace && (
            <InviteUserPopup
                treeId={activeWorkspace.id}
                token={token}
                open={inviteOpen}
                onClose={() => setInviteOpen(false)}
            />
        )}
    </>
)
}