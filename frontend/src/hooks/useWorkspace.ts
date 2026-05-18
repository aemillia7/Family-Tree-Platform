import { useEffect, useState } from 'react'
import {
    fetchWorkspaces,
    createTree,
    createBranch,
    fetchMyRole,
} from '../api'
import type { WorkspaceRead } from '../api'

type BranchType = 'empty' | 'copy'
type UserRole = 'OWNER' | 'EDITOR' | 'VIEWER' | null

export function useWorkspace(authToken: string | null) {
    const [workspaces, setWorkspaces] = useState<WorkspaceRead[]>([])
    const [activeBranchId, setActiveBranchId] = useState<string | null>(null)
    const [isWorkspaceLoading, setIsWorkspaceLoading] = useState(true)
    const [userRole, setUserRole] = useState<UserRole>(null)

    const reloadWorkspaces = async (preferredBranchId?: string | null) => {
    if (!authToken) return

    const ws = await fetchWorkspaces(authToken)
    setWorkspaces(ws)

    const allBranches = ws.flatMap(workspace => workspace.branches)

    if (
        preferredBranchId &&
        allBranches.some(branch => branch.id === preferredBranchId)
    ) {
        setActiveBranchId(preferredBranchId)
        return
    }

    setActiveBranchId(ws[0]?.branches[0]?.id ?? null)
}

    useEffect(() => {
        if (!authToken) {
            setWorkspaces([])
            setActiveBranchId(null)
            setIsWorkspaceLoading(false)
            setUserRole(null)
            return
        }

        async function loadWorkspaces() {
            try {
                await reloadWorkspaces()
            } catch (err) {
                console.error('Failed to fetch workspaces:', err)
            } finally {
                setIsWorkspaceLoading(false)
            }
        }

        loadWorkspaces()
    }, [authToken])

    // ── Fetch role whenever the active branch changes ──────────────
    useEffect(() => {
        if (!authToken || !activeBranchId || workspaces.length === 0) {
            setUserRole(null)
            return
        }
        const activeTree = workspaces.find(ws =>
            ws.branches.some(b => b.id === activeBranchId)
        )
        if (!activeTree) { setUserRole(null); return }

        fetchMyRole(activeTree.id, authToken)
            .then(role => setUserRole(role))
            .catch(() => setUserRole(null))
    }, [activeBranchId, authToken, workspaces])

    const createTreeWorkspace = async (treeName: string) => {
        if (!authToken || !treeName.trim()) return

        const newTree = await createTree({ name: treeName.trim() }, authToken)

        setWorkspaces(prev => [...prev, newTree])

        if (newTree.branches && newTree.branches.length > 0) {
            setActiveBranchId(newTree.branches[0].id)
        }
    }

    const createBranchWorkspace = async (
        branchName: string,
        branchType: BranchType
    ) => {
        if (!authToken) throw new Error('Not logged in')
        if (!activeBranchId) throw new Error('No branch selected')
        if (!branchName.trim()) throw new Error('Please enter a name for the branch')

        const currentTree = workspaces.find(ws =>
            ws.branches.some(branch => branch.id === activeBranchId)
        )

        if (!currentTree) {
            throw new Error('Could not find the current tree')
        }

        const payload: { name: string; copy_from?: string } = {
            name: branchName.trim(),
        }

        if (branchType === 'copy') {
            payload.copy_from = activeBranchId
        }

        const newBranch = await createBranch(currentTree.id, payload, authToken)

        setWorkspaces(prev =>
            prev.map(ws =>
                ws.id === currentTree.id
                    ? { ...ws, branches: [...ws.branches, newBranch] }
                    : ws
            )
        )

        setActiveBranchId(newBranch.id)
    }

    return {
        workspaces,
        activeBranchId,
        setActiveBranchId,
        isWorkspaceLoading,
        userRole,
        createTreeWorkspace,
        createBranchWorkspace,
        reloadWorkspaces,
    }
}