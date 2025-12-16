import { Pool } from 'pg'
import Database from '@/lib/database'
import { EmbeddingService } from '@/lib/embedding-service'

export interface EntityRelationship {
  id: number
  relationship_type: 
    'supplier_commodity' | 
    'account_costcenter' | 
    'entity_costgroup' |
    'costgroup_fimaccount' |
    'fimaccount_costcenter' |
    'costcenter_account' |
    'account_commodity' |
    'commodity_supplier'
  entity_from_type: string
  entity_from_id: string
  entity_from_name: string
  entity_to_type: string
  entity_to_id: string
  entity_to_name: string
  dataset: string
  total_amount: number
  frequency: number
  metadata: any
}

export class PGEntityRelationships {
  
  static async setupTable(): Promise<void> {
    const client = await Database.getClient()
    
    try {
      await client.query(`
        CREATE TABLE IF NOT EXISTS entity_relationships (
          id SERIAL PRIMARY KEY,
          relationship_type VARCHAR(50) NOT NULL,
          entity_from_type VARCHAR(50) NOT NULL,
          entity_from_id VARCHAR(255) NOT NULL,
          entity_from_name VARCHAR(255) NOT NULL,
          entity_to_type VARCHAR(50) NOT NULL,
          entity_to_id VARCHAR(255) NOT NULL,
          entity_to_name VARCHAR(255) NOT NULL,
          dataset VARCHAR(50) NOT NULL,
          total_amount DECIMAL(15,2) DEFAULT 0,
          frequency INTEGER DEFAULT 0,
          metadata JSONB,
          embedding vector(768),
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW(),
          UNIQUE(relationship_type, entity_from_name, entity_to_name, dataset)
        )
      `)
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_entity_from 
        ON entity_relationships(entity_from_type, entity_from_name)
      `)
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_entity_to 
        ON entity_relationships(entity_to_type, entity_to_name)
      `)

      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_entity_relationships_embedding 
        ON entity_relationships USING ivfflat (embedding vector_cosine_ops)
      `)
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_relationship_type 
        ON entity_relationships(relationship_type)
      `)
      
