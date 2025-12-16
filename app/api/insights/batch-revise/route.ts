import { NextResponse } from 'next/server';
import { InsightRevisionService } from '@/lib/services/insight-revision-service';

export async function POST(request: Request) {
  try {
    const { insightIds, reviseAll } = await request.json();
    
    let result;
    
    if (reviseAll) {
      console.log('🚀 Revising all insights that need correction...');
      result = await InsightRevisionService.reviseAllNeedingCorrection();
    } else if (insightIds && Array.isArray(insightIds)) {
      console.log(`🚀 Revising ${insightIds.length} specific insights...`);
      result = await InsightRevisionService.batchReviseInsights(insightIds);
    } else {
      return NextResponse.json(
        { error: 'Must provide either insightIds array or reviseAll flag' },
        { status: 400 }
      );
    }
    
    return NextResponse.json({
      success: true,
      ...result
    });
  } catch (error) {
    console.error('Batch revision error:', error);
    return NextResponse.json(
      { 
        error: 'Failed to revise insights', 
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}
