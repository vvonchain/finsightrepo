// Manufacturing Overhead Metadata for Asheville NC Facility

export const baanFieldDefinitions = [
  {
    table_name: 'baanspending',
    field_name: 'supplier',
    display_name: 'Supplier Name',
    data_type: 'VARCHAR(300)',
    description: 'Name of the supplier providing goods or services for manufacturing overhead operations',
    business_rules: 'Must match vendor master data. Used for supplier performance tracking and spend consolidation analysis.',
    example_values: 'ILENSYS TECHNOLOGIES, PIDC CONSTRUCTION LLC, CYIENT INC, SCOTT HAYNIE TRUCKING',
    is_required: true,
    location: 'Asheville NC',
    category: 'Procurement'
  },
  {
    table_name: 'baanspending',
    field_name: 'reporting_total',
    display_name: 'Transaction Amount',
    data_type: 'DECIMAL(15,2)',
    description: 'Total cost of the procurement transaction including manufacturing overhead expenses',
    business_rules: 'Positive values represent costs. Used for overhead allocation and cost center budgeting.',
    example_values: '4901615.50, 3176814.96, 2780993.12',
    is_required: true,
    location: 'Asheville NC',
    category: 'Financial'
  },
  {
    table_name: 'baanspending',
    field_name: 'commodity',
    display_name: 'Commodity Category',
    data_type: 'VARCHAR(200)',
    description: 'Classification of goods/services purchased, including indirect materials, utilities, maintenance, and other overhead items',
    business_rules: 'Maps to spend category taxonomy. Used for overhead categorization and cost allocation.',
    example_values: 'MRO Supplies, Utilities, Maintenance Services, Indirect Materials',
    is_required: false,
    location: 'Asheville NC',
    category: 'Procurement'
  },
  {
    table_name: 'baanspending',
    field_name: 'invoice_created_date',
    display_name: 'Invoice Date',
    data_type: 'DATE',
    description: 'Date when the invoice was created in the Baan system',
    business_rules: 'Used for period-based overhead analysis and variance tracking. Must be within valid fiscal periods.',
    example_values: '2023-01-14, 2024-11-22, 2025-03-28',
    is_required: true,
    location: 'Asheville NC',
    category: 'Temporal'
  },
  {
    table_name: 'baanspending',
    field_name: 'chart_of_accounts',
    display_name: 'GL Account',
    data_type: 'VARCHAR(50)',
    description: 'General Ledger account code for overhead expense classification',
    business_rules: 'Must map to valid GL account in chart of accounts. Determines OpEx vs CapEx treatment.',
    example_values: '5100-Manufacturing Overhead, 5200-Utilities, 5300-Maintenance',
    is_required: false,
    location: 'Asheville NC',
    category: 'Financial'
  },
  {
    table_name: 'baanspending',
    field_name: 'po_ship_to_city',
    display_name: 'Ship To Location',
    data_type: 'VARCHAR(100)',
    description: 'Destination city for goods/services, typically Asheville NC for this facility',
    business_rules: 'Used for location-specific overhead tracking when expanding to multiple facilities.',
    example_values: 'Asheville, Asheville NC',
    is_required: false,
    location: 'Asheville NC',
    category: 'Location'
  }
];

export const coupaFieldDefinitions = [
  {
    table_name: 'coupaspending',
    field_name: 'account',
    display_name: 'Account Name',
    data_type: 'VARCHAR(200)',
    description: 'Detailed account description for overhead expense categorization in Coupa financial system',
    business_rules: 'Maps to manufacturing overhead cost structure. Used for departmental cost allocation.',
    example_values: 'Manufacturing Overhead - Utilities, Factory Supplies, Maintenance & Repairs',
    is_required: true,
    location: 'Asheville NC',
    category: 'Financial'
  },
  {
    table_name: 'coupaspending',
    field_name: 'cost_center',
    display_name: 'Cost Center',
    data_type: 'VARCHAR(200)',
    description: 'Department or cost center responsible for the overhead expense',
    business_rules: 'Must map to organizational structure. Used for overhead rate calculation by department.',
    example_values: 'Production-100, Maintenance-150, Quality-200, Warehouse-300',
    is_required: true,
    location: 'Asheville NC',
    category: 'Organizational'
  },
  {
    table_name: 'coupaspending',
    field_name: 'amount',
    display_name: 'Transaction Amount',
    data_type: 'DECIMAL(15,2)',
    description: 'Financial transaction amount for overhead costs',
    business_rules: 'Positive for expenses, used in overhead burden rate calculations and variance analysis.',
    example_values: '125000.00, 45000.50, 8900.25',
    is_required: true,
    location: 'Asheville NC',
    category: 'Financial'
  },
  {
    table_name: 'coupaspending',
    field_name: 'hfm_entity',
    display_name: 'Business Entity',
    data_type: 'VARCHAR(100)',
    description: 'Legal entity or business unit in Hyperion Financial Management system',
    business_rules: 'Maps to corporate structure. Asheville NC facility entity code.',
    example_values: 'ASHEVILLE-MANUFACTURING, AVL-001',
    is_required: false,
    location: 'Asheville NC',
    category: 'Organizational'
  },
  {
    table_name: 'coupaspending',
    field_name: 'fiscal_year_month',
    display_name: 'Fiscal Period',
    data_type: 'VARCHAR(10)',
    description: 'Fiscal year and month for period-based overhead tracking',
    business_rules: 'Format: YYYY-MM. Used for monthly overhead variance analysis and trend tracking.',
    example_values: '2024-01, 2024-12, 2025-03',
    is_required: true,
    location: 'Asheville NC',
    category: 'Temporal'
  }
];

