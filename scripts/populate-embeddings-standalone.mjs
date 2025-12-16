#!/usr/bin/env node

import pkg from 'pg';
const { Pool } = pkg;
import { GoogleGenerativeAI } from '@google/generative-ai';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const googleAI = new GoogleGenerativeAI(process.env.GOOGLE_API_KEY);

const stats = {
  dimensionEmbeddings: {
    hfm_entity: 0,
    cost_group: 0,
    cost_center: 0,
    commodity: 0,
    supplier: 0
  },
  accountingTerminology: {
    gl_account: 0,
    cost_center: 0,
    commodity: 0,
    procurement_term: 0
  },
  factTableEmbeddings: {
    fact_table: 0,
    materialized_view: 0,
    view: 0
  },
  errors: 0,
  totalProcessed: 0
};

async function generateEmbedding(text) {
  try {
    const model = googleAI.getGenerativeModel({ model: 'text-embedding-004' });
    const result = await model.embedContent(text);
    
    if (!result.embedding || !result.embedding.values) {
      throw new Error('Invalid embedding response');
    }
    
    return result.embedding.values;
  } catch (error) {
    console.error('Embedding generation failed:', error);
    throw error;
  }
}

async function setupTables(client) {
  console.log('📋 Setting up embedding tables...');
  
  await client.query(`
    CREATE TABLE IF NOT EXISTS dimension_embeddings (
      id SERIAL PRIMARY KEY,
      dimension_type VARCHAR(50) NOT NULL,
      dimension_value TEXT NOT NULL,
      display_text TEXT,
      context_description TEXT,
      embedding vector(768),
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW(),
      UNIQUE(dimension_type, dimension_value)
    )
  `);
  
  await client.query(`
    CREATE TABLE IF NOT EXISTS accounting_terminology_embeddings (
      id SERIAL PRIMARY KEY,
      term TEXT NOT NULL,
      term_type VARCHAR(50) NOT NULL,
      definition TEXT,
      synonyms TEXT[],
      examples TEXT[],
      context TEXT,
      embedding vector(768),
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW(),
      UNIQUE(term, term_type)
    )
  `);
  
  await client.query(`
    CREATE TABLE IF NOT EXISTS fact_table_embeddings (
      id SERIAL PRIMARY KEY,
      object_type VARCHAR(50) NOT NULL,
      object_name VARCHAR(255) NOT NULL,
      display_name TEXT,
      description TEXT,
      use_cases TEXT[],
      query_patterns TEXT[],
      natural_language_terms TEXT[],
      dimensions_available TEXT[],
      data_grain TEXT,
      embedding vector(768),
      metadata JSONB,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW(),
      UNIQUE(object_type, object_name)
    )
  `);
  
  console.log('✅ Tables ready\n');
}

