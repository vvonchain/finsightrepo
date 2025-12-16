import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/dal';
import { InsightEvidenceRegenerator } from '@/lib/services/insight-evidence-regenerator';

export async function POST(req: Request) {
  try {
    await requireAuth();
    
    const body = await req.json();
    const { insightId } = body;
    
    if (!insightId) {
      return NextResponse.json(
        { success: false, error: 'insightId required' },
        { status: 400 }
      );
    }
    
    console.log(`[Admin] Regenerating insight #${insightId}...`);
    
    const result = await InsightEvidenceRegenerator.regenerateInsightEvidence(insightId);
    
    return NextResponse.json({
      success: true,
      message: `Insight #${insightId} regenerated successfully`,
      result
    });
    
  } catch (error) {
    console.error('[Admin] Regenerate error:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Regeneration failed' },
      { status: 500 }
    );
  }
}
