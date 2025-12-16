export interface EvidenceMetrics {
  totalEvidenceSpend: number;
  annualizedBaseline: number;
  supplierCount: number;
  transactionCount: number;
  topSuppliers: Array<{ name: string; spend: number }>;
  topCommodities: Array<{ name: string; spend: number }>;
  timePeriod: string;
  fiscalYears: number[];
  costCenters: string[];
  costGroups: string[];
  hfmEntities: string[];
}

interface EvidenceRecord {
  supplier?: string;
  baan_supplier?: string;
  commodity?: string;
  baan_commodity?: string;
  reporting_total?: string | number;
  baan_reporting_total?: string | number;
  amount?: string | number;
  coupa_amount?: string | number;
  total_spend?: string | number;
  year?: number;
  fiscal_year_number?: number;
  cost_center?: string;
  coupa_cost_center?: string;
  hfm_cost_group?: string;
  coupa_hfm_cost_group?: string;
  hfm_entity?: string;
  coupa_hfm_entity?: string;
  [key: string]: any;
}

export class MetricAlignmentService {
  private static stripSupplierSuffix(supplier: string | undefined): string {
    if (!supplier) return 'UNKNOWN';
    return supplier.replace(/_US_\d+$/, '').trim();
  }

  private static parseNumber(value: any): number {
    if (value === null || value === undefined) return 0;
    if (typeof value === 'number') return value;
    if (typeof value === 'string') {
      const cleaned = value.replace(/[$,]/g, '');
      const parsed = parseFloat(cleaned);
      return isNaN(parsed) ? 0 : parsed;
    }
    return 0;
  }

  private static parseEvidenceData(evidenceDataJson: any): EvidenceRecord[] {
    if (!evidenceDataJson) return [];

    try {
      let parsed = evidenceDataJson;
      
      if (typeof evidenceDataJson === 'string') {
        parsed = JSON.parse(evidenceDataJson);
      }

      if (Array.isArray(parsed)) {
        return parsed;
      }

      if (typeof parsed === 'object' && parsed.data && Array.isArray(parsed.data)) {
        return parsed.data;
      }

      return [];
    } catch (error) {
      console.error('Error parsing evidence data:', error);
      return [];
    }
  }