async function populateDimensionEmbeddings(client) {
  console.log('📁 Populating dimension_embeddings...\n');
  
  // 1. HFM Entities
  console.log('  Processing HFM entities...');
  const entities = await client.query(`
    SELECT DISTINCT hfm_entity 
    FROM fact_full_hierarchy 
    WHERE hfm_entity IS NOT NULL AND hfm_entity != ''
    ORDER BY hfm_entity
  `);
  
  for (const row of entities.rows) {
    try {
      const entity = row.hfm_entity;
      const displayText = `HFM Entity: ${entity}`;
      const contextDescription = `${entity} organizational entity - business unit or location`;
      const embeddingText = `${displayText} - ${contextDescription}`;
      
      const embedding = await generateEmbedding(embeddingText);
      
      await client.query(`
        INSERT INTO dimension_embeddings (
          dimension_type, dimension_value, display_text, context_description, embedding
        ) VALUES ($1, $2, $3, $4, $5::vector)
        ON CONFLICT (dimension_type, dimension_value) 
        DO UPDATE SET 
          display_text = EXCLUDED.display_text,
          context_description = EXCLUDED.context_description,
          embedding = EXCLUDED.embedding,
          updated_at = NOW()
      `, ['hfm_entity', entity, displayText, contextDescription, `[${embedding.join(',')}]`]);
      
      stats.dimensionEmbeddings.hfm_entity++;
      console.log(`    ✓ ${entity}`);
    } catch (error) {
      console.error(`    ✗ Failed: ${row.hfm_entity}`, error.message);
      stats.errors++;
    }
  }
  
  console.log(`  ✅ Processed ${stats.dimensionEmbeddings.hfm_entity} HFM entities\n`);
  
  // 2. Cost Groups
  console.log('  Processing cost groups...');
  const costGroups = await client.query(`
    SELECT DISTINCT hfm_cost_group 
    FROM fact_full_hierarchy 
    WHERE hfm_cost_group IS NOT NULL AND hfm_cost_group != ''
    ORDER BY hfm_cost_group
  `);
  
  for (const row of costGroups.rows) {
    try {
      const costGroup = row.hfm_cost_group;
      const displayText = `Cost Group: ${costGroup}`;
      const contextDescription = `Financial cost grouping for ${costGroup}`;
      const embeddingText = `${displayText} - ${contextDescription}`;
      
      const embedding = await generateEmbedding(embeddingText);
      
      await client.query(`
        INSERT INTO dimension_embeddings (
          dimension_type, dimension_value, display_text, context_description, embedding
        ) VALUES ($1, $2, $3, $4, $5::vector)
        ON CONFLICT (dimension_type, dimension_value) 
        DO UPDATE SET 
          display_text = EXCLUDED.display_text,
          context_description = EXCLUDED.context_description,
          embedding = EXCLUDED.embedding,
          updated_at = NOW()
      `, ['cost_group', costGroup, displayText, contextDescription, `[${embedding.join(',')}]`]);
      
      stats.dimensionEmbeddings.cost_group++;
      console.log(`    ✓ ${costGroup}`);
    } catch (error) {
      console.error(`    ✗ Failed: ${row.hfm_cost_group}`, error.message);
      stats.errors++;
    }
  }
  
  console.log(`  ✅ Processed ${stats.dimensionEmbeddings.cost_group} cost groups\n`);
  
  // 3. Cost Centers (with limit to avoid too many API calls)
  console.log('  Processing cost centers...');
  const costCenters = await client.query(`
    SELECT DISTINCT cost_center 
    FROM fact_full_hierarchy 
    WHERE cost_center IS NOT NULL AND cost_center != ''
    ORDER BY cost_center
  `);
  
  for (const row of costCenters.rows) {
    try {
      const costCenter = row.cost_center;
      const displayText = `Cost Center: ${costCenter}`;
      const contextDescription = `Organizational cost center responsible for ${costCenter}`;
      const embeddingText = `${displayText} - ${contextDescription}`;
      
      const embedding = await generateEmbedding(embeddingText);
      
      await client.query(`
        INSERT INTO dimension_embeddings (
          dimension_type, dimension_value, display_text, context_description, embedding
        ) VALUES ($1, $2, $3, $4, $5::vector)
        ON CONFLICT (dimension_type, dimension_value) 
        DO UPDATE SET 
          display_text = EXCLUDED.display_text,
          context_description = EXCLUDED.context_description,
          embedding = EXCLUDED.embedding,
          updated_at = NOW()
      `, ['cost_center', costCenter, displayText, contextDescription, `[${embedding.join(',')}]`]);
      
      stats.dimensionEmbeddings.cost_center++;
      
      if (stats.dimensionEmbeddings.cost_center % 50 === 0) {
        console.log(`    ... ${stats.dimensionEmbeddings.cost_center} processed`);
      }
    } catch (error) {
      console.error(`    ✗ Failed: ${row.cost_center}`, error.message);
      stats.errors++;
    }
  }
  
  console.log(`  ✅ Processed ${stats.dimensionEmbeddings.cost_center} cost centers\n`);
  
  // 4. Commodities
  console.log('  Processing commodities...');
  const commodities = await client.query(`
    SELECT DISTINCT commodity 
    FROM fact_full_hierarchy 
    WHERE commodity IS NOT NULL AND commodity != ''
    ORDER BY commodity
  `);
  
  for (const row of commodities.rows) {
    try {
      const commodity = row.commodity;
      const displayText = `Commodity: ${commodity}`;
      
      let contextDescription = `${commodity} - procurement category for goods or services`;
      const lower = commodity.toLowerCase();
      if (lower.includes('waste') || lower.includes('recycling')) {
        contextDescription = 'Waste Management Services - disposal, recycling, and environmental services';
      } else if (lower.includes('software') || lower.includes('it')) {
        contextDescription = 'Information Technology - software licenses, IT services, and technology products';
      } else if (lower.includes('maintenance') || lower.includes('mro')) {
        contextDescription = 'Maintenance, Repair, and Operations - equipment upkeep and facility maintenance';
      }
      
      const embeddingText = `${displayText} - ${contextDescription}`;
      const embedding = await generateEmbedding(embeddingText);
      
      await client.query(`
        INSERT INTO dimension_embeddings (
          dimension_type, dimension_value, display_text, context_description, embedding
        ) VALUES ($1, $2, $3, $4, $5::vector)
        ON CONFLICT (dimension_type, dimension_value) 
        DO UPDATE SET 
          display_text = EXCLUDED.display_text,
          context_description = EXCLUDED.context_description,
          embedding = EXCLUDED.embedding,
          updated_at = NOW()
      `, ['commodity', commodity, displayText, contextDescription, `[${embedding.join(',')}]`]);
      
      stats.dimensionEmbeddings.commodity++;
      
      if (stats.dimensionEmbeddings.commodity % 50 === 0) {
        console.log(`    ... ${stats.dimensionEmbeddings.commodity} processed`);
      }
    } catch (error) {
      console.error(`    ✗ Failed: ${row.commodity}`, error.message);
      stats.errors++;
    }
  }
  
  console.log(`  ✅ Processed ${stats.dimensionEmbeddings.commodity} commodities\n`);
  
  // 5. Suppliers
  console.log('  Processing suppliers...');
  const suppliers = await client.query(`
    SELECT DISTINCT supplier 
    FROM fact_full_hierarchy 
    WHERE supplier IS NOT NULL AND supplier != ''
    ORDER BY supplier
  `);
  
  for (const row of suppliers.rows) {
    try {
      const supplier = row.supplier;
      const displayText = `Supplier: ${supplier}`;
      const contextDescription = `Vendor or service provider: ${supplier}`;
      const embeddingText = `${displayText} - ${contextDescription}`;
      
      const embedding = await generateEmbedding(embeddingText);
      
      await client.query(`
        INSERT INTO dimension_embeddings (
          dimension_type, dimension_value, display_text, context_description, embedding
        ) VALUES ($1, $2, $3, $4, $5::vector)
        ON CONFLICT (dimension_type, dimension_value) 
        DO UPDATE SET 
          display_text = EXCLUDED.display_text,
          context_description = EXCLUDED.context_description,
          embedding = EXCLUDED.embedding,
          updated_at = NOW()
      `, ['supplier', supplier, displayText, contextDescription, `[${embedding.join(',')}]`]);
      
      stats.dimensionEmbeddings.supplier++;
      
      if (stats.dimensionEmbeddings.supplier % 100 === 0) {
        console.log(`    ... ${stats.dimensionEmbeddings.supplier} processed`);
      }
    } catch (error) {
      console.error(`    ✗ Failed: ${row.supplier}`, error.message);
      stats.errors++;
    }
  }
  
  console.log(`  ✅ Processed ${stats.dimensionEmbeddings.supplier} suppliers\n`);
}

