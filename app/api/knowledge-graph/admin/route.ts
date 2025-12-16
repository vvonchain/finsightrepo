import { NextRequest, NextResponse } from 'next/server';
import { Database } from '@/lib/database';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const tab = searchParams.get('tab') || 'patterns';
    const status = searchParams.get('status') || 'all';
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '50');
    const offset = (page - 1) * limit;

    let data: any[] = [];
    let total = 0;

    switch (tab) {
      case 'patterns': {
        let whereClause = '';
        const params: any[] = [];
        
        if (status !== 'all') {
          whereClause = 'WHERE status = $1';
          params.push(status);
        }

        const countResult = await Database.query(
          `SELECT COUNT(*) FROM query_patterns ${whereClause}`,
          params
        );
        total = parseInt(countResult.rows[0].count);

        const queryParams = status !== 'all' 
          ? [status, limit, offset]
          : [limit, offset];
        
        const result = await Database.query(`
          SELECT 
            id, pattern_name, natural_language_query,
            intent_category, suggested_sql, required_fields,
            manufacturing_context, 
            COALESCE(status, 'draft') as status,
            created_at, updated_at
          FROM query_patterns
          ${status !== 'all' ? 'WHERE status = $1' : ''}
          ORDER BY updated_at DESC NULLS LAST, created_at DESC
          LIMIT $${status !== 'all' ? '2' : '1'} OFFSET $${status !== 'all' ? '3' : '2'}
        `, queryParams);
        
        data = result.rows;
        break;
      }

      case 'metrics': {
        let whereClause = '';
        const params: any[] = [];
        
        if (status !== 'all') {
          whereClause = 'WHERE status = $1';
          params.push(status);
        }

        const countResult = await Database.query(
          `SELECT COUNT(*) FROM metric_definitions ${whereClause}`,
          params
        );
        total = parseInt(countResult.rows[0]?.count || '0');

        const queryParams = status !== 'all' 
          ? [status, limit, offset]
          : [limit, offset];

        const result = await Database.query(`
          SELECT 
            id, metric_name, display_name, description,
            base_table, aggregation_column, aggregation_function,
            calculation_formula, category, gotchas,
            COALESCE(status, 'active') as status,
            created_at, updated_at
          FROM metric_definitions
          ${status !== 'all' ? 'WHERE status = $1' : ''}
          ORDER BY category, metric_name
          LIMIT $${status !== 'all' ? '2' : '1'} OFFSET $${status !== 'all' ? '3' : '2'}
        `, queryParams);
        
        data = result.rows;
        break;
      }

      case 'join_paths': {
        const countResult = await Database.query(
          `SELECT COUNT(*) FROM join_path_catalog`
        );
        total = parseInt(countResult.rows[0]?.count || '0');

        const result = await Database.query(`
          SELECT 
            id, source_table, target_table,
            join_type, join_condition, usage_count, success_rate,
            is_preferred, COALESCE(status, 'active') as status,
            created_at, updated_at
          FROM join_path_catalog
          ORDER BY is_preferred DESC NULLS LAST, usage_count DESC NULLS LAST, source_table, target_table
          LIMIT $1 OFFSET $2
        `, [limit, offset]);
        
        data = result.rows;
        break;
      }

      case 'rules': {
        let whereClause = '';
        const params: any[] = [];
        
        if (status === 'active') {
          whereClause = 'WHERE is_mandatory = true OR status = $1';
          params.push('active');
        } else if (status === 'inactive') {
          whereClause = 'WHERE is_mandatory = false AND (status IS NULL OR status != $1)';
          params.push('active');
        }

        const countResult = await Database.query(
          `SELECT COUNT(*) FROM query_rules ${whereClause}`,
          params
        );
        total = parseInt(countResult.rows[0]?.count || '0');

        const queryParams = params.length > 0 
          ? [...params, limit, offset]
          : [limit, offset];

        const result = await Database.query(`
          SELECT 
            id, rule_name, description, rule_type,
            applies_to_columns, applies_to_intents,
            condition, action, sql_snippet,
            priority, is_mandatory, 
            COALESCE(status, 'active') as status,
            created_at, updated_at
          FROM query_rules
          ${whereClause}
          ORDER BY priority DESC, rule_name
          LIMIT $${params.length + 1} OFFSET $${params.length + 2}
        `, queryParams);
        
        data = result.rows;
        break;
      }

      case 'history': {
        const success = searchParams.get('success');
        const approved = searchParams.get('approved');
        
        let whereClause = 'WHERE 1=1';
        const params: any[] = [];
        let paramIndex = 1;
        
        if (success === 'true') {
          whereClause += ` AND er.success = true`;
        } else if (success === 'false') {
          whereClause += ` AND er.success = false`;
        }

        const countResult = await Database.query(`
          SELECT COUNT(*) FROM eval_responses er
          JOIN eval_queries eq ON er.query_id = eq.id
          ${whereClause}
        `, params);
        total = parseInt(countResult.rows[0]?.count || '0');

        params.push(limit, offset);

        const result = await Database.query(`
          SELECT 
            er.id,
            eq.query_text as natural_language_query,
            eq.category,
            eq.expected_intent,
            er.response_text,
            er.success as execution_success,
            er.used_strategy,
            er.execution_time_ms,
            er.created_at,
            es.overall_score as judge_overall_score,
            es.accuracy_score,
            es.completeness_score,
            es.judge_reasoning
          FROM eval_responses er
          JOIN eval_queries eq ON er.query_id = eq.id
          LEFT JOIN eval_scores es ON er.id = es.response_id
          ${whereClause}
          ORDER BY er.created_at DESC
          LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
        `, params);
        
        data = result.rows;
        break;
      }

      default:
        return NextResponse.json({ error: 'Invalid tab' }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });

  } catch (error: any) {
    console.error('[Knowledge Graph Admin] GET error:', error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { type, id, updates } = body;

    if (!type || !id || !updates) {
      return NextResponse.json(
        { error: 'Missing required fields: type, id, updates' },
        { status: 400 }
      );
    }

    let tableName: string;
    const allowedFields: string[] = [];

    switch (type) {
      case 'pattern':
        tableName = 'query_patterns';
        allowedFields.push('status', 'pattern_name', 'natural_language_query', 'suggested_sql', 'intent_category');
        break;
      case 'metric':
        tableName = 'metric_definitions';
        allowedFields.push('status', 'display_name', 'description', 'aggregation_function', 'category');
        break;
      case 'join_path':
        tableName = 'join_path_catalog';
        allowedFields.push('status', 'is_preferred', 'join_type', 'join_condition');
        break;
      case 'rule':
        tableName = 'query_rules';
        allowedFields.push('status', 'is_mandatory', 'priority', 'condition', 'action');
        break;
      default:
        return NextResponse.json({ error: 'Invalid type' }, { status: 400 });
    }

    const setClauses: string[] = [];
    const values: any[] = [];
    let paramIndex = 1;

    for (const [key, value] of Object.entries(updates)) {
      if (allowedFields.includes(key)) {
        setClauses.push(`${key} = $${paramIndex}`);
        values.push(value);
        paramIndex++;
      }
    }

    if (setClauses.length === 0) {
      return NextResponse.json(
        { error: 'No valid fields to update' },
        { status: 400 }
      );
    }

    setClauses.push(`updated_at = NOW()`);
    values.push(id);

    await Database.query(
      `UPDATE ${tableName} SET ${setClauses.join(', ')} WHERE id = $${paramIndex}`,
      values
    );

    return NextResponse.json({ success: true });

  } catch (error: any) {
    console.error('[Knowledge Graph Admin] PATCH error:', error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const body = await request.json();
    const { type, id } = body;

    if (!type || !id) {
      return NextResponse.json(
        { error: 'Missing required fields: type, id' },
        { status: 400 }
      );
    }

    let tableName: string;

    switch (type) {
      case 'pattern':
        tableName = 'query_patterns';
        break;
      case 'metric':
        tableName = 'metric_definitions';
        break;
      case 'join_path':
        tableName = 'join_path_catalog';
        break;
      case 'rule':
        tableName = 'query_rules';
        break;
      default:
        return NextResponse.json({ error: 'Invalid type' }, { status: 400 });
    }

    await Database.query(
      `UPDATE ${tableName} SET status = 'deprecated', updated_at = NOW() WHERE id = $1`,
      [id]
    );

    return NextResponse.json({ success: true });

  } catch (error: any) {
    console.error('[Knowledge Graph Admin] DELETE error:', error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}
