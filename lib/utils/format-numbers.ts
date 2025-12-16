import { formatCurrency, formatPercentage, formatNumber, formatCompactCurrency, formatFiscalYear, isYearColumn } from './format';

/**
 * Format currency with full precision and commas (no abbreviations)
 * For Pro persona evidence tables
 */
export function formatFullCurrency(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

export function isAmountColumn(columnName: string): boolean {
  const lowerName = columnName.toLowerCase();
  return (
    lowerName.includes('amount') ||
    lowerName.includes('spend') ||
    lowerName.includes('cost') ||
    lowerName.includes('price') ||
    lowerName.includes('total') ||
    lowerName.includes('revenue') ||
    lowerName.includes('savings') ||
    lowerName === 'value'
  );
}

export function isPercentageColumn(columnName: string): boolean {
  const lowerName = columnName.toLowerCase();
  return (
    lowerName.includes('percent') ||
    lowerName.includes('rate') ||
    lowerName.includes('variance') ||
    lowerName.includes('growth') ||
    lowerName.includes('change') ||
    lowerName.endsWith('%')
  );
}

export function isCountColumn(columnName: string): boolean {
  const lowerName = columnName.toLowerCase();
  return (
    lowerName.includes('count') ||
    lowerName.includes('transaction') ||
    lowerName.includes('quantity') ||
    lowerName.includes('qty') ||
    lowerName === 'num'
  );
}

export function formatTableNumber(value: any, columnName: string, personaMode?: 'quick' | 'pro'): string {
  if (value === null || value === undefined || value === '') {
    return '-';
  }

  // Year columns should never have comma formatting (2023 not 2,023)
  if (isYearColumn(columnName)) {
    return formatFiscalYear(value);
  }

  const numValue = typeof value === 'number' ? value : parseFloat(value);
  
  if (isNaN(numValue)) {
    return String(value);
  }

  if (isAmountColumn(columnName)) {
    // Always use Pro mode: show full numbers with commas, no abbreviations
    // (Quick mode deprecated - unified to single Pro mode)
    return formatFullCurrency(numValue);
  }
  
  if (isPercentageColumn(columnName)) {
    return formatPercentage(numValue, 1);
  }
  
  if (isCountColumn(columnName)) {
    return formatNumber(numValue, 0);
  }

  if (Number.isInteger(numValue)) {
    return formatNumber(numValue, 0);
  }
  
  return formatNumber(numValue, 2);
}

export function shouldExcludeColumn(columnName: string): boolean {
  const lowerName = columnName.toLowerCase();
  
  const excludedPatterns = [
    'embedding',
    'vector',
    'created_at',
    'updated_at',
    'deleted_at',
    'raw_json',
    'metadata_json',
    '_hash',
    '_checksum',
    'internal_id',
    'row_version',
    'source_system',
    'etl_batch',
    'load_timestamp',
    'is_deleted',
    'is_archived',
  ];
  
  const exactExcludes = [
    'id',
    'uuid',
    'guid',
  ];
  
  if (exactExcludes.includes(lowerName)) return true;
  
  return excludedPatterns.some(pattern => lowerName.includes(pattern));
}

export function shouldIncludeColumn(columnName: string): boolean {
  return !shouldExcludeColumn(columnName);
}

/**
 * Clean supplier display name by removing vendor codes
 * Example: "CYIENT, INC._US_70663922" → "CYIENT, INC."
 * Example: "TOYOTA FINANCIAL SERVICES/LEXUS_US_70653335" → "TOYOTA FINANCIAL SERVICES/LEXUS"
 */
export function cleanSupplierName(supplierName: string): string {
  if (!supplierName) return supplierName;
  
  // Remove vendor code pattern: _XX_12345678 (country code + 8-digit ID)
  const cleaned = supplierName.replace(/_[A-Z]{2}_\d{6,}$/i, '');
  
  return cleaned.trim();
}

/**
 * Calculate Year-over-Year variance
 * Returns both dollar change and percentage change
 */
export function calculateYoYVariance(
  currentYearValue: number,
  priorYearValue: number
): { dollarChange: number; percentChange: number; direction: 'increase' | 'decrease' | 'flat' } {
  const dollarChange = currentYearValue - priorYearValue;
  const percentChange = priorYearValue !== 0 
    ? ((currentYearValue - priorYearValue) / priorYearValue) * 100 
    : 0;
  
  const direction = dollarChange > 0 ? 'increase' : dollarChange < 0 ? 'decrease' : 'flat';
  
  return { dollarChange, percentChange, direction };
}

/**
 * Format YoY variance for display
 * Example: "+$194,186 (+3.8%)" or "-$50,000 (-2.1%)"
 * FIXED: Correct sign handling for decreases (was missing negative on percentage)
 */
export function formatYoYVariance(
  currentYearValue: number,
  priorYearValue: number
): string {
  const { dollarChange, percentChange, direction } = calculateYoYVariance(currentYearValue, priorYearValue);
  
  const dollarFormatted = formatFullCurrency(Math.abs(dollarChange));
  const percentFormatted = Math.abs(percentChange).toFixed(1);
  
  if (direction === 'flat') {
    return 'No change';
  }
  
  // FIXED: Use explicit +/- signs for both dollar and percentage
  const sign = direction === 'increase' ? '+' : '-';
  return `${sign}${dollarFormatted} (${sign}${percentFormatted}%)`;
}

/**
 * Check if "Other" categories dominate the spend (>40%)
 * Returns advisory message if detected
 */
export function checkOtherCategoryDominance(
  data: Array<{ category: string; amount: number }>,
  categoryColumn: string = 'category'
): string | null {
  const totalSpend = data.reduce((sum, row) => sum + (row.amount || 0), 0);
  const otherCategories = data.filter(row => 
    String(row.category || '').toLowerCase().includes('other')
  );
  const otherSpend = otherCategories.reduce((sum, row) => sum + (row.amount || 0), 0);
  
  const otherPercentage = totalSpend > 0 ? (otherSpend / totalSpend) * 100 : 0;
  
  if (otherPercentage > 40) {
    return `**Advisory**: "Other" categories account for ${otherPercentage.toFixed(0)}% of total spend. Consider reviewing for further categorization opportunities.`;
  }
  
  return null;
}
