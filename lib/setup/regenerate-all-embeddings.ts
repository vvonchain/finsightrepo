import { Database } from '../database'
import { EmbeddingService } from '../embedding-service'

interface TableEmbeddingConfig {
  tableName: string
  embeddingColumns: {
    columnName: string
    textSourceQuery: string
  }[]
  whereClause?: string
}

interface ProgressStats {
  tableName: string
  totalRecords: number
  processedRecords: number
  successCount: number
  failureCount: number
  startTime: number
  endTime?: number
}

export class EmbeddingRegenerator {
  private embeddingService: EmbeddingService
  private stats: ProgressStats[] = []
  
  constructor() {
    this.embeddingService = new EmbeddingService({
      provider: 'google',
      model: 'text-embedding-004',
      dimensions: 768,
      maxRetries: 3,
      batchSize: 100,
      enableCache: false
    })
  }
  
  /**
   * Main execution function - regenerate all embeddings
   */
  async regenerateAllEmbeddings(): Promise<void> {
    console.log('╔════════════════════════════════════════════════════════════╗')
    console.log('║   Phase 1: Clean & Upgrade Embedding Infrastructure       ║')
    console.log('║   Model: Google text-embedding-004 (768 dimensions)       ║')
    console.log('╚════════════════════════════════════════════════════════════╝\n')
    
    try {
      // Step 1: Delete all existing embeddings
      await this.deleteAllEmbeddings()
      
      // Step 2: Regenerate schema embeddings (all 63 tables)
      await this.regenerateSchemaEmbeddings()
      
      // Step 3: Regenerate baanspending embeddings
      await this.regenerateBaanspendingEmbeddings()
      
      // Step 4: Regenerate coupaspending embeddings
      await this.regenerateCoupaspendingEmbeddings()
      
      // Step 5: Regenerate semantic_ontology embeddings
      await this.regenerateSemanticOntologyEmbeddings()
      
      // Step 6: Regenerate hierarchy_paths embeddings
      await this.regenerateHierarchyPathsEmbeddings()
      
      // Step 7: Regenerate entity_relationships embeddings
      await this.regenerateEntityRelationshipsEmbeddings()
      
      // Final report
      this.printFinalReport()
      
    } catch (error) {
      console.error('\n❌ FATAL ERROR during embedding regeneration:', error)
      throw error
    }
  }
  
  /**
   * Step 1: Delete all existing embeddings
   */
  private async deleteAllEmbeddings(): Promise<void> {
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
    console.log('🗑️  STEP 1: Deleting All Existing Embeddings')
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n')
    
    const client = await Database.getClient()
    
    try {
      // Delete from schema_embeddings
      const schemaResult = await client.query('UPDATE schema_embeddings SET embedding = NULL')
      console.log(`  ✓ schema_embeddings: ${schemaResult.rowCount} embeddings deleted`)
      
      // Delete from baanspending
      const baanResult = await client.query(`
        UPDATE baanspending SET 
          supplier_embedding = NULL, 
          commodity_embedding = NULL, 
          combined_text_embedding = NULL
      `)
      console.log(`  ✓ baanspending: ${baanResult.rowCount} rows cleared (3 columns each)`)
      
      // Delete from coupaspending
      const coupaResult = await client.query(`
        UPDATE coupaspending SET 
          account_embedding_768 = NULL, 
          cost_center_embedding_768 = NULL, 
          combined_text_embedding_768 = NULL
      `)
      console.log(`  ✓ coupaspending: ${coupaResult.rowCount} rows cleared (3 columns each)`)
      
      // Delete from entity_relationships
      const entityResult = await client.query('UPDATE entity_relationships SET embedding = NULL')
      console.log(`  ✓ entity_relationships: ${entityResult.rowCount} embeddings deleted`)
      
      // Delete from hierarchy_paths
      const hierarchyResult = await client.query('UPDATE hierarchy_paths SET path_embedding = NULL')
      console.log(`  ✓ hierarchy_paths: ${hierarchyResult.rowCount} embeddings deleted`)
      
      // Delete from semantic_ontology
      const ontologyResult = await client.query('UPDATE semantic_ontology SET embedding = NULL')
      console.log(`  ✓ semantic_ontology: ${ontologyResult.rowCount} embeddings deleted`)
      
      console.log('\n✅ All existing embeddings deleted successfully\n')
      
    } finally {
      client.release()
    }
  }
  
