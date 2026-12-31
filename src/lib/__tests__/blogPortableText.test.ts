import {
  estimateReadTimeMinutes,
  markdownToPortableText,
  normalizeCategories,
  normalizeTags,
  portableTextToMarkdown,
  slugifyTitle,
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
})
