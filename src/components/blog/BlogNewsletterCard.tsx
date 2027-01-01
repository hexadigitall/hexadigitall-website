'use client'

import React, { useState } from 'react'

interface BlogNewsletterCardProps {
  slug: string
}

export default function BlogNewsletterCard({ slug }: BlogNewsletterCardProps) {
  const [email, setEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [statusMessage, setStatusMessage] = useState<{ ok: boolean; text: string } | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const cleanEmail = email.trim()
    if (!cleanEmail || submitting) return

    setSubmitting(true)
    setStatusMessage(null)
    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          source: `blog:${slug}`,
          tags: ['blog-reader', slug],
        }),
      })
      const json = (await res.json()) as { message?: string; error?: string }
      if (!res.ok) {
        setStatusMessage({ ok: false, text: json.error || 'Could not subscribe right now.' })
      } else {
        setEmail('')
        setStatusMessage({
          ok: true,
          text: json.message || 'Subscribed! Check your inbox for your welcome note.',
        })
      }
    } catch {
      setStatusMessage({ ok: false, text: 'Network error. Please try again shortly.' })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mt-10 p-6 sm:p-7 rounded-2xl border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/70">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="max-w-lg">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary dark:text-cyan-400">
            Weekly Field Notes
          </p>
          <h3 className="text-lg font-bold text-gray-900 dark:text-slate-100 mt-1">
            Get Weekly Nigerian Tech &amp; Growth Playbooks
          </h3>
          <p className="text-sm text-gray-600 dark:text-slate-300 mt-1">
            Actionable pricing guides, launch checklists, and software tutorials straight from the Hexadigitall team. No spam.
          </p>
        </div>
        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5 w-full md:w-auto">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            aria-label="Email address for weekly newsletter"
            className="px-4 py-2.5 rounded-xl border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm text-gray-900 dark:text-slate-100 focus:ring-2 focus:ring-primary focus:outline-none min-w-[230px]"
          />
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 rounded-xl bg-primary text-white font-semibold text-sm hover:opacity-90 disabled:opacity-60 whitespace-nowrap"
          >
            {submitting ? 'Subscribing…' : 'Subscribe Free'}
          </button>
        </form>
      </div>
      {statusMessage && (
        <p
          className={`mt-3 text-sm font-medium ${
            statusMessage.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
          }`}
        >
          {statusMessage.text}
        </p>
      )}
    </div>
  )
}
