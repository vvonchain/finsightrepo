'use client'

import { useState, useEffect } from 'react'
import { Sidebar } from '@/components/ui/sidebar'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Bell, Check, CheckCheck, Eye, EyeOff } from 'lucide-react'
import Link from 'next/link'
import { toast } from 'sonner'
import { formatDistanceToNow } from 'date-fns'

interface Notification {
  id: number
  user_id: string | null
  insight_id: number
  type: string
  message: string
  metadata: any
  created_at: string
  read: boolean
  read_at: string | null
  insight_title: string
  insight_category: string
}

export default function NotificationsClient() {
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [filter, setFilter] = useState<'all' | 'unread' | 'read'>('all')
  const [loading, setLoading] = useState(true)

  const fetchNotifications = async () => {
    try {
      setLoading(true)
      const params = new URLSearchParams()
      if (filter === 'unread') params.append('read', 'false')
      if (filter === 'read') params.append('read', 'true')
      
      const response = await fetch(`/api/notifications?${params.toString()}`)
      const data = await response.json()
      
      if (data.success) {
        setNotifications(data.notifications)
      }
    } catch (error) {
      console.error('[Notifications] Error fetching:', error)
      toast.error('Failed to load notifications')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchNotifications()
  }, [filter])

  const handleMarkAsRead = async (notificationId: number) => {
    try {
      const response = await fetch(`/api/notifications/${notificationId}/read`, {
        method: 'PATCH'
      })
      
      if (response.ok) {
        setNotifications(prev => 
          prev.map(n => n.id === notificationId ? { ...n, read: true, read_at: new Date().toISOString() } : n)
        )
      }
    } catch (error) {
      console.error('[Notifications] Error marking as read:', error)
    }
  }

  const handleMarkAllAsRead = async () => {
    try {
      const response = await fetch('/api/notifications/mark-all-read', {
        method: 'POST'
      })
      
      if (response.ok) {
        toast.success('All notifications marked as read')
        fetchNotifications()
      }
    } catch (error) {
      console.error('[Notifications] Error marking all as read:', error)
      toast.error('Failed to mark all as read')
    }
  }

  const unreadCount = notifications.filter(n => !n.read).length

  return (
    <Sidebar>
      <div className="p-8">
        <div className="max-w-4xl mx-auto">
          {/* Header */}
          <div className="mb-8">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
                  <Bell className="h-8 w-8 text-blue-600" />
                  Notifications
                </h1>
                <p className="text-gray-600 mt-1">
                  Track all insight governance changes and updates
                </p>
              </div>
              
              {unreadCount > 0 && (
                <Button
                  onClick={handleMarkAllAsRead}
                  variant="outline"
                  className="flex items-center gap-2"
                >
                  <CheckCheck className="h-4 w-4" />
                  Mark All Read
                </Button>
              )}
            </div>

            {/* Filters */}
            <div className="flex gap-2">
              <Button
                variant={filter === 'all' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setFilter('all')}
                className={filter === 'all' ? 'bg-blue-600 hover:bg-blue-700' : ''}
              >
                All
                {filter === 'all' && (
                  <Badge variant="secondary" className="ml-2">{notifications.length}</Badge>
                )}
              </Button>
              
              <Button
                variant={filter === 'unread' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setFilter('unread')}
                className={filter === 'unread' ? 'bg-blue-600 hover:bg-blue-700' : ''}
              >
                <EyeOff className="h-4 w-4 mr-1" />
                Unread
                {filter === 'unread' && unreadCount > 0 && (
                  <Badge variant="secondary" className="ml-2">{unreadCount}</Badge>
                )}
              </Button>
              
              <Button
                variant={filter === 'read' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setFilter('read')}
                className={filter === 'read' ? 'bg-blue-600 hover:bg-blue-700' : ''}
              >
                <Eye className="h-4 w-4 mr-1" />
                Read
              </Button>
            </div>
          </div>

          {/* Notifications List */}
          {loading ? (
            <div className="text-center py-12">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
              <p className="text-gray-600 mt-4">Loading notifications...</p>
            </div>
          ) : notifications.length === 0 ? (
            <div className="text-center py-12 bg-white rounded-lg border border-slate-200">
              <Bell className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-600">No notifications to show</p>
            </div>
          ) : (
            <div className="space-y-2">
              {notifications.map((notification) => (
                <div
                  key={notification.id}
                  className={`p-4 rounded-lg border transition-colors ${
                    notification.read
                      ? 'bg-white border-slate-200'
                      : 'bg-blue-50 border-blue-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1">
                      <p className="text-sm text-gray-900 mb-2">
                        {notification.message}
                      </p>
                      
                      <div className="flex items-center gap-3 text-xs text-gray-600">
                        <span>
                          {formatDistanceToNow(new Date(notification.created_at), { addSuffix: true })}
                        </span>
                        
                        {notification.insight_id && (
                          <>
                            <span>•</span>
                            <Link
                              href={`/insights/${notification.insight_id}`}
                              className="text-blue-600 hover:underline"
                            >
                              View Insight #{notification.insight_id}
                            </Link>
                          </>
                        )}
                        
                        {notification.insight_category && (
                          <>
                            <span>•</span>
                            <Badge variant="outline" className="text-xs">
                              {notification.insight_category}
                            </Badge>
                          </>
                        )}
                      </div>
                    </div>
                    
                    {!notification.read && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleMarkAsRead(notification.id)}
                        className="flex items-center gap-1"
                      >
                        <Check className="h-4 w-4" />
                        Mark Read
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Sidebar>
  )
}
