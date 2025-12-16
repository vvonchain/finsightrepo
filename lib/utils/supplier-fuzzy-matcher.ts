/**
 * Fuzzy Supplier Matcher - Matches partial supplier names using Levenshtein distance
 * Helps users query suppliers by partial names (e.g., "ILENSYS" matches "ILENSYS TECHNOLOGIES PRIVATE LIMITED_US_70054036")
 */

/**
 * Supplier Synonym Dictionary
 * Maps common shorthand/informal names to SQL ILIKE patterns
 * Used for entity resolution when users query for suppliers by common names
 */
export const SUPPLIER_SYNONYMS: Record<string, string[]> = {
  // Tech Giants
  'amazon': ['AMAZON%', 'AWS%', 'AMAZON WEB SERVICE%', 'AMAZON.COM%'],
  'microsoft': ['MICROSOFT%', 'MS AZURE%', 'AZURE%'],
  'google': ['GOOGLE%', 'ALPHABET%', 'GCP%', 'GOOGLE CLOUD%'],
  'ibm': ['IBM%', 'INTERNATIONAL BUSINESS MACHINE%'],
  'oracle': ['ORACLE%'],
  'salesforce': ['SALESFORCE%', 'SFDC%'],
  'sap': ['SAP%'],
  'dell': ['DELL%', 'DELL TECHNOLOG%'],
  'hp': ['HP%', 'HEWLETT%', 'HPE%', 'HP ENTERPRISE%'],
  'cisco': ['CISCO%'],
  'intel': ['INTEL%'],
  
  // Professional Services
  'accenture': ['ACCENTURE%'],
  'deloitte': ['DELOITTE%'],
  'pwc': ['PWC%', 'PRICEWATERHOUSE%'],
  'kpmg': ['KPMG%'],
  'ey': ['EY%', 'ERNST%', 'ERNST & YOUNG%'],
  'mckinsey': ['MCKINSEY%'],
  'bcg': ['BCG%', 'BOSTON CONSULTING%'],
  
  // Lab Equipment/Biotech
  'thermo': ['THERMO%', 'THERMO FISHER%', 'THERMOFISHER%'],
  'fisher': ['FISHER%', 'FISHER SCIENTIFIC%'],
  'agilent': ['AGILENT%'],
  'waters': ['WATERS%'],
  'merck': ['MERCK%'],
  'sigma': ['SIGMA%', 'SIGMA-ALDRICH%', 'SIGMAALDRICH%'],
  'bio-rad': ['BIO-RAD%', 'BIORAD%'],
  'illumina': ['ILLUMINA%'],
  'qiagen': ['QIAGEN%'],
  'perkinelmer': ['PERKINELMER%', 'PERKIN ELMER%'],
  'roche': ['ROCHE%'],
  'becton': ['BECTON%', 'BD %', 'BECTON DICKINSON%'],
  
  // Staffing/Contractors
  'cyient': ['CYIENT%'],
  'tcs': ['TCS%', 'TATA CONSULT%'],
  'infosys': ['INFOSYS%'],
  'wipro': ['WIPRO%'],
  'cognizant': ['COGNIZANT%'],
  'capgemini': ['CAPGEMINI%'],
  
  // Shipping/Logistics
  'fedex': ['FEDEX%', 'FEDERAL EXPRESS%'],
  'ups': ['UPS%', 'UNITED PARCEL%'],
  'dhl': ['DHL%'],
  
  // Office/Supplies
  'staples': ['STAPLES%'],
  'office depot': ['OFFICE DEPOT%'],
  'grainger': ['GRAINGER%', 'W.W. GRAINGER%', 'WW GRAINGER%'],
  'uline': ['ULINE%'],
};

/**
 * Resolve supplier synonym to SQL ILIKE patterns
 * Returns array of patterns to search, or null if no synonym found
 */
