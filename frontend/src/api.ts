// API Client Component
// All HTTP communication with the backend lives here.

const BASE_URL = 'http://localhost:8000'

export interface NetworkNode {
    id: string
    label: string
    birth_year?: number
    death_year?: number
    gender?: string
}

export interface NetworkEdge {
    source: string
    target: string
    type: string
}

export interface NetworkData {
    nodes: NetworkNode[]
    edges: NetworkEdge[]
}

export interface CreatePersonPayload {
    first_name: string
    last_name: string
    birth_year: number | null
    gender: string
    branch_id: string
}

export interface UpdatePersonPayload {
    first_name?: string
    last_name?: string
    birth_year?: number | null
    gender?: string
}

export async function login(email: string, password: string): Promise<string> {
    const res = await fetch(`${BASE_URL}/login/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
    })
    if (!res.ok) throw new Error('Login failed')
    const data = await res.json()
    return data.access_token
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

export async function fetchNetwork(token: string): Promise<NetworkData> {
    const res = await fetch(`${BASE_URL}/api/network`, {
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
    token: string
): Promise<{ id: string; name: string }> {
    const res = await fetch(`${BASE_URL}/persons/`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
    })
    if (!res.ok) throw new Error('Failed to create person')
    return res.json()
}

export async function updatePerson(
    id: string,
    payload: UpdatePersonPayload,
    token: string
): Promise<void> {
    const res = await fetch(`${BASE_URL}/persons/${id}`, {
        method: 'PATCH',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
    })
    if (!res.ok) throw new Error('Edit endpoint not yet available on backend')
}