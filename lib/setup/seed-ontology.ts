import { Database } from '../database'
import { EmbeddingService } from '../embedding-service'

/**
 * Phase 2: Ontology and Hierarchy Embeddings
 * 
 * Seeds the semantic ontology with PN5/BAAN terms and generates embeddings
 */

interface OntologyTerm {
  term: string
  definition: string
  maps_to_fields: Record<string, string[]>
  synonyms: string[]
  hierarchy_level: string
  parent_term?: string
}

const PN5_ONTOLOGY: OntologyTerm[] = [
  // Core Financial Terms
  {
    term: 'expense',
    definition: 'Financial transaction representing cost or spending in manufacturing overhead operations',
    maps_to_fields: {
      coupaspending: ['amount'],
      baanspending: ['reporting_total']
    },
    synonyms: ['spend', 'cost', 'outlay', 'overhead', 'expenditure'],
    hierarchy_level: 'root',
  },
  {
    term: 'invoice',
    definition: 'Billing document for goods or services provided by suppliers',
    maps_to_fields: {
      baanspending: ['invoice_number', 'invoice_date', 'invoice_created_date'],
      coupaspending: ['reference']
    },
    synonyms: ['bill', 'receipt', 'transaction_ref', 'billing_document'],
    hierarchy_level: 'root',
  },
  
  // Entity Hierarchy
  {
    term: 'entity',
    definition: 'Legal business unit or location in HFM (Hyperion Financial Management) structure',
    maps_to_fields: {
      coupaspending: ['hfm_entity'],
      baanspending: ['po_ship_to_city']
    },
    synonyms: ['business_unit', 'legal_entity', 'location', 'facility'],
    hierarchy_level: 'level_1',
  },
  {
    term: 'cost_category',
    definition: 'Classification of expenses by type in corporate accounting structure',
    maps_to_fields: {
      coupaspending: ['hfm_cost_group', 'fim_account'],
      baanspending: ['commodity']
    },
    synonyms: ['expense_type', 'overhead_category', 'gl_group', 'spend_category'],
    hierarchy_level: 'level_2',
    parent_term: 'entity'
  },
  {
    term: 'account',
    definition: 'Detailed financial account or GL code for expense tracking',
    maps_to_fields: {
      coupaspending: ['account', 'account_code'],
    },
    synonyms: ['ledger_account', 'gl_code', 'sub_account', 'chart_of_accounts'],
    hierarchy_level: 'level_3',
    parent_term: 'cost_category'
  },
  {
    term: 'cost_center',
    definition: 'Department or organizational unit responsible for incurring costs',
    maps_to_fields: {
      coupaspending: ['cost_center', 'cost_center_code'],
    },
    synonyms: ['department', 'division', 'allocation_unit', 'organizational_unit'],
    hierarchy_level: 'level_4',
    parent_term: 'account'
  },
  
  // Procurement Terms
  {
    term: 'supplier',
    definition: 'Vendor or provider of goods and services',
    maps_to_fields: {
      baanspending: ['supplier'],
    },
    synonyms: ['vendor', 'provider', 'contractor', 'service_provider'],
    hierarchy_level: 'root',
  },
  {
    term: 'commodity',
    definition: 'High-level category of goods or services procured',
    maps_to_fields: {
      baanspending: ['commodity'],
    },
    synonyms: ['category', 'service_type', 'procurement_category', 'spend_type'],
    hierarchy_level: 'level_1',
    parent_term: 'supplier'
  },
  {
    term: 'description',
    definition: 'Detailed specification of procured items or services',
    maps_to_fields: {
      baanspending: ['description'],
      coupaspending: ['account']
    },
    synonyms: ['item_detail', 'expense_desc', 'line_item', 'specification'],
    hierarchy_level: 'level_2',
    parent_term: 'commodity'
  },
  
  // Temporal Terms
  {
    term: 'fiscal_period',
    definition: 'Time period for financial reporting (year, quarter, month, week, day)',
    maps_to_fields: {
      coupaspending: ['fiscal_year_number', 'fiscal_quarter_number', 'fiscal_year_month', 'fiscal_year_week', 'fiscal_day'],
      baanspending: ['year', 'quarter', 'quarter_year', 'month', 'invoice_date']
    },
    synonyms: ['time_period', 'reporting_period', 'accounting_period', 'date_range'],
    hierarchy_level: 'root',
  },
  {
    term: 'finalization_date',
    definition: 'Date when financial transaction was recorded or finalized in the system',
    maps_to_fields: {
      coupaspending: ['finalization_date'],
      baanspending: ['invoice_created_date']
    },
    synonyms: ['posting_date', 'recording_date', 'transaction_date', 'processing_date'],
    hierarchy_level: 'level_1',
    parent_term: 'fiscal_period'
  },
  
  // PN5 Specific Terms
  {
    term: 'hfm_entity',
    definition: 'Hyperion Financial Management legal entity identifier (LEAshevilleOther=Factory, LEAshevilleSvc=Service)',
    maps_to_fields: {
      coupaspending: ['hfm_entity'],
    },
    synonyms: ['legal_entity', 'business_unit', 'facility_code', 'entity_code'],
    hierarchy_level: 'root',
  },
  {
    term: 'hfm_cost_group',
    definition: 'Corporate accounting expense category (Manufacturing Overhead, Service Overhead, Marketing, R&D, G&A)',
    maps_to_fields: {
      coupaspending: ['hfm_cost_group'],
    },
    synonyms: ['cost_group', 'overhead_type', 'expense_category', 'corporate_category'],
    hierarchy_level: 'level_1',
    parent_term: 'hfm_entity'
  },
  {
    term: 'fim_account',
    definition: 'Financial account sub-level under HFM Cost Group (ExpensedSupplies, MaintenanceAndRepair, OtherProfessionalFees)',
    maps_to_fields: {
      coupaspending: ['fim_account'],
    },
    synonyms: ['financial_account', 'sub_account', 'detailed_account', 'fim_code'],
    hierarchy_level: 'level_2',
    parent_term: 'hfm_cost_group'
  },
  {
    term: 'reference',
    definition: 'Unique PN5 transaction reference containing invoice, vendor, and PO identifiers',
    maps_to_fields: {
      coupaspending: ['reference'],
    },
    synonyms: ['transaction_ref', 'reference_number', 'transaction_id', 'po_ref'],
    hierarchy_level: 'root',
  },
  
  // Specialized Terms
  {
    term: 'overhead_transaction',
    definition: 'Indirect expense transaction not directly tied to production (utilities, maintenance, admin costs)',
    maps_to_fields: {
      coupaspending: ['amount', 'hfm_cost_group', 'fim_account'],
      baanspending: ['reporting_total', 'commodity']
    },
    synonyms: ['indirect_expense', 'admin_cost', 'support_cost', 'non_production_expense'],
    hierarchy_level: 'root',
  },
  {
    term: 'manufacturing_overhead',
    definition: 'Indirect manufacturing costs including utilities, maintenance, supplies, and factory support',
    maps_to_fields: {
      coupaspending: ['hfm_cost_group'],
    },
    synonyms: ['factory_overhead', 'indirect_manufacturing', 'production_overhead', 'factory_burden'],
    hierarchy_level: 'level_1',
    parent_term: 'overhead_transaction'
  },
]