export const manufacturingGlossary = [
  {
    term: 'Manufacturing Overhead',
    abbreviation: 'MOH',
    definition: 'All indirect costs associated with manufacturing operations including utilities, maintenance, indirect labor, supplies, and depreciation. Excludes direct materials and direct labor.',
    category: 'Cost Accounting',
    usage_examples: 'Calculate MOH rate, Allocate MOH to production, Analyze MOH variance',
    related_terms: ['Indirect Costs', 'Burden Rate', 'Overhead Allocation', 'Factory Overhead'],
    manufacturing_context: 'Critical for accurate product costing at Asheville NC manufacturing facility. Includes all facility costs not directly traceable to specific products.'
  },
  {
    term: 'Burden Rate',
    abbreviation: 'BR',
    definition: 'Percentage or dollar amount used to allocate overhead costs to products, typically calculated as total overhead divided by direct labor hours or machine hours.',
    category: 'Cost Allocation',
    usage_examples: 'Apply burden rate to direct labor, Calculate overhead burden, Adjust burden rate quarterly',
    related_terms: ['Overhead Rate', 'Allocation Rate', 'Cost Driver'],
    manufacturing_context: 'Used to distribute Asheville NC facility overhead across production departments. Recalculated monthly based on actual spending patterns.'
  },
  {
    term: 'Indirect Materials',
    abbreviation: 'IM',
    definition: 'Materials used in manufacturing process but not directly incorporated into finished product. Examples: lubricants, cleaning supplies, shop supplies, small tools.',
    category: 'Materials Management',
    usage_examples: 'Track indirect material spend, MRO inventory management, Supplier consolidation for indirect materials',
    related_terms: ['MRO', 'Consumables', 'Shop Supplies'],
    manufacturing_context: 'Represents 15-20% of total overhead at Asheville facility. Managed through procurement and warehouse operations.'
  },
  {
    term: 'MRO',
    abbreviation: 'MRO',
    definition: 'Maintenance, Repair, and Operations supplies. Indirect materials and services required to keep manufacturing facility operational.',
    category: 'Procurement',
    usage_examples: 'MRO spend analysis, Consolidate MRO suppliers, Optimize MRO inventory',
    related_terms: ['Indirect Materials', 'Maintenance Supplies', 'Operating Supplies'],
    manufacturing_context: 'Major overhead category at Asheville NC. Includes equipment parts, tools, safety supplies, facility maintenance items.'
  },
  {
    term: 'Cost Center',
    abbreviation: 'CC',
    definition: 'Organizational unit or department responsible for incurring costs. Used for budgeting, reporting, and cost control.',
    category: 'Organizational',
    usage_examples: 'Assign costs to cost center, Track cost center budget variance, Analyze cost center spending trends',
    related_terms: ['Department Code', 'Responsibility Center', 'Business Unit'],
    manufacturing_context: 'Asheville facility uses cost centers for Production (100-199), Maintenance (200-299), Quality (300-399), Warehouse (400-499).'
  },
  {
    term: 'OpEx',
    abbreviation: 'OpEx',
    definition: 'Operating Expenses. Day-to-day costs of running the manufacturing facility, expensed in the period incurred.',
    category: 'Financial Classification',
    usage_examples: 'Categorize as OpEx vs CapEx, Track monthly OpEx trends, Reduce OpEx through efficiency',
    related_terms: ['Operating Costs', 'Period Costs', 'Revenue Expenditure'],
    manufacturing_context: 'Majority of Asheville overhead costs are OpEx: utilities, maintenance, indirect labor, supplies. Contrasts with CapEx (equipment purchases).'
  },
  {
    term: 'CapEx',
    abbreviation: 'CapEx',
    definition: 'Capital Expenditures. Long-term investments in assets (equipment, facilities) that are capitalized and depreciated over time.',
    category: 'Financial Classification',
    usage_examples: 'Approve CapEx project, Track CapEx budget, Depreciate CapEx assets',
    related_terms: ['Capital Investment', 'Fixed Assets', 'Asset Acquisition'],
    manufacturing_context: 'Asheville facility CapEx includes new equipment, facility improvements, major repairs. Distinguished from operating overhead.'
  },
  {
    term: 'Overhead Allocation',
    abbreviation: 'OA',
    definition: 'Process of distributing indirect costs to cost objects (products, departments, jobs) using systematic allocation bases.',
    category: 'Cost Accounting',
    usage_examples: 'Allocate overhead to products, Choose allocation base (direct labor hours, machine hours), Calculate allocated overhead',
    related_terms: ['Cost Allocation', 'Overhead Application', 'Absorption Costing'],
    manufacturing_context: 'Asheville facility allocates overhead monthly using departmental rates based on direct labor hours and machine hours.'
  },
  {
    term: 'Variance Analysis',
    abbreviation: 'VA',
    definition: 'Comparison of actual costs to budgeted or standard costs, identifying and explaining differences to improve cost control.',
    category: 'Performance Management',
    usage_examples: 'Analyze overhead variance, Calculate spending variance, Investigate unfavorable variance',
    related_terms: ['Budget Variance', 'Spending Variance', 'Efficiency Variance'],
    manufacturing_context: 'Monthly overhead variance analysis at Asheville identifies cost control opportunities and explains budget deviations.'
  },
  {
    term: 'Absorption Costing',
    abbreviation: 'AC',
    definition: 'Costing method that allocates all manufacturing costs (direct and indirect/overhead) to products. Required for external financial reporting.',
    category: 'Cost Accounting',
    usage_examples: 'Calculate product cost using absorption costing, Include overhead in inventory value, Apply overhead to production',
    related_terms: ['Full Costing', 'Traditional Costing', 'Overhead Application'],
    manufacturing_context: 'Asheville facility uses absorption costing for inventory valuation and GAAP reporting, allocating all MOH to units produced.'
  },
  {
    term: 'DPO',
    abbreviation: 'DPO',
    definition: 'Days Payable Outstanding. Average number of days a company takes to pay its suppliers. Key cash management and supplier relationship metric.',
    category: 'Financial Metrics',
    usage_examples: 'Track DPO trends, Optimize DPO for cash flow, Negotiate payment terms',
    related_terms: ['Payment Terms', 'Cash Conversion Cycle', 'AP Aging'],
    manufacturing_context: 'Asheville facility monitors DPO for MRO and overhead suppliers to balance cash flow with supplier relationships.'
  },
  {
    term: 'Maverick Spend',
    abbreviation: 'MS',
    definition: 'Purchases made outside established procurement processes, contracts, or preferred suppliers. Typically results in higher costs and compliance risk.',
    category: 'Procurement',
    usage_examples: 'Identify maverick spend, Reduce maverick spend percentage, Implement controls to prevent maverick spend',
    related_terms: ['Off-Contract Spend', 'Non-Compliant Purchasing', 'Rogue Spending'],
    manufacturing_context: 'Asheville facility targets <5% maverick spend for overhead categories. Higher rates indicate procurement process gaps.'
  },
  {
    term: 'Spend Under Management',
    abbreviation: 'SUM',
    definition: 'Percentage of total spend managed through strategic sourcing contracts and approved suppliers. Indicates procurement maturity.',
    category: 'Procurement',
    usage_examples: 'Increase spend under management, Track SUM percentage, Consolidate suppliers to improve SUM',
    related_terms: ['Contract Coverage', 'Managed Spend', 'Strategic Sourcing'],
    manufacturing_context: 'Asheville overhead target is 80%+ spend under management through preferred supplier agreements and negotiated contracts.'
  },
  {
    term: 'Cost per Unit',
    abbreviation: 'CPU',
    definition: 'Total manufacturing cost (direct + allocated overhead) divided by units produced. Key metric for pricing and profitability.',
    category: 'Performance Metrics',
    usage_examples: 'Calculate cost per unit, Track CPU trends, Reduce CPU through efficiency gains',
    related_terms: ['Unit Cost', 'Product Cost', 'Manufacturing Cost per Unit'],
    manufacturing_context: 'Asheville facility tracks cost per unit monthly, with overhead representing approximately 40% of total manufacturing cost.'
  }
];

