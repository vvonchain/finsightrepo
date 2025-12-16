import { NextRequest, NextResponse } from 'next/server';
import {
  validateInsightComprehensive,
  validateInsightData,
  validateSavings,
  validateReadability,
  validateRecommendations,
  formatValidationResult,
  type InsightDraft,
  type SavingsFormula
} from '@/lib/insight-validation';

/**
 * POST /api/insights/validate
 * 
 * Validates an insight against CFO-grade quality standards
 * 
 * Request body:
 * {
 *   insight: InsightDraft (required)
 *   savingsFormula?: SavingsFormula (optional, required if savings_amount > 0)
 *   validationType?: 'comprehensive' | 'data' | 'savings' | 'readability' | 'recommendations'
 * }
 * 
 * Response:
 * {
 *   valid: boolean
 *   score: number (0-100)
 *   failures: string[]
 *   warnings: string[]
 *   metrics: {
 *     dataGrounding: boolean
 *     savingsValid: boolean
 *     hierarchyValid: boolean
 *     readabilityScore: number
 *     actionableScore: number
 *   }
 *   formatted: string (human-readable validation report)
 * }
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { insight, savingsFormula, validationType = 'comprehensive' } = body;

    if (!insight) {
      return NextResponse.json(
        { error: 'Missing required field: insight' },
        { status: 400 }
      );
    }

    // Validate savings formula is provided if savings amount exists
    if (insight.savings_amount && insight.savings_amount > 0 && !savingsFormula) {
      return NextResponse.json(
        { 
          error: 'Savings formula required when savings_amount is provided',
          hint: 'Include savingsFormula: { baseline, rate, calculation, assumptions, riskFactors, timeframe }' 
        },
        { status: 400 }
      );
    }

    let result;

    switch (validationType) {
      case 'data':
        result = await validateInsightData(insight);
        break;
      
      case 'savings':
        result = validateSavings(insight, savingsFormula);
        break;
      
      case 'readability':
        result = validateReadability(insight);
        break;
      
      case 'recommendations':
        result = validateRecommendations(insight.recommendations || []);
        break;
      
      case 'comprehensive':
      default:
        result = await validateInsightComprehensive(insight, savingsFormula);
        break;
    }

    // Format result for human readability
    const formatted = formatValidationResult(result);

    return NextResponse.json({
      ...result,
      formatted,
      validationType
    });
    
  } catch (error: any) {
    console.error('Insight validation error:', error);
    return NextResponse.json(
      { error: error.message || 'Validation failed' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/insights/validate?id=123
 * 
 * Validates an existing insight from the database
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const insightId = searchParams.get('id');

    if (!insightId) {
      return NextResponse.json(
        { error: 'Missing required parameter: id' },
        { status: 400 }
      );
    }

    // Fetch insight from database
    const { Database } = await import('@/lib/database');
    const result = await Database.query(
      'SELECT * FROM ai_insights WHERE id = $1',
      [parseInt(insightId)]
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        { error: `Insight not found: ${insightId}` },
        { status: 404 }
      );
    }

    const dbInsight = result.rows[0];

    // Convert database insight to InsightDraft format
    const insight: InsightDraft = {
      id: dbInsight.id,
      title: dbInsight.title,
      description: dbInsight.description || dbInsight.impact,
      category: dbInsight.category,
      impact: dbInsight.impact,
      savings_amount: parseFloat(dbInsight.savings_amount || 0),
      savings_percentage: parseFloat(dbInsight.savings_percentage || 0),
      confidence: parseFloat(dbInsight.confidence || 0),
      evidence_sql: dbInsight.evidence_sql || dbInsight.source_query,
      source_data: dbInsight.source_data,
      validation_metrics: dbInsight.validation_metrics,
      recommendations: [] // Would need to parse from database if stored
    };

    // Run comprehensive validation
    const validationResult = await validateInsightComprehensive(insight);
    const formatted = formatValidationResult(validationResult);

    return NextResponse.json({
      insight: {
        id: dbInsight.id,
        title: dbInsight.title,
        category: dbInsight.category
      },
      validation: {
        ...validationResult,
        formatted
      }
    });
    
  } catch (error: any) {
    console.error('Insight validation error:', error);
    return NextResponse.json(
      { error: error.message || 'Validation failed' },
      { status: 500 }
    );
  }
}
