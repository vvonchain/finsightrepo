/**
 * Temporal Analysis Tools
 * 
 * Pure TypeScript functions for time-series data retrieval.
 * Previously used @mastra/core createTool - now plain TypeScript.
 * 
 * @module lib/mastra/tools/temporal-tools
 * @dependencies lib/db/query-builders
 * @exports getMonthlySpending, getQuarterlySpending, getYearOverYear, temporalTools
 */

import { TemporalQueries, TemporalQueryParams } from '@/lib/db/query-builders'

export interface MonthlySpendingInput {
  year: number
  entityFilter?: string
  commodityFilter?: string
  supplierFilter?: string
  limit?: number
}

export interface QuarterlySpendingInput {
  year: number
  entityFilter?: string
  limit?: number
}

export interface YearOverYearInput {
  year1: number
  year2: number
  dimension?: 'month' | 'quarter'
}

export async function getMonthlySpending(input: MonthlySpendingInput) {
  return await TemporalQueries.getMonthlySpending({
    year: input.year,
    entityFilter: input.entityFilter,
    commodityFilter: input.commodityFilter,
    supplierFilter: input.supplierFilter,
    limit: input.limit || 12
  })
}

export async function getQuarterlySpending(input: QuarterlySpendingInput) {
  return await TemporalQueries.getQuarterlySpending({
    year: input.year,
    entityFilter: input.entityFilter,
    limit: input.limit || 4
  })
}

export async function getYearOverYear(input: YearOverYearInput) {
  return await TemporalQueries.getYearOverYearComparison(
    input.year1,
    input.year2,
    input.dimension || 'quarter'
  )
}

export const temporalTools = {
  getMonthlySpending,
  getQuarterlySpending,
  getYearOverYear
}
