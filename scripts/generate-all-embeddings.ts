import { Database } from '../lib/database';
import { EmbeddingService } from '../lib/embedding-service';

const embeddingService = new EmbeddingService({
  provider: 'google',
  useLatestModel: true,
  enableCache: true
});

interface FactTableMetadata {
  name: string;
  description: string;
  naturalLanguageTerms: string[];
  embeddingType: string;
  characteristics: string[];
}

interface DimensionValue {
  type: string;
  value: string;
  context: string;
}

interface AccountingTerm {
  term: string;
  definition: string;
  category: string;
  synonyms: string[];
}

const factTableMetadata: FactTableMetadata[] = [
  {
    name: 'fact_full_hierarchy',
    description: 'Complete 8-level dimensional hierarchy combining Baan and Coupa data. Includes HFM entity, cost group, FIM account, cost center, account, commodity, and supplier dimensions. Used for comprehensive spend analysis with full organizational context.',
    naturalLanguageTerms: [
      'spend by entity',
      'dimensional hierarchy',
      'complete hierarchy',
      'full dimensional data',
      'entity spend analysis',
      'organizational hierarchy',
      'hierarchical spend',
      '8-level hierarchy',
      'complete dimensional analysis'
    ],
    embeddingType: 'fact_table_description',
    characteristics: [
      'Complete dimensional coverage',
      'P2P matched transactions',
      'Financial and operational data',
      'Full hierarchy levels',
      'Multi-source integration'
    ]
  },
  {
    name: 'fact_financial_only',
    description: 'Financial hierarchy data from Coupa system only. Contains HFM entity, cost group, FIM account, cost center, and account dimensions without commodity or supplier. Used for financial reporting and entity-level analysis.',
    naturalLanguageTerms: [
      'financial only',
      'financial hierarchy',
      'coupa financial data',
      'entity financial spend',
      'cost center analysis',
      'financial reporting',
      'GL account spend',
      'financial dimensions only'
    ],
    embeddingType: 'fact_table_description',
    characteristics: [
      'Coupa source only',
      'Financial dimensions',
      'No supplier data',
      'No commodity data',
      'Entity and account focus'
    ]
  },
  {
    name: 'fact_operational_only',
    description: 'Operational procurement data from Baan system only. Contains commodity, supplier, and basic entity information without detailed financial hierarchy. Used for supplier performance and commodity analysis.',
    naturalLanguageTerms: [
      'operational only',
      'operational spend',
      'baan operational data',
      'supplier spend',
      'commodity analysis',
      'procurement data',
      'operational procurement',
      'supplier performance',
      'commodity spend'
    ],
    embeddingType: 'fact_table_description',
    characteristics: [
      'Baan source only',
      'Operational dimensions',
      'Commodity focus',
      'Supplier focus',
      'Limited financial hierarchy'
    ]
  },
  {
    name: 'fact_orphan',
    description: 'Unmatched transactions from either Baan or Coupa that could not be reconciled. Contains partial dimensional data with varying completeness. Used for data quality analysis and reconciliation investigation.',
    naturalLanguageTerms: [
      'unmatched transactions',
      'orphan data',
      'reconciliation issues',
      'unreconciled spend',
      'data quality issues',
      'partial data',
      'unmatched spend',
      'reconciliation analysis'
    ],
    embeddingType: 'fact_table_description',
    characteristics: [
      'Unmatched transactions',
      'Partial dimensional data',
      'Data quality focus',
      'Reconciliation target',
      'Variable completeness'
    ]
  }
];

