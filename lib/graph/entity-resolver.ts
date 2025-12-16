import path from 'path'

export type EntityType = 'Supplier' | 'Commodity' | 'Account' | 'CostCenter'

export interface ResolvedEntity {
  name: string
  dataset: string
  distance: number
  similarity: number
}

export class EntityResolver {
  private conn: any
  private db: any
  private initialized: boolean = false
  private kuzu: any = null

  async initialize() {
    if (this.initialized) return

    try {
      // Lazy load KuzuDB only when needed
      this.kuzu = await import('kuzu')
      const graphPath = path.join(process.cwd(), 'data', 'entity_graph.db')
      this.db = new this.kuzu.default.Database(graphPath)
      this.conn = new this.kuzu.default.Connection(this.db)
      this.initialized = true
      console.log('✅ KuzuDB EntityResolver initialized')
    } catch (error) {
      console.warn('⚠️  KuzuDB not available, entity resolution disabled:', error instanceof Error ? error.message : String(error))
      this.initialized = false
    }
  }

  async resolveEntity(
    type: EntityType,
    partialName: string,
    embedding: number[],
    threshold: number = 0.3
  ): Promise<ResolvedEntity[]> {
    await this.initialize()
    
    // If KuzuDB failed to initialize, return empty results
    if (!this.initialized || !this.conn) {
      return []
    }

    const indexName = `${type.toLowerCase()}_vec_idx`
    
    try {
      const result = await this.conn.query(`
        CALL QUERY_VECTOR_INDEX(
          '${type}',
          '${indexName}',
          $embedding,
          5,
          efs := 200
        ) AS (node, distance)
        RETURN node.name AS name, node.dataset AS dataset, distance
        ORDER BY distance ASC
      `, { embedding })

      const rows = result.get_as_pl()
      
      return rows
        .filter((row: any) => row.distance < threshold)
        .map((row: any) => ({
          name: row.name,
          dataset: row.dataset,
          distance: row.distance,
          similarity: 1 - row.distance
        }))
    } catch (error) {
      console.error(`Entity resolution failed for ${type}:`, error)
      return []
    }
  }

  async findRelatedCommodities(supplierName: string): Promise<string[]> {
    await this.initialize()
    
    if (!this.initialized || !this.conn) {
      return []
    }

    try {
      const result = await this.conn.query(`
        MATCH (s:Supplier {name: $supplier})-[p:PROVIDES]->(c:Commodity)
        RETURN c.name AS commodity, p.total_amount AS amount
        ORDER BY amount DESC
        LIMIT 10
      `, { supplier: supplierName })

      return result.get_as_pl().map((row: any) => row.commodity)
    } catch (error) {
      console.error('Failed to find related commodities:', error)
      return []
    }
  }

  async findSuppliersForCommodity(commodityName: string): Promise<string[]> {
    await this.initialize()

    if (!this.initialized || !this.conn) {
      return []
    }

    try {
      const result = await this.conn.query(`
        MATCH (s:Supplier)-[p:PROVIDES]->(c:Commodity {name: $commodity})
        RETURN s.name AS supplier, p.total_amount AS amount
        ORDER BY amount DESC
        LIMIT 10
      `, { commodity: commodityName })

      return result.get_as_pl().map((row: any) => row.supplier)
    } catch (error) {
      console.error('Failed to find suppliers for commodity:', error)
      return []
    }
  }

  async findCostCentersForAccount(accountName: string): Promise<string[]> {
    await this.initialize()

    if (!this.initialized || !this.conn) {
      return []
    }

    try {
      const result = await this.conn.query(`
        MATCH (a:Account {name: $account})-[u:USED_BY]->(cc:CostCenter)
        RETURN cc.name AS cost_center, u.total_amount AS amount
        ORDER BY amount DESC
        LIMIT 10
      `, { account: accountName })

      return result.get_as_pl().map((row: any) => row.cost_center)
    } catch (error) {
      console.error('Failed to find cost centers for account:', error)
      return []
    }
  }

  async findAccountsForCostCenter(costCenterName: string): Promise<string[]> {
    await this.initialize()

    if (!this.initialized || !this.conn) {
      return []
    }

    try {
      const result = await this.conn.query(`
        MATCH (a:Account)-[u:USED_BY]->(cc:CostCenter {name: $cost_center})
        RETURN a.name AS account, u.total_amount AS amount
        ORDER BY amount DESC
        LIMIT 10
      `, { cost_center: costCenterName })

      return result.get_as_pl().map((row: any) => row.account)
    } catch (error) {
      console.error('Failed to find accounts for cost center:', error)
      return []
    }
  }

