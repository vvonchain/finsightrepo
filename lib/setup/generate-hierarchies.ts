import { Database } from '../database'
import { EmbeddingService } from '../embedding-service'

/**
 * Phase 2.2: Generate Hierarchical Path Embeddings
 * 
 * Creates embeddings for PN5 hierarchical paths to enable semantic navigation
 */

interface HierarchyPath {
  path_type: string
  full_path: string
  path_level: number
  path_entities: Record<string, any>
}

export class HierarchyGenerator {
  
  /**
   * Generate PN5 Entity Hierarchy Paths
   * Format: HFM Entity → HFM Cost Group → FIM Account → Account Code → Cost Center
   */
  static async generateEntityHierarchies(): Promise<void> {
    console.log('🌳 Phase 2.2: Generating Entity Hierarchy Paths...')
    const client = await Database.getClient()
    const embeddingService = new EmbeddingService({ provider: 'google' })
    
    try {
      // Get distinct PN5 entity hierarchies from coupaspending
      const hierarchies = await client.query(`
        SELECT DISTINCT
          hfm_entity,
          hfm_cost_group,
          fim_account,
          account_code,
          account,
          cost_center,
          COUNT(*) as transaction_count,
          SUM(amount) as total_amount
        FROM coupaspending
        WHERE hfm_entity IS NOT NULL
        GROUP BY hfm_entity, hfm_cost_group, fim_account, account_code, account, cost_center
        ORDER BY total_amount DESC NULLS LAST
        LIMIT 1000
      `)
      
      console.log(`  Found ${hierarchies.rows.length} unique entity hierarchies`)
      
      let insertedCount = 0
      
      for (const row of hierarchies.rows) {
        const paths = this.buildEntityPaths(row)
        
        for (const pathData of paths) {
          // Generate embedding
          const embedding = await embeddingService.generateEmbedding(pathData.full_path)
          
          // Insert or update
          await client.query(`
            INSERT INTO hierarchy_paths (
              path_type, full_path, path_level, path_entities,
              hfm_entity, hfm_cost_group, fim_account, account_code, cost_center,
              path_embedding
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::vector)
            ON CONFLICT (path_type, full_path) DO UPDATE SET
              path_entities = EXCLUDED.path_entities,
              path_embedding = EXCLUDED.path_embedding,
              updated_at = NOW()
          `, [
            pathData.path_type,
            pathData.full_path,
            pathData.path_level,
            JSON.stringify(pathData.path_entities),
            row.hfm_entity,
            row.hfm_cost_group,
            row.fim_account,
            row.account_code,
            row.cost_center,
            `[${embedding.join(',')}]`
          ])
          
          insertedCount++
        }
      }
      
      console.log(`  ✓ Generated ${insertedCount} entity hierarchy paths\n`)
      
    } catch (error) {
      console.error('❌ Entity Hierarchy Generation Failed:', error)
      throw error
    } finally {
      client.release()
    }
  }
  
  /**
   * Generate BAAN Procurement Hierarchy Paths
   * Format: Supplier → Commodity → Description
   */
  static async generateProcurementHierarchies(): Promise<void> {
    console.log('📦 Generating Procurement Hierarchy Paths...')
    const client = await Database.getClient()
    const embeddingService = new EmbeddingService({ provider: 'google' })
    
    try {
      // Get distinct BAAN procurement hierarchies
      const hierarchies = await client.query(`
        SELECT DISTINCT
          supplier,
          commodity,
          description,
          COUNT(*) as transaction_count,
          SUM(reporting_total) as total_amount
        FROM baanspending
        WHERE supplier IS NOT NULL
        GROUP BY supplier, commodity, description
        ORDER BY total_amount DESC NULLS LAST
        LIMIT 1000
      `)
      
      console.log(`  Found ${hierarchies.rows.length} unique procurement hierarchies`)
      
      let insertedCount = 0
      
      for (const row of hierarchies.rows) {
        const paths = this.buildProcurementPaths(row)
        
        for (const pathData of paths) {
          // Generate embedding
          const embedding = await embeddingService.generateEmbedding(pathData.full_path)
          
          // Insert or update
          await client.query(`
            INSERT INTO hierarchy_paths (
              path_type, full_path, path_level, path_entities,
              supplier, commodity,
              path_embedding
            ) VALUES ($1, $2, $3, $4, $5, $6, $7::vector)
            ON CONFLICT (path_type, full_path) DO UPDATE SET
              path_entities = EXCLUDED.path_entities,
              path_embedding = EXCLUDED.path_embedding,
              updated_at = NOW()
          `, [
            pathData.path_type,
            pathData.full_path,
            pathData.path_level,
            JSON.stringify(pathData.path_entities),
            row.supplier,
            row.commodity,
            `[${embedding.join(',')}]`
          ])
          
          insertedCount++
        }
      }
      
      console.log(`  ✓ Generated ${insertedCount} procurement hierarchy paths\n`)
      
    } catch (error) {
      console.error('❌ Procurement Hierarchy Generation Failed:', error)
      throw error
    } finally {
      client.release()
    }
  }
  
