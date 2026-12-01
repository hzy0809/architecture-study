import { useMemo, useSyncExternalStore } from 'react'
import { diagnosisRevision, readQuizSummary, subscribeToQuizDiagnosis } from './record'

export function useQuizDiagnosis() {
  const revision = useSyncExternalStore(subscribeToQuizDiagnosis, diagnosisRevision, diagnosisRevision)
  return useMemo(() => readQuizSummary(), [revision])
}