export const queryPatterns = [
  {
    pattern_name: 'Overhead Spending by Cost Center',
    natural_language_query: 'Show me manufacturing overhead spending by department',
    intent_category: 'OVERHEAD_ANALYSIS',
    required_fields: ['cost_center', 'amount', 'fiscal_year_month'],
    suggested_sql: 'SELECT cost_center, SUM(amount) as total_overhead, COUNT(*) as transaction_count FROM coupaspending WHERE fiscal_year_number >= 2024 GROUP BY cost_center ORDER BY total_overhead DESC',
    expected_result_structure: { columns: ['cost_center', 'total_overhead', 'transaction_count'], aggregation: 'sum' },
    manufacturing_context: 'Identify which Asheville NC cost centers (Production, Maintenance, Quality, Warehouse) have highest overhead consumption'
  },
  {
    pattern_name: 'Monthly Overhead Variance',
    natural_language_query: 'Analyze monthly overhead variance trends',
    intent_category: 'VARIANCE_ANALYSIS',
    required_fields: ['fiscal_year_month', 'amount', 'cost_center'],
    suggested_sql: 'SELECT fiscal_year_month, SUM(amount) as actual_overhead, LAG(SUM(amount)) OVER (ORDER BY fiscal_year_month) as prior_month, SUM(amount) - LAG(SUM(amount)) OVER (ORDER BY fiscal_year_month) as variance FROM coupaspending GROUP BY fiscal_year_month ORDER BY fiscal_year_month',
    expected_result_structure: { columns: ['fiscal_year_month', 'actual_overhead', 'prior_month', 'variance'], aggregation: 'time_series' },
    manufacturing_context: 'Month-over-month overhead spending trends to identify unusual spikes or cost control opportunities at Asheville facility'
  },
  {
    pattern_name: 'Top Suppliers by Overhead Spend',
    natural_language_query: 'Who are our top suppliers for overhead expenses?',
    intent_category: 'SUPPLIER_ANALYSIS',
    required_fields: ['supplier', 'reporting_total'],
    suggested_sql: 'SELECT supplier, COUNT(*) as transaction_count, SUM(reporting_total) as total_spend, AVG(reporting_total) as avg_transaction FROM baanspending WHERE YEAR >= 2024 GROUP BY supplier ORDER BY total_spend DESC LIMIT 10',
    expected_result_structure: { columns: ['supplier', 'transaction_count', 'total_spend', 'avg_transaction'], aggregation: 'supplier_rank' },
    manufacturing_context: 'Identify consolidation opportunities and negotiate volume discounts with high-spend MRO and overhead suppliers'
  },
  {
    pattern_name: 'Overhead Rate Calculation',
    natural_language_query: 'Calculate the overhead burden rate',
    intent_category: 'COST_ACCOUNTING',
    required_fields: ['amount', 'cost_center', 'fiscal_year_month'],
    suggested_sql: `SELECT fiscal_year_month, SUM(CASE WHEN account LIKE '%Overhead%' THEN amount ELSE 0 END) as total_overhead, SUM(CASE WHEN account LIKE '%Direct Labor%' THEN amount ELSE 0 END) as direct_labor, (SUM(CASE WHEN account LIKE '%Overhead%' THEN amount ELSE 0 END) / NULLIF(SUM(CASE WHEN account LIKE '%Direct Labor%' THEN amount ELSE 0 END), 0)) * 100 as overhead_rate_pct FROM coupaspending GROUP BY fiscal_year_month`,
    expected_result_structure: { columns: ['fiscal_year_month', 'total_overhead', 'direct_labor', 'overhead_rate_pct'], aggregation: 'ratio' },
    manufacturing_context: 'Calculate monthly overhead burden rate as percentage of direct labor for accurate product costing at Asheville facility'
  },
  {
    pattern_name: 'Indirect Materials Spending',
    natural_language_query: 'Show me spending on indirect materials and MRO',
    intent_category: 'CATEGORY_ANALYSIS',
    required_fields: ['commodity', 'reporting_total', 'supplier'],
    suggested_sql: `SELECT commodity, COUNT(*) as purchases, SUM(reporting_total) as total_spend, COUNT(DISTINCT supplier) as supplier_count FROM baanspending WHERE commodity LIKE '%MRO%' OR commodity LIKE '%Indirect%' OR commodity LIKE '%Supplies%' GROUP BY commodity ORDER BY total_spend DESC`,
    expected_result_structure: { columns: ['commodity', 'purchases', 'total_spend', 'supplier_count'], aggregation: 'category' },
    manufacturing_context: 'Track indirect materials and MRO spend to identify supplier consolidation and cost reduction opportunities'
  }
];