  /**
   * Step 2: Regenerate schema embeddings for all 63 tables
   */
  private async regenerateSchemaEmbeddings(): Promise<void> {
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
    console.log('📊 STEP 2: Regenerating Schema Embeddings (63 tables)')
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n')
    
    const client = await Database.getClient()
    const startTime = Date.now()
    
    try {
      // Get all tables from the database
      const tablesResult = await client.query(`
        SELECT tablename FROM pg_tables 
        WHERE schemaname = 'public' 
        ORDER BY tablename
      `)
      
      const tables = tablesResult.rows.map(row => row.tablename)
      console.log(`Found ${tables.length} tables to process\n`)
      
      let processedCount = 0
      let successCount = 0
      
      for (const tableName of tables) {
        processedCount++
        
        try {
          // Get column information for this table
          const columnsResult = await client.query(`
            SELECT column_name, data_type, column_default
            FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = $1
            ORDER BY ordinal_position
          `, [tableName])
          
          const columns = columnsResult.rows
          
          // Create description for table
          const tableDescription = `Table ${tableName} with ${columns.length} columns: ${columns.map(c => c.column_name).join(', ')}`
          
          // Create natural language terms
          const naturalLanguageTerms = [
            tableName,
            tableName.replace(/_/g, ' '),
            ...columns.map(c => c.column_name),
            ...columns.map(c => c.column_name.replace(/_/g, ' '))
          ]
          
          // Generate embedding
          const embedding = await this.embeddingService.generateEmbedding(tableDescription)
          
          // Insert or update schema_embeddings
          await client.query(`
            INSERT INTO schema_embeddings (
              element_type, element_id, element_name, description, 
              natural_language_terms, embedding, metadata
            ) VALUES ($1, $2, $3, $4, $5, $6::vector, $7)
            ON CONFLICT (element_type, element_id) 
            DO UPDATE SET 
              description = EXCLUDED.description,
              natural_language_terms = EXCLUDED.natural_language_terms,
              embedding = EXCLUDED.embedding,
              metadata = EXCLUDED.metadata
          `, [
            'table',
            tableName,
            tableName,
            tableDescription,
            naturalLanguageTerms,
            `[${embedding.join(',')}]`,
            JSON.stringify({ column_count: columns.length, columns: columns.map(c => c.column_name) })
          ])
          
          successCount++
          this.printProgress(processedCount, tables.length, tableName)
          
        } catch (error) {
          console.error(`\n  ❌ Failed to process table ${tableName}:`, error)
        }
      }
      
      const endTime = Date.now()
      const duration = ((endTime - startTime) / 1000).toFixed(2)
      
      this.stats.push({
        tableName: 'schema_embeddings',
        totalRecords: tables.length,
        processedRecords: processedCount,
        successCount,
        failureCount: processedCount - successCount,
        startTime,
        endTime
      })
      
      console.log(`\n✅ Schema embeddings complete: ${successCount}/${tables.length} tables (${duration}s)\n`)
      
    } finally {
      client.release()
    }
  }
  
