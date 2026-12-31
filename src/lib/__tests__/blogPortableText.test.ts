import {
  estimateReadTimeMinutes,
  getCategoryLabel,
  markdownToPortableText,
  normalizeCategories,
  normalizeTags,
  portableTextToMarkdown,
  slugifyTitle,
  stripDuplicateLeadingH1,
} from '@/lib/blog-portable-text'

describe('blog-portable-text engine', () => {
  it('slugifies titles cleanly and safely', () => {
    expect(slugifyTitle('Architecting Cloud Landing Zones in 2027!')).toBe(
      'architecting-cloud-landing-zones-in-2027'
    )
    expect(slugifyTitle('   ')).toBe('untitled-post')
  })

  it('estimates read time at 220 WPM with 1 minute minimum', () => {
    expect(estimateReadTimeMinutes('Short post')).toBe(1)
    expect(estimateReadTimeMinutes(new Array(450).fill('cloud').join(' '))).toBe(3)
  })

  it('normalizes friendly category labels and deduplicates values', () => {
    expect(normalizeCategories(['Tech Teaching', 'Marketing Tips', 'tech', 'Custom Ops'])).toEqual([
      'tech',
      'marketing',
      'custom-ops',
    ])
    expect(normalizeCategories('Business Decisions, Content Strategy')).toEqual(['business', 'content'])
  })

  it('normalizes comma and hashtag-delimited tags cleanly', () => {
    expect(normalizeTags('#Cloud #DevOps #cloud, Architecture')).toEqual([
      'Cloud',
      'DevOps',
      'Architecture',
    ])
  })

  it('converts rich Markdown into Sanity Portable Text blocks and round-trips back to Markdown', () => {
    const sampleMd = [
      '## Launch Strategy',
      '',
      'Read our **verified** [launch guide](https://hexadigitall.com/courses) with `terraform` scripts and *real* case studies.',
      '',
      '> Ship directly from Hexadigitall Admin or Makaw Creator Studio.',
      '',
      '- Multi-account AWS baseline',
      '- Automated budget guardrails',
      '',
      '1. Audit IAM permissions',
      '2. Enable CloudTrail logging',
      '',
      '![Architecture Diagram](https://cdn.sanity.io/images/puzezel0/production/diagram.png)',
      '',
      '```ts',
      'export const ready = true;',
      '```',
      '',
      '---',
    ].join('\n')

    const blocks = markdownToPortableText(sampleMd)
    expect(blocks.some((b) => b._type === 'block' && b.style === 'h2')).toBe(true)
    expect(blocks.some((b) => b._type === 'block' && b.style === 'blockquote')).toBe(true)
    expect(blocks.some((b) => b._type === 'block' && b.listItem === 'bullet')).toBe(true)
    expect(blocks.some((b) => b._type === 'block' && b.listItem === 'number')).toBe(true)
    expect(blocks.some((b) => b._type === 'externalImage')).toBe(true)
    expect(blocks.some((b) => b._type === 'codeBlock' && b.language === 'ts')).toBe(true)
    expect(blocks.some((b) => b._type === 'divider')).toBe(true)

    const linkBlock = blocks.find(
      (b) => b._type === 'block' && Array.isArray(b.markDefs) && b.markDefs.length > 0
    )
    expect(linkBlock).toBeDefined()
    if (linkBlock && linkBlock._type === 'block') {
      expect(linkBlock.markDefs[0].href).toBe('https://hexadigitall.com/courses')
    }

    const roundTrip = portableTextToMarkdown(blocks)
    expect(roundTrip).toContain('## Launch Strategy')
    expect(roundTrip).toContain('**verified**')
    expect(roundTrip).toContain('[launch guide](https://hexadigitall.com/courses)')
    expect(roundTrip).toContain('> Ship directly from Hexadigitall Admin or Makaw Creator Studio.')
    expect(roundTrip).toContain('- Multi-account AWS baseline')
    expect(roundTrip).toContain('1. Audit IAM permissions')
    expect(roundTrip).toContain('2. Enable CloudTrail logging')
    expect(roundTrip).toContain('![Architecture Diagram](https://cdn.sanity.io/images/puzezel0/production/diagram.png)')
    expect(roundTrip).toContain('```ts\nexport const ready = true;\n```')
    expect(roundTrip).toContain('---')
  })

  it('normalizes WinUI CR-only line endings, nested lists, nested bold links, GFM tables, and duplicate leading H1', () => {
    const crMarkdown = [
      '# How to Create a Professional Website in Nigeria (2027 Guide)',
      '',
      'Intro with snake_case_identifier preserved.',
      '',
      '## Chapter 1: Planning',
      '',
      '*   **Define Goals:** Clarity matters.',
      '    *   *Landing Page:* Focused conversion.',
      '',
      '1.  **Step One:** Scope',
      '',
      '| Tier | Price |',
      '| --- | --- |',
      '| Landing Page | $299 |',
      '',
      '**Start at [Hexadigitall](https://hexadigitall.com)**',
    ].join('\r')

    const cleaned = stripDuplicateLeadingH1(
      crMarkdown,
      'How to Create a Professional Website in Nigeria (2027 Guide)'
    )
    expect(cleaned.startsWith('# How to Create')).toBe(false)
    expect(cleaned.startsWith('Intro with')).toBe(true)

    expect(
      stripDuplicateLeadingH1('# Different Heading\rBody', 'Expected Title').startsWith('# Different Heading')
    ).toBe(true)

    const blocks = markdownToPortableText(cleaned)
    expect(blocks.some((b) => b._type === 'block' && b.style === 'h2')).toBe(true)
    const nestedBullet = blocks.find(
      (b) => b._type === 'block' && b.listItem === 'bullet' && b.level === 2
    )
    expect(nestedBullet).toBeDefined()
    expect(blocks.some((b) => b._type === 'block' && b.listItem === 'number' && b.level === 1)).toBe(true)

    const snakeBlock = blocks.find(
      (b) =>
        b._type === 'block' &&
        b.children.some((s) => s.text.includes('snake_case_identifier'))
    )
    expect(snakeBlock && snakeBlock._type === 'block' ? snakeBlock.children.every((s) => !s.marks.includes('em')) : false).toBe(true)

    const boldLinkBlock = blocks.find(
      (b) => b._type === 'block' && Array.isArray(b.markDefs) && b.markDefs.length > 0
    )
    expect(boldLinkBlock).toBeDefined()
    if (boldLinkBlock && boldLinkBlock._type === 'block') {
      const linkSpan = boldLinkBlock.children.find((s) => s.text === 'Hexadigitall')
      expect(linkSpan?.marks).toContain('strong')
      expect(linkSpan?.marks).toContain(boldLinkBlock.markDefs[0]._key)
    }

    const tableBlock = blocks.find((b) => b._type === 'tableBlock')
    expect(tableBlock).toBeDefined()
    if (tableBlock && tableBlock._type === 'tableBlock') {
      expect(tableBlock.headers).toEqual(['Tier', 'Price'])
      expect(tableBlock.rows).toEqual([['Landing Page', '$299']])
    }

    const roundTrip = portableTextToMarkdown(blocks)
    expect(roundTrip).toContain('## Chapter 1: Planning')
    expect(roundTrip).toContain('  - *Landing Page:* Focused conversion.')
    expect(roundTrip).toContain('| Tier | Price |')
  })

  it('maps web/business/marketing slug categories to friendly labels', () => {
    expect(normalizeCategories(['Web Development', 'Business Strategy', 'Digital Marketing'])).toEqual([
      'tech',
      'business',
      'marketing',
    ])
    expect(getCategoryLabel('tech')).toBe('Tech Teaching')
    expect(getCategoryLabel('custom-topic')).toBe('Custom Topic')
  })
})
