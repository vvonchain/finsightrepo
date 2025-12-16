/**
 * Shared type definitions for assumptions
 * Safe to import in both client and server components
 */

export type AssumptionType = 'baseline' | 'calculation' | 'temporal' | 'general'

export interface Assumption {
  id: string
  insightId: string
  insightTitle: string
  type: AssumptionType
  text: string
  createdAt: Date
}
