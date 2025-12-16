/**
 * Spend Analysis Tools
 * 
 * Pure TypeScript functions for aggregated spend data retrieval.
 * Previously used @mastra/core createTool - now plain TypeScript.
 * 
 * @module lib/mastra/tools/spend-tools
 * @dependencies lib/db/query-builders
 * @exports getTopSuppliers, getSpendByCommodity, getSpendByEntity, getSpendByCostCenter, spendTools
 */

import { SpendQueries, SpendQueryParams } from '@/lib/db/query-builders'

export interface TopSuppliersInput {
  year?: number
  entity?: string
  limit?: number
}

export interface SpendByCommodityInput {
  year?: number
  entity?: string
  limit?: number
}

export interface SpendByEntityInput {
  year?: number
  limit?: number
}

export interface SpendByCostCenterInput {
  year?: number
  entity?: string
  limit?: number
}

export async function getTopSuppliers(input: TopSuppliersInput) {
  return await SpendQueries.getTopSuppliers({
    year: input.year,
    entity: input.entity,
    limit: input.limit || 10
  })
}

export async function getSpendByCommodity(input: SpendByCommodityInput) {
  return await SpendQueries.getSpendByCommodity({
    year: input.year,
    entity: input.entity,
    limit: input.limit || 10
  })
}

export async function getSpendByEntity(input: SpendByEntityInput) {
  return await SpendQueries.getSpendByEntity({
    year: input.year,
    limit: input.limit || 10
  })
}

export async function getSpendByCostCenter(input: SpendByCostCenterInput) {
  return await SpendQueries.getSpendByCostCenter({
    year: input.year,
    entity: input.entity,
    limit: input.limit || 10
  })
}

export const spendTools = {
  getTopSuppliers,
  getSpendByCommodity,
  getSpendByEntity,
  getSpendByCostCenter
}
