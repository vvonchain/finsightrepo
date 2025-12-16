/**
 * Commodity Normalization Configuration
 * 
 * Maps commodity synonyms to canonical values and specifies preferred tables
 * Ensures queries like "Professional Services" route to baanspending (not FIM Account)
 */

export interface CommodityMapping {
  canonical: string;
  synonyms: string[];
  preferredTable: 'baanspending' | 'coupaspending' | 'baan_coupa_matched';
  description?: string;
}

export const COMMODITY_NORMALIZATIONS: Record<string, CommodityMapping> = {
  'professional_services': {
    canonical: 'Professional Services',
    synonyms: [
      'professional services',
      'prof services',
      'consulting',
      'consultants',
      'professional fees',
      'consulting fees',
      'advisory services'
    ],
    preferredTable: 'baanspending',
    description: 'Professional/consulting services - NOTE: Different from "Professional Fees" FIM Account'
  },
  'it_services': {
    canonical: 'IT Services',
    synonyms: [
      'it services',
      'information technology',
      'technology services',
      'it support',
      'software services'
    ],
    preferredTable: 'baanspending'
  },
  'mro_supplies': {
    canonical: 'MRO Supplies',
    synonyms: [
      'mro supplies',
      'mro',
      'maintenance supplies',
      'repair supplies',
      'operations supplies'
    ],
    preferredTable: 'baanspending'
  },
  'it_equipment': {
    canonical: 'IT Equipment',
    synonyms: [
      'it equipment',
      'computer equipment',
      'hardware',
      'computers',
      'laptops',
      'servers'
    ],
    preferredTable: 'baanspending'
  },
  'software_licenses': {
    canonical: 'Software Licenses',
    synonyms: [
      'software licenses',
      'software',
      'licenses',
      'subscriptions',
      'saas'
    ],
    preferredTable: 'baanspending'
  },
  'freight': {
    canonical: 'Freight',
    synonyms: [
      'freight',
      'shipping',
      '3pl',
      'logistics',
      'transportation'
    ],
    preferredTable: 'baanspending'
  }
};

/**
 * Normalize commodity value to canonical form
 * @param value - Raw commodity string from user query
 * @returns Canonical commodity name and preferred table
 */
export function normalizeCommodity(value: string): {
  canonical: string;
  preferredTable: 'baanspending' | 'coupaspending' | 'baan_coupa_matched' | null;
  matched: boolean;
} {
  const normalized = value.toLowerCase().trim();
  
  // Check each mapping for synonym match
  for (const [key, mapping] of Object.entries(COMMODITY_NORMALIZATIONS)) {
    if (mapping.synonyms.some(syn => normalized === syn.toLowerCase())) {
      return {
        canonical: mapping.canonical,
        preferredTable: mapping.preferredTable,
        matched: true
      };
    }
  }
  
  // No normalization found - return original value
  return {
    canonical: value,
    preferredTable: null,
    matched: false
  };
}

/**
 * Check if a value is a commodity (not a FIM Account)
 * Helps distinguish "Professional Services" commodity from "Professional Fees" FIM Account
 */
export function isCommodityNotAccount(value: string): boolean {
  const normalized = value.toLowerCase().trim();
  
  // These are accounts, NOT commodities
  const accountPatterns = [
    'professional fees',
    'consulting fees',
    'legal fees',
    'audit fees'
  ];
  
  // Check if it matches account pattern exactly
  const isAccount = accountPatterns.some(pattern => normalized === pattern);
  
  // If matches "Professional Services" exactly, it's a commodity
  const isProfessionalServices = normalized === 'professional services';
  
  return isProfessionalServices || !isAccount;
}

/**
 * Get preferred table for commodity query
 * Used by FactTableRouter to force correct table selection
 */
export function getCommodityPreferredTable(commodity: string): 'baanspending' | 'coupaspending' | 'baan_coupa_matched' | null {
  const result = normalizeCommodity(commodity);
  return result.matched ? result.preferredTable : null;
}
