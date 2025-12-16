export interface EvalQuery {
  id: number
  query: string
  category: string
  mode: 'quick' | 'pro'
  expectedQuality: 'EXCELLENT' | 'GOOD' | 'FAIR' | 'POOR'
  isValid: boolean
  excludeReason?: string
}

export interface EvidenceRow {
  [key: string]: string | number | null
}

export interface EvalResult {
  queryId: number
  query: string
  category: string
  mode: string
  
  response: string
  responseTimeMs: number
  
  sqlQuery: string | null
  sqlTable: string | null
  
  top5Evidence: EvidenceRow[]
  aggregatedEvidence: {
    totalSpend: number
    recordCount: number
    entityCount?: number
    supplierCount?: number
    yearRange?: string
  } | null
  rawTransactionCount: number
  
  geminiScore: number
  geminiAnalysis: {
    accuracy: number
    dataCompleteness: number
    sqlCorrectness: number
    responseQuality: number
    criticalIssues: string[]
    recommendations: string[]
    overallVerdict: 'PASS' | 'FAIL' | 'NEEDS_REVIEW'
  }
  
  executedAt: string
  evalVersion: string
}

export interface EvalBatchRun {
  id: string
  runName: string
  totalQueries: number
  completedQueries: number
  passedQueries: number
  failedQueries: number
  avgScore: number
  status: 'running' | 'completed' | 'failed'
  startedAt: string
  completedAt: string | null
  results: EvalResult[]
}

export interface GeminiJudgeRequest {
  query: string
  response: string
  sqlQuery: string | null
  evidenceData: EvidenceRow[]
  expectedCategory: string
  aggregatedTotals?: {
    totalSpend: number
    recordCount: number
    entityCount?: number
    supplierCount?: number
    yearRange?: string
  }
}

export interface GeminiJudgeResponse {
  score: number
  analysis: {
    accuracy: number
    dataCompleteness: number
    sqlCorrectness: number
    responseQuality: number
    criticalIssues: string[]
    recommendations: string[]
    overallVerdict: 'PASS' | 'FAIL' | 'NEEDS_REVIEW'
  }
}
