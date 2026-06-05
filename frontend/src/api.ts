// API Client Component
// All HTTP communication with the backend lives here.

//const BASE_URL = 'http://193.219.42.55:8000'
const BASE_URL = 'http://localhost:8000'

export interface NetworkNode {
    id: string
    label: string
    first_name?: string
    last_name?: string
    birth_year?: string
    death_year?: string
    birth_date_estimated?: boolean
    death_date_estimated?: boolean
    gender?: string
    bio?: string
    x?: number
    y?: number
}

export interface NetworkEdge {
    source: string
    target: string
    type: string
    points?: { x: number; y: number }[]
    fam_id?: string
    metadata?: Record<string, any>;
    is_cycle?: boolean
}

export interface NetworkData {
    nodes: NetworkNode[]
    edges: NetworkEdge[]
}

export interface CreatePersonPayload {
    first_name: string
    last_name: string
    birth_date: string | null
    death_date?: string | null
    gender: string
    branch_id: string
    relationship?: string
    shared_parent_id?: string
    coparent_id?: string
    child_type?: string
}

export interface UpdatePersonPayload {
    first_name?: string
    last_name?: string
    birth_date?: string | null
    death_date?: string | null
    gender?: string
    details?: Record<string, any>
}

export interface BranchRead {
    id: string
    tree_id: string
    name: string
    is_merged: boolean
}

export interface WorkspaceRead {
    id: string
    name: string
    description?: string
    branches: BranchRead[]
}

export interface DiffItem {
    entity_id: string
    action: 'CREATE' | 'UPDATE' | 'DELETE' | 'RESTORE' | 'IGNORE'
    changes: Record<string, any>
}

export function isUnknown(node: NetworkNode): boolean {
    return node.label === '__unknown__'
}

export interface LoginResponse {
    access_token: string
    is_admin: boolean
    user_id: string
    status: string
    message: string
    token_type: string
}

export interface AdminUser {
    id: string
    username: string
    email: string
    is_admin: boolean
    created_at: string
    tree_count: number
    branch_count: number
}

export async function login(email: string, password: string): Promise<LoginResponse> {
    const res = await fetch(`${BASE_URL}/login/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
    })
    if (!res.ok) throw new Error('Login failed')
    return res.json()
}

export async function register(
    username: string,
    email: string,
    password: string
): Promise<void> {
    const res = await fetch(`${BASE_URL}/register/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, email, password }),
    })
    if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.detail ?? 'Registration failed')
    }
}

export async function fetchWorkspaces(token: string): Promise<WorkspaceRead[]> {
    const res = await fetch(`${BASE_URL}/api/`, {
        headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
        },
    })
    if (!res.ok) throw new Error('Failed to fetch workspaces')
    return res.json()
}

export async function fetchNetwork(token: string, branch_id: string): Promise<NetworkData> {
    const res = await fetch(`${BASE_URL}/api/network?branch_id=${branch_id}`, {
        headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
        },
    })
    if (!res.ok) throw new Error('Failed to fetch network')
    return res.json()
}

export async function createPerson(
    payload: CreatePersonPayload,
    target_id: string | null | undefined,
    token: string
): Promise<{ id: string; name: string }> {
    const endpoint = target_id
        ? `${BASE_URL}/persons/${target_id}/relatives`
        : `${BASE_URL}/persons/`

    const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
    })
    if (!res.ok) {
    const data = await res.json().catch(() => ({}))

    if (Array.isArray(data.detail)) {
        throw new Error(
            data.detail
            .map((e: any) => String(e.msg).replace(/^Value error,\s*/i, ''))
            .join('\n')
        )
    }

        throw new Error(data.detail ?? 'Failed to create person')
    }

    return res.json()
}

export async function updatePerson(
    id: string,
    payload: UpdatePersonPayload,
    token: string
): Promise<any> {
    const res = await fetch(`${BASE_URL}/persons/${id}`, {
        method: 'PATCH',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
    })

    if (!res.ok) {
        const data = await res.json().catch(() => ({}))

        if (Array.isArray(data.detail)) {
            throw new Error(
                data.detail
                .map((e: any) => String(e.msg).replace(/^Value error,\s*/i, ''))
                .join('\n')
            )
        }

        throw new Error(data.detail ?? 'Failed to update person')
    }

    return res.json()
}

