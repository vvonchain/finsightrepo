import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const { chatId, chatTitle, artifacts } = await request.json();

    if (!artifacts || artifacts.length === 0) {
      return NextResponse.json(
        { error: 'No artifacts to email' },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { 
        error: 'Email integration not configured. Please set up Resend or Replit Mail to enable email functionality.',
        needsSetup: true,
        suggestedIntegrations: ['Resend', 'Replit Mail', 'SendGrid']
      },
      { status: 503 }
    );
  } catch (error) {
    console.error('Error emailing artifacts:', error);
    return NextResponse.json(
      { error: 'Failed to email artifacts' },
      { status: 500 }
    );
  }
}