  /**
   * Step 3: Regenerate baanspending embeddings
   */
  private async regenerateBaanspendingEmbeddings(): Promise<void> {
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
    console.log('🏭 STEP 3: Regenerating Baanspending Embeddings')
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n')
    
    const client = await Database.getClient()
    const startTime = Date.now()
    const BATCH_SIZE = 100
    
    try {
      // Get total count
      const countResult = await client.query('SELECT COUNT(*) FROM baanspending')
      const totalRecords = parseInt(countResult.rows[0].count)
      
      console.log(`Total records to process: ${totalRecords.toLocaleString()}\n`)
      
      let processedCount = 0
      let successCount = 0
      let failureCount = 0
      
      // Process in batches
      for (let offset = 0; offset < totalRecords; offset += BATCH_SIZE) {
        const batchResult = await client.query(`
          SELECT id, supplier, commodity, description
          FROM baanspending
          ORDER BY id
          LIMIT $1 OFFSET $2
        `, [BATCH_SIZE, offset])
        
        for (const row of batchResult.rows) {
          try {
            // Generate supplier embedding
            const supplierEmbedding = row.supplier 
              ? await this.embeddingService.generateEmbedding(row.supplier)
              : null
            
            // Generate commodity embedding
            const commodityEmbedding = row.commodity 
              ? await this.embeddingService.generateEmbedding(row.commodity)
              : null
            
            // Generate combined embedding
            const combinedText = [row.supplier, row.commodity, row.description]
              .filter(Boolean)
              .join(' | ')
            const combinedEmbedding = combinedText 
              ? await this.embeddingService.generateEmbedding(combinedText)
              : null
            
            // Update the record
            await client.query(`
              UPDATE baanspending SET
                supplier_embedding = $1,
                commodity_embedding = $2,
                combined_text_embedding = $3
              WHERE id = $4
            `, [
              supplierEmbedding ? `[${supplierEmbedding.join(',')}]` : null,
              commodityEmbedding ? `[${commodityEmbedding.join(',')}]` : null,
              combinedEmbedding ? `[${combinedEmbedding.join(',')}]` : null,
              row.id
            ])
            
            successCount++
          } catch (error) {
            failureCount++
            console.error(`\n  ❌ Failed to process baanspending record ${row.id}:`, error)
          }
          
          processedCount++
          if (processedCount % 50 === 0) {
            this.printProgress(processedCount, totalRecords, 'baanspending')
          }
        }
        
        // Rate limiting
        await this.delay(100)
      }
      
      const endTime = Date.now()
      const duration = ((endTime - startTime) / 1000).toFixed(2)
      
      this.stats.push({
        tableName: 'baanspending',
        totalRecords: totalRecords,
        processedRecords: processedCount,
        successCount: successCount,
        failureCount: failureCount,
        startTime: startTime,
        endTime: endTime
      })
      
      console.log(`\n✅ Baanspending embeddings complete: ${successCount.toLocaleString()}/${totalRecords.toLocaleString()} records (${duration}s)\n`)
      
    } finally {
      client.release()
    }
  }
  
