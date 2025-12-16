import { NextRequest, NextResponse } from 'next/server';
import { InsightRenumberingService } from '@/lib/services/insight-renumbering-service';

export async function POST(req: NextRequest) {
  try {
    const result = await InsightRenumberingService.executeRenumbering();
    
    return NextResponse.json(result);
  } catch (error) {
    console.error('Renumbering error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const action = searchParams.get('action');

    if (action === 'mapping') {
      const mapping = await InsightRenumberingService.generateIdMapping();
      return NextResponse.json({ success: true, mapping });
    }

    if (action === 'top10') {
      const top10 = await InsightRenumberingService.getTop10();
      return NextResponse.json({ success: true, top10 });
    }

    return NextResponse.json(
      { error: 'Invalid action parameter' },
      { status: 400 }
    );
  } catch (error) {
    console.error('Error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