async function populateAccountingTerminology(client) {
  console.log('📚 Populating accounting_terminology_embeddings...\n');
  
  // 1. GL Accounts
  console.log('  Processing GL accounts...');
  const glAccounts = await client.query(`
    SELECT DISTINCT account_code, account 
    FROM coupaspending 
    WHERE account_code IS NOT NULL AND account IS NOT NULL
    ORDER BY account_code
  `);
  
  for (const row of glAccounts.rows) {
    try {
      const term = `${row.account_code} - ${row.account}`;
      const definition = `General Ledger account: ${row.account} (Code: ${row.account_code})`;
      const synonyms = [row.account_code, row.account];
      const embeddingText = `GL Account: ${term}. ${definition}`;
      
      const embedding = await generateEmbedding(embeddingText);
      
      await client.query(`
        INSERT INTO accounting_terminology_embeddings (
          term, term_type, definition, synonyms, embedding
        ) VALUES ($1, $2, $3, $4, $5::vector)
        ON CONFLICT (term, term_type) 
        DO UPDATE SET 
          definition = EXCLUDED.definition,
          synonyms = EXCLUDED.synonyms,
          embedding = EXCLUDED.embedding,
          updated_at = NOW()
      `, [term, 'gl_account', definition, synonyms, `[${embedding.join(',')}]`]);
      
      stats.accountingTerminology.gl_account++;
      
      if (stats.accountingTerminology.gl_account % 50 === 0) {
        console.log(`    ... ${stats.accountingTerminology.gl_account} processed`);
      }
    } catch (error) {
      console.error(`    ✗ Failed: ${row.account_code}`, error.message);
      stats.errors++;
    }
  }
  
  console.log(`  ✅ Processed ${stats.accountingTerminology.gl_account} GL accounts\n`);
  
  // 2. Cost Center terms (limited)
  console.log('  Processing cost center terminology...');
  const costCenterTerms = await client.query(`
    SELECT DISTINCT cost_center 
    FROM coupaspending 
    WHERE cost_center IS NOT NULL AND cost_center != ''
    ORDER BY cost_center
    LIMIT 200
  `);
  
  for (const row of costCenterTerms.rows) {
    try {
      const term = row.cost_center;
      const definition = `Organizational cost center: ${row.cost_center}`;
      const synonyms = [row.cost_center];
      const embeddingText = `Cost Center: ${term}. ${definition}`;
      
      const embedding = await generateEmbedding(embeddingText);
      
      await client.query(`
        INSERT INTO accounting_terminology_embeddings (
          term, term_type, definition, synonyms, embedding
        ) VALUES ($1, $2, $3, $4, $5::vector)
        ON CONFLICT (term, term_type) 
        DO UPDATE SET 
          definition = EXCLUDED.definition,
          synonyms = EXCLUDED.synonyms,
          embedding = EXCLUDED.embedding,
          updated_at = NOW()
      `, [term, 'cost_center', definition, synonyms, `[${embedding.join(',')}]`]);
      
      stats.accountingTerminology.cost_center++;
    } catch (error) {
      console.error(`    ✗ Failed: ${row.cost_center}`, error.message);
      stats.errors++;
    }
  }
  
  console.log(`  ✅ Processed ${stats.accountingTerminology.cost_center} cost center terms\n`);
  
  // 3. Commodity synonyms
  console.log('  Processing commodity categories with synonyms...');
  const commodityMappings = {
    'Waste Management Services': ['waste and recycling', 'disposal services', 'environmental services', 'waste disposal'],
    'Information Technology': ['IT services', 'software', 'technology', 'IT infrastructure'],
    'Professional Services': ['consulting', 'advisory services', 'expert services', 'professional consulting'],
    'Maintenance and Repair': ['MRO', 'maintenance services', 'repair services', 'equipment maintenance'],
    'Facilities Management': ['facility services', 'building maintenance', 'janitorial services', 'construction']
  };
  
  for (const [commodity, synonyms] of Object.entries(commodityMappings)) {
    try {
      const definition = `Commodity category: ${commodity}. Also known as: ${synonyms.join(', ')}`;
      const allTerms = [commodity, ...synonyms];
      const embeddingText = `Commodity: ${commodity}. Synonyms: ${synonyms.join(', ')}`;
      
      const embedding = await generateEmbedding(embeddingText);
      
      await client.query(`
        INSERT INTO accounting_terminology_embeddings (
          term, term_type, definition, synonyms, embedding
        ) VALUES ($1, $2, $3, $4, $5::vector)
        ON CONFLICT (term, term_type) 
        DO UPDATE SET 
          definition = EXCLUDED.definition,
          synonyms = EXCLUDED.synonyms,
          embedding = EXCLUDED.embedding,
          updated_at = NOW()
      `, [commodity, 'commodity', definition, allTerms, `[${embedding.join(',')}]`]);
      
      stats.accountingTerminology.commodity++;
      console.log(`    ✓ ${commodity}`);
    } catch (error) {
      console.error(`    ✗ Failed: ${commodity}`, error.message);
      stats.errors++;
    }
  }
  
  console.log(`  ✅ Processed ${stats.accountingTerminology.commodity} commodity categories\n`);
  
  // 4. Procurement terms
  console.log('  Processing procurement terms...');
  const procurementTerms = [
    {
      term: 'PO',
      definition: 'Purchase Order - a commercial document issued by a buyer to a seller',
      synonyms: ['Purchase Order', 'PO', 'purchase requisition']
    },
    {
      term: 'Invoice',
      definition: 'Commercial document issued by a seller to a buyer for payment',
      synonyms: ['bill', 'statement', 'commercial invoice']
    },
    {
      term: 'Vendor',
      definition: 'Supplier or provider of goods and services',
      synonyms: ['supplier', 'provider', 'contractor']
    }
  ];
  
  for (const termData of procurementTerms) {
    try {
      const embeddingText = `${termData.term}: ${termData.definition}. Synonyms: ${termData.synonyms.join(', ')}`;
      
      const embedding = await generateEmbedding(embeddingText);
      
      await client.query(`
        INSERT INTO accounting_terminology_embeddings (
          term, term_type, definition, synonyms, embedding
        ) VALUES ($1, $2, $3, $4, $5::vector)
        ON CONFLICT (term, term_type) 
        DO UPDATE SET 
          definition = EXCLUDED.definition,
          synonyms = EXCLUDED.synonyms,
          embedding = EXCLUDED.embedding,
          updated_at = NOW()
      `, [termData.term, 'procurement_term', termData.definition, termData.synonyms, `[${embedding.join(',')}]`]);
      
      stats.accountingTerminology.procurement_term++;
      console.log(`    ✓ ${termData.term}`);
    } catch (error) {
      console.error(`    ✗ Failed: ${termData.term}`, error.message);
      stats.errors++;
    }
  }
  
  console.log(`  ✅ Processed ${stats.accountingTerminology.procurement_term} procurement terms\n`);
}