  /**
   * Generate Cross-System Hierarchy Mappings
   * Maps BAAN Commodity to PN5 FIM Account
   */
  static async generateCrossSystemMappings(): Promise<void> {
    console.log('🔗 Generating Cross-System Hierarchy Mappings...')
    const client = await Database.getClient()
    const embeddingService = new EmbeddingService({ provider: 'google' })
    
    try {
      // Define commodity to FIM account mappings based on semantic similarity
      const mappings = [
        { commodity: 'MRO Services', fim_account: 'MaintenanceAndRepair' },
        { commodity: 'Product Services', fim_account: 'OtherProfessionalFees' },
        { commodity: 'IT Services', fim_account: 'OtherProfessionalFees' },
        { commodity: 'IT Consultant Services', fim_account: 'OtherProfessionalFees' },
        { commodity: 'Waste Management', fim_account: 'OtherExpenses' },
        { commodity: 'Site Equipment Spare Parts', fim_account: 'ExpensedSupplies' },
        { commodity: 'Packaging materials', fim_account: 'PackagingMaterialCosts' },
        { commodity: 'Utilities', fim_account: 'Utilities' },
        { commodity: 'Construction Spend', fim_account: 'MaintenanceAndRepair' },
      ]
      
      let insertedCount = 0
      
      for (const mapping of mappings) {
        const full_path = `BAAN Commodity: ${mapping.commodity} → PN5 FIM Account: ${mapping.fim_account}`
        const path_entities = {
          baan_commodity: mapping.commodity,
          pn5_fim_account: mapping.fim_account,
          mapping_type: 'cross_system'
        }
        
        // Generate embedding
        const embedding = await embeddingService.generateEmbedding(full_path)
        
        // Insert
        await client.query(`
          INSERT INTO hierarchy_paths (
            path_type, full_path, path_level, path_entities,
            commodity, fim_account,
            path_embedding
          ) VALUES ($1, $2, $3, $4, $5, $6, $7::vector)
          ON CONFLICT (path_type, full_path) DO UPDATE SET
            path_entities = EXCLUDED.path_entities,
            path_embedding = EXCLUDED.path_embedding,
            updated_at = NOW()
        `, [
          'cross_system_mapping',
          full_path,
          1,
          JSON.stringify(path_entities),
          mapping.commodity,
          mapping.fim_account,
          `[${embedding.join(',')}]`
        ])
        
        insertedCount++
      }
      
      console.log(`  ✓ Generated ${insertedCount} cross-system mappings\n`)
      
    } catch (error) {
      console.error('❌ Cross-System Mapping Failed:', error)
      throw error
    } finally {
      client.release()
    }
  }
  
