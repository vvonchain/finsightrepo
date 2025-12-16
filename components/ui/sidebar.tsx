'use client'

import { useState, useEffect } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { NoSSR } from "@/components/ui/no-ssr"
import { UserButton } from "@/components/user-button"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
// Optimized icon imports - only import what we actually use
import { 
  Brain, 
  CheckCircle,
  ChevronLeft,
  ChevronRight,
  Home,
  BarChart3,
  FileText,
  Settings,
  MessageSquare,
  Lightbulb,
  Database,
  MapPin,
  Bell,
  Search,
  MessageCircle
} from "lucide-react"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"

interface NavigationItem {
  name: string
  href: string
  icon: React.ComponentType<any>
  description: string
  special?: boolean
}

interface SidebarProps {
  children: React.ReactNode
}

function NotificationBell() {
  const [unreadCount, setUnreadCount] = useState(0)

  useEffect(() => {
    const fetchUnreadCount = async () => {
      try {
        const response = await fetch('/api/notifications?read=false')
        const data = await response.json()
        if (data.success) {
          setUnreadCount(data.notifications.length)
        }
      } catch (error) {
        console.error('[NotificationBell] Error fetching count:', error)
      }
    }

    fetchUnreadCount()
    
    // Refresh count every 30 seconds
    const interval = setInterval(fetchUnreadCount, 30000)
    return () => clearInterval(interval)
  }, [])

  return (
    <Link href="/notifications">
      <Button variant="ghost" size="icon" className="relative">
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <Badge 
            variant="destructive" 
            className="absolute -top-1 -right-1 h-5 w-5 flex items-center justify-center p-0 text-xs"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </Badge>
        )}
      </Button>
    </Link>
  )
}

export function Sidebar({ children }: SidebarProps) {
  const pathname = usePathname()
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)

  const navigationItems: NavigationItem[] = [
    { 
      name: "Dashboard", 
      href: "/dashboard", 
      icon: Home, 
      description: "Overview and key metrics"
    },
    { 
      name: "Insights", 
      href: "/insights", 
      icon: Lightbulb, 
      description: "AI-powered insights and analytics"
    },
    { 
      name: "Business Rules", 
      href: "/insights/assumptions", 
      icon: FileText, 
      description: "Assumptions & calculation logic for all insights"
    },
    { 
      name: "LiveAgent Chat", 
      href: "/chat", 
      icon: MessageSquare, 
      description: "AI assistant and real-time queries"
    },
    { 
      name: "Data Catalog", 
      href: "/data-catalog", 
      icon: Database, 
      description: "Real-time database explorer with live data"
    },
    { 
      name: "Transactions", 
      href: "/transactions", 
      icon: Search, 
      description: "Search and explore all spending transactions"
    },
    { 
      name: "Feedback", 
      href: "/feedback", 
      icon: MessageCircle, 
      description: "Send feedback about insights and features"
    },
    { 
      name: "Settings", 
      href: "/settings", 
      icon: Settings, 
      description: "Account settings and logout"
    }
  ]

  return (
    <div className="min-h-screen bg-gray-50 flex">
      {/* Collapsible Sidebar */}
      <div className={`bg-white border-r border-gray-200 shadow-sm transition-all duration-300 ease-in-out flex flex-col ${
        sidebarCollapsed ? 'w-16' : 'w-72'
      }`}>
        {/* Sidebar Header */}
        <div className="flex items-center justify-between px-4 py-5 border-b border-gray-200">
          {!sidebarCollapsed && (
            <div className="flex items-center space-x-3">
              <div className="w-9 h-9 bg-gradient-to-br from-blue-600 to-blue-700 rounded-lg flex items-center justify-center shadow-sm">
                <Brain className="h-5 w-5 text-white" />
              </div>
              <div>
                <h1 className="text-lg font-semibold text-gray-900 tracking-tight">FinSight</h1>
                <p className="text-xs text-gray-500">Analytics Platform</p>
              </div>
            </div>
          )}
          {sidebarCollapsed && (
            <div className="w-9 h-9 bg-gradient-to-br from-blue-600 to-blue-700 rounded-lg flex items-center justify-center shadow-sm mx-auto">
              <Brain className="h-5 w-5 text-white" />
            </div>
          )}
          {!sidebarCollapsed && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              className="p-2 hover:bg-gray-100 rounded-md transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
          )}
        </div>

        {/* Navigation */}
        <nav className="p-3 space-y-1 flex-1">
          {navigationItems.map((item) => {
            const Icon = item.icon
            const isActive = pathname === item.href
            return (
              <Link
                key={item.name}
                href={item.href}
                title={sidebarCollapsed ? item.name : undefined}
                className={`flex items-center space-x-3 px-3 py-2.5 rounded-lg transition-all duration-200 ease-in-out ${
                  isActive
                    ? 'bg-blue-50 text-blue-700 border border-blue-200 shadow-sm'
                    : item.special
                    ? 'text-blue-600 bg-blue-50 hover:bg-blue-100 border border-blue-200'
                    : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900 hover:shadow-sm'
                } ${sidebarCollapsed ? 'justify-center' : ''}`}
              >
                <Icon className="h-5 w-5 flex-shrink-0" />
                {!sidebarCollapsed && (
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-sm">{item.name}</div>
                    {!isActive && (
                      <div className="text-xs text-gray-500 truncate">{item.description}</div>
                    )}
                  </div>
                )}
              </Link>
            )
          })}
        </nav>

        {/* Collapse button when sidebar is collapsed */}
        {sidebarCollapsed && (
          <div className="p-3 border-t border-gray-200">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSidebarCollapsed(false)}
              className="w-full p-2 hover:bg-gray-100 rounded-md transition-colors"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col">
        {/* Top Header */}
        <header className="bg-white border-b border-gray-200 shadow-sm px-8 py-5 sticky top-0 z-10">
          <div className="flex items-center justify-between max-w-[1920px] mx-auto">
            <div>
              <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">
                {navigationItems.find(item => item.href === pathname)?.name || 'FinSight'}
              </h1>
              <p className="text-sm text-gray-500 mt-0.5">AI-Powered Manufacturing Overhead Analytics & Executive Reporting</p>
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 mt-2 bg-gray-100 text-gray-700 rounded-md text-xs font-medium border border-gray-200 hover:bg-gray-150 transition-colors cursor-help">
                      <MapPin className="h-3.5 w-3.5" />
                      <span>Asheville Facility</span>
                    </div>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="max-w-xs">
                    <p>Currently viewing data for Asheville Manufacturing Facility. Multi-location support coming soon.</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
            <div className="flex items-center gap-3">
              <NoSSR>
                <NotificationBell />
              </NoSSR>
              <NoSSR fallback={<div className="w-10 h-10 rounded-full bg-gray-200 animate-pulse" />}>
                <UserButton />
              </NoSSR>
            </div>
          </div>
        </header>

        {/* Main Content with smooth transitions */}
        <main className="flex-1 overflow-auto bg-gray-50">
          <div className="page-transition max-w-[1920px] mx-auto">
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}