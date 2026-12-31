'use client'

import React, { useState } from 'react'
import { XMarkIcon, ClipboardDocumentIcon, CheckCircleIcon } from '@heroicons/react/24/outline'

interface MakawIntegrationModalProps {
  open: boolean
  onClose: () => void
  siteOrigin: string
  makawKeyConfigured: boolean
}

export default function MakawIntegrationModal({
  open,
  onClose,
  siteOrigin,
  makawKeyConfigured,
}: MakawIntegrationModalProps) {
  const [copiedField, setCopiedField] = useState<string | null>(null)
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null)
  const [testing, setTesting] = useState(false)

  if (!open) return null

  const cleanOrigin = (siteOrigin || 'https://hexadigitall.com').replace(/\/+$/, '')
  const webhookUrl = `${cleanOrigin}/api/makaw/blog`

  const copyValue = async (label: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val)
      setCopiedField(label)
      setTimeout(() => setCopiedField(null), 1800)
    } catch {
      // Clipboard blocked in non-HTTPS contexts
    }
  }

  const handleTestConnection = async () => {
    setTesting(true)
    setTestResult(null)
    try {
      const token = localStorage.getItem('admin_token') || ''
      const res = await fetch('/api/makaw/blog', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      const data = await res.json()
      if (res.ok && data?.success) {
        setTestResult({
          ok: true,
          text: `Bridge live (${data.recentPostsCount} posts indexed, ${data.categories?.length || 0} categories).`,
        })
      } else {
        setTestResult({ ok: false, text: data?.error || `HTTP ${res.status}` })
      }
    } catch (err) {
      setTestResult({ ok: false, text: err instanceof Error ? err.message : 'Request failed' })
    } finally {
      setTesting(false)
    }
  }

  const samplePayload = JSON.stringify(
    {
      title: 'Architecting Cloud Landing Zones in 2027',
      slug: 'architecting-cloud-landing-zones-2027',
      excerpt: 'Production blueprint from Hexadigitall Cloud Engineering.',
      bodyMarkdown: '## Overview\n\nBuild repeatable multi-account guardrails...',
      categories: ['tech', 'business'],
      tags: ['aws', 'landing-zones', 'hexadigitall'],
      ctaLabel: 'Enroll Now',
      ctaUrl: 'https://hexadigitall.com/courses',
      imageUrl: 'https://cdn.sanity.io/images/.../cover.png',
      mode: 'live',
    },
    null,
    2
  )

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-700 shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-gray-200 dark:border-slate-700 pb-4">
          <div>
            <h2 className="text-xl font-bold text-gray-900 dark:text-slate-100">
              Makaw Creator Studio → Hexadigitall Blog Bridge
            </h2>
            <p className="text-sm text-gray-600 dark:text-slate-400 mt-1">
              Publish directly from Makaw Creator Studio without needing Sanity Studio seats.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-slate-800"
            aria-label="Close modal"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="rounded-xl p-4 border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-blue-800 dark:text-blue-300">
              Option A (Recommended): Makaw Webhook Channel
            </span>
            <span
              className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                makawKeyConfigured
                  ? 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300'
                  : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
              }`}
            >
              {makawKeyConfigured ? 'API Secret Configured' : 'Set MAKAW_BLOG_API_KEY in Env'}
            </span>
          </div>
          <p className="text-xs text-gray-700 dark:text-slate-300">
            In Makaw Windows → Creator Studio → <strong>Channel Settings</strong> → add or configure the{' '}
            <strong>Webhook</strong> channel:
          </p>
          <div className="flex items-center gap-2 bg-white dark:bg-slate-950 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2">
            <code className="text-xs font-mono text-gray-900 dark:text-slate-100 flex-1 break-all">
              {webhookUrl}
            </code>
            <button
              onClick={() => copyValue('url', webhookUrl)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-700 dark:text-slate-200"
            >
              {copiedField === 'url' ? (
                <>
                  <CheckCircleIcon className="h-3.5 w-3.5 text-green-600" /> Copied
                </>
              ) : (
                <>
                  <ClipboardDocumentIcon className="h-3.5 w-3.5" /> Copy URL
                </>
              )}
            </button>
          </div>
          <p className="text-xs text-gray-600 dark:text-slate-400">
            In Makaw → <strong>Channel Keys</strong>, save your <code className="font-mono">MAKAW_BLOG_API_KEY</code>{' '}
            (or <code className="font-mono">SANITY_REVALIDATE_SECRET</code> fallback) as the Webhook secret token
            (sent as <code className="font-mono">Authorization: Bearer &lt;key&gt;</code>).
          </p>
        </div>

        <div className="rounded-xl p-4 border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/50 space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wide text-gray-700 dark:text-slate-300">
            Option B: Direct Sanity API Channel (Content Lake API still active)
          </div>
          <p className="text-xs text-gray-600 dark:text-slate-400">
            Sanity Studio UI quota limits do not block server API writes. Existing Makaw Sanity config (
            <code className="font-mono">projectId: puzezel0</code>,{' '}
            <code className="font-mono">dataset: production</code>) also saves to the exact same collection shown here in{' '}
            <strong>Admin Blog Creator</strong>.
          </p>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-semibold text-gray-700 dark:text-slate-300">
              Accepted Webhook JSON Schema
            </span>
            <button
              onClick={() => copyValue('payload', samplePayload)}
              className="text-xs text-primary dark:text-cyan-400 hover:underline"
            >
              {copiedField === 'payload' ? 'Copied JSON' : 'Copy Sample JSON'}
            </button>
          </div>
          <pre className="text-xs font-mono bg-slate-950 text-slate-100 rounded-xl p-3 overflow-x-auto max-h-48">
            {samplePayload}
          </pre>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-gray-200 dark:border-slate-700">
          <div className="text-xs">
            {testResult && (
              <span className={testResult.ok ? 'text-green-600 dark:text-green-400 font-medium' : 'text-red-600 dark:text-red-400'}>
                {testResult.text}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleTestConnection}
              disabled={testing}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-gray-300 dark:border-slate-600 hover:bg-gray-100 dark:hover:bg-slate-800 text-gray-800 dark:text-slate-200 disabled:opacity-50"
            >
              {testing ? 'Testing...' : 'Test Bridge Connection'}
            </button>
            <button
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-primary text-white hover:opacity-90"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