      console.log('✅ Entity relationships table created successfully')
    } finally {
      client.release()
    }
  }

  static async syncFromBaanData(): Promise<number> {
    const client = await Database.getClient()
    
    try {
      const result = await client.query(`
        INSERT INTO entity_relationships (
          relationship_type,
          entity_from_type,
          entity_from_id,
          entity_from_name,
          entity_to_type,
          entity_to_id,
          entity_to_name,
          dataset,
          total_amount,
          frequency
        )
        SELECT 
          'supplier_commodity',
          'Supplier',
          COALESCE(supplier, 'Unknown'),
          COALESCE(supplier, 'Unknown'),
          'Commodity',
          COALESCE(commodity, 'Unknown'),
          COALESCE(commodity, 'Unknown'),
          'baan',
          SUM(reporting_total) as total_amount,
          COUNT(*) as frequency
        FROM baanspending
        WHERE supplier IS NOT NULL 
          AND commodity IS NOT NULL
        GROUP BY supplier, commodity
        ON CONFLICT (relationship_type, entity_from_name, entity_to_name, dataset) 
        DO UPDATE SET
          total_amount = EXCLUDED.total_amount,
          frequency = EXCLUDED.frequency,
          updated_at = NOW()
      `)
      
      return result.rowCount || 0
    } finally {
      client.release()
    }
  }

  static async syncFromCoupaData(): Promise<number> {
    const client = await Database.getClient()
    
    try {
      const result = await client.query(`
        INSERT INTO entity_relationships (
          relationship_type,
          entity_from_type,
          entity_from_id,
          entity_from_name,
          entity_to_type,
          entity_to_id,
          entity_to_name,
          dataset,
          total_amount,
          frequency
        )
        SELECT 
          'account_costcenter',
          'Account',
          COALESCE(fim_account, 'Unknown'),
          COALESCE(fim_account, 'Unknown'),
          'CostCenter',
          COALESCE(cost_center, 'Unknown'),
          COALESCE(cost_center, 'Unknown'),
          'coupa',
          SUM(amount) as total_amount,
          COUNT(*) as frequency
        FROM coupaspending
        WHERE fim_account IS NOT NULL 
          AND cost_center IS NOT NULL
        GROUP BY fim_account, cost_center
        ON CONFLICT (relationship_type, entity_from_name, entity_to_name, dataset) 
        DO UPDATE SET
          total_amount = EXCLUDED.total_amount,
          frequency = EXCLUDED.frequency,
          updated_at = NOW()
      `)
      
      return result.rowCount || 0
    } finally {
      client.release()
    }
  }

  /**
   * HIERARCHICAL RELATIONSHIP SYNC METHODS
   * These methods populate the 7-dimension graph ontology from fact_full_hierarchy
   */

  // 1. Entity → Cost Group relationships
  static async syncEntityToCostGroup(): Promise<number> {
    const client = await Database.getClient()
    
    try {
      const result = await client.query(`
        INSERT INTO entity_relationships (
          relationship_type,
          entity_from_type,
          entity_from_id,
          entity_from_name,
          entity_to_type,
          entity_to_id,
          entity_to_name,
          dataset,
          total_amount,
          frequency,
          metadata
        )
        SELECT 
          'entity_costgroup',
          'hfm_entity',
          COALESCE(hfm_entity, 'Unknown'),
          COALESCE(hfm_entity, 'Unknown'),
          'hfm_cost_group',
          COALESCE(hfm_cost_group, 'Unknown'),
          COALESCE(hfm_cost_group, 'Unknown'),
          data_source,
          SUM(amount_yearly) as total_amount,
          SUM(transaction_count) as frequency,
          jsonb_build_object('strength', 1.0, 'hierarchy_level', 1)
        FROM fact_full_hierarchy
        WHERE hfm_entity IS NOT NULL 
          AND hfm_cost_group IS NOT NULL
        GROUP BY hfm_entity, hfm_cost_group, data_source
        ON CONFLICT (relationship_type, entity_from_name, entity_to_name, dataset) 
        DO UPDATE SET
          total_amount = EXCLUDED.total_amount,
          frequency = EXCLUDED.frequency,
          metadata = EXCLUDED.metadata,
          updated_at = NOW()
      `)
      
      console.log(`  ✓ Synced ${result.rowCount} Entity → Cost Group relationships`)
      return result.rowCount || 0
    } finally {
      client.release()
    }
  }

  // 2. Cost Group → FIM Account relationships
  static async syncCostGroupToFIMAccount(): Promise<number> {
    const client = await Database.getClient()
    
    try {
      const result = await client.query(`
        INSERT INTO entity_relationships (
          relationship_type,
          entity_from_type,
          entity_from_id,
          entity_from_name,
          entity_to_type,
          entity_to_id,
          entity_to_name,
          dataset,
          total_amount,
          frequency,
          metadata
        )
        SELECT 
          'costgroup_fimaccount',
          'hfm_cost_group',
          COALESCE(hfm_cost_group, 'Unknown'),
          COALESCE(hfm_cost_group, 'Unknown'),
          'fim_account',
          COALESCE(fim_account, 'Unknown'),
          COALESCE(fim_account, 'Unknown'),
          data_source,
          SUM(amount_yearly) as total_amount,
          SUM(transaction_count) as frequency,
          jsonb_build_object('strength', 1.0, 'hierarchy_level', 2)
        FROM fact_full_hierarchy
        WHERE hfm_cost_group IS NOT NULL 
          AND fim_account IS NOT NULL
        GROUP BY hfm_cost_group, fim_account, data_source
        ON CONFLICT (relationship_type, entity_from_name, entity_to_name, dataset) 
        DO UPDATE SET
          total_amount = EXCLUDED.total_amount,
          frequency = EXCLUDED.frequency,
          metadata = EXCLUDED.metadata,
          updated_at = NOW()
      `)
      
      console.log(`  ✓ Synced ${result.rowCount} Cost Group → FIM Account relationships`)
      return result.rowCount || 0
    } finally {
      client.release()
    }
  }

  // 3. FIM Account → Cost Center relationships
  static async syncFIMAccountToCostCenter(): Promise<number> {
    const client = await Database.getClient()
    
    try {
      const result = await client.query(`
        INSERT INTO entity_relationships (
          relationship_type,
          entity_from_type,
          entity_from_id,
          entity_from_name,
          entity_to_type,
          entity_to_id,
          entity_to_name,
          dataset,
          total_amount,
          frequency,
          metadata
        )
        SELECT 
          'fimaccount_costcenter',
          'fim_account',
          COALESCE(fim_account, 'Unknown'),
          COALESCE(fim_account, 'Unknown'),
          'cost_center',
          COALESCE(cost_center, 'Unknown'),
          COALESCE(cost_center, 'Unknown'),
          data_source,
          SUM(amount_yearly) as total_amount,
          SUM(transaction_count) as frequency,
          jsonb_build_object('strength', 1.0, 'hierarchy_level', 3)
        FROM fact_full_hierarchy
        WHERE fim_account IS NOT NULL 
          AND cost_center IS NOT NULL
        GROUP BY fim_account, cost_center, data_source
        ON CONFLICT (relationship_type, entity_from_name, entity_to_name, dataset) 
        DO UPDATE SET
          total_amount = EXCLUDED.total_amount,
          frequency = EXCLUDED.frequency,
          metadata = EXCLUDED.metadata,
          updated_at = NOW()
      `)
      
      console.log(`  ✓ Synced ${result.rowCount} FIM Account → Cost Center relationships`)
      return result.rowCount || 0
    } finally {
      client.release()
    }
  }

  // 4. Cost Center → GL Account relationships
  static async syncCostCenterToAccount(): Promise<number> {
    const client = await Database.getClient()
    
    try {
      const result = await client.query(`
        INSERT INTO entity_relationships (
          relationship_type,
          entity_from_type,
          entity_from_id,
          entity_from_name,
          entity_to_type,
          entity_to_id,
          entity_to_name,
          dataset,
          total_amount,
          frequency,
          metadata
        )
        SELECT 
          'costcenter_account',
          'cost_center',
          COALESCE(cost_center, 'Unknown'),
          COALESCE(cost_center, 'Unknown'),
          'account',
          COALESCE(account, 'Unknown'),
          COALESCE(account, 'Unknown'),
          data_source,
          SUM(amount_yearly) as total_amount,
          SUM(transaction_count) as frequency,
          jsonb_build_object('strength', 1.0, 'hierarchy_level', 4)
        FROM fact_full_hierarchy
        WHERE cost_center IS NOT NULL 
          AND account IS NOT NULL
        GROUP BY cost_center, account, data_source
        ON CONFLICT (relationship_type, entity_from_name, entity_to_name, dataset) 
        DO UPDATE SET
          total_amount = EXCLUDED.total_amount,
          frequency = EXCLUDED.frequency,
          metadata = EXCLUDED.metadata,
          updated_at = NOW()
      `)
      
      console.log(`  ✓ Synced ${result.rowCount} Cost Center → GL Account relationships`)
      return result.rowCount || 0
    } finally {
      client.release()
    }
  }

  // 5. GL Account → Commodity relationships
  static async syncAccountToCommodity(): Promise<number> {
    const client = await Database.getClient()
    
    try {
      const result = await client.query(`
        INSERT INTO entity_relationships (
          relationship_type,
          entity_from_type,
          entity_from_id,
          entity_from_name,
          entity_to_type,
          entity_to_id,
          entity_to_name,
          dataset,
          total_amount,
          frequency,
          metadata
        )
        SELECT 
          'account_commodity',
          'account',
          COALESCE(account, 'Unknown'),
          COALESCE(account, 'Unknown'),
          'commodity',
          COALESCE(commodity, 'Unknown'),
          COALESCE(commodity, 'Unknown'),
          data_source,
          SUM(amount_yearly) as total_amount,
          SUM(transaction_count) as frequency,
          jsonb_build_object('strength', 1.0, 'hierarchy_level', 5)
        FROM fact_full_hierarchy
        WHERE account IS NOT NULL 
          AND commodity IS NOT NULL
        GROUP BY account, commodity, data_source
        ON CONFLICT (relationship_type, entity_from_name, entity_to_name, dataset) 
        DO UPDATE SET
          total_amount = EXCLUDED.total_amount,
          frequency = EXCLUDED.frequency,
          metadata = EXCLUDED.metadata,
          updated_at = NOW()
      `)
      
      console.log(`  ✓ Synced ${result.rowCount} GL Account → Commodity relationships`)
      return result.rowCount || 0
    } finally {
      client.release()
    }
  }

  // 6. Commodity → Supplier relationships
  static async syncCommodityToSupplier(): Promise<number> {
    const client = await Database.getClient()
    
    try {
      const result = await client.query(`
        INSERT INTO entity_relationships (
          relationship_type,
          entity_from_type,
          entity_from_id,
          entity_from_name,
          entity_to_type,
          entity_to_id,
          entity_to_name,
          dataset,
          total_amount,
          frequency,
          metadata
        )
        SELECT 
          'commodity_supplier',
          'commodity',
          COALESCE(commodity, 'Unknown'),
          COALESCE(commodity, 'Unknown'),
          'supplier',
          COALESCE(supplier, 'Unknown'),
          COALESCE(supplier, 'Unknown'),
          data_source,
          SUM(amount_yearly) as total_amount,
          SUM(transaction_count) as frequency,
          jsonb_build_object('strength', 1.0, 'hierarchy_level', 6)
        FROM fact_full_hierarchy
        WHERE commodity IS NOT NULL 
          AND supplier IS NOT NULL
        GROUP BY commodity, supplier, data_source
        ON CONFLICT (relationship_type, entity_from_name, entity_to_name, dataset) 
        DO UPDATE SET
          total_amount = EXCLUDED.total_amount,
          frequency = EXCLUDED.frequency,
          metadata = EXCLUDED.metadata,
          updated_at = NOW()
      `)
      
      console.log(`  ✓ Synced ${result.rowCount} Commodity → Supplier relationships`)
      return result.rowCount || 0
    } finally {
      client.release()
    }
  }

  // Sync all hierarchical relationships
  static async syncAllHierarchicalRelationships(): Promise<{
    entity_costgroup: number
    costgroup_fimaccount: number
    fimaccount_costcenter: number
    costcenter_account: number
    account_commodity: number
    commodity_supplier: number
    total: number
  }> {
    console.log('🔗 Syncing all hierarchical relationships from fact_full_hierarchy...')
    
    const stats = {
      entity_costgroup: await this.syncEntityToCostGroup(),
      costgroup_fimaccount: await this.syncCostGroupToFIMAccount(),
      fimaccount_costcenter: await this.syncFIMAccountToCostCenter(),
      costcenter_account: await this.syncCostCenterToAccount(),
      account_commodity: await this.syncAccountToCommodity(),
      commodity_supplier: await this.syncCommodityToSupplier(),
      total: 0
    }
    
    stats.total = Object.values(stats).reduce((sum, val) => sum + (typeof val === 'number' ? val : 0), 0)
    
    console.log(`✅ Synced ${stats.total} total hierarchical relationships`)
    return stats
  }

  static async generateEmbeddings(): Promise<number> {
    const embeddingService = new EmbeddingService({
      provider: 'google',
      maxRetries: 2
    })
    
    let totalUpdated = 0
    let hasMore = true
    const batchSize = 100
    
    while (hasMore) {
      const client = await Database.getClient()
      
      try {
        // Get next batch of relationships without embeddings
        const result = await client.query(`
          SELECT id, relationship_type, entity_from_name, entity_to_name, dataset
          FROM entity_relationships
          WHERE embedding IS NULL
          LIMIT $1
        `, [batchSize])
        
        if (result.rows.length === 0) {
          hasMore = false
          break
        }

        // Process batch
        for (const row of result.rows) {
          try {
            // Create descriptive text for embedding
            const relationshipText = this.formatRelationshipForEmbedding(
              row.relationship_type,
              row.entity_from_name,
              row.entity_to_name,
              row.dataset
            )
            
            const embedding = await embeddingService.generateEmbedding(relationshipText)
            
            await client.query(`
              UPDATE entity_relationships
              SET embedding = $1, updated_at = NOW()
              WHERE id = $2
            `, [JSON.stringify(embedding), row.id])
            
            totalUpdated++
          } catch (error) {
            console.error(`Failed to generate embedding for relationship ${row.id}:`, error)
          }
        }
        
        console.log(`[EntityRelationships] Generated ${result.rows.length} embeddings (${totalUpdated} total)`)
        
        // Check if there are more rows to process
        hasMore = result.rows.length === batchSize
      } finally {
        client.release()
      }
    }
    
    return totalUpdated
  }

  private static formatRelationshipForEmbedding(
    relationshipType: string,
    fromName: string,
    toName: string,
    dataset: string
  ): string {
    switch (relationshipType) {
      case 'supplier_commodity':
        return `Supplier "${fromName}" provides commodity "${toName}" in ${dataset} procurement data`
      case 'account_costcenter':
        return `Account "${fromName}" is used by cost center "${toName}" in ${dataset} financial data`
      case 'entity_costgroup':
        return `Entity "${fromName}" contains cost group "${toName}" in organizational hierarchy`
      case 'costgroup_fimaccount':
        return `Cost group "${fromName}" includes FIM account "${toName}" for financial tracking`
      case 'fimaccount_costcenter':
        return `FIM account "${fromName}" is allocated to cost center "${toName}"`
      case 'costcenter_account':
        return `Cost center "${fromName}" uses GL account "${toName}" for expense tracking`
      case 'account_commodity':
        return `GL account "${fromName}" tracks commodity "${toName}" spending`
      case 'commodity_supplier':
        return `Commodity "${fromName}" is provided by supplier "${toName}"`
      default:
        return `${fromName} relates to ${toName} via ${relationshipType}`
    }
  }

  static async semanticSearch(query: string, limit: number = 10): Promise<EntityRelationship[]> {
    const client = await Database.getClient()
    const embeddingService = new EmbeddingService({
      provider: 'google',
      maxRetries: 2
    })
    
    try {
      // Format query to match embedding format
      // Extract key terms from questions like "Show suppliers providing X" or "technology services"
      let searchText = query.toLowerCase()
      
      // Remove common question words to get the core term
      searchText = searchText
        .replace(/^(show|find|get|list|who|what|which)\s+/i, '')
        .replace(/\s+(for|from|providing|provides|supplies|used by|using)\s+/gi, ' ')
        .trim()
      
      // If it looks like a commodity/service name, format it as such
      if (searchText.includes('supplier') || searchText.includes('commodity')) {
        // Keep the original for supplier/commodity queries
      } else {
        // Assume it's a commodity/service name and format it
        searchText = `provides commodity "${searchText}"`
      }
      
      console.log(`[SemanticSearch] Original query: "${query}" -> Formatted: "${searchText}"`)
      
      // Generate embedding for the formatted query
      const queryEmbedding = await embeddingService.generateEmbedding(searchText)
      
      // Perform cosine similarity search
      const result = await client.query(`
        SELECT 
          *,
          1 - (embedding <=> $1::vector) as similarity
        FROM entity_relationships
        WHERE embedding IS NOT NULL
        ORDER BY embedding <=> $1::vector
        LIMIT $2
      `, [JSON.stringify(queryEmbedding), limit])
      
      console.log(`[SemanticSearch] Found ${result.rows.length} results with top similarity:`, result.rows[0]?.similarity)
      
      return result.rows
    } finally {
      client.release()
    }
  }

  static async findSuppliersForCommodity(commodityName: string): Promise<EntityRelationship[]> {
    const client = await Database.getClient()
    
    try {
      const result = await client.query(`
        SELECT * FROM entity_relationships
        WHERE relationship_type = 'supplier_commodity'
          AND LOWER(entity_to_name) LIKE LOWER($1)
        ORDER BY total_amount DESC
        LIMIT 50
      `, [`%${commodityName}%`])
      
      return result.rows
    } finally {
      client.release()
    }
  }

  static async findCommoditiesForSupplier(supplierName: string): Promise<EntityRelationship[]> {
    const client = await Database.getClient()
    
    try {
      const result = await client.query(`
        SELECT * FROM entity_relationships
        WHERE relationship_type = 'supplier_commodity'
          AND LOWER(entity_from_name) LIKE LOWER($1)
        ORDER BY total_amount DESC
        LIMIT 50
      `, [`%${supplierName}%`])
      
      return result.rows
    } finally {
      client.release()
    }
  }

  static async findAccountsForCostCenter(costCenter: string): Promise<EntityRelationship[]> {
    const client = await Database.getClient()
    
    try {
      const result = await client.query(`
        SELECT * FROM entity_relationships
        WHERE relationship_type = 'account_costcenter'
          AND (
            LOWER(entity_to_name) LIKE LOWER($1)
            OR LOWER(entity_to_id) LIKE LOWER($1)
          )
        ORDER BY total_amount DESC
        LIMIT 50
      `, [`%${costCenter}%`])
      
      return result.rows
    } finally {
      client.release()
    }
  }

  static async findCostCentersForAccount(account: string): Promise<EntityRelationship[]> {
    const client = await Database.getClient()
    
    try {
      const result = await client.query(`
        SELECT * FROM entity_relationships
        WHERE relationship_type = 'account_costcenter'
          AND (
            LOWER(entity_from_name) LIKE LOWER($1)
            OR LOWER(entity_from_id) LIKE LOWER($1)
          )
        ORDER BY total_amount DESC
        LIMIT 50
      `, [`%${account}%`])
      
      return result.rows
    } finally {
      client.release()
    }
  }

  static async searchRelationships(searchTerm: string): Promise<EntityRelationship[]> {
    const client = await Database.getClient()
    
    try {
      const result = await client.query(`
        SELECT * FROM entity_relationships
        WHERE LOWER(entity_from_name) LIKE LOWER($1)
          OR LOWER(entity_to_name) LIKE LOWER($1)
        ORDER BY total_amount DESC
        LIMIT 100
      `, [`%${searchTerm}%`])
      
      return result.rows
    } finally {
      client.release()
    }
  }

  /**
   * GRAPH TRAVERSAL QUERY METHODS
   * Enable dimensional traversal and hierarchy path queries
   */

  // Find all commodities that roll up to a specific cost group
  static async findCommoditiesForCostGroup(costGroup: string): Promise<EntityRelationship[]> {
    const client = await Database.getClient()
    
    try {
      // Traverse: Cost Group → FIM Account → Cost Center → GL Account → Commodity
      const result = await client.query(`
        WITH cost_group_to_fim AS (
          SELECT DISTINCT entity_to_name as fim_account
          FROM entity_relationships
          WHERE relationship_type = 'costgroup_fimaccount'
            AND LOWER(entity_from_name) LIKE LOWER($1)
        ),
        fim_to_costcenter AS (
          SELECT DISTINCT er.entity_to_name as cost_center
          FROM entity_relationships er
          JOIN cost_group_to_fim cg ON LOWER(er.entity_from_name) = LOWER(cg.fim_account)
          WHERE er.relationship_type = 'fimaccount_costcenter'
        ),
        costcenter_to_account AS (
          SELECT DISTINCT er.entity_to_name as account
          FROM entity_relationships er
          JOIN fim_to_costcenter fc ON LOWER(er.entity_from_name) = LOWER(fc.cost_center)
          WHERE er.relationship_type = 'costcenter_account'
        ),
        account_to_commodity AS (
          SELECT DISTINCT er.*
          FROM entity_relationships er
          JOIN costcenter_to_account ca ON LOWER(er.entity_from_name) = LOWER(ca.account)
          WHERE er.relationship_type = 'account_commodity'
        )
        SELECT * FROM account_to_commodity
        ORDER BY total_amount DESC
        LIMIT 100
      `, [`%${costGroup}%`])
      
      return result.rows
    } finally {
      client.release()
    }
  }

  // Find the complete hierarchy path from entity to supplier
  static async findHierarchyPath(entityName: string, supplierName: string): Promise<{
    path: string[]
    relationships: EntityRelationship[]
  }> {
    const client = await Database.getClient()
    
    try {
      // Build the complete path: Entity → Cost Group → FIM Account → Cost Center → Account → Commodity → Supplier
      const result = await client.query(`
        WITH RECURSIVE hierarchy_path AS (
          -- Start with Entity → Cost Group
          SELECT 
            1 as level,
            entity_from_name,
            entity_to_name,
            relationship_type,
            entity_from_name::text as path,
            id,
            total_amount,
            frequency,
            metadata
          FROM entity_relationships
          WHERE relationship_type = 'entity_costgroup'
            AND LOWER(entity_from_name) LIKE LOWER($1)
          
          UNION ALL
          
          -- Traverse down the hierarchy
          SELECT 
            hp.level + 1,
            er.entity_from_name,
            er.entity_to_name,
            er.relationship_type,
            hp.path || ' → ' || er.entity_to_name,
            er.id,
            er.total_amount,
            er.frequency,
            er.metadata
          FROM hierarchy_path hp
          JOIN entity_relationships er ON 
            LOWER(hp.entity_to_name) = LOWER(er.entity_from_name)
            AND er.relationship_type IN (
              'costgroup_fimaccount',
              'fimaccount_costcenter', 
              'costcenter_account',
              'account_commodity',
              'commodity_supplier'
            )
          WHERE hp.level < 7
        )
        SELECT * FROM hierarchy_path
        WHERE LOWER(entity_to_name) LIKE LOWER($2)
        ORDER BY level
      `, [`%${entityName}%`, `%${supplierName}%`])
      
      const relationships = result.rows
      const path = relationships.length > 0 
        ? relationships[relationships.length - 1].path.split(' → ')
        : []
      
      return { path, relationships }
    } finally {
      client.release()
    }
  }

  // Find all suppliers linked to a FIM Account (traversing down the hierarchy)
  static async findSuppliersForFIMAccount(fimAccount: string): Promise<EntityRelationship[]> {
    const client = await Database.getClient()
    
    try {
      // Traverse: FIM Account → Cost Center → GL Account → Commodity → Supplier
      const result = await client.query(`
        WITH fim_to_costcenter AS (
          SELECT DISTINCT entity_to_name as cost_center
          FROM entity_relationships
          WHERE relationship_type = 'fimaccount_costcenter'
            AND LOWER(entity_from_name) LIKE LOWER($1)
        ),
        costcenter_to_account AS (
          SELECT DISTINCT er.entity_to_name as account
          FROM entity_relationships er
          JOIN fim_to_costcenter fc ON LOWER(er.entity_from_name) = LOWER(fc.cost_center)
          WHERE er.relationship_type = 'costcenter_account'
        ),
        account_to_commodity AS (
          SELECT DISTINCT er.entity_to_name as commodity
          FROM entity_relationships er
          JOIN costcenter_to_account ca ON LOWER(er.entity_from_name) = LOWER(ca.account)
          WHERE er.relationship_type = 'account_commodity'
        ),
        commodity_to_supplier AS (
          SELECT DISTINCT er.*
          FROM entity_relationships er
          JOIN account_to_commodity ac ON LOWER(er.entity_from_name) = LOWER(ac.commodity)
          WHERE er.relationship_type = 'commodity_supplier'
        )
        SELECT * FROM commodity_to_supplier
        ORDER BY total_amount DESC
        LIMIT 100
      `, [`%${fimAccount}%`])
      
      return result.rows
    } finally {
      client.release()
    }
  }

  // Find all entities that roll up to a specific entity (reverse traversal)
  static async findChildEntities(
    entityName: string, 
    entityType: 'hfm_entity' | 'hfm_cost_group' | 'fim_account' | 'cost_center' | 'account' | 'commodity' | 'supplier',
    depth: number = 1
  ): Promise<EntityRelationship[]> {
    const client = await Database.getClient()
    
    // Map entity type to relationship types
    const relationshipTypeMap: Record<string, string> = {
      'hfm_entity': 'entity_costgroup',
      'hfm_cost_group': 'costgroup_fimaccount',
      'fim_account': 'fimaccount_costcenter',
      'cost_center': 'costcenter_account',
      'account': 'account_commodity',
      'commodity': 'commodity_supplier'
    }
    
    const relationshipType = relationshipTypeMap[entityType]
    if (!relationshipType) {
      return []
    }
    
    try {
      const result = await client.query(`
        WITH RECURSIVE entity_tree AS (
          -- Start with immediate children
          SELECT 
            1 as depth,
            *
          FROM entity_relationships
          WHERE relationship_type = $1
            AND LOWER(entity_from_name) LIKE LOWER($2)
          
          UNION ALL
          
          -- Recursively find descendants
          SELECT 
            et.depth + 1,
            er.*
          FROM entity_tree et
          JOIN entity_relationships er ON 
            LOWER(et.entity_to_name) = LOWER(er.entity_from_name)
            AND er.relationship_type = $1
          WHERE et.depth < $3
        )
        SELECT DISTINCT * FROM entity_tree
        ORDER BY depth, total_amount DESC
      `, [relationshipType, `%${entityName}%`, depth])
      
      return result.rows
    } finally {
      client.release()
    }
  }

  // Get relationship statistics by type
  static async getRelationshipStats(): Promise<Array<{
    relationship_type: string
    count: number
    total_amount: number
    avg_frequency: number
  }>> {
    const client = await Database.getClient()
    
    try {
      const result = await client.query(`
        SELECT 
          relationship_type,
          COUNT(*) as count,
          SUM(total_amount) as total_amount,
          AVG(frequency) as avg_frequency
        FROM entity_relationships
        GROUP BY relationship_type
        ORDER BY relationship_type
      `)
      
      return result.rows
    } finally {
      client.release()
    }
  }
}
