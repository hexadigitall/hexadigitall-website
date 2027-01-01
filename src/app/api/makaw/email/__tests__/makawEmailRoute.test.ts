/**
 * @jest-environment node
 */
import { NextRequest, NextResponse } from 'next/server'

const mockRequireAdminOrMakawKey = jest.fn()
const mockSendEmail = jest.fn()
const mockListAllSubs = jest.fn()
const mockListActiveSubs = jest.fn()
const mockListCampaigns = jest.fn()
const mockSaveCampaign = jest.fn()

jest.mock('@/lib/adminAuth', () => ({
  requireAdminOrMakawKey: (...args: unknown[]) => mockRequireAdminOrMakawKey(...args),
}))

jest.mock('@/lib/email', () => ({
  emailService: {
    sendEmail: (...args: unknown[]) => mockSendEmail(...args),
  },
}))

jest.mock('@/lib/newsletter-store', () => {
  const actual = jest.requireActual('@/lib/newsletter-store')
  return {
    ...actual,
    listNewsletterSubscribers: (...args: unknown[]) => mockListAllSubs(...args),
    listActiveSubscribers: (...args: unknown[]) => mockListActiveSubs(...args),
    listEmailCampaigns: (...args: unknown[]) => mockListCampaigns(...args),
    saveEmailCampaignRecord: (...args: unknown[]) => mockSaveCampaign(...args),
  }
})

import { GET, POST } from '@/app/api/makaw/email/route'
import { renderMarkdownToEmailHtml } from '@/lib/newsletter-store'

describe('/api/makaw/email bridge route', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockSaveCampaign.mockImplementation(async (rec: unknown) => rec)
  })

  it('rejects unauthenticated requests with 401', async () => {
    mockRequireAdminOrMakawKey.mockResolvedValue({
      ok: false,
      response: NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 }),
    })

    const res = await POST(
      new NextRequest('http://localhost:3000/api/makaw/email', {
        method: 'POST',
        body: JSON.stringify({ subject: 'Test' }),
      })
    )
    expect(res.status).toBe(401)
  })

  it('returns subscriber stats on GET and saves draft without emailing in draft mode', async () => {
    mockRequireAdminOrMakawKey.mockResolvedValue({ ok: true, via: 'api_key' })
    mockListAllSubs.mockResolvedValue([{ id: '1' }, { id: '2' }])
    mockListActiveSubs.mockResolvedValue([{ id: '1' }])
    mockListCampaigns.mockResolvedValue([{ id: 'c1' }])

    const getRes = await GET(new NextRequest('http://localhost:3000/api/makaw/email'))
    const getJson = await getRes.json()
    expect(getRes.status).toBe(200)
    expect(getJson.service).toBe('hexadigitall-makaw-email-bridge')
    expect(getJson.activeSubscribersCount).toBe(1)

    const draftRes = await POST(
      new NextRequest('http://localhost:3000/api/makaw/email', {
        method: 'POST',
        body: JSON.stringify({
          mode: 'draft',
          subject: '2027 Web Launch Playbook',
          bodyMarkdown: '## Inside\n- Paystack readiness',
        }),
      })
    )
    const draftJson = await draftRes.json()
    expect(draftRes.status).toBe(201)
    expect(draftJson.mode).toBe('draft')
    expect(mockSendEmail).not.toHaveBeenCalled()
    expect(mockSaveCampaign).toHaveBeenCalledTimes(1)
  })

  it('sends [TEST] formatted email to specified testEmails in test mode', async () => {
    mockRequireAdminOrMakawKey.mockResolvedValue({ ok: true, via: 'api_key' })
    mockSendEmail.mockResolvedValue({ success: true, message: 'ok' })

    const res = await POST(
      new NextRequest('http://localhost:3000/api/makaw/email', {
        method: 'POST',
        body: JSON.stringify({
          mode: 'test',
          subject: 'Lagos SME Launch Guide',
          bodyMarkdown: '## Chapter 1\n**Build fast** websites.',
          ctaLabel: 'Start Project',
          ctaUrl: 'https://hexadigitall.com/services/web-and-mobile-software-development',
          testEmails: ['founder@hexadigitall.com', 'qa@hexadigitall.com'],
        }),
      })
    )
    const json = await res.json()
    expect(res.status).toBe(201)
    expect(json.sentCount).toBe(2)
    expect(mockSendEmail).toHaveBeenCalledTimes(2)
    expect(mockSendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'founder@hexadigitall.com',
        subject: '[TEST] Lagos SME Launch Guide',
      })
    )
  })

  it('sends personalized unsubscribe links to active subscribers in broadcast mode', async () => {
    mockRequireAdminOrMakawKey.mockResolvedValue({ ok: true, via: 'api_key' })
    mockSendEmail.mockResolvedValue({ success: true, message: 'ok' })
    mockListActiveSubs.mockResolvedValue([
      {
        id: 'sub-1',
        email: 'reader@example.com',
        unsubscribeToken: 'tok-abc-123',
        status: 'active',
        source: 'blog:guide',
        subscribedAt: '2027-01-01T00:00:00.000Z',
        updatedAt: '2027-01-01T00:00:00.000Z',
        tags: [],
      },
    ])

    const res = await POST(
      new NextRequest('http://localhost:3000/api/makaw/email', {
        method: 'POST',
        body: JSON.stringify({
          mode: 'broadcast',
          subject: 'Weekly Hexadigitall Brief',
          bodyMarkdown: 'New **2027 Website Guide** is live.',
          ctaUrl: 'https://www.hexadigitall.com/blog',
        }),
      })
    )
    const json = await res.json()
    expect(res.status).toBe(201)
    expect(json.sentCount).toBe(1)
    expect(mockSendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'reader@example.com',
        subject: 'Weekly Hexadigitall Brief',
        html: expect.stringContaining('tok-abc-123'),
      })
    )
  })

  it('renders email HTML with headings, GFM table, CTA, and unsubscribe footer', () => {
    const html = renderMarkdownToEmailHtml({
      subject: 'Pricing Breakdown',
      bodyMarkdown: '## Tiers\n\n| Tier | Price |\n| --- | --- |\n| Landing | $299 |',
      ctaLabel: 'Book Consultation',
      ctaUrl: 'https://hexadigitall.com',
      unsubscribeUrl: 'https://www.hexadigitall.com/api/newsletter/unsubscribe?email=a@b.com&token=xyz',
    })
    expect(html).toContain('<h2')
    expect(html).toContain('<table')
    expect(html).toContain('Book Consultation')
    expect(html).toContain('token=xyz')
  })
})
