/**
 * Graph Analyzer
 * 
 * Analyzes supplier networks using entity_relationships
 * Provides supplier-commodity relationship insights
 */

import { Database } from '../../database';

export interface SupplierNetworkNode {
  entity_id: string;
  entity_name: string;
  entity_type: 'supplier' | 'commodity' | 'account' | 'cost_center';
  total_spend: number;
  transaction_count: number;
  connections: number;
}

export interface SupplierRelationship {
  from_entity: string;
  to_entity: string;
  relationship_type: string;
  strength: number; // 0-100 based on frequency and amount
  total_amount: number;
  frequency: number;
}

export interface NetworkAnalysisResult {
  total_nodes: number;
  total_relationships: number;
  key_suppliers: SupplierNetworkNode[];
  key_commodities: SupplierNetworkNode[];
  supplier_commodity_links: SupplierRelationship[];
  network_density: number;
  supplier_concentration: {
    top_3_suppliers_pct: number;
    top_5_suppliers_pct: number;
    herfindahl_index: number;
  };
  insights: string[];
}

export class GraphAnalyzer {
  
  /**
   * Analyze supplier-commodity network for an insight
   */
  static async analyzeSupplierNetwork(params: {
    supplier?: string;
    commodity?: string;
    hfm_entity?: string;
  }): Promise<NetworkAnalysisResult> {
    const conditions: string[] = [];
    const values: any[] = [];
    let paramIndex = 1;

    if (params.supplier) {
      conditions.push(`(entity_from_name ILIKE $${paramIndex} OR entity_to_name ILIKE $${paramIndex})`);
      values.push(`%${params.supplier}%`);
      paramIndex++;
    }

    if (params.commodity) {
      conditions.push(`(entity_from_name ILIKE $${paramIndex} OR entity_to_name ILIKE $${paramIndex})`);
      values.push(`%${params.commodity}%`);
      paramIndex++;
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Get all relationships
    const relationshipsResult = await Database.query(`
      SELECT 
        relationship_type,
        entity_from_type,
        entity_from_name,
        entity_to_type,
        entity_to_name,
        total_amount,
        frequency,
        metadata
      FROM entity_relationships
      ${whereClause}
      ORDER BY total_amount DESC
      LIMIT 100
    `, values);

    const relationships = relationshipsResult.rows;

    // Build network nodes
    const nodes = new Map<string, SupplierNetworkNode>();
    const links: SupplierRelationship[] = [];

    for (const rel of relationships) {
      // Add from_entity node
      const fromKey = `${rel.entity_from_type}:${rel.entity_from_name}`;
      if (!nodes.has(fromKey)) {
        nodes.set(fromKey, {
          entity_id: fromKey,
          entity_name: rel.entity_from_name,
          entity_type: rel.entity_from_type,
          total_spend: 0,
          transaction_count: 0,
          connections: 0
        });
      }

      // Add to_entity node
      const toKey = `${rel.entity_to_type}:${rel.entity_to_name}`;
      if (!nodes.has(toKey)) {
        nodes.set(toKey, {
          entity_id: toKey,
          entity_name: rel.entity_to_name,
          entity_type: rel.entity_to_type,
          total_spend: 0,
          transaction_count: 0,
          connections: 0
        });
      }

      // Update node stats
      const fromNode = nodes.get(fromKey)!;
      fromNode.total_spend += parseFloat(rel.total_amount || 0);
      fromNode.transaction_count += parseInt(rel.frequency || 0);
      fromNode.connections += 1;

      const toNode = nodes.get(toKey)!;
      toNode.connections += 1;

      // Add link
      const strength = Math.min(100, Math.round(
        (parseInt(rel.frequency || 0) / 100) * 50 +
        (parseFloat(rel.total_amount || 0) / 1000000) * 50
      ));

      links.push({
        from_entity: rel.entity_from_name,
        to_entity: rel.entity_to_name,
        relationship_type: rel.relationship_type,
        strength,
        total_amount: parseFloat(rel.total_amount || 0),
        frequency: parseInt(rel.frequency || 0)
      });
    }

    // Extract key suppliers and commodities
    const allNodes = Array.from(nodes.values());
    const suppliers = allNodes
      .filter(n => n.entity_type === 'supplier')
      .sort((a, b) => b.total_spend - a.total_spend)
      .slice(0, 10);

    const commodities = allNodes
      .filter(n => n.entity_type === 'commodity')
      .sort((a, b) => b.total_spend - a.total_spend)
      .slice(0, 10);

    // Calculate network density
    const totalPossibleLinks = allNodes.length * (allNodes.length - 1) / 2;
    const networkDensity = totalPossibleLinks > 0 
      ? (links.length / totalPossibleLinks) * 100 
      : 0;

    // Calculate supplier concentration
    const totalSpend = suppliers.reduce((sum, s) => sum + s.total_spend, 0);
    const top3Spend = suppliers.slice(0, 3).reduce((sum, s) => sum + s.total_spend, 0);
    const top5Spend = suppliers.slice(0, 5).reduce((sum, s) => sum + s.total_spend, 0);

    const top3Pct = totalSpend > 0 ? (top3Spend / totalSpend) * 100 : 0;
    const top5Pct = totalSpend > 0 ? (top5Spend / totalSpend) * 100 : 0;

    // Herfindahl-Hirschman Index (HHI)
    const marketShares = suppliers.map(s => (s.total_spend / totalSpend) * 100);
    const hhi = marketShares.reduce((sum, share) => sum + (share * share), 0);

    // Generate insights
    const insights: string[] = [];

    if (top3Pct > 70) {
      insights.push(`High supplier concentration: Top 3 suppliers represent ${top3Pct.toFixed(1)}% of spend`);
    }

    if (hhi > 2500) {
      insights.push('Highly concentrated supplier base (HHI > 2500) - consider diversification');
    } else if (hhi < 1000) {
      insights.push('Fragmented supplier base (HHI < 1000) - consolidation opportunity');
    }

    if (networkDensity < 20) {
      insights.push('Low network density suggests opportunities for supplier-commodity optimization');
    }

    return {
      total_nodes: allNodes.length,
      total_relationships: links.length,
      key_suppliers: suppliers,
      key_commodities: commodities,
      supplier_commodity_links: links.slice(0, 20),
      network_density: Math.round(networkDensity * 100) / 100,
      supplier_concentration: {
        top_3_suppliers_pct: Math.round(top3Pct * 100) / 100,
        top_5_suppliers_pct: Math.round(top5Pct * 100) / 100,
        herfindahl_index: Math.round(hhi * 100) / 100
      },
      insights
    };
  }

  /**
   * Find related suppliers for a commodity
   */
  static async findRelatedSuppliers(commodity: string, limit: number = 10): Promise<any[]> {
    const result = await Database.query(`
      SELECT 
        entity_from_name as supplier,
        entity_to_name as commodity,
        total_amount,
        frequency,
        metadata
      FROM entity_relationships
      WHERE relationship_type = 'PROVIDES'
        AND entity_to_name ILIKE $1
        AND entity_from_type = 'supplier'
      ORDER BY total_amount DESC
      LIMIT $2
    `, [`%${commodity}%`, limit]);

    return result.rows;
  }

  /**
   * Find related commodities for a supplier
   */
  static async findRelatedCommodities(supplier: string, limit: number = 10): Promise<any[]> {
    const result = await Database.query(`
      SELECT 
        entity_from_name as supplier,
        entity_to_name as commodity,
        total_amount,
        frequency,
        metadata
      FROM entity_relationships
      WHERE relationship_type = 'PROVIDES'
        AND entity_from_name ILIKE $1
        AND entity_to_type = 'commodity'
      ORDER BY total_amount DESC
      LIMIT $2
    `, [`%${supplier}%`, limit]);

    return result.rows;
  }

  /**
   * Validate supplier-commodity relationship exists
   */
  static async validateRelationship(
    supplier: string,
    commodity: string
  ): Promise<{
    exists: boolean;
    strength: number;
    total_amount: number;
    frequency: number;
  }> {
    const result = await Database.query(`
      SELECT 
        total_amount,
        frequency
      FROM entity_relationships
      WHERE relationship_type = 'PROVIDES'
        AND entity_from_name ILIKE $1
        AND entity_to_name ILIKE $2
      LIMIT 1
    `, [`%${supplier}%`, `%${commodity}%`]);

    if (result.rows.length === 0) {
      return {
        exists: false,
        strength: 0,
        total_amount: 0,
        frequency: 0
      };
    }

    const rel = result.rows[0];
    const strength = Math.min(100, Math.round(
      (parseInt(rel.frequency || 0) / 100) * 50 +
      (parseFloat(rel.total_amount || 0) / 1000000) * 50
    ));

    return {
      exists: true,
      strength,
      total_amount: parseFloat(rel.total_amount || 0),
      frequency: parseInt(rel.frequency || 0)
    };
  }

  /**
   * Get supplier diversification score
   */
  static async getSupplierDiversificationScore(commodity: string): Promise<{
    score: number; // 0-100, higher is better
    supplier_count: number;
    hhi: number;
    recommendation: string;
  }> {
    const suppliers = await this.findRelatedSuppliers(commodity, 20);
    
    if (suppliers.length === 0) {
      return {
        score: 0,
        supplier_count: 0,
        hhi: 10000,
        recommendation: 'No suppliers found for this commodity'
      };
    }

    const totalSpend = suppliers.reduce((sum, s) => sum + parseFloat(s.total_amount || 0), 0);
    const marketShares = suppliers.map(s => (parseFloat(s.total_amount || 0) / totalSpend) * 100);
    const hhi = marketShares.reduce((sum, share) => sum + (share * share), 0);

    // Score: lower HHI = higher diversification = higher score
    // HHI ranges: 10000 (monopoly) to ~0 (perfect competition)
    const score = Math.max(0, Math.min(100, 100 - (hhi / 100)));

    let recommendation = '';
    if (hhi > 2500) {
      recommendation = 'Highly concentrated - recommend adding suppliers';
    } else if (hhi < 1000) {
      recommendation = 'Well diversified - consider consolidation for volume discounts';
    } else {
      recommendation = 'Moderately diversified - good balance';
    }

    return {
      score: Math.round(score),
      supplier_count: suppliers.length,
      hhi: Math.round(hhi),
      recommendation
    };
  }
}
