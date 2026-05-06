import { useState, useCallback } from 'react'
import { fetchMergeDiff, executeMerge } from '../api'
import type { DiffItem } from '../api'

type MergeStep = 'idle' | 'loadingDiff' | 'reviewing' | 'executing' | 'done' | 'error'

interface UseMergeReturn {
    step: MergeStep
    diffs: DiffItem[]
    error: string | null
    previewDiff: (sourceBranchId: string, targetBranchId: string) => Promise<void>
    confirmMerge: (sourceBranchId: string, targetBranchId: string) => Promise<void>
    reset: () => void
}

export function useMerge(authToken: string | null): UseMergeReturn {
    const [step, setStep] = useState<MergeStep>('idle')
    const [diffs, setDiffs] = useState<DiffItem[]>([])
    const [error, setError] = useState<string | null>(null)

    const previewDiff = useCallback(
        async (sourceBranchId: string, targetBranchId: string) => {
            if (!authToken) return
            setStep('loadingDiff')
            setError(null)
            try {
                const result = await fetchMergeDiff(sourceBranchId, targetBranchId, authToken)
                setDiffs(result)
                setStep('reviewing')
            } catch (err: any) {
                setError(err.message ?? 'Failed to load diff')
                setStep('error')
            }
        },
        [authToken]
    )

    const confirmMerge = useCallback(
        async (sourceBranchId: string, targetBranchId: string) => {
            if (!authToken) return
            setStep('executing')
            setError(null)
            try {
                await executeMerge(sourceBranchId, targetBranchId, diffs, authToken)
                setStep('done')
            } catch (err: any) {
                setError(err.message ?? 'Merge failed')
                setStep('error')
            }
        },
        [authToken, diffs]
    )

    const reset = useCallback(() => {
        setStep('idle')
        setDiffs([])
        setError(null)
    }, [])

    return { step, diffs, error, previewDiff, confirmMerge, reset }
}