export function resolveSupplierSynonym(searchTerm: string): string[] | null {
  const normalized = searchTerm.toLowerCase().trim();
  
  // Direct lookup
  if (SUPPLIER_SYNONYMS[normalized]) {
    return SUPPLIER_SYNONYMS[normalized];
  }
  
  // Partial match lookup (e.g., "amazon spend" -> "amazon")
  for (const [key, patterns] of Object.entries(SUPPLIER_SYNONYMS)) {
    if (normalized.includes(key) || key.includes(normalized)) {
      return patterns;
    }
  }
  
  return null;
}

/**
 * Build SQL WHERE clause for supplier matching with synonym support
 * Returns { clause: string, params: any[] } for parameterized query
 */
export function buildSupplierWhereClause(
  searchTerm: string,
  columnName: string = 'supplier',
  startParamIndex: number = 1
): { clause: string; params: string[] } {
  const synonymPatterns = resolveSupplierSynonym(searchTerm);
  
  if (synonymPatterns && synonymPatterns.length > 0) {
    // Use OR clause with all synonym patterns
    const conditions = synonymPatterns.map((_, i) => 
      `${columnName} ILIKE $${startParamIndex + i}`
    );
    return {
      clause: `(${conditions.join(' OR ')})`,
      params: synonymPatterns
    };
  }
  
  // Fallback to simple ILIKE
  return {
    clause: `${columnName} ILIKE $${startParamIndex}`,
    params: [`%${searchTerm}%`]
  };
}

/**
 * Calculate Levenshtein distance between two strings
 * Returns the minimum number of single-character edits required to change one string into another
 */
function levenshteinDistance(str1: string, str2: string): number {
  const len1 = str1.length
  const len2 = str2.length
  
  // Create a 2D array for dynamic programming
  const matrix: number[][] = Array(len1 + 1).fill(null).map(() => Array(len2 + 1).fill(0))
  
  // Initialize first column and row
  for (let i = 0; i <= len1; i++) {
    matrix[i][0] = i
  }
  for (let j = 0; j <= len2; j++) {
    matrix[0][j] = j
  }
  
  // Fill in the rest of the matrix
  for (let i = 1; i <= len1; i++) {
    for (let j = 1; j <= len2; j++) {
      const cost = str1[i - 1] === str2[j - 1] ? 0 : 1
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,      // deletion
        matrix[i][j - 1] + 1,      // insertion
        matrix[i - 1][j - 1] + cost // substitution
      )
    }
  }
  
  return matrix[len1][len2]
}

/**
 * Calculate similarity score between two strings (0-100)
 * Higher score = more similar
 */
function calculateSimilarity(str1: string, str2: string): number {
  const distance = levenshteinDistance(str1.toLowerCase(), str2.toLowerCase())
  const maxLength = Math.max(str1.length, str2.length)
  
  if (maxLength === 0) return 100
  
  return ((maxLength - distance) / maxLength) * 100
}

export interface SupplierMatch {
  supplier: string
  confidence: number
  matchType: 'exact' | 'starts_with' | 'contains' | 'fuzzy'
}

/**
 * Find best supplier match for a partial name
 * Returns best match if confidence > 80%, otherwise null
 */
export function findSupplierMatch(
  partialName: string, 
  allSuppliers: string[], 
  minConfidence: number = 80
): SupplierMatch | null {
  if (!partialName || partialName.trim().length === 0) {
    return null
  }
  
  const normalizedPartial = partialName.trim().toLowerCase()
  let bestMatch: SupplierMatch | null = null
  
  for (const supplier of allSuppliers) {
    const normalizedSupplier = supplier.toLowerCase()
    let confidence = 0
    let matchType: 'exact' | 'starts_with' | 'contains' | 'fuzzy' = 'fuzzy'
    
    // Exact match (100% confidence)
    if (normalizedSupplier === normalizedPartial) {
      confidence = 100
      matchType = 'exact'
    }
    // Starts with match (95% confidence)
    else if (normalizedSupplier.startsWith(normalizedPartial)) {
      confidence = 95
      matchType = 'starts_with'
    }
    // Contains match (85% confidence)
    else if (normalizedSupplier.includes(normalizedPartial)) {
      confidence = 85
      matchType = 'contains'
    }
    // Fuzzy match using Levenshtein distance
    else {
      // Calculate similarity for the first N characters of supplier name
      const compareLength = Math.min(normalizedSupplier.length, normalizedPartial.length + 10)
      const supplierPrefix = normalizedSupplier.substring(0, compareLength)
      confidence = calculateSimilarity(normalizedPartial, supplierPrefix)
      matchType = 'fuzzy'
    }
    
    // Update best match if this is better
    if (confidence >= minConfidence && (!bestMatch || confidence > bestMatch.confidence)) {
      bestMatch = {
        supplier,
        confidence,
        matchType
      }
    }
  }
  
  return bestMatch
}