export const schemaMetadata = [
  {
    table_name: 'baanspending',
    display_name: 'Baan Procurement Transactions',
    description: 'Procurement and invoice data from Baan ERP system tracking all purchase transactions for Asheville NC manufacturing facility overhead expenses',
    primary_key: 'id',
    location: 'Asheville NC',
    data_source: 'Baan ERP',
    record_count: 50000,
    relationships: {
      joins: [
        { table: 'coupaspending', on: 'supplier=account', type: 'left' }
      ],
      common_filters: ['invoice_created_date >= 2024-01-01', 'po_ship_to_city = Asheville']
    }
  },
  {
    table_name: 'coupaspending',
    display_name: 'Coupa Financial Transactions',
    description: 'Financial transactions from Coupa system tracking overhead costs by account, cost center, and fiscal period for Asheville facility',
    primary_key: 'id',
    location: 'Asheville NC',
    data_source: 'Coupa',
    record_count: 75000,
    relationships: {
      joins: [
        { table: 'baanspending', on: 'account=supplier', type: 'inner' }
      ],
      common_filters: ['fiscal_year_number >= 2024', 'hfm_entity LIKE %ASHEVILLE%']
    }
  }
];

export const FACILITY_TO_HFM_ENTITY: Record<string, string> = {
  'asheville': 'LEAsheville',
  'asheville facility': 'LEAsheville',
  'asheville nc': 'LEAsheville',
  'asheville plant': 'LEAsheville',
  'leasheville': 'LEAsheville',
}

