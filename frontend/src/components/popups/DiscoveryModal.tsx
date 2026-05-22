import React from 'react';
import { C } from '../../constants/theme';
import type { TreeMatchResult } from '../../api';

interface DiscoveryModalProps {
    matches: TreeMatchResult[];
    isLoading: boolean;
    error: string | null;
    onClose: () => void;
    onRunDiscovery: () => void;
}

/**
 * DiscoveryModal Component
 * Responsible for presenting the Record Linkage (Entity Resolution) results to the user.
 * Displays potential relatives across different Family Tree branches, highlighting 
 * probabilistic confidence scores and contextual match reasons.
 */
export const DiscoveryModal: React.FC<DiscoveryModalProps> = ({
    matches,
    isLoading,
    error,
    onClose,
    onRunDiscovery
}) => {
    return (
        <div style={styles.overlay}>
            <style>
                {`
                    @keyframes spin { 
                        100% { transform: rotate(360deg); } 
                    }
                `}
            </style>
            <div style={styles.modalContainer}>
                {/* Header section with closing ability */}
                <div style={styles.header}>
                    <h2 style={styles.title}>Discover Relatives</h2>
                    <button style={styles.closeButton} onClick={onClose} aria-label="Close modal">
                        &times;
                    </button>
                </div>

                <div style={styles.body}>
                    {/* Action bar to trigger the Record Linkage pipeline */}
                    <div style={styles.actions}>
                        <button 
                            style={{
                                ...styles.runButton,
                                opacity: isLoading ? 0.7 : 1,
                                cursor: isLoading ? 'not-allowed' : 'pointer'
                            }} 
                            onClick={onRunDiscovery}
                            disabled={isLoading}
                        >
                            {isLoading ? 'Running Discovery...' : 'Run Discovery Process'}
                        </button>
                    </div>

                    {/* Display errors if the API payload fails */}
                    {error && (
                        <div style={styles.errorContainer}>
                            {error}
                        </div>
                    )}

                    <div style={styles.content}>
                        {isLoading ? (
                            // Loading state UI while resolving entities via backend
                            <div style={styles.loadingContainer}>
                                <p>Running Entity Resolution pipeline...</p>
                                <span style={styles.spinner}>&#8987;</span>
                            </div>
                        ) : matches && matches.length > 0 ? (
                            // Display grouped matches by target tree owner
                            <ul style={styles.matchList}>
                                {matches.map((match, idx) => (
                                    <li key={idx} style={styles.matchCard}>
                                        <div style={styles.matchDetails}>
                                            <strong style={styles.matchName}>
                                                We found overlaps with another family tree!
                                            </strong>
                                            <p style={{ margin: '8px 0', fontSize: '14px', color: C.sidebarMuted }}>
                                                Overlapping relatives: {match.matched_source_names.join(', ')}
                                            </p>
                                            <div style={styles.emailRow}>
                                                <span style={styles.reasonBadge}>
                                                    Target User Email: {match.target_owner_email}
                                                </span>
                                                <button 
                                                    style={styles.contactButton}
                                                    onClick={() => alert("Feature to be implemented")}
                                                >
                                                    Contact user from other tree
                                                </button>
                                            </div>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            // Gracefully handle empty states without leaving the user stranded
                            <div style={styles.emptyState}>
                                <div style={styles.emptyStateContent}>
                                    <p>No relative matches found yet or discovery not run.</p>
                                    <span style={{ fontSize: '12px' }}>Click the Run Discovery button above to identify possible linkages.</span>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

// Inline stylings aligning with the C theme object constraints
const styles = {
    overlay: {
        position: 'fixed' as const,
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.55)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
    },
    modalContainer: {
        backgroundColor: C.sidebarBg,
        border: `1px solid ${C.sidebarBorder}`,
        borderRadius: '12px',
        width: '600px',
        maxWidth: '90%',
        maxHeight: '85vh',
        display: 'flex',
        flexDirection: 'column' as const,
        boxShadow: '0 8px 16px rgba(0,0,0,0.15)',
        color: C.text,
        overflow: 'hidden',
    },
    header: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '20px 24px',
        backgroundColor: C.sidebarBorder,
        borderBottom: `1px solid ${C.sidebarBorder}`,
    },
    title: {
        margin: 0,
        fontSize: '20px',
        fontWeight: 'bold',
        color: C.text,
    },
    closeButton: {
        background: 'none',
        border: 'none',
        fontSize: '28px',
        lineHeight: '1',
        cursor: 'pointer',
        color: C.text,
    },
    body: {
        padding: '24px',
        display: 'flex',
        flexDirection: 'column' as const,
        gap: '20px',
        overflowY: 'auto' as const,
    },
    actions: {
        display: 'flex',
        justifyContent: 'center',
        paddingBottom: '8px',
        borderBottom: `1px solid ${C.sidebarBorder}`,
    },
    runButton: {
        backgroundColor: C.gold,
        color: '#122012',
        border: 'none',
        padding: '12px 24px',
        borderRadius: '6px',
        fontSize: '16px',
        fontWeight: 'bold',
        transition: 'background-color 0.2s',
        boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
    },
    errorContainer: {
        padding: '16px',
        backgroundColor: '#ffebee',
        color: '#d32f2f',
        borderRadius: '6px',
        border: '1px solid #ffcdd2',
        fontSize: '14px',
    },
    content: {
        minHeight: '220px',
        display: 'flex',
        flexDirection: 'column' as const,
    },
    loadingContainer: {
        display: 'flex',
        flexDirection: 'column' as const,
        alignItems: 'center',
        justifyContent: 'center',
        flex: 1,
        color: C.sidebarMuted,
        fontWeight: 'bold' as const,
    },
    spinner: {
        fontSize: '40px',
        marginTop: '16px',
        display: 'inline-block',
        animation: 'spin 2s linear infinite',
    },
    matchList: {
        listStyle: 'none',
        padding: 0,
        margin: 0,
        display: 'flex',
        flexDirection: 'column' as const,
        gap: '16px',
    },
    matchCard: {
        display: 'flex',
        flexDirection: 'column' as const,
        justifyContent: 'space-between',
        padding: '16px',
        backgroundColor: '#ffffff',
        border: `1px solid ${C.sidebarBorder}`,
        borderRadius: '8px',
        boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
    },
    matchDetails: {
        display: 'flex',
        flexDirection: 'column' as const,
        gap: '10px',
        width: '100%',
    },
    matchName: {
        fontSize: '18px',
        color: C.text,
    },
    emailRow: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '12px',
        backgroundColor: '#f9f9f9',
        borderRadius: '6px',
        border: `1px solid ${C.sidebarBorder}`,
        marginTop: '12px',
    },
    reasonBadge: {
        fontSize: '14px',
        padding: '6px 12px',
        backgroundColor: '#f5ead0',
        color: C.sidebarMuted,
        borderRadius: '16px',
        border: `1px solid ${C.sidebarBorder}`,
    },
    contactButton: {
        backgroundColor: C.navActive,
        color: C.text,
        border: `1px solid ${C.sidebarBorder}`,
        padding: '10px 20px',
        borderRadius: '6px',
        fontSize: '14px',
        fontWeight: 'bold',
        cursor: 'pointer',
        transition: 'background-color 0.2s',
        boxShadow: '0 2px 4px rgba(0,0,0,0.05)',
    },
    emptyState: {
        flex: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: C.sidebarMuted,
        textAlign: 'center' as const,
        padding: '40px 20px',
    },
    emptyStateContent: {
        display: 'flex',
        flexDirection: 'column' as const,
        gap: '8px',
    }
};