  async searchByName(type: EntityType, partialName: string): Promise<string[]> {
    await this.initialize()

    if (!this.initialized || !this.conn) {
      return []
    }

    try {
      const lowerName = partialName.toLowerCase()
      const result = await this.conn.query(`
        MATCH (n:${type})
        WHERE toLower(n.name) CONTAINS $term
        RETURN n.name AS name
        LIMIT 10
      `, { term: lowerName })

      return result.get_as_pl().map((row: any) => row.name)
    } catch (error) {
      console.error(`Name search failed for ${type}:`, error)
      return []
    }
  }

  async filterSuppliersBySpendThreshold(minSpend: number): Promise<Array<{ name: string; totalSpend: number; dataset: string }>> {
    await this.initialize()

    if (!this.initialized || !this.conn) {
      return []
    }

    try {
      const result = await this.conn.query(`
        MATCH (s:Supplier)
        WHERE s.total_spend >= $minSpend
        RETURN s.name AS name, s.total_spend AS totalSpend, s.dataset AS dataset
        ORDER BY s.total_spend DESC
      `, { minSpend })

      return result.get_as_pl()
    } catch (error) {
      console.error('Failed to filter suppliers by spend threshold:', error)
      return []
    }
  }

  async findCommoditiesFromTopSuppliers(topN: number = 10): Promise<Array<{ commodity: string; supplier: string; amount: number }>> {
    await this.initialize()

    if (!this.initialized || !this.conn) {
      return []
    }

    try {
      const result = await this.conn.query(`
        MATCH (s:Supplier)-[p:PROVIDES]->(c:Commodity)
        WITH s
        ORDER BY s.total_spend DESC
        LIMIT $topN
        MATCH (s)-[p:PROVIDES]->(c:Commodity)
        RETURN c.name AS commodity, s.name AS supplier, p.total_amount AS amount
        ORDER BY p.total_amount DESC
      `, { topN })

      return result.get_as_pl()
    } catch (error) {
      console.error('Failed to find commodities from top suppliers:', error)
      return []
    }
  }

  async findAccountsUsedByMultipleCostCenters(minCostCenters: number = 3): Promise<Array<{ account: string; costCenterCount: number; totalAmount: number }>> {
    await this.initialize()

    if (!this.initialized || !this.conn) {
      return []
    }

    try {
      const result = await this.conn.query(`
        MATCH (a:Account)-[u:USED_BY]->(cc:CostCenter)
        WITH a, COUNT(DISTINCT cc) AS costCenterCount, SUM(u.total_amount) AS totalAmount
        WHERE costCenterCount >= $minCostCenters
        RETURN a.name AS account, costCenterCount, totalAmount
        ORDER BY totalAmount DESC
      `, { minCostCenters })

      return result.get_as_pl()
    } catch (error) {
      console.error('Failed to find accounts used by multiple cost centers:', error)
      return []
    }
  }

  async findSupplierCommodityPairs(supplierQuery?: string, commodityQuery?: string): Promise<Array<{ supplier: string; commodity: string; amount: number; frequency: number }>> {
    await this.initialize()

    if (!this.initialized || !this.conn) {
      return []
    }

    try {
      let query = `MATCH (s:Supplier)-[p:PROVIDES]->(c:Commodity)`
      const params: any = {}

      if (supplierQuery) {
        query += ` WHERE toLower(s.name) CONTAINS toLower($supplierQuery)`
        params.supplierQuery = supplierQuery
      }

      if (commodityQuery) {
        if (supplierQuery) {
          query += ` AND toLower(c.name) CONTAINS toLower($commodityQuery)`
        } else {
          query += ` WHERE toLower(c.name) CONTAINS toLower($commodityQuery)`
        }
        params.commodityQuery = commodityQuery
      }

      query += ` RETURN s.name AS supplier, c.name AS commodity, p.total_amount AS amount, p.frequency AS frequency
                 ORDER BY p.total_amount DESC
                 LIMIT 50`

      const result = await this.conn.query(query, params)
      return result.get_as_pl()
    } catch (error) {
      console.error('Failed to find supplier-commodity pairs:', error)
      return []
    }
  }

  async findCostCentersByDepartment(department: string): Promise<Array<{ costCenter: string; accounts: number; totalSpend: number }>> {
    await this.initialize()

    if (!this.initialized || !this.conn) {
      return []
    }

    try {
      const result = await this.conn.query(`
        MATCH (cc:CostCenter)
        WHERE toLower(cc.department) CONTAINS toLower($department)
        OPTIONAL MATCH (a:Account)-[u:USED_BY]->(cc)
        WITH cc, COUNT(DISTINCT a) AS accounts, SUM(u.total_amount) AS totalSpend
        RETURN cc.name AS costCenter, accounts, totalSpend
        ORDER BY totalSpend DESC
      `, { department })

      return result.get_as_pl()
    } catch (error) {
      console.error('Failed to find cost centers by department:', error)
      return []
    }
  }

  close() {
    if (this.conn) {
      this.conn.close()
    }
    if (this.db) {
      this.db.close()
    }
  }
}