  /**
   * Step 4: Regenerate coupaspending embeddings
   */
  private async regenerateCoupaspendingEmbeddings(): Promise<void> {
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
    console.log('💰 STEP 4: Regenerating Coupaspending Embeddings')
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n')
    
    const client = await Database.getClient()
    const startTime = Date.now()
    const BATCH_SIZE = 100
    
    try {
      // Get total count
      const countResult = await client.query('SELECT COUNT(*) FROM coupaspending')
      const totalRecords = parseInt(countResult.rows[0].count)
      
      console.log(`Total records to process: ${totalRecords.toLocaleString()}\n`)
      
      let processedCount = 0
      let successCount = 0
      let failureCount = 0
      
      // Process in batches
      for (let offset = 0; offset < totalRecords; offset += BATCH_SIZE) {
        const batchResult = await client.query(`
          SELECT id, account, cost_center, hfm_entity, hfm_cost_group, fim_account
          FROM coupaspending
          ORDER BY id
          LIMIT $1 OFFSET $2
        `, [BATCH_SIZE, offset])
        
        for (const row of batchResult.rows) {
          try {
            // Generate account embedding
            const accountEmbedding = row.account 
              ? await this.embeddingService.generateEmbedding(row.account)
              : null
            
            // Generate cost_center embedding
            const costCenterEmbedding = row.cost_center 
              ? await this.embeddingService.generateEmbedding(row.cost_center)
              : null
            
            // Generate combined embedding
            const combinedText = [
              row.hfm_entity, 
              row.hfm_cost_group, 
              row.fim_account,
              row.account, 
              row.cost_center
            ].filter(Boolean).join(' | ')
            
            const combinedEmbedding = combinedText 
              ? await this.embeddingService.generateEmbedding(combinedText)
              : null
            
            // Update the record
            await client.query(`
              UPDATE coupaspending SET
                account_embedding_768 = $1,
                cost_center_embedding_768 = $2,
                combined_text_embedding_768 = $3
              WHERE id = $4
            `, [
              accountEmbedding ? `[${accountEmbedding.join(',')}]` : null,
              costCenterEmbedding ? `[${costCenterEmbedding.join(',')}]` : null,
              combinedEmbedding ? `[${combinedEmbedding.join(',')}]` : null,
              row.id
            ])
            
            successCount++
          } catch (error) {
            failureCount++
            console.error(`\n  ❌ Failed to process coupaspending record ${row.id}:`, error)
          }
          
          processedCount++
          if (processedCount % 50 === 0) {
            this.printProgress(processedCount, totalRecords, 'coupaspending')
          }
        }
        
        // Rate limiting
        await this.delay(100)
      }
      
      const endTime = Date.now()
      const duration = ((endTime - startTime) / 1000).toFixed(2)
      
      this.stats.push({
        tableName: 'coupaspending',
        totalRecords: totalRecords,
        processedRecords: processedCount,
        successCount: successCount,
        failureCount: failureCount,
        startTime: startTime,
        endTime: endTime
      })
      
      console.log(`\n✅ Coupaspending embeddings complete: ${successCount.toLocaleString()}/${totalRecords.toLocaleString()} records (${duration}s)\n`)
      
    } finally {
      client.release()
    }
  }
  
  /**
   * Step 5: Regenerate semantic_ontology embeddings
   */
  private async regenerateSemanticOntologyEmbeddings(): Promise<void> {
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
    console.log('📚 STEP 5: Regenerating Semantic Ontology Embeddings')
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n')
    
    const client = await Database.getClient()
    const startTime = Date.now()
    
    try {
      const result = await client.query(`
        SELECT id, term, definition, synonyms
        FROM semantic_ontology
        ORDER BY id
      `)
      
      const totalRecords = result.rows.length
      console.log(`Total terms to process: ${totalRecords}\n`)
      
      let successCount = 0
      let failureCount = 0
      
      for (const row of result.rows) {
        try {
          const embeddingText = `${row.term}: ${row.definition}. Synonyms: ${(row.synonyms || []).join(', ')}`
          const embedding = await this.embeddingService.generateEmbedding(embeddingText)
          
          await client.query(`
            UPDATE semantic_ontology 
            SET embedding = $1
            WHERE id = $2
          `, [`[${embedding.join(',')}]`, row.id])
          
          successCount++
          this.printProgress(successCount, totalRecords, row.term)
        } catch (error) {
          failureCount++
          console.error(`\n  ❌ Failed to process term "${row.term}":`, error)
        }
      }
      
      const endTime = Date.now()
      const duration = ((endTime - startTime) / 1000).toFixed(2)
      
      this.stats.push({
        tableName: 'semantic_ontology',
        totalRecords: totalRecords,
        processedRecords: totalRecords,
        successCount: successCount,
        failureCount: failureCount,
        startTime: startTime,
        endTime: endTime
      })
      
      console.log(`\n✅ Semantic ontology embeddings complete: ${successCount}/${totalRecords} terms (${duration}s)\n`)
      
    } finally {
      client.release()
    }
  }
  