async function generateFactTableEmbeddings() {
  console.log('\n=== Generating Fact Table Embeddings ===\n');
  
  const client = await Database.getClient();
  
  try {
    let totalInserted = 0;
    
    for (const factTable of factTableMetadata) {
      console.log(`Processing fact table: ${factTable.name}...`);
      
      // Create comprehensive text for embedding
      const embeddingTexts = [
        // Main description embedding
        `${factTable.name}: ${factTable.description}`,
        
        // Natural language terms embedding
        `${factTable.name} natural language: ${factTable.naturalLanguageTerms.join(', ')}`,
        
        // Characteristics embedding
        `${factTable.name} characteristics: ${factTable.characteristics.join(', ')}`
      ];
      
      for (let i = 0; i < embeddingTexts.length; i++) {
        const text = embeddingTexts[i];
        const embeddingType = i === 0 ? 'description' : i === 1 ? 'natural_language' : 'characteristics';
        
        console.log(`  Generating ${embeddingType} embedding...`);
        const embedding = await embeddingService.generateEmbedding(text);
        
        // Insert into fact_table_embeddings
        await client.query(`
          INSERT INTO fact_table_embeddings (
            fact_table_name,
            embedding_type,
            embedding_text,
            embedding,
            created_at,
            updated_at
          ) VALUES ($1, $2, $3, $4, NOW(), NOW())
          ON CONFLICT DO NOTHING
        `, [
          factTable.name,
          embeddingType,
          text,
          JSON.stringify(embedding)
        ]);
        
        totalInserted++;
      }
      
      console.log(`  ✓ Created 3 embeddings for ${factTable.name}`);
    }
    
    console.log(`\n✓ Generated ${totalInserted} fact table embeddings`);
    
  } catch (error) {
    console.error('Error generating fact table embeddings:', error);
    throw error;
  } finally {
    client.release();
  }
}

async function extractAndGenerateDimensionEmbeddings() {
  console.log('\n=== Generating Dimension Embeddings ===\n');
  
  const client = await Database.getClient();
  
  try {
    // Extract unique HFM entities
    console.log('Extracting unique HFM entities...');
    const entitiesResult = await client.query(`
      SELECT DISTINCT hfm_entity
      FROM coupaspending
      WHERE hfm_entity IS NOT NULL AND hfm_entity != ''
      ORDER BY hfm_entity
    `);
    
    const entities = entitiesResult.rows.map(r => ({
      type: 'hfm_entity',
      value: r.hfm_entity,
      context: `HFM Entity: ${r.hfm_entity} - Organizational entity in the financial hierarchy`
    }));
    
    console.log(`  Found ${entities.length} unique HFM entities`);
    
    // Extract unique cost centers
    console.log('Extracting unique cost centers...');
    const costCentersResult = await client.query(`
      SELECT DISTINCT cost_center
      FROM coupaspending
      WHERE cost_center IS NOT NULL AND cost_center != ''
      ORDER BY cost_center
      LIMIT 500
    `);
    
    const costCenters = costCentersResult.rows.map(r => ({
      type: 'cost_center',
      value: r.cost_center,
      context: `Cost Center: ${r.cost_center} - Department or functional area for cost allocation`
    }));
    
    console.log(`  Found ${costCenters.length} unique cost centers`);
    
    // Extract unique commodities
    console.log('Extracting unique commodities...');
    const commoditiesResult = await client.query(`
      SELECT DISTINCT commodity
      FROM baanspending
      WHERE commodity IS NOT NULL AND commodity != ''
      ORDER BY commodity
      LIMIT 500
    `);
    
    const commodities = commoditiesResult.rows.map(r => ({
      type: 'commodity',
      value: r.commodity,
      context: `Commodity: ${r.commodity} - Product or service category for procurement spend`
    }));
    
    console.log(`  Found ${commodities.length} unique commodities`);
    
    // Extract unique suppliers
    console.log('Extracting unique suppliers...');
    const suppliersResult = await client.query(`
      SELECT DISTINCT supplier
      FROM baanspending
      WHERE supplier IS NOT NULL AND supplier != ''
      ORDER BY supplier
      LIMIT 500
    `);
    
    const suppliers = suppliersResult.rows.map(r => ({
      type: 'supplier',
      value: r.supplier,
      context: `Supplier: ${r.supplier} - Vendor providing goods or services`
    }));
    
    console.log(`  Found ${suppliers.length} unique suppliers`);
    
    // Combine all dimensions
    const allDimensions: DimensionValue[] = [
      ...entities,
      ...costCenters,
      ...commodities,
      ...suppliers
    ];
    
    console.log(`\nGenerating embeddings for ${allDimensions.length} dimension values...`);
    
    // Generate embeddings in batches
    const batchSize = 50;
    let totalInserted = 0;
    
    for (let i = 0; i < allDimensions.length; i += batchSize) {
      const batch = allDimensions.slice(i, i + batchSize);
      console.log(`Processing batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(allDimensions.length / batchSize)}...`);
      
      for (const dim of batch) {
        try {
          const embedding = await embeddingService.generateEmbedding(dim.context);
          
          await client.query(`
            INSERT INTO dimension_embeddings (
              dimension_type,
              dimension_value,
              dimension_context,
              embedding,
              metadata,
              created_at,
              updated_at
            ) VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
            ON CONFLICT (dimension_type, dimension_value) 
            DO UPDATE SET
              dimension_context = EXCLUDED.dimension_context,
              embedding = EXCLUDED.embedding,
              updated_at = NOW()
          `, [
            dim.type,
            dim.value,
            dim.context,
            JSON.stringify(embedding),
            JSON.stringify({ source: 'automated_generation' })
          ]);
          
          totalInserted++;
        } catch (error) {
          console.error(`  Error processing ${dim.type}: ${dim.value}:`, error);
        }
      }
    }
    
    console.log(`\n✓ Generated ${totalInserted} dimension embeddings`);
    
  } catch (error) {
    console.error('Error generating dimension embeddings:', error);
    throw error;
  } finally {
    client.release();
  }
}

