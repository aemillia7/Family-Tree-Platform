import { useState, useEffect, useCallback } from 'react'
import {
    fetchNetwork,
    createPerson,
    updatePerson,
    deletePerson,
    anonymisePerson,
    undoLastChange,
} from '../api'

import type { NetworkData, NetworkEdge } from '../api'

const EMPTY_NETWORK: NetworkData = { nodes: [], edges: [] }

export function useNetwork(authToken: string | null, activeBranchId: string | null) {
    const [networkData, setNetworkData] = useState<NetworkData>(EMPTY_NETWORK)
    const [isNetworkLoading, setIsNetworkLoading] = useState(true)

    // ── Load graph ─────────────────────────────
    const loadGraph = useCallback(async () => {
        if (!authToken || !activeBranchId) {
            setNetworkData(EMPTY_NETWORK)
            setIsNetworkLoading(false)
            return
        }

        setIsNetworkLoading(true)

        try {
            const data = await fetchNetwork(authToken, activeBranchId)
                setNetworkData(data)
                } catch (err) {
                    console.error('Failed to fetch network:', err)
                } finally {
                    setIsNetworkLoading(false)
                }
            }, [authToken, activeBranchId])

        useEffect(() => {
        loadGraph()
    }, [loadGraph])

    // ── Actions ─────────────────────────────
   const addPerson = async (payload: any, selectedId: string | null) => {
        if (!authToken) throw new Error('Not authenticated')
        if (!activeBranchId) throw new Error('No active branch selected.')

        await createPerson(
            { ...payload, branch_id: activeBranchId },
            selectedId,
            authToken
        )

        await loadGraph()
    }

    const editPerson = async (id: string, payload: any) => {
        if (!authToken) return

        await updatePerson(id, payload, authToken)
        await loadGraph()
    }

    const deletePersonById = async (id: string) => {
        if (!authToken) return

        await deletePerson(id, authToken)
        await loadGraph()
    }

    const anonymisePersonById = async (id: string) => {
        if (!authToken) return

        await anonymisePerson(id, authToken)
        await loadGraph()
    }

    const undo = async () => {
        if (!authToken || !activeBranchId) return

        await undoLastChange(activeBranchId, authToken)
        await loadGraph()
    }

    const editRelationship = async (edge: NetworkEdge, payload: any) => {
        if (!authToken) throw new Error('Not authenticated');
        let endpoint = '';
        if (edge.type === 'MARRIED_TO') {
            endpoint = `http://localhost:8000/api/families/${edge.fam_id}`;
        } else if (edge.type === 'CHILD_OF') {
            endpoint = `http://localhost:8000/api/links/${edge.metadata?.link_id}`;
        } else {
            throw new Error(`Unsupported edge type: ${edge.type}`);
        }

        const res = await fetch(endpoint, {
            method: 'PATCH',
            headers: {
                'Authorization': `Bearer ${authToken}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(payload),
        });

        if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            throw new Error(data.detail ?? 'Failed to update relationship');
        }
        await loadGraph();
    };

    return {
        networkData,
        isNetworkLoading,
        reloadNetwork: loadGraph,
        addPerson,
        editPerson,
        deletePersonById,
        anonymisePersonById,
        undo,
        editRelationship,
    }
}