export async function anonymisePerson(
    id: string,
    token: string
): Promise<void> {
    const res = await fetch(`${BASE_URL}/persons/${id}/anonymise`, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${token}`,
        },
    })
    if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.detail ?? 'Failed to anonymise person')
    }
}

export async function deletePerson(
    id: string,
    token: string
): Promise<void> {
    const res = await fetch(`${BASE_URL}/persons/${id}`, {
        method: 'DELETE',
        headers: {
            'Authorization': `Bearer ${token}`,
        },
    })
    if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.detail ?? 'Failed to delete person')
    }
}

export async function createTree(
    payload: { name: string; description?: string },
    token: string
): Promise<WorkspaceRead> {
    const res = await fetch(`${BASE_URL}/api/trees`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
    })
    if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.detail ?? 'Failed to create tree')
    }
    return res.json()
}

export async function createBranch(
    treeId: string,
    payload: { name: string; copy_from?: string },
    token: string
): Promise<BranchRead> {
    const res = await fetch(`${BASE_URL}/api/trees/${treeId}/branches`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
    })
    if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.detail ?? 'Failed to create branch')
    }
    return res.json()
}

export async function deleteBranch(
    treeId: string,
    branchId: string,
    token: string
): Promise<void> {
    const res = await fetch(
        `${BASE_URL}/api/trees/${treeId}/branches/${branchId}`,
        {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json',
            },
        }
    )

    if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.detail ?? 'Failed to delete branch')
    }
}

export async function clearBranch(
    treeId: string,
    branchId: string,
    token: string
): Promise<void> {
    const res = await fetch(
        `${BASE_URL}/api/trees/${treeId}/branches/${branchId}/clear`,
        {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json',
            },
        }
    )

    if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.detail ?? 'Failed to clear branch')
    }
}

export async function deleteTree(
    treeId: string,
    token: string
): Promise<void> {
    const res = await fetch(
        `${BASE_URL}/api/trees/${treeId}`,
        {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json',
            },
        }
    )

    if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.detail ?? 'Failed to delete tree')
    }
}

export async function undoLastChange(
    branchId: string,
    token: string
): Promise<void> {
    const res = await fetch(`${BASE_URL}/api/${branchId}/undo`, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
        },
    })

    if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.detail ?? 'Failed to undo last change')
    }
}

export async function fetchMergeDiff(
    sourceBranchId: string,
    targetBranchId: string,
    token: string
): Promise<DiffItem[]> {
    const res = await fetch(
        `${BASE_URL}/api/branches/${sourceBranchId}/merge/${targetBranchId}/diff`,
        {
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json',
            },
        }
    )
    if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.detail ?? 'Failed to fetch merge diff')
    }
    return res.json()
}

export async function executeMerge(
    sourceBranchId: string,
    targetBranchId: string,
    approvedDiffs: DiffItem[],
    token: string
): Promise<{ status: string; transaction_id: string }> {
    const res = await fetch(
        `${BASE_URL}/api/branches/${sourceBranchId}/merge/${targetBranchId}`,
        {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(approvedDiffs),
        }
    )
    if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.detail ?? 'Merge failed')
    }
    return res.json()
}

export async function inviteUserToTree(
    treeId: string,
    payload: { email: string; role: 'VIEWER' | 'EDITOR' },
    token: string
): Promise<{ status: string; message: string }> {
    const res = await fetch(`${BASE_URL}/api/trees/${treeId}/permissions`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
    })

    if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        if (Array.isArray(data.detail)) {
            throw new Error(
                data.detail
                    .map((e: any) => String(e.msg).replace(/^Value error,\s*/i, ''))
                    .join('\n')
            )
        }
        throw new Error(data.detail ?? 'Failed to invite user')
    }

    return res.json()
}

export async function changePassword(
    currentPassword: string,
    newPassword: string,
    token: string
): Promise<void> {
    const res = await fetch(`${BASE_URL}/auth/change-password`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({
            current_password: currentPassword,
            new_password: newPassword,
        }),
    })

    if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.detail ?? 'Failed to change password')
    }
}

export async function fetchMyRole(
    treeId: string,
    token: string
): Promise<'OWNER' | 'EDITOR' | 'VIEWER'> {
    const res = await fetch(`${BASE_URL}/api/trees/${treeId}/permissions/me`, {
        headers: { 'Authorization': `Bearer ${token}` },
    })
    if (!res.ok) throw new Error('Failed to fetch role')
    const data = await res.json()
    return data.role
}

export async function revokeUserFromTree(
    treeId: string,
    email: string,
    token: string
): Promise<void> {
    const res = await fetch(`${BASE_URL}/api/trees/${treeId}/permissions/${encodeURIComponent(email)}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` },
    })
    if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.detail ?? 'Failed to revoke user access')
    }
}

// ── Admin API functions ────────────────────────────────────────────

export async function fetchAdminUsers(token: string): Promise<AdminUser[]> {
    const res = await fetch(`${BASE_URL}/admin/users`, {
        headers: { 'Authorization': `Bearer ${token}` },
    })
    if (!res.ok) throw new Error('Failed to fetch users')
    return res.json()
}

export async function deleteAdminUser(userId: string, token: string): Promise<void> {
    const res = await fetch(`${BASE_URL}/admin/users/${userId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` },
    })
    if (!res.ok) throw new Error('Failed to delete user')
}

export async function fetchAdminLogs(token: string): Promise<{ lines: string[] }> {
    const res = await fetch(`${BASE_URL}/admin/logs`, {
        headers: { 'Authorization': `Bearer ${token}` },
    })
    if (!res.ok) throw new Error('Failed to fetch logs')
    return res.json()
}

// ── Linkage API functions ────────────────────────────────────────────

export interface TreeMatchResult {
    target_owner_email: string;
    matched_source_names: string[];
}

export interface MatchResponse {
    matches: TreeMatchResult[];
}

export async function discoverRelatives(branchId: string, token: string): Promise<MatchResponse> {
    const res = await fetch(`${BASE_URL}/api/linkage/discover`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({ source_branch_id: branchId })
    })

    if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.detail ?? 'Failed to discover relatives')
    }

    return res.json()
}