async function buildAccountingTerminologyDictionary() {
  console.log('\n=== Building Accounting Terminology Dictionary ===\n');
  
  const client = await Database.getClient();
  
  try {
    // Extract unique GL accounts
    console.log('Extracting unique GL accounts...');
    const accountsResult = await client.query(`
      SELECT DISTINCT account, COUNT(*) as usage_count
      FROM coupaspending
      WHERE account IS NOT NULL AND account != ''
      GROUP BY account
      ORDER BY usage_count DESC
      LIMIT 300
    `);
    
    console.log(`  Found ${accountsResult.rows.length} unique GL accounts`);
    
    // Extract unique cost center names
    console.log('Extracting unique cost center names...');
    const costCenterNamesResult = await client.query(`
      SELECT DISTINCT cost_center, COUNT(*) as usage_count
      FROM coupaspending
      WHERE cost_center IS NOT NULL AND cost_center != ''
      GROUP BY cost_center
      ORDER BY usage_count DESC
      LIMIT 300
    `);
    
    console.log(`  Found ${costCenterNamesResult.rows.length} unique cost center names`);
    
    // Extract unique commodity categories
    console.log('Extracting unique commodity categories...');
    const commodityCategoriesResult = await client.query(`
      SELECT DISTINCT commodity, COUNT(*) as usage_count
      FROM baanspending
      WHERE commodity IS NOT NULL AND commodity != ''
      GROUP BY commodity
      ORDER BY usage_count DESC
      LIMIT 300
    `);
    
    console.log(`  Found ${commodityCategoriesResult.rows.length} unique commodity categories`);
    
    // Build accounting terms with fuzzy-match synonyms
    const accountingTerms: AccountingTerm[] = [];
    
    // Process GL accounts
    for (const row of accountsResult.rows) {
      const account = row.account;
      const synonyms = generateAccountSynonyms(account);
      
      accountingTerms.push({
        term: account,
        definition: `General Ledger Account: ${account}`,
        category: 'gl_account',
        synonyms
      });
    }
    
    // Process cost centers
    for (const row of costCenterNamesResult.rows) {
      const costCenter = row.cost_center;
      const synonyms = generateCostCenterSynonyms(costCenter);
      
      accountingTerms.push({
        term: costCenter,
        definition: `Cost Center: ${costCenter} - Organizational unit for expense tracking`,
        category: 'cost_center',
        synonyms
      });
    }
    
    // Process commodity categories
    for (const row of commodityCategoriesResult.rows) {
      const commodity = row.commodity;
      const synonyms = generateCommoditySynonyms(commodity);
      
      accountingTerms.push({
        term: commodity,
        definition: `Commodity Category: ${commodity} - Product or service classification`,
        category: 'commodity',
        synonyms
      });
    }
    
    console.log(`\nGenerating embeddings for ${accountingTerms.length} accounting terms...`);
    
    // Generate embeddings in batches
    const batchSize = 50;
    let totalInserted = 0;
    
    for (let i = 0; i < accountingTerms.length; i += batchSize) {
      const batch = accountingTerms.slice(i, i + batchSize);
      console.log(`Processing batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(accountingTerms.length / batchSize)}...`);
      
      for (const term of batch) {
        try {
          // Create comprehensive text for embedding including synonyms
          const embeddingText = `${term.definition}. Synonyms: ${term.synonyms.join(', ')}`;
          const embedding = await embeddingService.generateEmbedding(embeddingText);
          
          await client.query(`
            INSERT INTO accounting_terminology_embeddings (
              term,
              definition,
              category,
              synonyms,
              embedding,
              metadata,
              created_at,
              updated_at
            ) VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW())
            ON CONFLICT (term, category)
            DO UPDATE SET
              definition = EXCLUDED.definition,
              synonyms = EXCLUDED.synonyms,
              embedding = EXCLUDED.embedding,
              updated_at = NOW()
          `, [
            term.term,
            term.definition,
            term.category,
            term.synonyms,
            JSON.stringify(embedding),
            JSON.stringify({ source: 'automated_generation' })
          ]);
          
          totalInserted++;
        } catch (error) {
          console.error(`  Error processing term ${term.term}:`, error);
        }
      }
    }
    
    console.log(`\n✓ Generated ${totalInserted} accounting terminology embeddings`);
    
  } catch (error) {
    console.error('Error building accounting terminology dictionary:', error);
    throw error;
  } finally {
    client.release();
  }
}

