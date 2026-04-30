import { useEffect, useRef, useState } from 'react'
import type { NetworkNode } from '../api'

export function useSearch(nodes: NetworkNode[]) {
    const [searchQuery, setSearchQuery] = useState('')
    const [searchResults, setSearchResults] = useState<NetworkNode[]>([])
    const searchRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        if (!searchQuery.trim()) {
            setSearchResults([])
            return
        }

        const q = searchQuery.toLowerCase()

        setSearchResults(
            nodes
                .filter(node => node.label.toLowerCase().includes(q))
                .slice(0, 8)
        )
    }, [searchQuery, nodes])

    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
                setSearchQuery('')
                setSearchResults([])
            }
        }

        document.addEventListener('mousedown', handler)
        return () => document.removeEventListener('mousedown', handler)
    }, [])

    const clearSearch = () => {
        setSearchQuery('')
        setSearchResults([])
    }

    return {
        searchRef,
        searchQuery,
        setSearchQuery,
        searchResults,
        clearSearch,
    }
}