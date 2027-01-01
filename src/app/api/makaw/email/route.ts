import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { requireAdminOrMakawKey } from '@/lib/adminAuth'
import { slugifyTitle } from '@/lib/blog-portable-text'
import { emailService } from '@/lib/email'
import {
  listActiveSubscribers,
  listEmailCampaigns,
  listNewsletterSubscribers,
  renderMarkdownToEmailHtml,
  saveEmailCampaignRecord,
} from '@/lib/newsletter-store'

export const dynamic = 'force-dynamic'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function parseEmailList(raw: unknown): string[] {
  const list = Array.isArray(raw)
    ? raw.map((item) => String(item ?? '').trim())
    : typeof raw === 'string'
      ? raw.split(/[,\n;]+/).map((item) => item.trim())
      : []

  const dedup = new Set<string>()
  const result: string[] = []
  for (const addr of list) {
    const lower = addr.toLowerCase()
    if (EMAIL_RE.test(lower) && !dedup.has(lower)) {
      dedup.add(lower)
      result.push(lower)
    }
  }
  return result
}

export async function GET(request: NextRequest) {
  const auth = await requireAdminOrMakawKey(request)
  if (!auth.ok) return auth.response

  try {
    const [allSubs, activeSubs, campaigns] = await Promise.all([
      listNewsletterSubscribers(),
      listActiveSubscribers(),
      listEmailCampaigns(),
    ])
    return NextResponse.json({
      success: true,
      service: 'hexadigitall-makaw-email-bridge',
      activeSubscribersCount: activeSubs.length,
      totalSubscribersCount: allSubs.length,
      recentCampaignsCount: campaigns.length,
    })
  } catch (error) {
    console.error('Makaw email bridge GET error:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Failed to inspect email bridge' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAdminOrMakawKey(request)
  if (!auth.ok) return auth.response

  try {
    const body = await request.json()
    const subject = String(body?.subject ?? body?.title ?? '').trim()
    if (!subject) {
      return NextResponse.json(
        { success: false, error: 'Missing required field: subject (or title)' },
        { status: 400 }
      )
    }

    const bodyMarkdown = String(body?.bodyMarkdown ?? body?.markdown ?? body?.body ?? '').trim()
    if (!bodyMarkdown) {
      return NextResponse.json(
        { success: false, error: 'Missing required field: bodyMarkdown' },
        { status: 400 }
      )
    }

    const rawMode = String(body?.mode || 'test').trim().toLowerCase()
    const mode: 'draft' | 'test' | 'broadcast' =
      rawMode === 'draft' ? 'draft' : rawMode === 'broadcast' ? 'broadcast' : 'test'

    const previewText = typeof body?.previewText === 'string'
      ? body.previewText
      : typeof body?.excerpt === 'string'
        ? body.excerpt
        : undefined
    const coverImageUrl = typeof body?.coverImageUrl === 'string'
      ? body.coverImageUrl
      : typeof body?.imageUrl === 'string'
        ? body.imageUrl
        : undefined
    const ctaLabel = typeof body?.ctaLabel === 'string'
      ? body.ctaLabel
      : typeof body?.cta === 'string'
        ? body.cta
        : undefined
    const ctaUrl = typeof body?.ctaUrl === 'string'
      ? body.ctaUrl
      : typeof body?.targetUrl === 'string'
        ? body.targetUrl
        : 'https://www.hexadigitall.com'

    const id = `email-${slugifyTitle(subject).slice(0, 40)}-${crypto.randomBytes(3).toString('hex')}`
    const now = new Date().toISOString()

    if (mode === 'draft') {
      await saveEmailCampaignRecord({
        id,
        subject,
        previewText,
        mode: 'draft',
        status: 'draft',
        sentCount: 0,
        failedCount: 0,
        recipientCount: 0,
        createdAt: now,
        ctaUrl,
      })

      return NextResponse.json(
        {
          success: true,
          id,
          mode: 'draft',
          status: 'draft',
          recipientCount: 0,
          sentCount: 0,
          failedCount: 0,
          url: 'https://www.hexadigitall.com/admin/blog',
          message: `Saved email campaign draft (${id}).`,
        },
        { status: 201 }
      )
    }

    if (mode === 'test') {
      const parsed = parseEmailList(body?.testEmails)
      const fallback = parseEmailList(process.env.CONTACT_FORM_RECIPIENT_EMAIL || 'info@hexadigitall.com')
      const recipients = (parsed.length > 0 ? parsed : fallback).slice(0, 10)
      if (recipients.length === 0) {
        return NextResponse.json(
          { success: false, error: 'No valid testEmails specified.' },
          { status: 400 }
        )
      }

      const html = renderMarkdownToEmailHtml({
        subject,
        previewText,
        bodyMarkdown,
        coverImageUrl,
        ctaLabel,
        ctaUrl,
      })

      let sentCount = 0
      let failedCount = 0
      for (const recipient of recipients) {
        const sendRes = await emailService.sendEmail({
          to: recipient,
          subject: `[TEST] ${subject}`,
          html,
        })
        if (sendRes.success) sentCount += 1
        else failedCount += 1
      }

      await saveEmailCampaignRecord({
        id,
        subject,
        previewText,
        mode: 'test',
        status: failedCount === 0 ? 'sent_test' : 'partial_test',
        sentCount,
        failedCount,
        recipientCount: recipients.length,
        createdAt: now,
        ctaUrl,
      })

      return NextResponse.json(
        {
          success: sentCount > 0,
          id,
          mode: 'test',
          status: failedCount === 0 ? 'sent_test' : 'partial_test',
          recipientCount: recipients.length,
          sentCount,
          failedCount,
          url: 'https://www.hexadigitall.com/admin/blog',
          message: `Sent [TEST] email to ${sentCount}/${recipients.length} test recipient(s).`,
        },
        { status: sentCount > 0 ? 201 : 502 }
      )
    }

    // Broadcast mode to persisted active subscribers
    const subscribers = await listActiveSubscribers()
    if (subscribers.length === 0) {
      return NextResponse.json(
        {
          success: true,
          id,
          mode: 'broadcast',
          status: 'no_subscribers',
          recipientCount: 0,
          sentCount: 0,
          failedCount: 0,
          url: 'https://www.hexadigitall.com/blog',
          message: 'No active subscribers yet — add subscribers via /blog or send with mode=test.',
        },
        { status: 200 }
      )
    }

    let sentCount = 0
    let failedCount = 0
    for (const sub of subscribers) {
      const unsubUrl = `https://www.hexadigitall.com/api/newsletter/unsubscribe?email=${encodeURIComponent(sub.email)}&token=${encodeURIComponent(sub.unsubscribeToken)}`
      const html = renderMarkdownToEmailHtml({
        subject,
        previewText,
        bodyMarkdown,
        coverImageUrl,
        ctaLabel,
        ctaUrl,
        unsubscribeUrl: unsubUrl,
      })
      const sendRes = await emailService.sendEmail({
        to: sub.email,
        subject,
        html,
      })
      if (sendRes.success) sentCount += 1
      else failedCount += 1
    }

    await saveEmailCampaignRecord({
      id,
      subject,
      previewText,
      mode: 'broadcast',
      status: failedCount === 0 ? 'sent_broadcast' : 'partial_broadcast',
      sentCount,
      failedCount,
      recipientCount: subscribers.length,
      createdAt: now,
      ctaUrl,
    })

    return NextResponse.json(
      {
        success: sentCount > 0,
        id,
        mode: 'broadcast',
        status: failedCount === 0 ? 'sent_broadcast' : 'partial_broadcast',
        recipientCount: subscribers.length,
        sentCount,
        failedCount,
        url: 'https://www.hexadigitall.com/blog',
        message: `Broadcast delivered to ${sentCount}/${subscribers.length} active subscriber(s).`,
      },
      { status: sentCount > 0 ? 201 : 502 }
    )
  } catch (error) {
    console.error('Makaw email bridge POST error:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Failed to process email campaign' },
      { status: 500 }
    )
  }
}
