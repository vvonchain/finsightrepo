import { 
  TrendingUp, 
  AlertTriangle, 
  BarChart3, 
  Activity, 
  Target, 
  PieChart, 
  Database, 
  DollarSign,
  Package,
  CreditCard,
  Building,
  Layers,
  Map,
  Factory,
  Globe
} from "lucide-react"

// Enhanced dimension-based governance tags
export interface DimensionTags {
  account?: string[]        // Professional Fees, Consultants, IT Software, etc.
  costCenter?: string[]     // Manufacturing, R&D, Service Ops, etc.
  hfmCategory?: string[]    // Asheville Operations, Financial ERP, etc.
  facility?: string[]       // Asheville, Tiger-SVC, Distribution, etc.
  commodity?: string[]      // Manufacturing Overhead, Marketing, R&D, etc.
  spendCategory?: string[]  // Direct, Indirect, Capital, Operating, etc.
  governance?: string[]     // Risk Level, Compliance Status, Approval Required, etc.
}

// Shared query data structure for both insights center and chat interface
export interface SharedQuery {
  id: number
  category: string
  icon: any
  query: string
  title?: string
  priority?: string
  impact?: string
  confidence?: string
  summary?: string
  tags: string[]
  color?: string
  business_insights?: string
  recommendations?: string[]
  followup_query?: string
  followup_response?: string
  sql_code?: string
  evidence?: any
  dimensions?: DimensionTags
}

// 15 Optimized Simple Queries - Multi-Year Data by Default
export const sharedQueries: SharedQuery[] = [
  // SUPPLIERS (3)
  {
    id: 1,
    category: 'suppliers',
    icon: Building,
    query: 'What are the top 5 suppliers by total spend?',
    tags: ['Suppliers', 'FY2023-2024', 'Top N', 'Spend Analysis'],
    color: 'blue'
  },
  {
    id: 2,
    category: 'suppliers',
    icon: Building,
    query: 'Show total spend for GRAINGER supplier by year',
    tags: ['Suppliers', 'Specific Supplier', 'Multi-Year', 'Total Spend'],
    color: 'blue'
  },
  {
    id: 3,
    category: 'suppliers',
    icon: TrendingUp,
    query: 'Which suppliers had the highest spend growth from 2023 to 2024?',
    tags: ['Suppliers', 'YoY Comparison', 'Growth Analysis', 'Trend'],
    color: 'green'
  },

  // COMMODITIES (2)
  {
    id: 4,
    category: 'commodities',
    icon: Package,
    query: 'What is total IT Consultant Services commodity spend by year?',
    tags: ['Commodities', 'IT Consultant Services', 'Multi-Year', 'Total Spend'],
    color: 'purple'
  },
  {
    id: 5,
    category: 'commodities',
    icon: Package,
    query: 'Show top 5 commodities by spend',
    tags: ['Commodities', 'FY2023-2024', 'Top N', 'Spend Analysis'],
    color: 'purple'
  },

  // GL ACCOUNTS (2)
  {
    id: 6,
    category: 'accounts',
    icon: CreditCard,
    query: 'What is total spend for Professional Fees account by year?',
    tags: ['GL Accounts', 'Professional Fees', 'Multi-Year', 'Specific Account'],
    color: 'orange'
  },
  {
    id: 7,
    category: 'accounts',
    icon: CreditCard,
    query: 'Show all GL accounts with spend over $1M',
    tags: ['GL Accounts', 'Threshold', 'FY2023-2024', 'High Spend'],
    color: 'orange'
  },

  // COST CENTERS (2)
  {
    id: 8,
    category: 'cost_centers',
    icon: Target,
    query: 'What are the top 5 cost centers by total spend?',
    tags: ['Cost Centers', 'FY2023-2024', 'Top N', 'Spend Analysis'],
    color: 'indigo'
  },
  {
    id: 9,
    category: 'cost_centers',
    icon: Activity,
    query: 'Show cost center 120 spend by quarter',
    tags: ['Cost Centers', 'Maintenance', 'Quarterly Trend', 'Specific Center'],
    color: 'indigo'
  },

  // HFM ENTITIES (2)
  {
    id: 10,
    category: 'hfm_entities',
    icon: Factory,
    query: 'What is LEAshevilleOther total spend by year?',
    tags: ['HFM Entity', 'Asheville', 'Multi-Year', 'Entity Rollup'],
    color: 'teal'
  },
  {
    id: 11,
    category: 'hfm_entities',
    icon: BarChart3,
    query: 'Compare HFM entity spend 2023 vs 2024',
    tags: ['HFM Entity', 'YoY Comparison', 'Multi-Year', 'Trend Analysis'],
    color: 'teal'
  },

  // HFM COST GROUPS (2)
  {
    id: 12,
    category: 'hfm_cost_groups',
    icon: Layers,
    query: 'What is total spend for Manufacturing Overhead cost group by year?',
    tags: ['HFM Cost Group', 'Manufacturing Overhead', 'Multi-Year', 'Specific Group'],
    color: 'cyan'
  },
  {
    id: 13,
    category: 'hfm_cost_groups',
    icon: Layers,
    query: 'Show all HFM cost groups with spend',
    tags: ['HFM Cost Group', 'FY2023-2024', 'Active Groups', 'Spend Analysis'],
    color: 'cyan'
  },

  // BAANSPENDING RAW TRANSACTIONS (2) - Commodity & Supplier with Invoice Numbers
  {
    id: 14,
    category: 'raw_transactions',
    icon: Database,
    query: 'Show all "Professional Services" commodity transactions with invoice numbers by year',
    tags: ['Commodities', 'Professional Services', 'Raw Transactions', 'Invoice Data', 'baanspending'],
    color: 'amber'
  },
  {
    id: 15,
    category: 'raw_transactions',
    icon: Database,
    query: 'Show all GRAINGER supplier transactions with invoice numbers by year',
    tags: ['Suppliers', 'GRAINGER', 'Raw Transactions', 'Invoice Data', 'baanspending'],
    color: 'amber'
  },

  // COUPASPENDING CROSS-DIMENSIONAL (2) - Entity & Account Analysis by Year
  {
    id: 16,
    category: 'cross_dimensional',
    icon: Map,
    query: 'Show LEAsheville entity spend by cost group and year',
    tags: ['HFM Entity', 'Cost Groups', 'Cross-Dimensional', 'LEAsheville', 'coupaspending'],
    color: 'violet'
  },
  {
    id: 17,
    category: 'cross_dimensional',
    icon: Globe,
    query: 'Show Manufacturing Overhead cost group spend by account and year',
    tags: ['Cost Groups', 'GL Accounts', 'Cross-Dimensional', 'Manufacturing Overhead', 'coupaspending'],
    color: 'violet'
  }
]