  /**
   * Build entity hierarchy paths at multiple levels
   */
  private static buildEntityPaths(row: any): HierarchyPath[] {
    const paths: HierarchyPath[] = []
    
    // Level 1: HFM Entity only
    if (row.hfm_entity) {
      paths.push({
        path_type: 'hfm_entity_path',
        full_path: `HFM Entity: ${row.hfm_entity}`,
        path_level: 1,
        path_entities: { hfm_entity: row.hfm_entity }
      })
    }
    
    // Level 2: HFM Entity → Cost Group
    if (row.hfm_entity && row.hfm_cost_group) {
      paths.push({
        path_type: 'hfm_entity_path',
        full_path: `${row.hfm_entity} → ${row.hfm_cost_group}`,
        path_level: 2,
        path_entities: { 
          hfm_entity: row.hfm_entity, 
          hfm_cost_group: row.hfm_cost_group 
        }
      })
    }
    
    // Level 3: HFM Entity → Cost Group → FIM Account
    if (row.hfm_entity && row.hfm_cost_group && row.fim_account) {
      paths.push({
        path_type: 'hfm_entity_path',
        full_path: `${row.hfm_entity} → ${row.hfm_cost_group} → ${row.fim_account}`,
        path_level: 3,
        path_entities: { 
          hfm_entity: row.hfm_entity, 
          hfm_cost_group: row.hfm_cost_group,
          fim_account: row.fim_account
        }
      })
    }
    
    // Level 4: Full hierarchy with Account Code
    if (row.hfm_entity && row.hfm_cost_group && row.fim_account && row.account_code) {
      paths.push({
        path_type: 'hfm_entity_path',
        full_path: `${row.hfm_entity} → ${row.hfm_cost_group} → ${row.fim_account} → Account ${row.account_code} (${row.account})`,
        path_level: 4,
        path_entities: { 
          hfm_entity: row.hfm_entity, 
          hfm_cost_group: row.hfm_cost_group,
          fim_account: row.fim_account,
          account_code: row.account_code,
          account: row.account
        }
      })
    }
    
    // Level 5: Full hierarchy with Cost Center
    if (row.hfm_entity && row.hfm_cost_group && row.fim_account && row.account_code && row.cost_center) {
      paths.push({
        path_type: 'hfm_entity_path',
        full_path: `${row.hfm_entity} → ${row.hfm_cost_group} → ${row.fim_account} → Account ${row.account_code} → Cost Center: ${row.cost_center}`,
        path_level: 5,
        path_entities: { 
          hfm_entity: row.hfm_entity, 
          hfm_cost_group: row.hfm_cost_group,
          fim_account: row.fim_account,
          account_code: row.account_code,
          account: row.account,
          cost_center: row.cost_center
        }
      })
    }
    
    return paths
  }
  
  /**
   * Build procurement hierarchy paths
   */
  private static buildProcurementPaths(row: any): HierarchyPath[] {
    const paths: HierarchyPath[] = []
    
    // Level 1: Supplier only
    if (row.supplier) {
      paths.push({
        path_type: 'procurement_path',
        full_path: `Supplier: ${row.supplier}`,
        path_level: 1,
        path_entities: { supplier: row.supplier }
      })
    }
    
    // Level 2: Supplier → Commodity
    if (row.supplier && row.commodity) {
      paths.push({
        path_type: 'procurement_path',
        full_path: `${row.supplier} → ${row.commodity}`,
        path_level: 2,
        path_entities: { 
          supplier: row.supplier, 
          commodity: row.commodity 
        }
      })
    }
    
    // Level 3: Supplier → Commodity → Description (truncated)
    if (row.supplier && row.commodity && row.description) {
      const truncatedDesc = row.description.length > 100 
        ? row.description.substring(0, 100) + '...' 
        : row.description
      
      paths.push({
        path_type: 'procurement_path',
        full_path: `${row.supplier} → ${row.commodity} → ${truncatedDesc}`,
        path_level: 3,
        path_entities: { 
          supplier: row.supplier, 
          commodity: row.commodity,
          description: truncatedDesc
        }
      })
    }
    
    return paths
  }
  
  /**
   * Run all hierarchy generation
   */
  static async generateAll(): Promise<void> {
    console.log('\n🚀 Starting Hierarchy Path Generation\n')
    console.log('=' .repeat(70))
    
    try {
      await this.generateEntityHierarchies()
      await this.generateProcurementHierarchies()
      await this.generateCrossSystemMappings()
      
      const client = await Database.getClient()
      try {
        const count = await client.query('SELECT COUNT(*) FROM hierarchy_paths')
        console.log('=' .repeat(70))
        console.log(`🎉 Hierarchy Generation Complete: ${count.rows[0].count} paths created\n`)
      } finally {
        client.release()
      }
      
    } catch (error) {
      console.error('❌ Hierarchy Generation Failed:', error)
      throw error
    }
  }
}
