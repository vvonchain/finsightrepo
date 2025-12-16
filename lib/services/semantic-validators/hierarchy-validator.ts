/**
 * Hierarchy Validator
 * 
 * Validates Entity→Cost Group→Account hierarchy using hierarchy_paths
 * Ensures financial hierarchy consistency in cost savings claims
 */

import { Database } from '../../database';

export interface HierarchyValidationResult {
  is_valid: boolean;
  path_found: boolean;
  confidence: number; // 0-100
  validated_path: {
    hfm_entity?: string;
    hfm_cost_group?: string;
    fim_account?: string;
    account_code?: string;
    cost_center?: string;
    commodity?: string;
    supplier?: string;
  } | null;
  issues: string[];
  path_level: number;
  full_path?: string;
}

export interface BulkHierarchyValidationResult {
  total_paths: number;
  valid_paths: number;
  invalid_paths: number;
  avg_confidence: number;
  paths: HierarchyValidationResult[];
}

export class HierarchyValidator {
  
  /**
   * Validate a complete hierarchy path (Entity → Cost Group → Account)
   */
  static async validateHierarchyPath(params: {
    hfm_entity?: string;
    hfm_cost_group?: string;
    fim_account?: string;
    account_code?: string;
    cost_center?: string;
    commodity?: string;
    supplier?: string;
  }): Promise<HierarchyValidationResult> {
    const issues: string[] = [];
    
    // Build WHERE clause dynamically based on provided parameters
    const conditions: string[] = [];
    const values: any[] = [];
    let paramIndex = 1;

    if (params.hfm_entity) {
      conditions.push(`hfm_entity = $${paramIndex}`);
      values.push(params.hfm_entity);
      paramIndex++;
    }

    if (params.hfm_cost_group) {
      conditions.push(`hfm_cost_group = $${paramIndex}`);
      values.push(params.hfm_cost_group);
      paramIndex++;
    }

    if (params.fim_account) {
      conditions.push(`fim_account = $${paramIndex}`);
      values.push(params.fim_account);
      paramIndex++;
    }

    if (params.account_code) {
      conditions.push(`account_code = $${paramIndex}`);
      values.push(params.account_code);
      paramIndex++;
    }

    if (params.cost_center) {
      conditions.push(`cost_center = $${paramIndex}`);
      values.push(params.cost_center);
      paramIndex++;
    }

    if (params.commodity) {
      conditions.push(`commodity = $${paramIndex}`);
      values.push(params.commodity);
      paramIndex++;
    }

    if (params.supplier) {
      conditions.push(`supplier = $${paramIndex}`);
      values.push(params.supplier);
      paramIndex++;
    }

    if (conditions.length === 0) {
      return {
        is_valid: false,
        path_found: false,
        confidence: 0,
        validated_path: null,
        issues: ['No hierarchy parameters provided'],
        path_level: 0
      };
    }

    // Query hierarchy_paths table
    const query = `
      SELECT 
        path_type,
        full_path,
        path_level,
        path_entities,
        hfm_entity,
        hfm_cost_group,
        fim_account,
        account_code,
        cost_center,
        commodity,
        supplier
      FROM hierarchy_paths
      WHERE ${conditions.join(' AND ')}
      ORDER BY path_level DESC
      LIMIT 1
    `;

    const result = await Database.query(query, values);

    if (result.rows.length === 0) {
      // No matching path found - check individual components
      const componentChecks = await this.validateIndividualComponents(params);
      
      return {
        is_valid: false,
        path_found: false,
        confidence: 0,
        validated_path: null,
        issues: [
          'No matching hierarchy path found in hierarchy_paths table',
          ...componentChecks.issues
        ],
        path_level: 0
      };
    }

    const path = result.rows[0];
    
    // Validate path completeness
    let completeness = 0;
    const expectedFields = Object.keys(params).length;
    const matchedFields = Object.keys(params).filter(key => {
      return path[key] && path[key].toLowerCase() === params[key]?.toLowerCase();
    }).length;

    completeness = (matchedFields / expectedFields) * 100;

    // Validate hierarchy consistency
    if (path.hfm_entity && path.hfm_cost_group && path.fim_account) {
      // Full path validation
      const isConsistent = await this.validateHierarchyConsistency(
        path.hfm_entity,
        path.hfm_cost_group,
        path.fim_account
      );

      if (!isConsistent) {
        issues.push('Hierarchy path exists but may have consistency issues');
      }
    }

    const is_valid = issues.length === 0 && completeness >= 80;

    return {
      is_valid,
      path_found: true,
      confidence: Math.round(completeness),
      validated_path: {
        hfm_entity: path.hfm_entity,
        hfm_cost_group: path.hfm_cost_group,
        fim_account: path.fim_account,
        account_code: path.account_code,
        cost_center: path.cost_center,
        commodity: path.commodity,
        supplier: path.supplier
      },
      issues,
      path_level: path.path_level,
      full_path: path.full_path
    };
  }

