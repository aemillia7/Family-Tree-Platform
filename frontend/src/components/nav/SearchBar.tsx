import { useState, useEffect, useRef } from 'react'
import type { NetworkNode } from '../../api'
import { C } from '../../constants/theme'

type Props = {
    nodes: NetworkNode[]
    onSelect: (node: NetworkNode) => void
}

export default function SearchBar({ nodes, onSelect }: Props) {
    const [searchQuery, setSearchQuery] = useState('')
    const [searchResults, setSearchResults] = useState<NetworkNode[]>([])
    const searchRef = useRef<HTMLDivElement>(null)

    // Finds people in the current tree by name.
    useEffect(() => {
        if (!searchQuery.trim()) {
            setSearchResults([])
            return
        }

        const q = searchQuery.toLowerCase()

        const results = nodes
        .filter(n => n.label.trim().toLowerCase() !== '__unknown__')
        .filter(n => {
            const label = n.label.toLowerCase()
            const parts = label.split(' ')
            return parts.some(part => part.startsWith(q)) || label.includes(q)
        })

        results.sort((a, b) => {
            const aParts = a.label.toLowerCase().split(' ')
            const bParts = b.label.toLowerCase().split(' ')
            const aFirstStarts = aParts[0].startsWith(q)
            const bFirstStarts = bParts[0].startsWith(q)
            const aLastStarts = aParts[aParts.length - 1].startsWith(q)
            const bLastStarts = bParts[bParts.length - 1].startsWith(q)

            if (aFirstStarts && !bFirstStarts) return -1
            if (!aFirstStarts && bFirstStarts) return 1
            if (aLastStarts && !bLastStarts) return -1
            if (!aLastStarts && bLastStarts) return 1
            return 0
        })

        setSearchResults(results.slice(0, 8))
    }, [searchQuery, nodes])

    // Closes the dropdown when the user clicks outside the search area.
    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
                setSearchResults([])
                setSearchQuery('')
            }
        }

        document.addEventListener('mousedown', handler)
        return () => document.removeEventListener('mousedown', handler)
    }, [])

    const handleSelect = (node: NetworkNode) => {
        onSelect(node)
        setSearchResults([])
        setSearchQuery('')
    }

    return (
    <div ref={searchRef} style={{ position: 'relative' }}>
        <div style={{
            display: 'flex', alignItems: 'center', gap: 8,
            background: 'rgba(0,0,0,0.3)', borderRadius: 20, padding: '6px 16px',
            border: '1px solid rgba(255,255,255,0.08)',
        }}>
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none"
                stroke={C.navMuted} strokeWidth="1.6" strokeLinecap="round">
                <circle cx="5.5" cy="5.5" r="4" />
                <line x1="9" y1="9" x2="13" y2="13" />
            </svg>

            <input
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search ancestors…"
                style={{
                    background: 'none', border: 'none', outline: 'none',
                    color: C.navActive, fontSize: 13, width: 160,
                    fontFamily: 'Georgia, serif',
                }}
            />

            {searchQuery && (
                <button
                    onClick={() => {
                        setSearchQuery('')
                        setSearchResults([])
                    }}
                    style={{
                        background: 'none',
                        border: 'none',
                        color: C.navMuted,
                        cursor: 'pointer',
                        fontSize: 14,
                        padding: 0,
                    }}
                >
                    ✕
                </button>
            )}
        </div>

        {searchResults.length > 0 && (
            <div style={{
                position: 'absolute', top: '110%', right: 0,
                background: C.sidebarBg, borderRadius: 10,
                boxShadow: '0 8px 30px rgba(0,0,0,0.25)',
                border: `1px solid ${C.sidebarBorder}`,
                minWidth: 240, zIndex: 100, overflow: 'hidden',
            }}>
                {searchResults.map(node => (
                    <div
                        key={node.id}
                        onClick={() => handleSelect(node)}
                        style={{
                            padding: '10px 14px',
                            cursor: 'pointer',
                            borderBottom: `1px solid ${C.sidebarBorder}`,
                            color: C.text,
                            fontSize: 14,
                            fontFamily: 'Georgia, serif',
                        }}
                        onMouseEnter={e => (e.currentTarget.style.background = '#f0e8d8')}
                        onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                    >
                        <div style={{ fontWeight: 600 }}>{node.label}</div>

                        {node.birth_year && (
                            <div style={{ fontSize: 11, color: C.sidebarMuted, marginTop: 2 }}>
                                b. {node.birth_year}
                                {node.death_year ? ` — d. ${node.death_year}` : ''}
                            </div>
                        )}
                    </div>
                ))}
            </div>
        )}
    </div>
)
}