import { NextResponse } from 'next/server'
import { getCategoryLabel } from '@/lib/blog-portable-text'
import { listPublicPosts } from '@/lib/blog-service'

export const dynamic = 'force-dynamic'

const SITE_ORIGIN = 'https://www.hexadigitall.com'

function escapeXml(value: string): string {
  return (value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function resolveMimeType(url: string): string {
  const lower = url.toLowerCase()
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg'
  if (lower.endsWith('.webp')) return 'image/webp'
  return 'image/png'
}

export async function GET() {
  const posts = await listPublicPosts()
  const lastBuildDate = new Date().toUTCString()

  const itemsXml = posts
    .slice(0, 50)
    .map((post) => {
      const slug = post.slug?.current || post._id
      const link = `${SITE_ORIGIN}/blog/${encodeURIComponent(slug)}`
      const pubDate = Number.isNaN(Date.parse(post.publishedAt))
        ? lastBuildDate
        : new Date(post.publishedAt).toUTCString()
      const description =
        post.excerpt?.trim() ||
        post.seoDescription?.trim() ||
        `Read ${post.title} on the Hexadigitall Blog.`

      const categoriesXml = (post.categories || [])
        .map((c) => `      <category>${escapeXml(getCategoryLabel(c))}</category>`)
        .join('\n')

      const imageUrl = post.mainImageUrl?.trim()
      const mediaXml = imageUrl
        ? `      <media:content url="${escapeXml(imageUrl)}" medium="image" />\n      <enclosure url="${escapeXml(imageUrl)}" type="${resolveMimeType(imageUrl)}" length="0" />`
        : ''

      return [
        '    <item>',
        `      <title>${escapeXml(post.title)}</title>`,
        `      <link>${escapeXml(link)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
        `      <pubDate>${escapeXml(pubDate)}</pubDate>`,
        `      <description>${escapeXml(description)}</description>`,
        categoriesXml,
        mediaXml,
        '    </item>',
      ]
        .filter(Boolean)
        .join('\n')
    })
    .join('\n')

  const rssXml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/">',
    '  <channel>',
    '    <title>Hexadigitall Insights &amp; Tech Guides</title>',
    `    <link>${SITE_ORIGIN}/blog</link>`,
    `    <atom:link href="${SITE_ORIGIN}/blog/rss.xml" rel="self" type="application/rss+xml" />`,
    '    <description>Web engineering, business strategy, digital marketing, and tech guides from Hexadigitall.</description>',
    '    <language>en-us</language>',
    `    <lastBuildDate>${escapeXml(lastBuildDate)}</lastBuildDate>`,
    itemsXml,
    '  </channel>',
    '</rss>',
  ].join('\n')

  return new NextResponse(rssXml, {
    status: 200,
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
    },
  })
}
