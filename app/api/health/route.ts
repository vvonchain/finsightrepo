import { NextResponse } from 'next/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 5

export async function GET() {
  return NextResponse.json(
    { 
      status: 'ok',
      timestamp: new Date().toISOString(),
      service: 'finsight-platform'
    },
    { status: 200 }
  )
}

export async function HEAD() {
  return new Response(null, { status: 200 })
}
