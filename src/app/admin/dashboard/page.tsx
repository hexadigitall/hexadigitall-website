'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Breadcrumbs from '@/components/admin/Breadcrumbs'
import AdminNavbar from '@/components/admin/AdminNavbar'
import {
  ChartBarIcon,
  InboxIcon,
  Cog6ToothIcon,
  ArrowRightOnRectangleIcon,
  BellIcon,
  UserCircleIcon,
  PencilSquareIcon,
} from '@heroicons/react/24/outline'

interface DashboardStats {
  totalSubmissions: number
  newSubmissions: number
  totalPageViews: number
  todayPageViews: number
  conversionRate: number
  avgSessionDuration: string
}

interface NotificationItem {
  _id: string
  name?: string
  email?: string
  type: string
  submittedAt: string
  subject?: string
}

export default function AdminDashboard() {
  const router = useRouter()
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [adminUser, setAdminUser] = useState('')
  const [notifications, setNotifications] = useState<NotificationItem[]>([])
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [notificationsLoading, setNotificationsLoading] = useState(false)
  const [hasUnread, setHasUnread] = useState(false)
  const [dashboardError, setDashboardError] = useState<string | null>(null)
  const [notificationsError, setNotificationsError] = useState<string | null>(null)

    useEffect(() => {
      const checkAuth = async () => {
        const token = localStorage.getItem('admin_token')
        const session = localStorage.getItem('admin_session')

        if (!token || !session) {
          router.push('/admin/login')
          return
        }

        try {
          const response = await fetch('/api/admin/auth', {
            headers: { Authorization: `Bearer ${token}` },
          })

          if (response.ok) {
            setIsAuthenticated(true)
            const sessionData = JSON.parse(session)
            setAdminUser(sessionData.username)
            fetchDashboardData()
            fetchNotifications()
          } else {
            router.push('/admin/login')
          }
        } catch {
          router.push('/admin/login')
        } finally {
          setLoading(false)
        }
      }

      checkAuth()
    }, [router])

    const fetchDashboardData = async () => {
      try {
        const response = await fetch(`/api/admin/dashboard?t=${Date.now()}`, {
          cache: 'no-store',
          headers: { 'Cache-Control': 'no-store' },
        })
        const data = await response.json()
        if (!response.ok || !data?.success) {
          throw new Error(data?.error || 'Failed to fetch dashboard data')
        }
        setStats(data.stats)
        setDashboardError(null)
      } catch (error) {
        console.error('Failed to fetch dashboard data:', error)
        setDashboardError('Dashboard data is not available. Please refresh.')
      }
    }

    const fetchNotifications = async () => {
      setNotificationsLoading(true)
      try {
        const res = await fetch(`/api/admin/submissions?status=new&limit=5&t=${Date.now()}`, {
          cache: 'no-store',
          headers: { 'Cache-Control': 'no-store' },
        })
        const data = await res.json()
        if (data.success && Array.isArray(data.submissions)) {
          setNotifications(data.submissions)
          setHasUnread(data.submissions.length > 0)
          setNotificationsError(null)
        } else {
          throw new Error(data?.error || 'Failed to fetch notifications')
        }
      } catch (error) {
        console.error('Failed to fetch notifications:', error)
        setNotificationsError('Notifications are not available.')
      } finally {
        setNotificationsLoading(false)
      }
    }

    const markNotificationsRead = async (docIds: string[]) => {
      if (!docIds || docIds.length === 0) return
      try {
        await fetch('/api/admin/submissions', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: docIds, status: 'read' }),
        })
        setHasUnread(false)
        setNotifications((prev) => prev.filter((n) => !docIds.includes(n._id)))
      } catch (e) {
        console.error('Failed to mark notifications read', e)
      }
    }

    const handleLogout = () => {
      localStorage.removeItem('admin_token')
      localStorage.removeItem('admin_session')
      router.push('/admin/login')
    }

    if (loading) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-slate-950">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
        </div>
      )
    }

    if (!isAuthenticated) {
      return null
    }

    return (
      <div className="min-h-screen bg-gray-50 dark:bg-slate-950">
        {/* Header */}
        <header className="bg-white dark:bg-slate-900 shadow-sm border-b border-gray-200 dark:border-slate-700 sticky top-0 z-10">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
            <div className="flex items-center justify-between gap-2 py-3 min-h-16">
              <div className="flex-1 min-w-0">
                <h1 className="text-lg sm:text-2xl font-bold bg-gradient-to-r from-primary to-purple-600 bg-clip-text text-transparent truncate">
                  Hexadigitall Admin
                </h1>
                <div className="hidden md:block text-xs">
                  <Breadcrumbs
                    items={[
                      { label: 'Admin', href: '/admin/dashboard' },
                      { label: 'Dashboard' },
                    ]}
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
                <div className="relative z-30">
                  <button
                    onClick={() => {
                      setNotificationsOpen((prev) => !prev)
                      if (!notificationsOpen && notifications.length > 0) {
                        markNotificationsRead(notifications.map((n) => n._id))
                      }
                    }}
                    className="p-2 text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-200 relative rounded-lg hover:bg-gray-100 dark:hover:bg-slate-800"
                    aria-haspopup="true"
                    aria-expanded={notificationsOpen}
                  >
                    <BellIcon className="h-6 w-6" />
                    {hasUnread && <span className="absolute top-1 right-1 w-2 h-2 bg-red-500 dark:bg-red-400 rounded-full" />}
                  </button>

                  {notificationsOpen && (
                    <div className="absolute inset-x-2 sm:inset-auto left-1/2 -translate-x-1/2 sm:left-auto sm:right-0 mt-2 w-[92vw] sm:w-80 bg-white dark:bg-slate-900 shadow-lg border border-gray-200 dark:border-slate-700 rounded-lg z-50 overflow-hidden max-h-96 flex flex-col">
                      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
                        <span className="text-sm font-semibold text-gray-900 dark:text-slate-100">Notifications</span>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => markNotificationsRead(notifications.map((n) => n._id))}
                            className="text-xs text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-200"
                          >
                            Mark all read
                          </button>
                          <button
                            onClick={fetchNotifications}
                            className="text-xs text-primary hover:text-primary/80"
                          >
                            Refresh
                          </button>
                        </div>
                      </div>
                      <div className="overflow-y-auto divide-y divide-gray-100 flex-1">
                        {notificationsError && (
                          <div className="px-4 py-3 text-sm text-red-600 dark:text-red-400">
                            {notificationsError}
                          </div>
                        )}
                        {notificationsLoading && (
                          <div className="px-4 py-3 text-sm text-gray-500 dark:text-slate-400">Loading...</div>
                        )}
                        {!notificationsLoading && notifications.length === 0 && (
                          <div className="px-4 py-4 text-sm text-gray-500 dark:text-slate-400">No new submissions.</div>
                        )}
                        {!notificationsLoading && notifications.map((item) => (
                          <div key={item._id} className="px-4 py-3 hover:bg-gray-50 dark:hover:bg-slate-800">
                            <div className="flex items-start justify-between">
                              <div>
                                <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">{item.name || 'Unknown sender'}</p>
                                <p className="text-xs text-gray-500 dark:text-slate-400">{item.email || 'No email'}</p>
                                <p className="text-xs text-gray-500 dark:text-slate-400 mt-1 capitalize">{item.type}</p>
                              </div>
                              <div className="text-right text-xs text-gray-500 dark:text-slate-400 whitespace-nowrap">
                                {new Date(item.submittedAt).toLocaleDateString()}
                              </div>
                            </div>
                            {item.subject && (
                              <p className="mt-1 text-xs text-gray-700 dark:text-slate-300 line-clamp-2">{item.subject}</p>
                            )}
                            <div className="mt-2 flex justify-end">
                              <Link
                                href={`/admin/submissions/${item._id}`}
                                className="text-xs text-primary hover:text-primary/80"
                              >
                                View details
                              </Link>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="hidden sm:flex items-center gap-2 border-l pl-2 sm:pl-3">
                  <UserCircleIcon className="h-6 w-6 sm:h-8 sm:w-8 text-gray-400 dark:text-slate-400 flex-shrink-0" />
                  <span className="text-xs sm:text-sm font-medium text-gray-700 dark:text-slate-300 truncate">{adminUser}</span>
                </div>

                <button
                  onClick={handleLogout}
                  className="flex items-center gap-1 sm:gap-2 px-2 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm text-gray-700 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-800 rounded-lg transition-colors flex-shrink-0"
                  title="Logout"
                >
                  <ArrowRightOnRectangleIcon className="h-4 w-4 sm:h-5 sm:w-5" />
                  <span className="hidden sm:inline">Logout</span>
                </button>
              </div>
            </div>
          </div>
        </header>
        <AdminNavbar />

        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-8">
          {dashboardError && (
            <div className="mb-4 rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/20 px-4 py-3 text-sm text-red-700 dark:text-red-400">
              {dashboardError}
            </div>
          )}
          {/* Quick Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 md:gap-6 mb-4 sm:mb-6 md:mb-8">
            <StatCard
              title="Total Submissions"
              value={stats?.totalSubmissions || 0}
              change="+12%"
              icon={<InboxIcon className="h-6 w-6" />}
              color="blue"
            />
            <StatCard
              title="New Today"
              value={stats?.newSubmissions || 0}
              change="+5"
              icon={<BellIcon className="h-6 w-6" />}
              color="green"
            />
            <StatCard
              title="Page Views"
              value={stats?.todayPageViews || 0}
              change="+23%"
              icon={<ChartBarIcon className="h-6 w-6" />}
              color="purple"
            />
            <StatCard
              title="Conversion Rate"
              value={`${stats?.conversionRate || 0}%`}
              change="+2.5%"
              icon={<ChartBarIcon className="h-6 w-6" />}
              color="orange"
            />
          </div>

          {/* Navigation Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4 md:gap-6">
            <NavCard
              title="Blog Creator"
              description="Write, edit, preview, and publish blog posts & manage Makaw bridge"
              icon={<PencilSquareIcon className="h-8 w-8" />}
              href="/admin/blog"
              color="blue"
            />
            <NavCard
              title="Form Submissions"
              description="View and manage all form submissions"
              icon={<InboxIcon className="h-8 w-8" />}
              href="/admin/submissions"
              count={stats?.newSubmissions || 0}
              color="blue"
            />
            <NavCard
              title="Analytics"
              description="View detailed site analytics and insights"
              icon={<ChartBarIcon className="h-8 w-8" />}
              href="/admin/analytics"
              color="purple"
            />
            <NavCard
              title="Enrollments"
              description="Manage enrollments and assign teachers"
              icon={<ChartBarIcon className="h-8 w-8" />}
              href="/admin/enrollments"
              color="blue"
            />
            <NavCard
              title="Users"
              description="Manage admins, teachers, and students"
              icon={<UserCircleIcon className="h-8 w-8" />}
              href="/admin/users"
              color="purple"
            />
            <NavCard
              title="Settings"
              description="Configure admin settings and preferences"
              icon={<Cog6ToothIcon className="h-8 w-8" />}
              href="/admin/settings"
              color="gray"
            />
            <NavCard
              title="Preview Teacher Dashboard"
              description="Open the teacher experience as admin"
              icon={<UserCircleIcon className="h-8 w-8" />}
              href="/teacher/dashboard"
              color="blue"
            />
            <NavCard
              title="Preview Student Dashboard"
              description="Open the student experience as admin"
              icon={<UserCircleIcon className="h-8 w-8" />}
              href="/student/dashboard"
              color="purple"
            />
          </div>

          <h2 className="text-base sm:text-lg font-semibold text-gray-900 dark:text-slate-100 mb-3 sm:mb-4 mt-6">Recent Activity</h2>
          <div className="space-y-3 sm:space-y-4">
            <ActivityItem
              title="New contact form submission"
              time="2 minutes ago"
              user="John Doe"
            />
            <ActivityItem
              title="Course enrollment request"
              time="15 minutes ago"
              user="Jane Smith"
            />
            <ActivityItem
              title="Service request - Web Development"
              time="1 hour ago"
              user="Michael Johnson"
            />
          </div>
        </div>
      </div>
    )
  }

function StatCard({ title, value, change, icon, color }: {
  title: string
  value: string | number
  change: string
  icon: React.ReactNode
  color: string
}) {
  const colorClasses: Record<string, string> = {
    blue: 'bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300',
    green: 'bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300',
    purple: 'bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300',
    orange: 'bg-orange-100 dark:bg-orange-900/40 text-orange-700 dark:text-orange-300',
  }

  return (
    <div className="bg-white dark:bg-slate-900 rounded-lg sm:rounded-xl shadow-sm border border-gray-200 dark:border-slate-700 p-4 sm:p-6">
      <div className="flex items-center justify-between mb-3 sm:mb-4">
        <div className={`p-2 sm:p-3 rounded-lg ${colorClasses[color] || colorClasses.blue}`}>
          {icon}
        </div>
        <span className="text-xs sm:text-sm font-medium text-green-600 dark:text-green-400">{change}</span>
      </div>
      <h3 className="text-xs sm:text-sm font-medium text-gray-600 dark:text-slate-400 mb-1">{title}</h3>
      <p className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-slate-100">{value}</p>
    </div>
  )
}

function NavCard({ title, description, icon, href, count, color }: {
  title: string
  description: string
  icon: React.ReactNode
  href: string
  count?: number
  color: string
}) {
  const colorClasses: Record<string, string> = {
    blue: 'from-blue-500 to-blue-600',
    purple: 'from-purple-500 to-purple-600',
    gray: 'from-gray-500 to-gray-600',
  }

  return (
    <Link href={href}>
      <div className="bg-white dark:bg-slate-900 rounded-lg sm:rounded-xl shadow-sm border border-gray-200 dark:border-slate-700 p-4 sm:p-6 hover:shadow-md transition-shadow cursor-pointer group h-full">
        <div className="flex items-start justify-between mb-3 sm:mb-4 gap-2">
          <div className={`p-2 sm:p-3 rounded-lg bg-gradient-to-r ${colorClasses[color] || colorClasses.blue} text-white group-hover:scale-110 transition-transform flex-shrink-0`}>
            {icon}
          </div>
          {count !== undefined && (
            <span className="px-2 sm:px-3 py-0.5 sm:py-1 bg-red-100 text-red-600 dark:text-red-400 text-xs sm:text-sm font-medium rounded-full flex-shrink-0">
              {count} new
            </span>
          )}
        </div>
        <h3 className="text-base sm:text-lg font-semibold text-gray-900 dark:text-slate-100 mb-1 sm:mb-2 line-clamp-2">{title}</h3>
        <p className="text-xs sm:text-sm text-gray-600 dark:text-slate-400 line-clamp-2">{description}</p>
      </div>
    </Link>
  )
}

function ActivityItem({ title, time, user }: {
  title: string
  time: string
  user: string
}) {
  return (
    <div className="flex items-center gap-3 p-3 sm:p-4 bg-gray-50 dark:bg-slate-900/60 rounded-lg border border-transparent dark:border-slate-800">
      <div className="w-2 h-2 bg-blue-500 dark:bg-blue-400 rounded-full flex-shrink-0"></div>
      <div className="flex-1 min-w-0">
        <p className="text-xs sm:text-sm font-medium text-gray-900 dark:text-slate-100 truncate">{title}</p>
        <p className="text-xs text-gray-500 dark:text-slate-400 truncate">
          {user} • {time}
        </p>
      </div>
    </div>
  )
}