async function populateFactTableEmbeddings(client) {
  console.log('🗃️  Populating fact_table_embeddings...\n');
  
  const tableDefinitions = [
    {
      object_type: 'fact_table',
      object_name: 'fact_full_hierarchy',
      display_name: 'Full Financial Hierarchy',
      description: 'Complete financial transaction data with full organizational hierarchy',
      use_cases: ['Detailed transaction analysis', 'Multi-dimensional queries', 'Supplier spending analysis'],
      query_patterns: ['SELECT * FROM fact_full_hierarchy WHERE...'],
      natural_language_terms: ['transactions', 'spending data', 'financial records', 'purchase data'],
      dimensions_available: ['hfm_entity', 'cost_group', 'cost_center', 'commodity', 'supplier'],
      data_grain: 'transaction',
      metadata: {}
    },
    {
      object_type: 'materialized_view',
      object_name: 'mv_supplier_summary',
      display_name: 'Supplier Summary View',
      description: 'Pre-aggregated supplier spending metrics',
      use_cases: ['Supplier performance analysis', 'Top suppliers ranking', 'Supplier concentration analysis'],
      query_patterns: ['SELECT * FROM mv_supplier_summary WHERE...'],
      natural_language_terms: ['supplier metrics', 'vendor spending', 'top suppliers'],
      dimensions_available: ['supplier'],
      data_grain: 'supplier',
      metadata: {}
    }
  ];
  
  for (const table of tableDefinitions) {
    try {
      const embeddingText = `
        ${table.display_name}: ${table.description}. 
        Use cases: ${table.use_cases.join(', ')}. 
        Natural language terms: ${table.natural_language_terms.join(', ')}
      `.trim();
      
      const embedding = await generateEmbedding(embeddingText);
      
      await client.query(`
        INSERT INTO fact_table_embeddings (
          object_type, object_name, display_name, description, 
          use_cases, query_patterns, natural_language_terms, 
          dimensions_available, data_grain, embedding, metadata
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::vector, $11)
        ON CONFLICT (object_type, object_name) 
        DO UPDATE SET 
          display_text = EXCLUDED.display_name,
          description = EXCLUDED.description,
          use_cases = EXCLUDED.use_cases,
          query_patterns = EXCLUDED.query_patterns,
          natural_language_terms = EXCLUDED.natural_language_terms,
          dimensions_available = EXCLUDED.dimensions_available,
          data_grain = EXCLUDED.data_grain,
          embedding = EXCLUDED.embedding,
          metadata = EXCLUDED.metadata,
          updated_at = NOW()
      `, [
        table.object_type,
        table.object_name,
        table.display_name,
        table.description,
        table.use_cases,
        table.query_patterns,
        table.natural_language_terms,
        table.dimensions_available,
        table.data_grain,
        `[${embedding.join(',')}]`,
        JSON.stringify(table.metadata)
      ]);
      
      stats.factTableEmbeddings[table.object_type]++;
      console.log(`    ✓ ${table.display_name}`);
    } catch (error) {
      console.error(`    ✗ Failed: ${table.object_name}`, error.message);
      stats.errors++;
    }
  }
  
  console.log(`  ✅ Processed ${stats.factTableEmbeddings.fact_table} fact tables`);
  console.log(`  ✅ Processed ${stats.factTableEmbeddings.materialized_view} materialized views\n`);
}