  /**
   * Step 6: Regenerate hierarchy_paths embeddings
   */
  private async regenerateHierarchyPathsEmbeddings(): Promise<void> {
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
    console.log('🌳 STEP 6: Regenerating Hierarchy Paths Embeddings')
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n')
    
    const client = await Database.getClient()
    const startTime = Date.now()
    const BATCH_SIZE = 100
    
    try {
      const countResult = await client.query('SELECT COUNT(*) FROM hierarchy_paths')
      const totalRecords = parseInt(countResult.rows[0].count)
      
      console.log(`Total paths to process: ${totalRecords.toLocaleString()}\n`)
      
      let processedCount = 0
      let successCount = 0
      let failureCount = 0
      
      for (let offset = 0; offset < totalRecords; offset += BATCH_SIZE) {
        const batchResult = await client.query(`
          SELECT id, path_type, full_path
          FROM hierarchy_paths
          ORDER BY id
          LIMIT $1 OFFSET $2
        `, [BATCH_SIZE, offset])
        
        for (const row of batchResult.rows) {
          try {
            const embedding = await this.embeddingService.generateEmbedding(row.full_path)
            
            await client.query(`
              UPDATE hierarchy_paths 
              SET path_embedding = $1
              WHERE id = $2
            `, [`[${embedding.join(',')}]`, row.id])
            
            successCount++
          } catch (error) {
            failureCount++
            console.error(`\n  ❌ Failed to process path ${row.id}:`, error)
          }
          
          processedCount++
          if (processedCount % 50 === 0) {
            this.printProgress(processedCount, totalRecords, 'hierarchy_paths')
          }
        }
        
        await this.delay(100)
      }
      
      const endTime = Date.now()
      const duration = ((endTime - startTime) / 1000).toFixed(2)
      
      this.stats.push({
        tableName: 'hierarchy_paths',
        totalRecords: totalRecords,
        processedRecords: processedCount,
        successCount: successCount,
        failureCount: failureCount,
        startTime: startTime,
        endTime: endTime
      })
      
      console.log(`\n✅ Hierarchy paths embeddings complete: ${successCount.toLocaleString()}/${totalRecords.toLocaleString()} paths (${duration}s)\n`)
      
    } finally {
      client.release()
    }
  }
  
  /**
   * Step 7: Regenerate entity_relationships embeddings
   */
  private async regenerateEntityRelationshipsEmbeddings(): Promise<void> {
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
    console.log('🔗 STEP 7: Regenerating Entity Relationships Embeddings')
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n')
    
    const client = await Database.getClient()
    const startTime = Date.now()
    const BATCH_SIZE = 100
    
    try {
      const countResult = await client.query('SELECT COUNT(*) FROM entity_relationships')
      const totalRecords = parseInt(countResult.rows[0].count)
      
      console.log(`Total relationships to process: ${totalRecords.toLocaleString()}\n`)
      
      let processedCount = 0
      let successCount = 0
      let failureCount = 0
      
      for (let offset = 0; offset < totalRecords; offset += BATCH_SIZE) {
        const batchResult = await client.query(`
          SELECT id, relationship_type, entity_from_name, entity_to_name, dataset
          FROM entity_relationships
          ORDER BY id
          LIMIT $1 OFFSET $2
        `, [BATCH_SIZE, offset])
        
        for (const row of batchResult.rows) {
          try {
            const relationshipText = this.formatRelationshipForEmbedding(
              row.relationship_type,
              row.entity_from_name,
              row.entity_to_name,
              row.dataset
            )
            
            const embedding = await this.embeddingService.generateEmbedding(relationshipText)
            
            await client.query(`
              UPDATE entity_relationships 
              SET embedding = $1
              WHERE id = $2
            `, [`[${embedding.join(',')}]`, row.id])
            
            successCount++
          } catch (error) {
            failureCount++
            console.error(`\n  ❌ Failed to process relationship ${row.id}:`, error)
          }
          
          processedCount++
          if (processedCount % 50 === 0) {
            this.printProgress(processedCount, totalRecords, 'entity_relationships')
          }
        }
        
        await this.delay(100)
      }
      
      const endTime = Date.now()
      const duration = ((endTime - startTime) / 1000).toFixed(2)
      
      this.stats.push({
        tableName: 'entity_relationships',
        totalRecords: totalRecords,
        processedRecords: processedCount,
        successCount: successCount,
        failureCount: failureCount,
        startTime: startTime,
        endTime: endTime
      })
      
      console.log(`\n✅ Entity relationships embeddings complete: ${successCount.toLocaleString()}/${totalRecords.toLocaleString()} relationships (${duration}s)\n`)
      
    } finally {
      client.release()
    }
  }
  