  public static calculateMetrics(
    evidenceDataJson: any,
    annualizedBaseline?: number | string
  ): EvidenceMetrics {
    const evidenceRecords = this.parseEvidenceData(evidenceDataJson);
    
    if (evidenceRecords.length === 0) {
      return {
        totalEvidenceSpend: 0,
        annualizedBaseline: this.parseNumber(annualizedBaseline),
        supplierCount: 0,
        transactionCount: 0,
        topSuppliers: [],
        topCommodities: [],
        timePeriod: 'N/A',
        fiscalYears: [],
        costCenters: [],
        costGroups: [],
        hfmEntities: []
      };
    }

    const supplierSpending: Record<string, number> = {};
    const commoditySpending: Record<string, number> = {};
    const fiscalYears = new Set<number>();
    const costCenters = new Set<string>();
    const costGroups = new Set<string>();
    const hfmEntities = new Set<string>();
    let totalEvidenceSpend = 0;

    evidenceRecords.forEach(record => {
      const supplier = this.stripSupplierSuffix(record.supplier || record.baan_supplier);
      const spendAmount = this.parseNumber(
        record.reporting_total || 
        record.baan_reporting_total || 
        record.amount || 
        record.coupa_amount || 
        record.total_spend
      );

      if (supplier && supplier !== 'UNKNOWN') {
        supplierSpending[supplier] = (supplierSpending[supplier] || 0) + spendAmount;
      }

      const commodity = record.commodity || record.baan_commodity;
      if (commodity && commodity.trim()) {
        commoditySpending[commodity.trim()] = (commoditySpending[commodity.trim()] || 0) + spendAmount;
      }

      totalEvidenceSpend += spendAmount;

      const year = record.year || record.fiscal_year_number;
      if (typeof year === 'number' && year > 0) {
        fiscalYears.add(year);
      }

      const costCenter = record.cost_center || record.coupa_cost_center;
      if (costCenter && costCenter.trim()) {
        costCenters.add(costCenter.trim());
      }

      const costGroup = record.hfm_cost_group || record.coupa_hfm_cost_group;
      if (costGroup && costGroup.trim()) {
        costGroups.add(costGroup.trim());
      }

      const entity = record.hfm_entity || record.coupa_hfm_entity;
      if (entity && entity.trim()) {
        hfmEntities.add(entity.trim());
      }
    });

    const topSuppliers = Object.entries(supplierSpending)
      .map(([name, spend]) => ({ name, spend }))
      .sort((a, b) => b.spend - a.spend)
      .slice(0, 10);

    const topCommodities = Object.entries(commoditySpending)
      .map(([name, spend]) => ({ name, spend }))
      .sort((a, b) => b.spend - a.spend)
      .slice(0, 5);

    const fiscalYearsArray = Array.from(fiscalYears).sort();
    const timePeriod = fiscalYearsArray.length === 0 
      ? 'N/A'
      : fiscalYearsArray.length === 1 
        ? `FY${fiscalYearsArray[0]}`
        : `FY${fiscalYearsArray[0]}-${fiscalYearsArray[fiscalYearsArray.length - 1]}`;

    const parsedAnnualizedBaseline = this.parseNumber(annualizedBaseline);

    return {
      totalEvidenceSpend,
      annualizedBaseline: parsedAnnualizedBaseline > 0 ? parsedAnnualizedBaseline : totalEvidenceSpend / (fiscalYearsArray.length || 1),
      supplierCount: Object.keys(supplierSpending).length,
      transactionCount: evidenceRecords.length,
      topSuppliers,
      topCommodities,
      timePeriod,
      fiscalYears: fiscalYearsArray,
      costCenters: Array.from(costCenters).sort(),
      costGroups: Array.from(costGroups).sort(),
      hfmEntities: Array.from(hfmEntities).sort()
    };
  }

  public static formatCurrency(amount: number): string {
    if (amount >= 1000000) {
      return `$${(amount / 1000000).toFixed(2)}M`;
    } else if (amount >= 1000) {
      return `$${(amount / 1000).toFixed(0)}k`;
    }
    return `$${amount.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  }

  public static generateMetricsSummary(metrics: EvidenceMetrics): string {
    const lines: string[] = [];
    
    lines.push('EVIDENCE METRICS SUMMARY');
    lines.push('='.repeat(80));
    lines.push(`Total Evidence Spend:    ${this.formatCurrency(metrics.totalEvidenceSpend)}`);
    lines.push(`Annualized Baseline:     ${this.formatCurrency(metrics.annualizedBaseline)}`);
    lines.push(`Time Period:             ${metrics.timePeriod}`);
    lines.push(`Supplier Count:          ${metrics.supplierCount}`);
    lines.push(`Transaction Count:       ${metrics.transactionCount.toLocaleString()}`);
    lines.push('');
    
    if (metrics.topSuppliers.length > 0) {
      lines.push('Top 5 Suppliers:');
      metrics.topSuppliers.slice(0, 5).forEach((supplier, idx) => {
        lines.push(`  ${idx + 1}. ${supplier.name}: ${this.formatCurrency(supplier.spend)}`);
      });
      lines.push('');
    }

    if (metrics.hfmEntities.length > 0) {
      lines.push(`HFM Entities: ${metrics.hfmEntities.join(', ')}`);
    }

    if (metrics.costGroups.length > 0) {
      lines.push(`Cost Groups: ${metrics.costGroups.slice(0, 5).join(', ')}${metrics.costGroups.length > 5 ? ` (+${metrics.costGroups.length - 5} more)` : ''}`);
    }

    if (metrics.costCenters.length > 0) {
      lines.push(`Cost Centers: ${metrics.costCenters.slice(0, 10).join(', ')}${metrics.costCenters.length > 10 ? ` (+${metrics.costCenters.length - 10} more)` : ''}`);
    }

    return lines.join('\n');
  }
}
