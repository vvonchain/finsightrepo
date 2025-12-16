/**
 * SQL Query Templates for Evidence Generation
 * UPDATED: All queries now use SOURCE TABLES ONLY (baanspending or coupaspending)
 * NEVER use fact_p2p_unified, baan_coupa_matched, or procurement_to_pay
 * 
 * Table Reference:
 * - baanspending: Has commodity, supplier, reporting_total, year, quarter, invoice columns
 *   ⚠️ LIMITATION: Does NOT have hfm_entity column - only has location = "Asheville NC"
 *   All baanspending data represents ALL Asheville entities combined (LEAsheville, LEAshevilleOther, LEAshevilleSvc)
 * - coupaspending: Has hfm_entity, hfm_cost_group, fim_account, amount, fiscal_year_number
 *   ✓ ADVANTAGE: Can filter by specific HFM entities
 */

export interface InsightEvidenceQuery {
  insightId: number
  title: string
  sqlQuery: string
  sourceTable: 'baanspending' | 'coupaspending' | 'both'
  filters: {
    fiscal_years: number[]
    commodities?: string[]
    suppliers?: string[]
    hfm_entities?: string[]
    hfm_cost_groups?: string[]
  }
  baselineMethod: '2-year-average' | 'single-year'
  strategicPivots: {
    pivot1: { type: 'yearly' | 'supplier' | 'commodity' | 'cost_group' | 'quarterly' | 'monthly' | 'payment_terms', rationale: string }
    pivot2?: { type: 'yearly' | 'supplier' | 'commodity' | 'cost_group' | 'quarterly' | 'monthly' | 'payment_terms', rationale: string }
  }
}