function generateAccountSynonyms(account: string): string[] {
  const synonyms = [account];
  const lower = account.toLowerCase();
  
  // Add variations based on common patterns
  if (lower.includes('professional services')) {
    synonyms.push('professional services', 'consulting', 'advisory', 'professional fees');
  }
  if (lower.includes('software')) {
    synonyms.push('software', 'IT', 'technology', 'applications', 'licenses');
  }
  if (lower.includes('maintenance')) {
    synonyms.push('maintenance', 'repairs', 'upkeep', 'service', 'MRO');
  }
  if (lower.includes('equipment')) {
    synonyms.push('equipment', 'machinery', 'assets', 'tools');
  }
  if (lower.includes('travel')) {
    synonyms.push('travel', 'transportation', 'trips', 'airfare', 'lodging');
  }
  if (lower.includes('utilities')) {
    synonyms.push('utilities', 'energy', 'power', 'water', 'electricity', 'gas');
  }
  if (lower.includes('office')) {
    synonyms.push('office', 'supplies', 'administrative', 'workspace');
  }
  
  return [...new Set(synonyms)];
}

function generateCostCenterSynonyms(costCenter: string): string[] {
  const synonyms = [costCenter];
  const lower = costCenter.toLowerCase();
  
  // Add variations based on common patterns
  if (lower.includes('manufacturing')) {
    synonyms.push('manufacturing', 'production', 'factory', 'plant', 'assembly');
  }
  if (lower.includes('r&d') || lower.includes('research')) {
    synonyms.push('R&D', 'research', 'development', 'innovation', 'engineering');
  }
  if (lower.includes('sales')) {
    synonyms.push('sales', 'revenue', 'commercial', 'business development');
  }
  if (lower.includes('marketing')) {
    synonyms.push('marketing', 'advertising', 'promotion', 'branding');
  }
  if (lower.includes('hr') || lower.includes('human')) {
    synonyms.push('HR', 'human resources', 'personnel', 'people', 'talent');
  }
  if (lower.includes('finance')) {
    synonyms.push('finance', 'accounting', 'treasury', 'financial');
  }
  if (lower.includes('it') || lower.includes('technology')) {
    synonyms.push('IT', 'technology', 'information systems', 'digital');
  }
  
  return [...new Set(synonyms)];
}