/**
 * Find all supplier matches above confidence threshold
 * Returns array of matches sorted by confidence (descending)
 */
export function findAllSupplierMatches(
  partialName: string,
  allSuppliers: string[],
  minConfidence: number = 80,
  maxResults: number = 10
): SupplierMatch[] {
  if (!partialName || partialName.trim().length === 0) {
    return []
  }
  
  const normalizedPartial = partialName.trim().toLowerCase()
  const matches: SupplierMatch[] = []
  
  for (const supplier of allSuppliers) {
    const normalizedSupplier = supplier.toLowerCase()
    let confidence = 0
    let matchType: 'exact' | 'starts_with' | 'contains' | 'fuzzy' = 'fuzzy'
    
    // Exact match
    if (normalizedSupplier === normalizedPartial) {
      confidence = 100
      matchType = 'exact'
    }
    // Starts with match
    else if (normalizedSupplier.startsWith(normalizedPartial)) {
      confidence = 95
      matchType = 'starts_with'
    }
    // Contains match
    else if (normalizedSupplier.includes(normalizedPartial)) {
      confidence = 85
      matchType = 'contains'
    }
    // Fuzzy match
    else {
      const compareLength = Math.min(normalizedSupplier.length, normalizedPartial.length + 10)
      const supplierPrefix = normalizedSupplier.substring(0, compareLength)
      confidence = calculateSimilarity(normalizedPartial, supplierPrefix)
      matchType = 'fuzzy'
    }
    
    if (confidence >= minConfidence) {
      matches.push({ supplier, confidence, matchType })
    }
  }
  
  // Sort by confidence (descending) and limit results
  return matches
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, maxResults)
}

/**
 * Extract unique suppliers from dataset
 */
export function extractUniqueSuppliers(data: any[]): string[] {
  const suppliers = new Set<string>()
  
  for (const row of data) {
    const supplier = row.supplier_name || row.supplier || row.vendor
    if (supplier && typeof supplier === 'string' && supplier.trim().length > 0) {
      suppliers.add(supplier.trim())
    }
  }
  
  return Array.from(suppliers)
}

/**
 * ENHANCED: Issue #5 - Supplier Ambiguity Resolution
 * Canonical Supplier Name Dictionary
 * Maps fuzzy matched names to official canonical names
 */
export const CANONICAL_SUPPLIER_NAMES: Record<string, string> = {
  // Tech Giants - map all variants to canonical name
  'AMAZON': 'Amazon.com, Inc.',
  'AMAZON WEB SERVICES': 'Amazon Web Services (AWS)',
  'AWS': 'Amazon Web Services (AWS)',
  'MICROSOFT': 'Microsoft Corporation',
  'GOOGLE': 'Google LLC',
  'IBM': 'International Business Machines Corp.',
  'ORACLE': 'Oracle Corporation',
  'SALESFORCE': 'Salesforce, Inc.',
  'SAP': 'SAP SE',
  
  // Lab Equipment - canonical names
  'THERMO FISHER': 'Thermo Fisher Scientific Inc.',
  'FISHER SCIENTIFIC': 'Thermo Fisher Scientific Inc.',
  'AGILENT': 'Agilent Technologies, Inc.',
  'WATERS': 'Waters Corporation',
  'MERCK': 'Merck KGaA',
  'SIGMA-ALDRICH': 'MilliporeSigma (Merck)',
  'BIO-RAD': 'Bio-Rad Laboratories, Inc.',
  
  // Professional Services - canonical names
  'DELOITTE': 'Deloitte LLP',
  'PWC': 'PricewaterhouseCoopers LLP',
  'PRICEWATERHOUSE': 'PricewaterhouseCoopers LLP',
  'KPMG': 'KPMG LLP',
  'EY': 'Ernst & Young LLP',
  'ERNST & YOUNG': 'Ernst & Young LLP',
  'ACCENTURE': 'Accenture plc',
}

