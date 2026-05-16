import { useState, useCallback } from 'react';
import { discoverRelatives, type MatchResult } from '../api';

/**
 * Custom React hook to manage state for the data science Entity Resolution (Record Linkage) task.
 * It encapsulates the discovery process of finding overlapping entities across family branches.
 */
export function useLinkage(authToken: string | null) {
    // State to store the resulting match candidates from the entity resolution pipeline
    const [matches, setMatches] = useState<MatchResult[]>([]);
    
    // State to indicate whether the linkage discovery pipeline is currently executing
    const [isLoading, setIsLoading] = useState<boolean>(false);
    
    // State to hold any error messages generated during the discovery process
    const [error, setError] = useState<string | null>(null);

    /**
     * Executes the Entity Resolution pipeline to discover relatives for a given branch.
     * Uses `useCallback` to maintain a stable reference and adhere to React best practices.
     *
     * @param branchId - The ID of the branch to analyze for record linkages.
     */
    const runDiscovery = useCallback(async (branchId: string) => {
        if (!authToken) {
            setError('Authentication token is missing. Please log in again.');
            return;
        }

        setIsLoading(true);
        setError(null);

        try {
            const response = await discoverRelatives(branchId, authToken);
            setMatches(response.matches);
        } catch (err: any) {
            setError(err.message || 'An unexpected error occurred during record linkage discovery.');
            setMatches([]);
        } finally {
            setIsLoading(false);
        }
    }, [authToken]);

    return {
        matches,
        isLoading,
        error,
        runDiscovery
    };
}