  /**
   * Print progress indicator
   */
  private printProgress(current: number, total: number, label: string): void {
    const percentage = ((current / total) * 100).toFixed(1)
    const barLength = 40
    const filledLength = Math.floor((current / total) * barLength)
    const bar = '█'.repeat(filledLength) + '░'.repeat(barLength - filledLength)
    
    process.stdout.write(`\r  [${bar}] ${percentage}% (${current.toLocaleString()}/${total.toLocaleString()}) - ${label}`)
  }
  
  /**
   * Format relationship for embedding
   */
  private formatRelationshipForEmbedding(
    relationshipType: string,
    fromName: string,
    toName: string,
    dataset: string
  ): string {
    if (relationshipType === 'supplier_commodity') {
      return `Supplier "${fromName}" provides commodity "${toName}" in ${dataset} procurement data`
    } else if (relationshipType === 'account_costcenter') {
      return `Account "${fromName}" is used by cost center "${toName}" in ${dataset} financial data`
    }
    return `${fromName} relates to ${toName} via ${relationshipType}`
  }
  
  /**
   * Print final summary report
   */
  private printFinalReport(): void {
    console.log('\n\n╔════════════════════════════════════════════════════════════╗')
    console.log('║                  FINAL COMPLETION REPORT                   ║')
    console.log('╚════════════════════════════════════════════════════════════╝\n')
    
    let totalProcessed = 0
    let totalSuccess = 0
    let totalFailures = 0
    let totalDuration = 0
    
    console.log('Table Summary:')
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n')
    
    for (const stat of this.stats) {
      const duration = stat.endTime ? ((stat.endTime - stat.startTime) / 1000).toFixed(2) : '0'
      const successRate = ((stat.successCount / stat.totalRecords) * 100).toFixed(1)
      
      console.log(`📊 ${stat.tableName}`)
      console.log(`   Total Records: ${stat.totalRecords.toLocaleString()}`)
      console.log(`   Processed: ${stat.processedRecords.toLocaleString()}`)
      console.log(`   Success: ${stat.successCount.toLocaleString()} (${successRate}%)`)
      console.log(`   Failures: ${stat.failureCount}`)
      console.log(`   Duration: ${duration}s`)
      console.log('')
      
      totalProcessed += stat.processedRecords
      totalSuccess += stat.successCount
      totalFailures += stat.failureCount
      totalDuration += parseFloat(duration)
    }
    
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
    console.log(`\n🎯 TOTALS:`)
    console.log(`   Total Records Processed: ${totalProcessed.toLocaleString()}`)
    console.log(`   Total Successful: ${totalSuccess.toLocaleString()}`)
    console.log(`   Total Failures: ${totalFailures}`)
    console.log(`   Total Duration: ${totalDuration.toFixed(2)}s`)
    console.log(`   Success Rate: ${((totalSuccess / totalProcessed) * 100).toFixed(2)}%`)
    console.log('\n✅ Embedding regeneration complete!\n')
  }
  
  /**
   * Delay helper
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms))
  }
}

/**
 * Main execution
 */
async function main() {
  const regenerator = new EmbeddingRegenerator()
  
  try {
    await regenerator.regenerateAllEmbeddings()
    process.exit(0)
  } catch (error) {
    console.error('Fatal error:', error)
    process.exit(1)
  }
}

if (require.main === module) {
  main()
}

export default main
