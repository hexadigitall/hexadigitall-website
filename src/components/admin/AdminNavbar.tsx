"use client"

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const links = [
  { label: 'Dashboard', href: '/admin/dashboard' },
  { label: 'Blog', href: '/admin/blog' },
  { label: 'Operations', href: '/admin/operations' },
  { label: 'Submissions', href: '/admin/submissions' },
  { label: 'Analytics', href: '/admin/analytics' },
  { label: 'Enrollments', href: '/admin/enrollments' },
  { label: 'Users', href: '/admin/users' },
  { label: 'Settings', href: '/admin/settings' },
  { label: 'Teacher', href: '/teacher/dashboard' },
  { label: 'Student', href: '/student/dashboard' },
]

export default function AdminNavbar() {
  const pathname = usePathname()
  return (
    <div className="border-t border-gray-200 dark:border-slate-700 dark:border-slate-700 dark:border-slate-700 bg-white dark:bg-slate-900 dark:bg-slate-900 dark:bg-slate-900">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Mobile-friendly horizontal scroll with snap */}
        <div className="flex items-center gap-2 overflow-x-auto snap-x snap-mandatory py-2 -mx-4 px-4">
          {links.map((l) => {
            const active = pathname?.startsWith(l.href)
            return (
              <Link
                key={l.href}
                href={l.href}
                className={`px-3 py-2 text-sm rounded-lg whitespace-nowrap snap-start min-w-[120px] md:min-w-0 ${
                  active
                    ? 'bg-primary text-white'
                    : 'text-gray-700 dark:text-slate-300 dark:text-slate-300 dark:text-slate-300 hover:bg-gray-100 dark:bg-slate-800 dark:bg-slate-800 dark:bg-slate-800'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                {l.label}
              </Link>
            )
          })}
        </div>
      </div>
    </div>
  )
}