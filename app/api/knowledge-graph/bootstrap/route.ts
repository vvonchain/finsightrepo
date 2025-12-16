/**
 * API endpoint to bootstrap the Knowledge Graph from eval queries
 */

import { NextResponse } from 'next/server';
import { EvalBootstrapper } from '@/lib/services/eval-bootstrapper';

export async function POST() {
  try {
    console.log('[API] Starting Knowledge Graph bootstrap...');
    
    const result = await EvalBootstrapper.bootstrap();
    
    return NextResponse.json({
      success: true,
      message: 'Knowledge Graph bootstrap completed',
      ...result
    });
    
  } catch (error: any) {
    console.error('[API] Bootstrap error:', error);
    return NextResponse.json(
      { 
        success: false, 
        error: error.message 
      },
      { status: 500 }
    );
  }
}

export async function GET() {
  return NextResponse.json({
    message: 'Use POST to trigger Knowledge Graph bootstrap'
  });
}
