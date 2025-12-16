import { Database } from '../database'
import { EmbeddingService } from '../embedding-service'

/**
 * Phase 2.3: Fuzzy Match Pattern Seeding
 * 
 * Seeds fuzzy match patterns for PN5 Reference to BAAN Invoice matching
 */

interface FuzzyPattern {
  pattern_name: string
  source_table: string
  source_field: string
  target_table: string
  target_field: string
  extraction_regex: string
  match_confidence_threshold: number
  examples: any
}

const FUZZY_MATCH_PATTERNS: FuzzyPattern[] = [
  {
    pattern_name: 'PN5_Reference_InvoiceNumber_Extraction',
    source_table: 'coupaspending',
    source_field: 'reference',
    target_table: 'baanspending',
    target_field: 'invoice_number',
    extraction_regex: '_([0-9\\-]+)_',
    match_confidence_threshold: 0.90,
    examples: {
      description: 'Extract invoice number from middle segment of PN5 Reference field',
      sample_references: [
        '82451769_0193-1098633_C_499575',
        '82451770_INV-28823_VENDOR_500123'
      ],
      extracted_values: [
        '0193-1098633',
        'INV-28823'
      ]
    }
  },
  {
    pattern_name: 'PN5_Reference_VendorCode_Extraction',
    source_table: 'coupaspending',
    source_field: 'reference',
    target_table: 'baanspending',
    target_field: 'supplier',
    extraction_regex: '_([A-Z]{3,})_',
    match_confidence_threshold: 0.85,
    examples: {
      description: 'Extract vendor code from PN5 Reference to match BAAN supplier patterns',
      sample_references: [
        '82451769_0193-1098633_AIR_499575',
        '82451770_INV-28823_WESCO_500123'
      ],
      extracted_codes: [
        'AIR',
        'WESCO'
      ],
      matching_suppliers: [
        'AIRGAS USA LLC_US_69316438',
        'WESCO DISTRIBUTION INC_US_70054036'
      ]
    }
  },
  {
    pattern_name: 'Date_Range_Fuzzy_Match',
    source_table: 'coupaspending',
    source_field: 'finalization_date',
    target_table: 'baanspending',
    target_field: 'invoice_date',
    extraction_regex: '',
    match_confidence_threshold: 0.80,
    examples: {
      description: 'Match PN5 Finalization Date to BAAN Invoice Date within ±3 day window',
      matching_logic: 'ABS(finalization_date - invoice_date) <= 3 days',
      sample_matches: [
        { pn5_date: '2024-01-15', baan_date: '2024-01-14', confidence: 0.95 },
        { pn5_date: '2024-01-15', baan_date: '2024-01-17', confidence: 0.85 }
      ]
    }
  },
  {
    pattern_name: 'Amount_Fuzzy_Match',
    source_table: 'coupaspending',
    source_field: 'amount',
    target_table: 'baanspending',
    target_field: 'reporting_total',
    extraction_regex: '',
    match_confidence_threshold: 0.75,
    examples: {
      description: 'Match transaction amounts with ±2% tolerance for rounding differences',
      matching_logic: 'ABS(pn5_amount - baan_amount) / baan_amount <= 0.02',
      sample_matches: [
        { pn5_amount: 1000.00, baan_amount: 1000.00, confidence: 1.00 },
        { pn5_amount: 1015.00, baan_amount: 1000.00, confidence: 0.85 }
      ]
    }
  },
  {
    pattern_name: 'Composite_High_Confidence_Match',
    source_table: 'coupaspending',
    source_field: 'reference',
    target_table: 'baanspending',
    target_field: 'invoice_number',
    extraction_regex: '',
    match_confidence_threshold: 0.95,
    examples: {
      description: 'High-confidence match using invoice number + vendor code + date + amount',
      matching_logic: 'Invoice number match AND vendor code match AND date within ±3 days AND amount within ±2%',
      confidence_scoring: {
        invoice_match: 0.40,
        vendor_match: 0.25,
        date_match: 0.20,
        amount_match: 0.15
      }
    }
  },
  {
    pattern_name: 'Semantic_Description_Match',
    source_table: 'baanspending',
    source_field: 'description',
    target_table: 'coupaspending',
    target_field: 'account',
    extraction_regex: '',
    match_confidence_threshold: 0.70,
    examples: {
      description: 'Semantic similarity match between BAAN description and PN5 account using embeddings',
      matching_logic: 'Cosine similarity of description embeddings >= 0.70',
      sample_matches: [
        { 
          baan_description: 'Maintenance supplies for factory equipment',
          pn5_account: 'MaintenanceAndRepair',
          similarity: 0.82
        },
        { 
          baan_description: 'IT consulting services',
          pn5_account: 'OtherProfessionalFees',
          similarity: 0.75
        }
      ]
    }
  }
]

export class FuzzyPatternSeeder {
  
  static async seedPatterns(): Promise<void> {
    console.log('🔍 Phase 2.3: Seeding Fuzzy Match Patterns...')
    const client = await Database.getClient()
    const embeddingService = new EmbeddingService({ provider: 'google' })
    
    try {
      let insertedCount = 0
      let skippedCount = 0
      
      for (const pattern of FUZZY_MATCH_PATTERNS) {
        // Check if pattern already exists
        const existing = await client.query(
          'SELECT id FROM fuzzy_match_patterns WHERE pattern_name = $1',
          [pattern.pattern_name]
        )
        
        if (existing.rows.length > 0) {
          console.log(`  ⊘ Skipped: ${pattern.pattern_name} (already exists)`)
          skippedCount++
          continue
        }
        
        // Generate embedding for the pattern
        const embeddingText = this.formatPatternForEmbedding(pattern)
        const embedding = await embeddingService.generateEmbedding(embeddingText)
        
        // Insert into database
        await client.query(`
          INSERT INTO fuzzy_match_patterns (
            pattern_name, source_table, source_field, 
            target_table, target_field, extraction_regex,
            match_confidence_threshold, examples, pattern_embedding
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::vector)
        `, [
          pattern.pattern_name,
          pattern.source_table,
          pattern.source_field,
          pattern.target_table,
          pattern.target_field,
          pattern.extraction_regex,
          pattern.match_confidence_threshold,
          JSON.stringify(pattern.examples),
          `[${embedding.join(',')}]`
        ])
        
        console.log(`  ✓ Added: ${pattern.pattern_name} (threshold: ${pattern.match_confidence_threshold})`)
        insertedCount++
      }
      
      console.log(`\n✅ Fuzzy Pattern Seeding Complete:`)
      console.log(`  - Inserted: ${insertedCount} patterns`)
      console.log(`  - Skipped: ${skippedCount} existing patterns`)
      console.log(`  - Total: ${FUZZY_MATCH_PATTERNS.length} patterns\n`)
      
    } catch (error) {
      console.error('❌ Fuzzy Pattern Seeding Failed:', error)
      throw error
    } finally {
      client.release()
    }
  }
  
  private static formatPatternForEmbedding(pattern: FuzzyPattern): string {
    const exampleStr = JSON.stringify(pattern.examples).substring(0, 200)
    return `Pattern: ${pattern.pattern_name}. Matches ${pattern.source_table}.${pattern.source_field} to ${pattern.target_table}.${pattern.target_field}. Regex: ${pattern.extraction_regex || 'N/A'}. Confidence threshold: ${pattern.match_confidence_threshold}. Examples: ${exampleStr}`
  }
}