/**
 * Resolve supplier to canonical name
 * Returns canonical name if found, otherwise returns cleaned input
 */
export function resolveCanonicalSupplierName(supplierName: string): {
  canonical: string
  original: string
  wasResolved: boolean
} {
  const cleaned = supplierName.trim().toUpperCase()
  
  // Direct lookup
  if (CANONICAL_SUPPLIER_NAMES[cleaned]) {
    return {
      canonical: CANONICAL_SUPPLIER_NAMES[cleaned],
      original: supplierName,
      wasResolved: true
    }
  }
  
  // Partial match lookup
  for (const [key, canonical] of Object.entries(CANONICAL_SUPPLIER_NAMES)) {
    if (cleaned.includes(key) || key.includes(cleaned)) {
      return {
        canonical,
        original: supplierName,
        wasResolved: true
      }
    }
  }
  
  // No match - return cleaned original
  return {
    canonical: supplierName.trim(),
    original: supplierName,
    wasResolved: false
  }
}

/**
 * Add ranking criteria display to supplier results
 * Provides transparency about how suppliers were ranked
 */
export interface SupplierRankingResult {
  rank: number
  supplier: string
  canonicalName: string
  totalSpend: number
  transactionCount: number
  rankingCriteria: string
  percentOfTotal: number
}

/**
 * Generate supplier ranking with transparent criteria
 */
export function generateSupplierRanking(
  data: Array<{ supplier: string; total_spend: number; transaction_count?: number }>,
  totalSpend: number,
  limit: number = 10
): SupplierRankingResult[] {
  // Sort by total spend descending
  const sorted = [...data].sort((a, b) => (b.total_spend || 0) - (a.total_spend || 0))
  
  return sorted.slice(0, limit).map((row, index) => {
    const resolved = resolveCanonicalSupplierName(row.supplier || '')
    const spend = row.total_spend || 0
    
    return {
      rank: index + 1,
      supplier: row.supplier,
      canonicalName: resolved.canonical,
      totalSpend: spend,
      transactionCount: row.transaction_count || 0,
      rankingCriteria: 'Total Spend (Descending)',
      percentOfTotal: totalSpend > 0 ? (spend / totalSpend) * 100 : 0
    }
  })
}

/**
 * Format supplier ranking for display
 */
export function formatSupplierRankingTable(
  rankings: SupplierRankingResult[],
  showCanonical: boolean = false
): string {
  const lines: string[] = []
  
  lines.push('| Rank | Supplier | Total Spend | % of Total | Transactions |')
  lines.push('|------|----------|-------------|------------|--------------|')
  
  for (const r of rankings) {
    const name = showCanonical ? r.canonicalName : r.supplier
    const spend = `$${r.totalSpend.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`
    const percent = `${r.percentOfTotal.toFixed(1)}%`
    const txns = r.transactionCount.toLocaleString()
    
    lines.push(`| ${r.rank} | ${name} | ${spend} | ${percent} | ${txns} |`)
  }
  
  lines.push('')
  lines.push(`*Ranking Criteria: ${rankings[0]?.rankingCriteria || 'Total Spend'}*`)
  
  return lines.join('\n')
}