function generateCommoditySynonyms(commodity: string): string[] {
  const synonyms = [commodity];
  const lower = commodity.toLowerCase();
  
  // Add variations based on common patterns
  if (lower.includes('waste') || lower.includes('recycling')) {
    synonyms.push('waste', 'recycling', 'disposal', 'janitorial', 'cleaning', 'sanitation');
  }
  if (lower.includes('gas') || lower.includes('industrial gas')) {
    synonyms.push('industrial gas', 'gas', 'oxygen', 'nitrogen', 'argon', 'welding');
  }
  if (lower.includes('mro') || lower.includes('maintenance')) {
    synonyms.push('MRO', 'maintenance', 'repair', 'operations', 'spare parts');
  }
  if (lower.includes('construction')) {
    synonyms.push('construction', 'building', 'renovation', 'infrastructure');
  }
  if (lower.includes('chemicals')) {
    synonyms.push('chemicals', 'materials', 'raw materials', 'compounds');
  }
  if (lower.includes('packaging')) {
    synonyms.push('packaging', 'containers', 'boxes', 'materials');
  }
  if (lower.includes('transportation')) {
    synonyms.push('transportation', 'logistics', 'shipping', 'freight', 'delivery');
  }
  
  return [...new Set(synonyms)];
}

async function populateSchemaEmbeddings() {
  console.log('\n=== Populating Schema Embeddings ===\n');
  
  const client = await Database.getClient();
  
  try {
    const schemaElements = [
      // Views
      {
        type: 'view',
        id: 'view_spend_by_hierarchy',
        name: 'view_spend_by_hierarchy',
        description: 'Unified view combining all 4 fact tables (full hierarchy, financial only, operational only, orphan) with data completeness scoring. Provides comprehensive spend analysis across all dimensional levels.',
        naturalLanguageTerms: ['spend by hierarchy', 'unified spend view', 'hierarchical spend', 'all fact tables', 'complete spend data', 'dimensional spend']
      },
      {
        type: 'view',
        id: 'view_monthly_rollup',
        name: 'view_monthly_rollup',
        description: 'Monthly aggregated spend data across all dimensions. Summarizes spend by month, entity, cost group, commodity, and supplier for trend analysis.',
        naturalLanguageTerms: ['monthly spend', 'monthly rollup', 'monthly aggregation', 'spend by month', 'monthly trends']
      },
      {
        type: 'view',
        id: 'view_quarterly_rollup',
        name: 'view_quarterly_rollup',
        description: 'Quarterly aggregated spend data across all dimensions. Provides quarterly summaries for executive reporting and variance analysis.',
        naturalLanguageTerms: ['quarterly spend', 'quarterly rollup', 'quarterly aggregation', 'spend by quarter', 'quarterly trends']
      },
      
      // Materialized Views
      {
        type: 'materialized_view',
        id: 'mv_entity_spend_summary',
        name: 'mv_entity_spend_summary',
        description: 'Pre-aggregated entity-level spend summary with YoY growth, transaction counts, and top suppliers. Optimized for entity performance dashboards.',
        naturalLanguageTerms: ['entity summary', 'entity spend', 'organizational spend', 'entity performance', 'entity metrics']
      },
      {
        type: 'materialized_view',
        id: 'mv_supplier_performance',
        name: 'mv_supplier_performance',
        description: 'Supplier performance metrics including total spend, transaction frequency, commodity diversity, and concentration analysis. Used for supplier relationship management.',
        naturalLanguageTerms: ['supplier performance', 'supplier metrics', 'vendor analysis', 'supplier spend', 'supplier concentration']
      },
      {
        type: 'materialized_view',
        id: 'mv_commodity_trends',
        name: 'mv_commodity_trends',
        description: 'Commodity spend trends with price variance, volume changes, and supplier diversity. Supports category management and sourcing strategy.',
        naturalLanguageTerms: ['commodity trends', 'category spend', 'commodity analysis', 'product category', 'spend category']
      },
      {
        type: 'materialized_view',
        id: 'mv_cost_center_efficiency',
        name: 'mv_cost_center_efficiency',
        description: 'Cost center efficiency metrics with budget variance, spend per transaction, and YoY comparisons. Enables departmental cost control analysis.',
        naturalLanguageTerms: ['cost center efficiency', 'department spend', 'cost center metrics', 'departmental analysis', 'budget variance']
      },
      
      // Fact Tables (additional schema metadata)
      {
        type: 'fact_table',
        id: 'fact_full_hierarchy',
        name: 'fact_full_hierarchy',
        description: 'Complete 8-level dimensional hierarchy with all spend dimensions populated. Primary table for comprehensive analytical queries requiring full context.',
        naturalLanguageTerms: ['full hierarchy', 'complete dimensions', '8-level hierarchy', 'all dimensions', 'comprehensive data']
      },
      {
        type: 'fact_table',
        id: 'fact_financial_only',
        name: 'fact_financial_only',
        description: 'Financial hierarchy dimensions (entity, cost group, account, cost center) without supplier or commodity data. Used for GL and financial reporting.',
        naturalLanguageTerms: ['financial data', 'GL data', 'accounting data', 'financial hierarchy', 'entity finances']
      },
      {
        type: 'fact_table',
        id: 'fact_operational_only',
        name: 'fact_operational_only',
        description: 'Operational dimensions (commodity, supplier) without complete financial hierarchy. Optimized for procurement and supplier analysis.',
        naturalLanguageTerms: ['operational data', 'procurement data', 'supplier data', 'commodity data', 'purchasing']
      },
      {
        type: 'fact_table',
        id: 'fact_orphan',
        name: 'fact_orphan',
        description: 'Unmatched transactions with partial dimensional data. Used for reconciliation and data quality investigation.',
        naturalLanguageTerms: ['orphan data', 'unmatched', 'reconciliation', 'data quality', 'unreconciled']
      }
    ];
    
    console.log(`Generating embeddings for ${schemaElements.length} schema elements...`);
    
    let totalInserted = 0;
    
    for (const element of schemaElements) {
      console.log(`Processing ${element.type}: ${element.name}...`);
      
      // Create comprehensive text for embedding
      const embeddingText = `${element.name}: ${element.description}. Common terms: ${element.naturalLanguageTerms.join(', ')}`;
      const embedding = await embeddingService.generateEmbedding(embeddingText);
      
      await client.query(`
        INSERT INTO schema_embeddings (
          element_type,
          element_id,
          element_name,
          description,
          natural_language_terms,
          embedding,
          metadata,
          created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
        ON CONFLICT (element_type, element_id)
        DO UPDATE SET
          element_name = EXCLUDED.element_name,
          description = EXCLUDED.description,
          natural_language_terms = EXCLUDED.natural_language_terms,
          embedding = EXCLUDED.embedding,
          metadata = EXCLUDED.metadata
      `, [
        element.type,
        element.id,
        element.name,
        element.description,
        element.naturalLanguageTerms,
        JSON.stringify(embedding),
        JSON.stringify({ source: 'automated_generation', updated_at: new Date().toISOString() })
      ]);
      
      totalInserted++;
    }
    
    console.log(`\n✓ Generated ${totalInserted} schema embeddings`);
    
  } catch (error) {
    console.error('Error populating schema embeddings:', error);
    throw error;
  } finally {
    client.release();
  }
}

