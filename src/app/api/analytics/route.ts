import { NextRequest, NextResponse } from 'next/server'
import { writeClient } from '@/sanity/client'

export async function POST(request: NextRequest) {
  try {
    // Sanity analytics event ingestion is opt-in so automated page-view traffic
    // does not exhaust Sanity's 10,000-document quota (GA4 via NEXT_PUBLIC_GA_ID stays active).
    if (process.env.ENABLE_SANITY_ANALYTICS !== 'true') {
      return NextResponse.json({ success: true, stored: 'disabled' })
    }

    const data = await request.json()

    // Create analytics event in Sanity
    await writeClient.create({
      _type: 'analyticsEvent',
      ...data,
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Analytics error:', error)
    // Don't fail the request - analytics should be non-blocking
    return NextResponse.json({ success: false }, { status: 200 })
  }
}
