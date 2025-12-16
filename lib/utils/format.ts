/**
 * Format fiscal year as plain 4-digit number (never with commas)
 * Prevents 2023 from becoming "2,023"
 */
export function formatFiscalYear(year: number | string): string {
  if (year === null || year === undefined || year === '') {
    return '-';
  }
  
  // If it's already a string, strip any commas/whitespace before parsing
  if (typeof year === 'string') {
    const cleaned = year.replace(/[,\s]/g, '');
    const numYear = parseInt(cleaned, 10);
    if (isNaN(numYear)) {
      return String(year);
    }
    return numYear.toString();
  }
  
  // If it's a number, just convert to string
  if (isNaN(year)) {
    return String(year);
  }
  return year.toString();
}

/**
 * Check if a column represents a year that should not be comma-formatted
 * Only matches exact year columns, NOT amount_yearly/total_yearly columns
 */
export function isYearColumn(columnName: string): boolean {
  const lowerName = columnName.toLowerCase();
  
  // Exact matches for year columns
  if (lowerName === 'year' || 
      lowerName === 'fiscal_year' || 
      lowerName === 'fy' ||
      lowerName === 'fiscal_year_number') {
    return true;
  }
  
  // Match patterns like "start_year", "end_year", "report_year" 
  // but NOT "amount_yearly", "total_yearly" (those end in 'ly')
  if (lowerName.endsWith('_year') && !lowerName.includes('yearly')) {
    return true;
  }
  
  // Match FY patterns like "fy23", "fy2024"
  if (/^fy\d{2,4}$/.test(lowerName)) {
    return true;
  }
  
  return false;
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatPercentage(value: number, decimals: number = 0): string {
  return new Intl.NumberFormat('en-US', {
    style: 'percent',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value / 100);
}

export function formatNumber(value: number, decimals: number = 0): string {
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatMetric(value: number): string {
  const absValue = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  
  if (absValue >= 1_000_000) {
    const millions = absValue / 1_000_000;
    return `${sign}${Math.round(millions)}M`;
  } else if (absValue >= 1_000) {
    const thousands = absValue / 1_000;
    return `${sign}${Math.round(thousands)}K`;
  } else {
    return formatNumber(value, 0);
  }
}

export function formatCompactCurrency(value: number): string {
  const absValue = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  
  if (absValue >= 1_000_000) {
    const millions = absValue / 1_000_000;
    return `${sign}$${Math.round(millions)}M`;
  } else if (absValue >= 1_000) {
    const thousands = absValue / 1_000;
    return `${sign}$${Math.round(thousands)}K`;
  } else {
    return formatCurrency(value);
  }
}

/**
 * Format baseline amounts as rounded millions with 2 decimal places
 * Examples: $3.51M, $9.56M, $0.67M
 */
export function formatBaselineCurrency(value: number): string {
  const absValue = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  
  if (absValue >= 1_000_000) {
    const millions = absValue / 1_000_000;
    return `${sign}$${millions.toFixed(2)}M`;
  } else if (absValue >= 100_000) {
    // For values like $668K, show 1 decimal for clarity
    const thousands = absValue / 1_000;
    return `${sign}$${thousands.toFixed(0)}K`;
  } else if (absValue >= 1_000) {
    const thousands = absValue / 1_000;
    return `${sign}$${thousands.toFixed(0)}K`;
  } else {
    return formatCurrency(value);
  }
}

export function parseImpactValue(rawValue: string): { type: 'currency' | 'percentage' | 'number', value: number } | null {
  if (!rawValue || typeof rawValue !== 'string') {
    return null;
  }

  const cleaned = rawValue
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\$+/g, '$')
    .replace(/%+/g, '%')
    .replace(/[^\d.,$%KMB-]/g, '');

  const percentMatch = cleaned.match(/([-]?[\d,]+(?:\.\d+)?)%/);
  if (percentMatch) {
    const value = parseFloat(percentMatch[1].replace(/,/g, ''));
    return !isNaN(value) ? { type: 'percentage', value } : null;
  }

  const currencyMatch = cleaned.match(/\$?([-]?[\d,]+(?:\.\d+)?)\s*([KMB])?/);
  if (currencyMatch) {
    const [, numStr, suffix] = currencyMatch;
    let value = parseFloat(numStr.replace(/,/g, ''));
    
    if (suffix === 'K') value *= 1000;
    if (suffix === 'M') value *= 1_000_000;
    if (suffix === 'B') value *= 1_000_000_000;
    
    return !isNaN(value) ? { type: 'currency', value } : null;
  }

  const numberMatch = cleaned.match(/([-]?[\d,]+(?:\.\d+)?)/);
  if (numberMatch) {
    const value = parseFloat(numberMatch[1].replace(/,/g, ''));
    return !isNaN(value) ? { type: 'number', value } : null;
  }

  return null;
}

export function formatImpactValue(rawValue: string): string {
  const parsed = parseImpactValue(rawValue);
  
  if (!parsed) {
    return rawValue;
  }

  switch (parsed.type) {
    case 'currency':
      return parsed.value >= 1000 ? formatCompactCurrency(parsed.value) : formatCurrency(parsed.value);
    case 'percentage':
      return formatPercentage(parsed.value, 0);
    case 'number':
      return formatNumber(parsed.value, 0);
    default:
      return rawValue;
  }
}
