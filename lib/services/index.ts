export { SemanticSearchService } from './semantic-search'
export type { SemanticSearchResult, SearchOptions } from './semantic-search'

export { PivotTableGenerator, pivotTableGenerator } from './pivot-table-generator'
export type { PivotTableFilters, PivotTableResult } from './pivot-table-generator'

export { EvidenceGenerator } from './evidence-generator'
export type { EvidenceFile, EvidenceGeneratorResult } from './evidence-generator'

// Singleton instance for evidence generation
import { EvidenceGenerator } from './evidence-generator'
export const evidenceGenerator = new EvidenceGenerator()

export { InsightValidator, validateInsight, validateAllInsights } from './insight-validator'
export type { ValidationIssue, ValidationReport } from './insight-validator'
