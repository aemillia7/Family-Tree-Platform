import type { NetworkNode, WorkspaceRead } from '../../api'
import { C } from '../../constants/theme'
import SearchBar from './SearchBar'
import UserMenu from './UserMenu'
import { useState } from 'react'
import InviteUserPopup from '../popups/InviteUserPopup'
import ActionsSidebar from './ActionsSidebar'

type Props = {
    treeLogo: string
    workspaces: WorkspaceRead[]
    activeBranchId: string | null
    isLoading: boolean
    nodes: NetworkNode[]
    authUsername: string
    authEmail: string
    token: string
    userRole: 'OWNER' | 'EDITOR' | 'VIEWER' | null
    onBranchChange: (branchId: string) => void
    onCreateBranchClick: () => void
    onMergeClick: () => void
    onUndo: () => void
    onDeleteBranch: () => void
    onClearBranch: () => void
    onDeleteTree: () => void
    onDiscoverClick: () => void
    onSearchSelect: (node: NetworkNode) => void
    onCreateTreeClick: () => void
    onLogout: () => void
    onTreeClick: () => void
}

const MAX_LABEL = 22

function truncate(name: string): string {
    return name.length > MAX_LABEL ? name.slice(0, MAX_LABEL - 1) + '…' : name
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
    userRole,
    onBranchChange,
    onCreateBranchClick,
    onMergeClick,
    onUndo,
    onDeleteBranch,
    onClearBranch,
    onDeleteTree,
    onDiscoverClick,
    onSearchSelect,
    onCreateTreeClick,
    onLogout,
    onTreeClick,
}: Props) {
    const [inviteOpen, setInviteOpen] = useState(false)
    const [actionsOpen, setActionsOpen] = useState(false)

    const activeWorkspace = workspaces.find(ws =>
        ws.branches.some(b => b.id === activeBranchId)
    )

    const activeBranch = activeWorkspace?.branches.find(
        b => b.id === activeBranchId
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
                
            <button
                onClick={() => setActionsOpen(true)}
                style={{
                    background: 'transparent',
                    border: `1px solid ${C.navMuted}`,
                    borderRadius: 4,
                    color: C.navMuted,
                    fontSize: 18,
                    padding: '2px 9px',
                    cursor: 'pointer',
                    
                }}
            >
                ☰
            </button>
                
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
                            maxWidth: 200,
                        }}
                        disabled={isLoading || workspaces.length === 0}
                    >
                        {workspaces.length === 0 ? (
                            <option value="" disabled>
                                {isLoading ? 'Loading workspaces...' : 'No Tree Available'}
                            </option>
                        ) : (
                            workspaces.map(ws => (
                                <optgroup key={ws.id} label={truncate(ws.name)} title={ws.name}>
                                    {ws.branches.map(b => (
                                        <option
                                            key={b.id}
                                            value={b.id}
                                            title={b.name}
                                            style={{ background: C.navBg, color: C.navActive }}
                                        >
                                            {truncate(b.name)}
                                        </option>
                                    ))}
                                </optgroup>
                            ))
                        )}
                    </select>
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
                            
                        }}
                    >
                        Tree
                    </button>

            <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 14 }}>
                <SearchBar
                    nodes={nodes}
                    onSelect={onSearchSelect}
                />
                {userRole && (
                    <div style={{
                        padding: '3px 10px',
                        borderRadius: 10,
                        fontSize: 11,
                        fontWeight: 700,
                        letterSpacing: '0.05em',
                        textTransform: 'uppercase',
                        background: userRole === 'OWNER'
                            ? 'rgba(201,168,76,0.15)'
                            : userRole === 'EDITOR'
                            ? 'rgba(58,92,138,0.15)'
                            : 'rgba(120,120,120,0.15)',
                        color: userRole === 'OWNER'
                            ? C.gold
                            : userRole === 'EDITOR'
                            ? '#6a9fd8'
                            : '#888888',
                        border: `1px solid ${userRole === 'OWNER'
                            ? 'rgba(201,168,76,0.3)'
                            : userRole === 'EDITOR'
                            ? 'rgba(58,92,138,0.3)'
                            : 'rgba(120,120,120,0.3)'}`,
                    }}>
                        {userRole === 'OWNER' ? 'Owner' : userRole === 'EDITOR' ? 'Editor' : 'Viewer'}
                    </div>
                )}
                    <UserMenu
                    username={authUsername}
                    email={authEmail}
                    token={token}
                    userRole={userRole}
                    onLogout={onLogout}
                />
            </div>
        </div>

            <ActionsSidebar
                open={actionsOpen}
                onClose={() => setActionsOpen(false)}
                onCreateTree={onCreateTreeClick}
                onCreateBranch={onCreateBranchClick}
                onInvite={() => setInviteOpen(true)}
                onMerge={onMergeClick}
                onUndo={onUndo}
                onDeleteBranch={onDeleteBranch}
                onClearBranch={onClearBranch}
                onDeleteTree={onDeleteTree}
                onDiscover={onDiscoverClick}
                createBranchDisabled={workspaces.length === 0}
                inviteDisabled={!activeWorkspace}
                mergeDisabled={workspaces.length === 0 || !activeBranchId}
                undoDisabled={isLoading || !activeBranchId}
                deleteBranchDisabled={
                    !activeBranch ||
                    ['main', 'master'].includes(activeBranch.name.toLowerCase())
                }
                clearBranchDisabled={!activeBranch}
                deleteTreeDisabled={!activeWorkspace}
                isDiscoverDisabled={!activeBranchId}
            />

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