import { Database } from '../database'

/**
 * Phase 1: Database Schema Enhancement for PN5 Hierarchies
 * 
 * This script enhances the existing database schema with:
 * 1. Missing PN5 hierarchical fields
 * 2. Semantic ontology tables
 * 3. Hierarchy paths tables
 * 4. Fuzzy match patterns tables
 */

export class SchemaEnhancer {
  
  /**
   * Phase 1.1: Add missing PN5 fields to existing tables
   */
  static async enhanceExistingTables(): Promise<void> {
    console.log('📊 Phase 1.1: Enhancing existing tables with PN5 fields...')
    const client = await Database.getClient()
    
    try {
      // Add missing fields to coupaspending (PN5 table)
      console.log('  ➤ Enhancing coupaspending table...')
      
      await client.query(`
        ALTER TABLE coupaspending 
        ADD COLUMN IF NOT EXISTS fiscal_quarter_number FLOAT,
        ADD COLUMN IF NOT EXISTS transaction_type_code VARCHAR(50),
        ADD COLUMN IF NOT EXISTS reference VARCHAR(500)
      `)
      
      console.log('    ✓ Added fiscal_quarter_number, transaction_type_code, reference')
      
      // Add missing fields to baanspending (BAAN table)
      console.log('  ➤ Enhancing baanspending table...')
      
      await client.query(`
        ALTER TABLE baanspending 
        ADD COLUMN IF NOT EXISTS invoice_date DATE
      `)
      
      console.log('    ✓ Added invoice_date field')
      
      // Create indexes for new fields
      console.log('  ➤ Creating indexes for new fields...')
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_coupaspending_reference 
        ON coupaspending(reference)
      `)
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_coupaspending_transaction_type 
        ON coupaspending(transaction_type_code)
      `)
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_baanspending_invoice_date 
        ON baanspending(invoice_date)
      `)
      
      console.log('    ✓ Indexes created successfully')
      
    } finally {
      client.release()
    }
  }
  
  /**
   * Phase 1.2: Create semantic ontology mapping tables
   */
  static async createOntologyTables(): Promise<void> {
    console.log('📚 Phase 1.2: Creating semantic ontology tables...')
    const client = await Database.getClient()
    
    try {
      // Create semantic_ontology table
      console.log('  ➤ Creating semantic_ontology table...')
      
      await client.query(`
        CREATE TABLE IF NOT EXISTS semantic_ontology (
          id SERIAL PRIMARY KEY,
          term VARCHAR(100) UNIQUE NOT NULL,
          definition TEXT,
          maps_to_fields JSONB,
          synonyms TEXT[],
          hierarchy_level VARCHAR(50),
          parent_term VARCHAR(100),
          embedding vector(768),
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW()
        )
      `)
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_semantic_ontology_term 
        ON semantic_ontology(term)
      `)
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_semantic_ontology_embedding 
        ON semantic_ontology USING ivfflat (embedding vector_cosine_ops)
      `)
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_semantic_ontology_hierarchy 
        ON semantic_ontology(hierarchy_level)
      `)
      
      console.log('    ✓ semantic_ontology table created with indexes')
      
      // Create fuzzy_match_patterns table
      console.log('  ➤ Creating fuzzy_match_patterns table...')
      
      await client.query(`
        CREATE TABLE IF NOT EXISTS fuzzy_match_patterns (
          id SERIAL PRIMARY KEY,
          pattern_name VARCHAR(100) NOT NULL,
          source_table VARCHAR(50),
          source_field VARCHAR(100),
          target_table VARCHAR(50),
          target_field VARCHAR(100),
          extraction_regex VARCHAR(500),
          match_confidence_threshold DECIMAL(3,2) DEFAULT 0.75,
          examples JSONB,
          pattern_embedding vector(768),
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW()
        )
      `)
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fuzzy_match_patterns_name 
        ON fuzzy_match_patterns(pattern_name)
      `)
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fuzzy_match_patterns_embedding 
        ON fuzzy_match_patterns USING ivfflat (pattern_embedding vector_cosine_ops)
      `)
      
      console.log('    ✓ fuzzy_match_patterns table created with indexes')
      
    } finally {
      client.release()
    }
  }
  
  /**
   * Phase 1.3: Create hierarchy paths table
   */
  static async createHierarchyTables(): Promise<void> {
    console.log('🌳 Phase 1.3: Creating hierarchy paths tables...')
    const client = await Database.getClient()
    
    try {
      // Create hierarchy_paths table
      console.log('  ➤ Creating hierarchy_paths table...')
      
      await client.query(`
        CREATE TABLE IF NOT EXISTS hierarchy_paths (
          id SERIAL PRIMARY KEY,
          path_type VARCHAR(50) NOT NULL,
          full_path TEXT NOT NULL,
          path_level INTEGER,
          path_entities JSONB,
          hfm_entity VARCHAR(100),
          hfm_cost_group VARCHAR(100),
          fim_account VARCHAR(100),
          account_code VARCHAR(20),
          cost_center VARCHAR(200),
          commodity VARCHAR(200),
          supplier VARCHAR(300),
          path_embedding vector(768),
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW(),
          UNIQUE(path_type, full_path)
        )
      `)
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_hierarchy_paths_type 
        ON hierarchy_paths(path_type)
      `)
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_hierarchy_paths_level 
        ON hierarchy_paths(path_level)
      `)
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_hierarchy_paths_hfm_entity 
        ON hierarchy_paths(hfm_entity)
      `)
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_hierarchy_paths_embedding 
        ON hierarchy_paths USING ivfflat (path_embedding vector_cosine_ops)
      `)
      
      console.log('    ✓ hierarchy_paths table created with indexes')
      
      // Expand entity_relationships with PN5 hierarchies
      console.log('  ➤ Adding indexes to entity_relationships for hierarchy queries...')
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_entity_relationships_dataset 
        ON entity_relationships(dataset)
      `)
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_entity_relationships_amount 
        ON entity_relationships(total_amount DESC)
      `)
      
      console.log('    ✓ Additional indexes created on entity_relationships')
      
    } finally {
      client.release()
    }
  }
  
  /**
   * Run all schema enhancements
   */
  static async enhanceAll(): Promise<void> {
    console.log('\n🚀 Starting Database Schema Enhancement for PN5 Hierarchies\n')
    console.log('=' .repeat(70))
    
    try {
      await this.enhanceExistingTables()
      console.log('✅ Phase 1.1 Complete\n')
      
      await this.createOntologyTables()
      console.log('✅ Phase 1.2 Complete\n')
      
      await this.createHierarchyTables()
      console.log('✅ Phase 1.3 Complete\n')
      
      console.log('=' .repeat(70))
      console.log('🎉 Schema Enhancement Complete!\n')
      
      // Print summary
      const client = await Database.getClient()
      try {
        const ontologyCount = await client.query('SELECT COUNT(*) FROM semantic_ontology')
        const hierarchyCount = await client.query('SELECT COUNT(*) FROM hierarchy_paths')
        const patternsCount = await client.query('SELECT COUNT(*) FROM fuzzy_match_patterns')
        
        console.log('📊 Enhancement Summary:')
        console.log(`  - Enhanced tables: coupaspending, baanspending`)
        console.log(`  - New tables created: semantic_ontology, hierarchy_paths, fuzzy_match_patterns`)
        console.log(`  - Ontology terms: ${ontologyCount.rows[0].count}`)
        console.log(`  - Hierarchy paths: ${hierarchyCount.rows[0].count}`)
        console.log(`  - Fuzzy patterns: ${patternsCount.rows[0].count}`)
      } finally {
        client.release()
      }
      
    } catch (error) {
      console.error('❌ Schema Enhancement Failed:', error)
      throw error
    }
  }
}
