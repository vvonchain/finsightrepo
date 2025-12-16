import kuzu from 'kuzu'
import { Database } from '../database'
import { GRAPH_SCHEMA } from './kuzu-schema'
import path from 'path'

export class KuzuSync {
  private db: any
  private conn: any
  private graphPath: string

  constructor() {
    this.graphPath = path.join(process.cwd(), 'data', 'entity_graph.db')
  }

  async initialize() {
    console.log(`📊 Initializing KuzuDB at ${this.graphPath}...`)
    this.db = new kuzu.Database(this.graphPath)
    this.conn = new kuzu.Connection(this.db)
    await this.createSchema()
  }

  async createSchema() {
    console.log('🏗️  Creating graph schema...')
    
    for (const node of GRAPH_SCHEMA.nodes) {
      await this.conn.query(node.createStatement)
      console.log(`  ✓ Created node table: ${node.name}`)
    }

    for (const edge of GRAPH_SCHEMA.edges) {
      await this.conn.query(edge.createStatement)
      console.log(`  ✓ Created edge table: ${edge.name}`)
    }
  }

  async syncBaanData() {
    console.log('\n📦 Syncing Baan dataset...')
    
    const suppliers = await Database.query(`
      SELECT DISTINCT
        supplier as id,
        supplier as name,
        'BAAN' as dataset,
        supplier_embedding as embedding,
        SUM(reporting_total) as total_spend
      FROM baanspending
      WHERE supplier_embedding IS NOT NULL
      GROUP BY supplier, supplier_embedding
    `)

    console.log(`  📍 Loading ${suppliers.rows.length} suppliers...`)
    
    for (const s of suppliers.rows) {
      // Validate and sanitize numeric data
      const totalSpend = typeof s.total_spend === 'number' ? s.total_spend : 
                        (typeof s.total_spend === 'string' && !isNaN(parseFloat(s.total_spend))) ? parseFloat(s.total_spend) : 0
      
      // Escape string values for Cypher
      const escapedId = String(s.id).replace(/'/g, "\\'")
      const escapedName = String(s.name).replace(/'/g, "\\'")
      
      await this.conn.query(`
        CREATE (:Supplier {
          id: '${escapedId}',
          name: '${escapedName}',
          dataset: 'BAAN',
          embedding: [${s.embedding}],
          total_spend: ${totalSpend}
        })
      `)
    }

    const commodities = await Database.query(`
      SELECT DISTINCT
        commodity as id,
        commodity as name,
        'BAAN' as dataset,
        commodity_embedding as embedding
      FROM baanspending
      WHERE commodity IS NOT NULL AND commodity_embedding IS NOT NULL
    `)

    console.log(`  📍 Loading ${commodities.rows.length} commodities...`)
    
    for (const c of commodities.rows) {
      // Escape string values for Cypher
      const escapedId = String(c.id).replace(/'/g, "\\'")
      const escapedName = String(c.name).replace(/'/g, "\\'")
      
      await this.conn.query(`
        CREATE (:Commodity {
          id: '${escapedId}',
          name: '${escapedName}',
          dataset: 'BAAN',
          embedding: [${c.embedding}]
        })
      `)
    }

    const provides = await Database.query(`
      SELECT
        supplier,
        commodity,
        SUM(reporting_total) as total_amount,
        COUNT(*) as frequency
      FROM baanspending
      WHERE commodity IS NOT NULL
      GROUP BY supplier, commodity
    `)

    console.log(`  🔗 Creating ${provides.rows.length} PROVIDES relationships...`)
    
    for (const p of provides.rows) {
      // Validate and sanitize numeric data
      const totalAmount = typeof p.total_amount === 'number' ? p.total_amount : 
                         (typeof p.total_amount === 'string' && !isNaN(parseFloat(p.total_amount))) ? parseFloat(p.total_amount) : 0
      const frequency = typeof p.frequency === 'number' ? p.frequency : 
                       (typeof p.frequency === 'string' && !isNaN(parseInt(p.frequency, 10))) ? parseInt(p.frequency, 10) : 0
      
      // Escape string values for Cypher
      const escapedSupplier = String(p.supplier).replace(/'/g, "\\'")
      const escapedCommodity = String(p.commodity).replace(/'/g, "\\'")
      
      await this.conn.query(`
        MATCH (s:Supplier {id: '${escapedSupplier}'})
        MATCH (c:Commodity {id: '${escapedCommodity}'})
        CREATE (s)-[:PROVIDES {total_amount: ${totalAmount}, frequency: ${frequency}}]->(c)
      `)
    }

    console.log('  ✅ Baan data synced successfully')
  }

  async syncCoupaData() {
    console.log('\n📦 Syncing Coupa dataset...')
    
    const accounts = await Database.query(`
      SELECT DISTINCT
        account as id,
        account as name,
        'COUPA' as dataset,
        account_embedding_768 as embedding
      FROM coupaspending
      WHERE account_embedding_768 IS NOT NULL
    `)

    console.log(`  📍 Loading ${accounts.rows.length} accounts...`)
    
    for (const a of accounts.rows) {
      // Escape string values for Cypher
      const escapedId = String(a.id).replace(/'/g, "\\'")
      const escapedName = String(a.name).replace(/'/g, "\\'")
      
      await this.conn.query(`
        CREATE (:Account {
          id: '${escapedId}',
          name: '${escapedName}',
          dataset: 'COUPA',
          embedding: [${a.embedding}]
        })
      `)
    }

    const costCenters = await Database.query(`
      SELECT DISTINCT
        cost_center as id,
        cost_center as name,
        'COUPA' as dataset,
        hfm_cost_group as department,
        cost_center_embedding_768 as embedding
      FROM coupaspending
      WHERE cost_center_embedding_768 IS NOT NULL
    `)

    console.log(`  📍 Loading ${costCenters.rows.length} cost centers...`)
    
    for (const cc of costCenters.rows) {
      // Escape string values for Cypher
      const escapedId = String(cc.id).replace(/'/g, "\\'")
      const escapedName = String(cc.name).replace(/'/g, "\\'")
      const escapedDepartment = String(cc.department || '').replace(/'/g, "\\'")
      
      await this.conn.query(`
        CREATE (:CostCenter {
          id: '${escapedId}',
          name: '${escapedName}',
          dataset: 'COUPA',
          department: '${escapedDepartment}',
          embedding: [${cc.embedding}]
        })
      `)
    }

    const usedBy = await Database.query(`
      SELECT
        account,
        cost_center,
        SUM(amount) as total_amount
      FROM coupaspending
      GROUP BY account, cost_center
    `)

    console.log(`  🔗 Creating ${usedBy.rows.length} USED_BY relationships...`)
    
    for (const u of usedBy.rows) {
      // Validate and sanitize numeric data
      const totalAmount = typeof u.total_amount === 'number' ? u.total_amount : 
                         (typeof u.total_amount === 'string' && !isNaN(parseFloat(u.total_amount))) ? parseFloat(u.total_amount) : 0
      
      // Escape string values for Cypher
      const escapedAccount = String(u.account).replace(/'/g, "\\'")
      const escapedCostCenter = String(u.cost_center).replace(/'/g, "\\'")
      
      await this.conn.query(`
        MATCH (a:Account {id: '${escapedAccount}'})
        MATCH (cc:CostCenter {id: '${escapedCostCenter}'})
        CREATE (a)-[:USED_BY {total_amount: ${totalAmount}}]->(cc)
      `)
    }

    console.log('  ✅ Coupa data synced successfully')
  }

  async createVectorIndexes() {
    console.log('\n🔍 Creating vector indexes...')
    
    for (const idx of GRAPH_SCHEMA.vectorIndexes) {
      try {
        await this.conn.query(`
          CALL CREATE_VECTOR_INDEX(
            '${idx.entityType}',
            '${idx.indexName}',
            '${idx.embeddingField}',
            mu := ${idx.params.mu},
            ml := ${idx.params.ml},
            metric := '${idx.params.metric}',
            efc := ${idx.params.efc}
          )
        `)
        console.log(`  ✓ Created vector index: ${idx.indexName}`)
      } catch (error) {
        console.warn(`  ⚠️  Failed to create index ${idx.indexName}:`, error)
      }
    }
  }

  async buildFullGraph() {
    try {
      await this.initialize()
      await this.syncBaanData()
      await this.syncCoupaData()
      await this.createVectorIndexes()
      
      console.log('\n✨ Entity graph build complete!')
      
      const stats = await this.getGraphStats()
      console.log('\n📊 Graph Statistics:')
      console.log(`  - Suppliers: ${stats.suppliers}`)
      console.log(`  - Commodities: ${stats.commodities}`)
      console.log(`  - Accounts: ${stats.accounts}`)
      console.log(`  - Cost Centers: ${stats.costCenters}`)
      console.log(`  - PROVIDES edges: ${stats.provides}`)
      console.log(`  - USED_BY edges: ${stats.usedBy}`)
    } catch (error) {
      console.error('❌ Graph build failed:', error)
      throw error
    }
  }

  async getGraphStats() {
    const suppliers = await this.conn.query('MATCH (s:Supplier) RETURN count(s) as count')
    const commodities = await this.conn.query('MATCH (c:Commodity) RETURN count(c) as count')
    const accounts = await this.conn.query('MATCH (a:Account) RETURN count(a) as count')
    const costCenters = await this.conn.query('MATCH (cc:CostCenter) RETURN count(cc) as count')
    const provides = await this.conn.query('MATCH ()-[p:PROVIDES]->() RETURN count(p) as count')
    const usedBy = await this.conn.query('MATCH ()-[u:USED_BY]->() RETURN count(u) as count')

    return {
      suppliers: suppliers.get_as_pl()[0]?.count || 0,
      commodities: commodities.get_as_pl()[0]?.count || 0,
      accounts: accounts.get_as_pl()[0]?.count || 0,
      costCenters: costCenters.get_as_pl()[0]?.count || 0,
      provides: provides.get_as_pl()[0]?.count || 0,
      usedBy: usedBy.get_as_pl()[0]?.count || 0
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