async function verifyEmbeddings() {
  console.log('\n=== Verifying Embeddings ===\n');
  
  const client = await Database.getClient();
  
  try {
    // Check fact_table_embeddings
    const factTableCount = await client.query('SELECT COUNT(*) FROM fact_table_embeddings WHERE embedding IS NOT NULL');
    console.log(`✓ fact_table_embeddings: ${factTableCount.rows[0].count} embeddings`);
    
    // Check dimension_embeddings
    const dimensionCount = await client.query('SELECT COUNT(*) FROM dimension_embeddings WHERE embedding IS NOT NULL');
    console.log(`✓ dimension_embeddings: ${dimensionCount.rows[0].count} embeddings`);
    
    // Check accounting_terminology_embeddings
    const terminologyCount = await client.query('SELECT COUNT(*) FROM accounting_terminology_embeddings WHERE embedding IS NOT NULL');
    console.log(`✓ accounting_terminology_embeddings: ${terminologyCount.rows[0].count} embeddings`);
    
    // Check schema_embeddings
    const schemaCount = await client.query('SELECT COUNT(*) FROM schema_embeddings WHERE embedding IS NOT NULL');
    console.log(`✓ schema_embeddings: ${schemaCount.rows[0].count} embeddings`);
    
    // Show breakdown by type
    console.log('\nBreakdown by type:');
    
    const factTableTypes = await client.query('SELECT embedding_type, COUNT(*) FROM fact_table_embeddings GROUP BY embedding_type ORDER BY embedding_type');
    console.log('\nFact Table Embeddings:');
    factTableTypes.rows.forEach(row => {
      console.log(`  ${row.embedding_type}: ${row.count}`);
    });
    
    const dimensionTypes = await client.query('SELECT dimension_type, COUNT(*) FROM dimension_embeddings GROUP BY dimension_type ORDER BY dimension_type');
    console.log('\nDimension Embeddings:');
    dimensionTypes.rows.forEach(row => {
      console.log(`  ${row.dimension_type}: ${row.count}`);
    });
    
    const terminologyTypes = await client.query('SELECT category, COUNT(*) FROM accounting_terminology_embeddings GROUP BY category ORDER BY category');
    console.log('\nAccounting Terminology:');
    terminologyTypes.rows.forEach(row => {
      console.log(`  ${row.category}: ${row.count}`);
    });
    
    const schemaTypes = await client.query('SELECT element_type, COUNT(*) FROM schema_embeddings GROUP BY element_type ORDER BY element_type');
    console.log('\nSchema Embeddings:');
    schemaTypes.rows.forEach(row => {
      console.log(`  ${row.element_type}: ${row.count}`);
    });
    
  } catch (error) {
    console.error('Error verifying embeddings:', error);
    throw error;
  } finally {
    client.release();
  }
}

async function main() {
  try {
    console.log('=================================================');
    console.log('  COMPREHENSIVE EMBEDDING GENERATION SCRIPT');
    console.log('=================================================');
    
    const startTime = Date.now();
    
    // Step 1: Generate fact table embeddings
    await generateFactTableEmbeddings();
    
    // Step 2: Extract and generate dimension embeddings
    await extractAndGenerateDimensionEmbeddings();
    
    // Step 3: Build accounting terminology dictionary
    await buildAccountingTerminologyDictionary();
    
    // Step 4: Populate schema embeddings
    await populateSchemaEmbeddings();
    
    // Step 5: Verify all embeddings
    await verifyEmbeddings();
    
    const duration = ((Date.now() - startTime) / 1000).toFixed(2);
    
    console.log('\n=================================================');
    console.log(`  ✓ All embeddings generated successfully!`);
    console.log(`  Total time: ${duration}s`);
    console.log('=================================================\n');
    
  } catch (error) {
    console.error('\n❌ Error in embedding generation:', error);
    process.exit(1);
  }
}

main();