async function main() {
  console.log('🚀 Starting Semantic Embedding Population');
  console.log('=' .repeat(70));
  console.log('');
  
  const startTime = Date.now();
  const client = await pool.connect();
  
  try {
    await setupTables(client);
    await populateDimensionEmbeddings(client);
    await populateAccountingTerminology(client);
    await populateFactTableEmbeddings(client);
    
    stats.totalProcessed = 
      Object.values(stats.dimensionEmbeddings).reduce((a, b) => a + b, 0) +
      Object.values(stats.accountingTerminology).reduce((a, b) => a + b, 0) +
      Object.values(stats.factTableEmbeddings).reduce((a, b) => a + b, 0);
    
    const duration = ((Date.now() - startTime) / 1000).toFixed(2);
    
    console.log('=' .repeat(70));
    console.log('✅ POPULATION COMPLETED SUCCESSFULLY');
    console.log('=' .repeat(70));
    console.log('\n📊 Final Statistics:');
    console.log(JSON.stringify(stats, null, 2));
    console.log(`\n⏱️  Total Duration: ${duration} seconds`);
    console.log(`📈 Success Rate: ${((stats.totalProcessed - stats.errors) / stats.totalProcessed * 100).toFixed(2)}%`);
    console.log('\n' + '=' .repeat(70));
    console.log('🎉 All semantic embeddings populated!');
    console.log('=' .repeat(70) + '\n');
    
  } catch (error) {
    console.error('\n❌ Population failed:', error);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

main()
  .then(() => {
    console.log('✅ Process completed successfully');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Fatal error:', error);
    process.exit(1);
  });
