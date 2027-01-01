import { NextRequest, NextResponse } from 'next/server'
import { unsubscribeNewsletterEmail } from '@/lib/newsletter-store'

export const dynamic = 'force-dynamic'

function renderHtmlPage(title: string, message: string, ok: boolean): NextResponse {
  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /><title>${title} | Hexadigitall</title></head>
<body style="margin:0;padding:40px 16px;background:#f8fafc;font-family:system-ui,-apple-system,sans-serif;color:#0f172a;">
  <div style="max-width:480px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:28px;text-align:center;">
    <h1 style="margin:0 0 10px;font-size:22px;color:${ok ? '#0A4D68' : '#b91c1c'};">${title}</h1>
    <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#475569;">${message}</p>
    <a href="https://www.hexadigitall.com/blog" style="display:inline-block;padding:10px 18px;background:#0A4D68;color:#fff;text-decoration:none;border-radius:10px;font-weight:600;font-size:14px;">Back to Hexadigitall Blog</a>
  </div>
</body>
</html>`
  return new NextResponse(html, {
    status: ok ? 200 : 400,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  })
}

export async function GET(request: NextRequest) {
  const email = request.nextUrl.searchParams.get('email') || ''
  const token = request.nextUrl.searchParams.get('token') || ''
  const res = await unsubscribeNewsletterEmail(email, token)
  if (!res.ok) {
    return renderHtmlPage('Unsubscribe Link Invalid', res.reason || 'Could not verify unsubscribe request.', false)
  }
  return renderHtmlPage(
    'You Have Unsubscribed',
    `${email} has been removed from future Hexadigitall newsletter emails.`,
    true
  )
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const email = String(body?.email || '')
    const token = String(body?.token || '')
    const res = await unsubscribeNewsletterEmail(email, token)
    if (!res.ok) {
      return NextResponse.json({ success: false, error: res.reason }, { status: 400 })
    }
    return NextResponse.json({ success: true, email })
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid request body' }, { status: 400 })
  }
}