  /**
   * Validate individual hierarchy components
   */
  private static async validateIndividualComponents(params: any): Promise<{ issues: string[] }> {
    const issues: string[] = [];

    // Check if entity exists
    if (params.hfm_entity) {
      const entityExists = await Database.query(`
        SELECT COUNT(*) as count 
        FROM hierarchy_paths 
        WHERE hfm_entity = $1
      `, [params.hfm_entity]);

      if (entityExists.rows[0].count === 0) {
        issues.push(`HFM Entity "${params.hfm_entity}" not found in hierarchy`);
      }
    }

    // Check if cost group exists
    if (params.hfm_cost_group) {
      const costGroupExists = await Database.query(`
        SELECT COUNT(*) as count 
        FROM hierarchy_paths 
        WHERE hfm_cost_group = $1
      `, [params.hfm_cost_group]);

      if (costGroupExists.rows[0].count === 0) {
        issues.push(`Cost Group "${params.hfm_cost_group}" not found in hierarchy`);
      }
    }

    return { issues };
  }

  /**
   * Validate hierarchy consistency (Entity → Cost Group → Account)
   */
  private static async validateHierarchyConsistency(
    entity: string,
    costGroup: string,
    account: string
  ): Promise<boolean> {
    // Check if this combination exists in actual data
    const result = await Database.query(`
      SELECT COUNT(*) as count
      FROM coupaspending
      WHERE hfm_entity = $1
        AND hfm_cost_group = $2
        AND fim_account = $3
      LIMIT 1
    `, [entity, costGroup, account]);

    return result.rows[0].count > 0;
  }

  /**
   * Validate multiple hierarchy paths in bulk
   */
  static async validateHierarchiesBulk(
    paths: Array<{
      hfm_entity?: string;
      hfm_cost_group?: string;
      fim_account?: string;
      account_code?: string;
      cost_center?: string;
      commodity?: string;
      supplier?: string;
    }>
  ): Promise<BulkHierarchyValidationResult> {
    const results: HierarchyValidationResult[] = [];

    for (const path of paths) {
      const result = await this.validateHierarchyPath(path);
      results.push(result);
    }

    const validCount = results.filter(r => r.is_valid).length;
    const avgConfidence = results.reduce((sum, r) => sum + r.confidence, 0) / results.length;

    return {
      total_paths: results.length,
      valid_paths: validCount,
      invalid_paths: results.length - validCount,
      avg_confidence: Math.round(avgConfidence),
      paths: results
    };
  }

  /**
   * Get valid hierarchy paths for an entity
   */
  static async getValidPathsForEntity(hfm_entity: string): Promise<any[]> {
    const result = await Database.query(`
      SELECT 
        hfm_entity,
        hfm_cost_group,
        fim_account,
        account_code,
        cost_center,
        full_path,
        path_level
      FROM hierarchy_paths
      WHERE hfm_entity = $1
      ORDER BY path_level DESC
      LIMIT 20
    `, [hfm_entity]);

    return result.rows;
  }

  /**
   * Validate supplier-commodity-entity relationship
   */
  static async validateSupplierCommodityPath(
    supplier: string,
    commodity: string,
    entity?: string
  ): Promise<HierarchyValidationResult> {
    const conditions: string[] = [];
    const values: any[] = [];

    conditions.push('supplier = $1');
    values.push(supplier);

    conditions.push('commodity = $2');
    values.push(commodity);

    if (entity) {
      conditions.push('hfm_entity = $3');
      values.push(entity);
    }

    const query = `
      SELECT 
        supplier,
        commodity,
        hfm_entity,
        path_level,
        full_path
      FROM hierarchy_paths
      WHERE ${conditions.join(' AND ')}
      LIMIT 1
    `;

    const result = await Database.query(query, values);

    if (result.rows.length === 0) {
      return {
        is_valid: false,
        path_found: false,
        confidence: 0,
        validated_path: null,
        issues: ['Supplier-Commodity relationship not found in hierarchy'],
        path_level: 0
      };
    }

    const path = result.rows[0];

    return {
      is_valid: true,
      path_found: true,
      confidence: 100,
      validated_path: {
        supplier: path.supplier,
        commodity: path.commodity,
        hfm_entity: path.hfm_entity
      },
      issues: [],
      path_level: path.path_level,
      full_path: path.full_path
    };
  }
}