export class OntologySeeder {
  
  static async seedOntology(): Promise<void> {
    console.log('📚 Phase 2.1: Seeding Semantic Ontology...')
    const client = await Database.getClient()
    const embeddingService = new EmbeddingService({ provider: 'google' })
    
    try {
      let insertedCount = 0
      let skippedCount = 0
      
      for (const term of PN5_ONTOLOGY) {
        // Check if term already exists
        const existing = await client.query(
          'SELECT id FROM semantic_ontology WHERE term = $1',
          [term.term]
        )
        
        if (existing.rows.length > 0) {
          console.log(`  ⊘ Skipped: ${term.term} (already exists)`)
          skippedCount++
          continue
        }
        
        // Generate embedding for the term
        const embeddingText = this.formatTermForEmbedding(term)
        const embedding = await embeddingService.generateEmbedding(embeddingText)
        
        // Insert into database
        await client.query(`
          INSERT INTO semantic_ontology (
            term, definition, maps_to_fields, synonyms, 
            hierarchy_level, parent_term, embedding
          ) VALUES ($1, $2, $3, $4, $5, $6, $7::vector)
        `, [
          term.term,
          term.definition,
          JSON.stringify(term.maps_to_fields),
          term.synonyms,
          term.hierarchy_level,
          term.parent_term || null,
          `[${embedding.join(',')}]`
        ])
        
        console.log(`  ✓ Added: ${term.term} (${term.synonyms.length} synonyms)`)
        insertedCount++
      }
      
      console.log(`\n✅ Ontology Seeding Complete:`)
      console.log(`  - Inserted: ${insertedCount} terms`)
      console.log(`  - Skipped: ${skippedCount} existing terms`)
      console.log(`  - Total: ${PN5_ONTOLOGY.length} terms\n`)
      
    } catch (error) {
      console.error('❌ Ontology Seeding Failed:', error)
      throw error
    } finally {
      client.release()
    }
  }
  
  private static formatTermForEmbedding(term: OntologyTerm): string {
    const fieldMappings = Object.entries(term.maps_to_fields)
      .map(([table, fields]) => `${table}: ${fields.join(', ')}`)
      .join(' | ')
    
    return `Term: ${term.term}. Definition: ${term.definition}. Maps to fields: ${fieldMappings}. Synonyms: ${term.synonyms.join(', ')}. Hierarchy: ${term.hierarchy_level}`
  }
}