export const INSIGHT_EVIDENCE_QUERIES: Record<number, InsightEvidenceQuery> = {
  1: {
    insightId: 1,
    title: 'Professional Services Rationalization',
    sourceTable: 'baanspending',
    filters: {
      fiscal_years: [2023, 2024],
      commodities: ['Professional Services']
    },
    baselineMethod: '2-year-average',
    sqlQuery: `
      -- SOURCE: baanspending (commodity-based query)
      -- SCOPE: All Asheville entities combined (baanspending lacks hfm_entity column)
      -- Baseline validation: 2023=$5.05M + 2024=$5.25M = $5.15M avg
      SELECT 
        id as transaction_id,
        invoice_created_date as transaction_date,
        year as fiscal_year,
        quarter as fiscal_quarter,
        month as fiscal_month,
        commodity,
        supplier,
        reporting_total as spend_amount,
        invoice_number,
        po_ship_to_city as location,
        'baanspending' as data_source
      FROM baanspending
      WHERE year IN (2023, 2024)
        AND commodity ILIKE '%Professional Services%'
        AND location = 'Asheville NC'
      ORDER BY year DESC, invoice_created_date DESC
    `,
    strategicPivots: {
      pivot1: { type: 'yearly', rationale: 'Shows 4% YoY increase ($194K) indicating lack of spend controls' },
      pivot2: { type: 'supplier', rationale: 'Supplier consolidation opportunities across Professional Services providers' }
    }
  },
  
  2: {
    insightId: 2,
    title: 'Enterprise Software & IT Optimization',
    sourceTable: 'baanspending',
    filters: {
      fiscal_years: [2023, 2024],
      commodities: ['IT Consultant Services', 'Software-as-a-Service']
    },
    baselineMethod: '2-year-average',
    sqlQuery: `
      -- SOURCE: baanspending (software/IT commodity query)
      -- SCOPE: All Asheville entities combined (baanspending lacks hfm_entity column)
      SELECT 
        id as transaction_id,
        invoice_created_date as transaction_date,
        year as fiscal_year,
        quarter as fiscal_quarter,
        month as fiscal_month,
        commodity,
        supplier,
        reporting_total as spend_amount,
        invoice_number,
        'baanspending' as data_source
      FROM baanspending
      WHERE year IN (2023, 2024)
        AND (commodity ILIKE '%Software%' OR commodity ILIKE '%IT Consultant%' OR commodity ILIKE '%SaaS%')
        AND location = 'Asheville NC'
      ORDER BY year DESC, invoice_created_date DESC
    `,
    strategicPivots: {
      pivot1: { type: 'yearly', rationale: 'License optimization timing - shows spending declining in FY2024' },
      pivot2: { type: 'supplier', rationale: 'Vendor management - consolidate software vendors' }
    }
  },
  
  3: {
    insightId: 3,
    title: 'Asset Management: Equipment Maintenance & Calibration',
    sourceTable: 'coupaspending',
    filters: {
      fiscal_years: [2023, 2024],
      hfm_entities: ['LEAsheville', 'LEAshevilleOther', 'LEAshevilleSvc']
    },
    baselineMethod: '2-year-average',
    sqlQuery: `
      -- SOURCE: coupaspending (entity-specific equipment maintenance data)
      -- SCOPE: All Asheville entities - LEAsheville, LEAshevilleOther, LEAshevilleSvc
      -- Shows account and cost center for detailed overhead analysis
      -- Actual accounts: R & M - Equipment (714), Maintenance Agreements (276), Service Setup & Repair Expense (175)
      SELECT 
        id as transaction_id,
        fiscal_day as transaction_date,
        fiscal_year_number as fiscal_year,
        fiscal_quarter_number as fiscal_quarter,
        hfm_entity,
        hfm_cost_group,
        fim_account,
        account,
        cost_center,
        amount as spend_amount,
        'coupaspending' as data_source
      FROM coupaspending
      WHERE fiscal_year_number IN (2023, 2024)
        AND hfm_entity IN ('LEAsheville', 'LEAshevilleOther', 'LEAshevilleSvc')
        AND (
          account ILIKE '%R & M - Equipment%' OR 
          account ILIKE '%Maintenance Agreements%' OR
          account ILIKE '%Service Setup & Repair%' OR
          fim_account ILIKE '%MaintenanceAndRepair%'
        )
      ORDER BY fiscal_year_number DESC, fiscal_day DESC
    `,
    strategicPivots: {
      pivot1: { type: 'cost_group', rationale: 'Cost group allocation - Manufacturing Overhead vs G&A distribution' },
      pivot2: { type: 'yearly', rationale: 'Preventive vs reactive maintenance trend analysis by fiscal year' }
    }
  },
  
  4: {
    insightId: 4,
    title: 'Equipment Rental & Surcharge Optimization',
    sourceTable: 'coupaspending',
    filters: {
      fiscal_years: [2023, 2024],
      hfm_entities: ['LEAsheville', 'LEAshevilleOther', 'LEAshevilleSvc']
    },
    baselineMethod: '2-year-average',
    sqlQuery: `
      -- SOURCE: coupaspending (entity-specific equipment rental data)
      -- SCOPE: All Asheville entities - LEAsheville, LEAshevilleOther, LEAshevilleSvc
      -- Shows account and cost center for detailed overhead allocation analysis
      SELECT 
        id as transaction_id,
        fiscal_day as transaction_date,
        fiscal_year_number as fiscal_year,
        fiscal_quarter_number as fiscal_quarter,
        hfm_entity,
        hfm_cost_group,
        fim_account,
        account,
        cost_center,
        amount as spend_amount,
        'coupaspending' as data_source
      FROM coupaspending
      WHERE fiscal_year_number IN (2023, 2024)
        AND hfm_entity IN ('LEAsheville', 'LEAshevilleOther', 'LEAshevilleSvc')
        AND (
          account ILIKE '%Freight%' OR 
          account ILIKE '%Material Handling%' OR 
          account ILIKE '%Equipment Rental%' OR
          account ILIKE '%Consumables%' OR
          fim_account ILIKE '%Freight%' OR 
          fim_account ILIKE '%Material Handling%' OR 
          fim_account ILIKE '%Equipment Rental%'
        )
      ORDER BY fiscal_year_number DESC, fiscal_day DESC
    `,
    strategicPivots: {
      pivot1: { type: 'cost_group', rationale: 'Which departments renting most - Manufacturing Overhead vs G&A allocation' },
      pivot2: { type: 'quarterly', rationale: 'Seasonal rental patterns - Q4 spike indicates budget timing issues' }
    }
  },
  
  5: {
    insightId: 5,
    title: 'Strategic Supplier Volume Deal',
    sourceTable: 'baanspending',
    filters: {
      fiscal_years: [2023, 2024],
      suppliers: ['CYIENT, INC._US_70663922']
    },
    baselineMethod: '2-year-average',
    sqlQuery: `
      -- SOURCE: baanspending (supplier-specific query)
      -- SCOPE: All Asheville entities combined (baanspending lacks hfm_entity column)
      -- Validated: 2023=$1.29M + 2024=$1.23M = $1.26M avg ✓
      SELECT 
        id as transaction_id,
        invoice_created_date as transaction_date,
        year as fiscal_year,
        quarter as fiscal_quarter,
        month as fiscal_month,
        commodity,
        supplier,
        reporting_total as spend_amount,
        invoice_number,
        'baanspending' as data_source
      FROM baanspending
      WHERE year IN (2023, 2024)
        AND supplier ILIKE '%CYIENT%'
        AND location = 'Asheville NC'
      ORDER BY year DESC, invoice_created_date DESC
    `,
    strategicPivots: {
      pivot1: { type: 'yearly', rationale: 'Volume commitment trend - stable $1.26M annual spend supports negotiation' },
      pivot2: { type: 'cost_group', rationale: 'Usage areas - Manufacturing Overhead primary user' }
    }
  },
  
  6: {
    insightId: 6,
    title: 'R&D Process Streamlining',
    sourceTable: 'coupaspending',
    filters: {
      fiscal_years: [2023, 2024],
      hfm_entities: ['LEAsheville'],
      hfm_cost_groups: ['R&D']
    },
    baselineMethod: '2-year-average',
    sqlQuery: `
      -- SOURCE: coupaspending (cost group based query - R&D)
      -- Validated: Uses coupaspending which has hfm_cost_group column
      SELECT 
        id as transaction_id,
        fiscal_day as transaction_date,
        fiscal_year_number as fiscal_year,
        fiscal_quarter_number as fiscal_quarter,
        hfm_entity,
        hfm_cost_group,
        fim_account,
        account,
        cost_center,
        amount as spend_amount,
        'coupaspending' as data_source
      FROM coupaspending
      WHERE fiscal_year_number IN (2023, 2024)
        AND hfm_entity = 'LEAsheville'
        AND hfm_cost_group = 'R&D'
      ORDER BY fiscal_year_number DESC, fiscal_day DESC
    `,
    strategicPivots: {
      pivot1: { type: 'yearly', rationale: 'Project cycles - 22% decline FY2023 to FY2024 shows budget constraints' }
    }
  },
  
  7: {
    insightId: 7,
    title: 'Facilities Management: Building Maintenance & Security',
    sourceTable: 'coupaspending',
    filters: {
      fiscal_years: [2023, 2024],
      hfm_entities: ['LEAsheville', 'LEAshevilleOther', 'LEAshevilleSvc']
    },
    baselineMethod: '2-year-average',
    sqlQuery: `
      -- SOURCE: coupaspending (entity-specific facilities management data)
      -- SCOPE: All Asheville entities - LEAsheville, LEAshevilleOther, LEAshevilleSvc
      -- Shows account and cost center for detailed overhead allocation analysis
      -- Actual accounts: R & M - Building (1027), Security Services (39)
      SELECT 
        id as transaction_id,
        fiscal_day as transaction_date,
        fiscal_year_number as fiscal_year,
        fiscal_quarter_number as fiscal_quarter,
        hfm_entity,
        hfm_cost_group,
        fim_account,
        account,
        cost_center,
        amount as spend_amount,
        'coupaspending' as data_source
      FROM coupaspending
      WHERE fiscal_year_number IN (2023, 2024)
        AND hfm_entity IN ('LEAsheville', 'LEAshevilleOther', 'LEAshevilleSvc')
        AND (
          account ILIKE '%R & M - Building%' OR 
          account ILIKE '%Security Services%' OR
          fim_account ILIKE '%OtherOccupancyExpenses%'
        )
      ORDER BY fiscal_year_number DESC, fiscal_day DESC
    `,
    strategicPivots: {
      pivot1: { type: 'cost_group', rationale: 'Cost group allocation - Manufacturing Overhead vs G&A distribution for facilities' },
      pivot2: { type: 'yearly', rationale: 'Year-over-year facilities spend trend - identify cost control opportunities' }
    }
  },
  
  8: {
    insightId: 8,
    title: 'MRO & Factory Services Consolidation',
    sourceTable: 'baanspending',
    filters: {
      fiscal_years: [2023, 2024],
      commodities: ['MRO Services', 'Production Equipment', 'Factory Services']
    },
    baselineMethod: '2-year-average',
    sqlQuery: `
      -- SOURCE: baanspending (MRO commodity query)
      -- SCOPE: All Asheville entities combined (baanspending lacks hfm_entity column)
      -- Expanded to include Production Equipment and Factory-related commodities
      SELECT 
        id as transaction_id,
        invoice_created_date as transaction_date,
        year as fiscal_year,
        quarter as fiscal_quarter,
        month as fiscal_month,
        commodity,
        supplier,
        reporting_total as spend_amount,
        invoice_number,
        'baanspending' as data_source
      FROM baanspending
      WHERE year IN (2023, 2024)
        AND (
          commodity ILIKE '%MRO%' OR 
          commodity ILIKE '%Production Equipment%' OR 
          commodity ILIKE '%Factory%'
        )
        AND location = 'Asheville NC'
      ORDER BY year DESC, invoice_created_date DESC
    `,
    strategicPivots: {
      pivot1: { type: 'supplier', rationale: 'Fragmentation analysis - 50+ small suppliers, consolidate to 5-10' },
      pivot2: { type: 'commodity', rationale: 'MRO category breakdown - maintenance, tools, safety supplies, production equipment' }
    }
  },
  
  9: {
    insightId: 9,
    title: 'Industrial Gas Account Management',
    sourceTable: 'baanspending',
    filters: {
      fiscal_years: [2023, 2024],
      commodities: ['Industrial Gases']
    },
    baselineMethod: '2-year-average',
    sqlQuery: `
      -- SOURCE: baanspending (industrial gas commodity)
      -- SCOPE: All Asheville entities combined (baanspending lacks hfm_entity column)
      -- Validated: 2023=$235K + 2024=$312K = $273.5K avg ✓
      SELECT 
        id as transaction_id,
        invoice_created_date as transaction_date,
        year as fiscal_year,
        quarter as fiscal_quarter,
        month as fiscal_month,
        commodity,
        supplier,
        reporting_total as spend_amount,
        invoice_number,
        'baanspending' as data_source
      FROM baanspending
      WHERE year IN (2023, 2024)
        AND commodity ILIKE '%Industrial Gas%'
        AND location = 'Asheville NC'
      ORDER BY year DESC, invoice_created_date DESC
    `,
    strategicPivots: {
      pivot1: { type: 'supplier', rationale: 'Account management focus - consolidate to single preferred supplier' },
      pivot2: { type: 'monthly', rationale: 'Consumption patterns - identify seasonal usage and optimization opportunities' }
    }
  },
  
  10: {
    insightId: 10,
    title: 'Early Payment Discount Capture',
    sourceTable: 'coupaspending',
    filters: {
      fiscal_years: [2024],
      hfm_entities: ['LEAshevilleOther'],
      hfm_cost_groups: ['Manufacturing Overhead', 'G&A']
    },
    baselineMethod: 'single-year',
    sqlQuery: `
      -- SOURCE: coupaspending (entity + cost group based query)
      -- Note: Uses coupaspending for HFM hierarchy filtering
      SELECT 
        id as transaction_id,
        fiscal_day as transaction_date,
        fiscal_year_number as fiscal_year,
        fiscal_quarter_number as fiscal_quarter,
        hfm_entity,
        hfm_cost_group,
        fim_account,
        account,
        cost_center,
        amount as spend_amount,
        'coupaspending' as data_source
      FROM coupaspending
      WHERE fiscal_year_number = 2024
        AND hfm_entity = 'LEAshevilleOther'
        AND (hfm_cost_group = 'Manufacturing Overhead' OR hfm_cost_group = 'G&A')
      ORDER BY fiscal_year_number DESC, fiscal_day DESC
    `,
    strategicPivots: {
      pivot1: { type: 'supplier', rationale: 'High-volume suppliers eligible for early payment discount negotiation' },
      pivot2: { type: 'quarterly', rationale: 'Seasonal patterns to optimize cash flow timing for discount capture' }
    }
  }
}

/**
 * Get SQL query for a specific insight
 */
export function getInsightEvidenceQuery(insightId: number): InsightEvidenceQuery | null {
  return INSIGHT_EVIDENCE_QUERIES[insightId] || null
}

/**
 * Get all insight IDs with evidence queries
 */
export function getAllInsightIds(): number[] {
  return Object.keys(INSIGHT_EVIDENCE_QUERIES).map(id => parseInt(id))
}