export const COMMODITY_ALIASES: Record<string, string> = {
  'professional services': 'Professional Services',
  'it services': 'IT Services',
  'information technology': 'IT Services',
  'freight': 'Freight/3PL',
  '3pl': 'Freight/3PL',
  'logistics': 'Freight/3PL',
  'landscaping': 'Landscaping',
  'facilities': 'Facilities Maintenance',
  'facilities maintenance': 'Facilities Maintenance',
  'manufacturing overhead': 'Manufacturing Overhead',
  'moh': 'Manufacturing Overhead',
  'indirect materials': 'Indirect Materials',
}

export function normalizeFacilityToHFM(facilityMention: string): string | undefined {
  const normalized = facilityMention.toLowerCase().trim()
  return FACILITY_TO_HFM_ENTITY[normalized]
}

export function normalizeCommodity(commodityMention: string): string | undefined {
  const normalized = commodityMention.toLowerCase().trim()
  return COMMODITY_ALIASES[normalized]
}

export function parseTimeRange(timePhrase: string): { startDate?: string; endDate?: string } {
  const now = new Date()
  const normalized = timePhrase.toLowerCase().trim()
  
  if (normalized.includes('last 6 months')) {
    const start = new Date(now)
    start.setMonth(now.getMonth() - 6)
    return {
      startDate: start.toISOString().split('T')[0],
      endDate: now.toISOString().split('T')[0]
    }
  }
  
  if (normalized.includes('last 3 months')) {
    const start = new Date(now)
    start.setMonth(now.getMonth() - 3)
    return {
      startDate: start.toISOString().split('T')[0],
      endDate: now.toISOString().split('T')[0]
    }
  }
  
  if (normalized.match(/q[1-4]\s*202[0-9]/i)) {
    const match = normalized.match(/q([1-4])\s*(202[0-9])/i)
    if (match) {
      const quarter = parseInt(match[1])
      const year = parseInt(match[2])
      const monthStart = (quarter - 1) * 3 + 1
      const monthEnd = quarter * 3
      return {
        startDate: `${year}-${String(monthStart).padStart(2, '0')}-01`,
        endDate: `${year}-${String(monthEnd).padStart(2, '0')}-${new Date(year, monthEnd, 0).getDate()}`
      }
    }
  }
  
  return {}
}
