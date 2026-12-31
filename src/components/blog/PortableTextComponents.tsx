import React, { type ComponentProps } from 'react'
import Image from 'next/image'
import { PortableText } from '@portabletext/react'
import { urlFor } from '@/sanity/imageUrlBuilder'

type PortableComponents = NonNullable<ComponentProps<typeof PortableText>['components']>

interface BlockChildrenProps {
  children?: React.ReactNode
}

interface LinkMarkValue {
  href?: string
}

interface CodeBlockValue {
  language?: string
  code?: string
}

interface TableBlockValue {
  headers?: string[]
  rows?: string[][]
}

interface ExternalImageValue {
  url?: string
  alt?: string
}

interface SanityImageValue {
  alt?: string
  caption?: string
  asset?: {
    url?: string
    _ref?: string
    _id?: string
  }
}

export const blogPortableTextComponents: PortableComponents = {
  block: {
    h1: ({ children }: BlockChildrenProps) => (
      <h1 className="text-3xl md:text-4xl font-bold font-heading text-gray-900 dark:text-slate-100 mt-10 mb-4 leading-tight">
        {children}
      </h1>
    ),
    h2: ({ children }: BlockChildrenProps) => (
      <h2 className="text-2xl md:text-[1.75rem] font-bold font-heading text-gray-900 dark:text-slate-100 mt-10 mb-4 pb-2 border-b border-gray-100 dark:border-slate-800 leading-snug">
        {children}
      </h2>
    ),
    h3: ({ children }: BlockChildrenProps) => (
      <h3 className="text-xl md:text-[1.35rem] font-semibold font-heading text-gray-900 dark:text-slate-100 mt-7 mb-2.5 leading-snug">
        {children}
      </h3>
    ),
    h4: ({ children }: BlockChildrenProps) => (
      <h4 className="text-lg font-semibold font-heading text-gray-900 dark:text-slate-100 mt-6 mb-2">
        {children}
      </h4>
    ),
    blockquote: ({ children }: BlockChildrenProps) => (
      <blockquote className="my-6 border-l-4 border-primary dark:border-cyan-400 bg-gray-50 dark:bg-slate-800/60 pl-5 pr-4 py-3 italic text-gray-700 dark:text-slate-200 rounded-r-lg">
        {children}
      </blockquote>
    ),
    normal: ({ children }: BlockChildrenProps) => (
      <p className="my-4 text-[17px] leading-[1.8] text-gray-700 dark:text-slate-300">
        {children}
      </p>
    ),
  },
  list: {
    bullet: ({ children }: BlockChildrenProps) => (
      <ul className="my-4 list-disc pl-6 space-y-2 text-[17px] leading-[1.75] text-gray-700 dark:text-slate-300 [&_ul]:my-2 [&_ul]:list-[circle] [&_ul]:pl-6 [&_ol]:my-2">
        {children}
      </ul>
    ),
    number: ({ children }: BlockChildrenProps) => (
      <ol className="my-4 list-decimal pl-6 space-y-2 text-[17px] leading-[1.75] text-gray-700 dark:text-slate-300 [&_ol]:my-2 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-6">
        {children}
      </ol>
    ),
  },
  listItem: {
    bullet: ({ children }: BlockChildrenProps) => <li className="pl-1">{children}</li>,
    number: ({ children }: BlockChildrenProps) => <li className="pl-1">{children}</li>,
  },
  marks: {
    strong: ({ children }: BlockChildrenProps) => (
      <strong className="font-semibold text-gray-900 dark:text-slate-100">{children}</strong>
    ),
    em: ({ children }: BlockChildrenProps) => <em className="italic">{children}</em>,
    code: ({ children }: BlockChildrenProps) => (
      <code className="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-slate-800 text-pink-700 dark:text-cyan-300 font-mono text-sm">
        {children}
      </code>
    ),
    link: ({ value, children }: { value?: LinkMarkValue; children?: React.ReactNode }) => {
      const href = typeof value?.href === 'string' ? value.href : '#'
      const isExternal = /^https?:\/\//i.test(href)
      return (
        <a
          href={href}
          target={isExternal ? '_blank' : undefined}
          rel={isExternal ? 'noopener noreferrer' : undefined}
          className="text-primary dark:text-cyan-400 underline underline-offset-2 hover:opacity-85 font-medium"
        >
          {children}
        </a>
      )
    },
  },
  types: {
    codeBlock: ({ value }: { value?: CodeBlockValue }) => {
      const code = typeof value?.code === 'string' ? value.code : ''
      const language = typeof value?.language === 'string' && value.language ? value.language : 'text'
      return (
        <div className="my-6 rounded-xl overflow-hidden border border-slate-700 bg-slate-950 text-slate-100 shadow-sm">
          <div className="px-4 py-1.5 text-xs uppercase tracking-wider text-slate-400 bg-slate-900 border-b border-slate-800 font-mono">
            {language}
          </div>
          <pre className="p-4 overflow-x-auto text-sm leading-relaxed font-mono">
            <code>{code}</code>
          </pre>
        </div>
      )
    },
    externalImage: ({ value }: { value?: ExternalImageValue }) => {
      const url = typeof value?.url === 'string' ? value.url : ''
      if (!url) return null
      const alt = typeof value?.alt === 'string' && value.alt ? value.alt : 'Article image'
      return (
        <figure className="my-8">
          <div className="relative w-full overflow-hidden rounded-xl border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt={alt} className="w-full h-auto object-cover max-h-[540px]" loading="lazy" />
          </div>
          {value?.alt && (
            <figcaption className="mt-2 text-center text-xs text-gray-500 dark:text-slate-400">
              {value.alt}
            </figcaption>
          )}
        </figure>
      )
    },
    image: ({ value }: { value?: SanityImageValue }) => {
      if (!value?.asset) return null
      const imgUrl = value.asset.url || urlFor(value).width(1200).auto('format').url()
      if (!imgUrl) return null
      return (
        <figure className="my-8">
          <div className="relative w-full aspect-[16/9] rounded-xl overflow-hidden border border-gray-200 dark:border-slate-700 bg-gray-100 dark:bg-slate-800">
            <Image
              src={imgUrl}
              alt={value.alt || 'Article visual'}
              fill
              className="object-cover"
            />
          </div>
          {(value.caption || value.alt) && (
            <figcaption className="mt-2 text-center text-xs text-gray-500 dark:text-slate-400">
              {value.caption || value.alt}
            </figcaption>
          )}
        </figure>
      )
    },
    divider: () => <hr className="my-8 border-t border-gray-200 dark:border-slate-700" />,
    tableBlock: ({ value }: { value?: TableBlockValue }) => {
      const headers = Array.isArray(value?.headers) ? value.headers : []
      const rows = Array.isArray(value?.rows) ? value.rows : []
      if (headers.length === 0) return null
      return (
        <div className="my-7 overflow-x-auto rounded-xl border border-gray-200 dark:border-slate-700 shadow-sm">
          <table className="w-full text-left border-collapse text-sm sm:text-base">
            <thead className="bg-gray-50 dark:bg-slate-800/80 text-gray-900 dark:text-slate-100">
              <tr>
                {headers.map((h, idx) => (
                  <th
                    key={idx}
                    className="px-4 py-3 font-semibold border-b border-gray-200 dark:border-slate-700"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
              {rows.map((row, rIdx) => (
                <tr
                  key={rIdx}
                  className={rIdx % 2 === 1 ? 'bg-gray-50/50 dark:bg-slate-800/30' : undefined}
                >
                  {headers.map((_, cIdx) => (
                    <td
                      key={cIdx}
                      className="px-4 py-3 text-gray-700 dark:text-slate-300 align-top"
                    >
                      {row[cIdx] ?? ''}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
    },
  },
}
