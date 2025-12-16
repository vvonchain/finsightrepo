import { Sidebar } from "@/components/ui/sidebar"
import Link from "next/link"
import { MessageSquare, Lightbulb, Database, ArrowRight, TrendingUp, FileCheck2, MessageCircle } from "lucide-react"
import { requireUser } from '@/lib/auth'
import { Database as DB } from '@/lib/database'
import { Badge } from "@/components/ui/badge"

export const dynamic = 'force-dynamic';

async function getOpportunitiesData() {
  try {
    const result = await DB.query(`
      SELECT 
        COALESCE(governance_status, 'pending') as status,
        COUNT(*) as count,
        SUM(ROUND(savings_lower_bound)) as lower_bound,
        SUM(ROUND(savings_upper_bound)) as upper_bound
      FROM ai_insights
      GROUP BY governance_status
      ORDER BY 
        CASE governance_status
          WHEN 'approved' THEN 1
          WHEN 'in_review' THEN 2
          WHEN 'pending' THEN 3
          WHEN 'rejected' THEN 4
          ELSE 5
        END
    `)
    return result.rows
  } catch (error) {
    console.error('Error fetching opportunities data:', error)
    return []
  }
}

async function getPortfolioTotals() {
  try {
    const result = await DB.query(`
      SELECT 
        SUM(savings_lower_bound) as total_lower_1yr,
        SUM(savings_upper_bound) as total_upper_1yr,
        SUM(savings_lower_bound) * 3 as total_lower_3yr,
        SUM(savings_upper_bound) * 3 as total_upper_3yr,
        COUNT(*) as opportunity_count
      FROM ai_insights
    `)
    return result.rows[0] || { total_lower_1yr: 0, total_upper_1yr: 0, total_lower_3yr: 0, total_upper_3yr: 0, opportunity_count: 0 }
  } catch (error) {
    console.error('Error fetching portfolio totals:', error)
    return { total_lower_1yr: 0, total_upper_1yr: 0, total_lower_3yr: 0, total_upper_3yr: 0, opportunity_count: 0 }
  }
}

export default async function DashboardPage() {
  await requireUser()
  const opportunitiesData = await getOpportunitiesData()
  const portfolioTotals = await getPortfolioTotals()
  
  const formatCurrency = (amount: number) => {
    if (amount >= 1000000) return `$${(amount / 1000000).toFixed(1)}M`
    return `$${(amount / 1000).toFixed(0)}K`
  }
  
  const features = [
    {
      title: "AI Chat Assistant",
      description: "Ask questions about procurement spend, supplier analysis, and cost optimization. Get instant insights with supporting evidence.",
      icon: MessageSquare,
      href: "/chat",
      color: "bg-blue-50 text-blue-600",
      cta: "Start Chat"
    },
    {
      title: "Insights Center",
      description: "Browse AI-generated cost savings opportunities with executive summaries, evidence data, and actionable recommendations.",
      icon: Lightbulb,
      href: "/insights",
      color: "bg-purple-50 text-purple-600",
      cta: "View Insights"
    },
    {
      title: "Data Catalog",
      description: "Explore database tables, view schema metadata, and manage data connectors for Baan and Coupa systems.",
      icon: Database,
      href: "/data-catalog",
      color: "bg-green-50 text-green-600",
      cta: "Explore Data"
    }
  ]

  return (
    <Sidebar>
      <div className="p-8">
        <div className="max-w-5xl mx-auto space-y-8">
          {/* Header */}
          <div className="space-y-2">
            <h1 className="text-3xl font-bold text-gray-900">
              Welcome to FinSight
            </h1>
            <p className="text-gray-600">
              AI-Powered Manufacturing Overhead Analytics for Asheville Facility
            </p>
          </div>

          {/* Portfolio Savings Summary */}
          <div className="bg-gradient-to-r from-green-50 to-emerald-50 border border-green-200 rounded-lg p-6 shadow-sm">
            <div className="flex items-center gap-3 mb-4">
              <div className="p-3 rounded-lg bg-green-100 text-green-600">
                <TrendingUp className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-900">Portfolio Savings Identified</h3>
                <p className="text-sm text-gray-600">{portfolioTotals.opportunity_count} opportunities analyzed</p>
              </div>
            </div>
            
            <div className="grid grid-cols-2 gap-6 mb-4">
              <div className="bg-white rounded-lg p-4 border border-green-200">
                <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">1-Year Savings</div>
                <div className="text-2xl font-bold text-green-600">
                  {formatCurrency(parseFloat(portfolioTotals.total_lower_1yr))} – {formatCurrency(parseFloat(portfolioTotals.total_upper_1yr))}
                </div>
              </div>
              <div className="bg-white rounded-lg p-4 border border-emerald-200">
                <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">3-Year Savings</div>
                <div className="text-2xl font-bold text-emerald-600">
                  {formatCurrency(parseFloat(portfolioTotals.total_lower_3yr))} – {formatCurrency(parseFloat(portfolioTotals.total_upper_3yr))}
                </div>
              </div>
            </div>
          </div>

          {/* Opportunities by Status */}
          <div className="bg-white border border-gray-200 rounded-lg p-6 shadow-sm">
            <div className="flex items-center gap-3 mb-4">
              <div className="p-3 rounded-lg bg-blue-50 text-blue-600">
                <Lightbulb className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-900">Opportunities by Status</h3>
                <p className="text-sm text-gray-600">Savings breakdown by governance status</p>
              </div>
            </div>
            
            <div className="space-y-3">
              {opportunitiesData.length > 0 ? (
                opportunitiesData.map((item) => {
                  const statusColors = {
                    approved: 'bg-green-100 text-green-800 border-green-200',
                    in_review: 'bg-yellow-100 text-yellow-800 border-yellow-200',
                    pending: 'bg-blue-100 text-blue-800 border-blue-200',
                    rejected: 'bg-red-100 text-red-800 border-red-200'
                  }
                  
                  return (
                    <div key={item.status} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-200">
                      <div className="flex items-center gap-3">
                        <Badge className={statusColors[item.status as keyof typeof statusColors] || statusColors.pending}>
                          {(item.status || '').replace(/_/g, ' ')}
                        </Badge>
                        <span className="text-sm text-gray-600">{item.count} opportunities</span>
                      </div>
                      <div className="text-right">
                        <div className="text-lg font-bold text-green-600">
                          {formatCurrency(item.lower_bound)} - {formatCurrency(item.upper_bound)}
                        </div>
                        <div className="text-xs text-gray-500">Savings Range</div>
                      </div>
                    </div>
                  )
                })
              ) : (
                <div className="text-center py-6 text-gray-500 text-sm">
                  No opportunities data available
                </div>
              )}
            </div>
            
            <div className="mt-4 pt-4 border-t border-gray-200">
              <Link
                href="/insights"
                className="inline-flex items-center gap-2 text-sm text-blue-600 hover:text-blue-700 font-medium"
              >
                View All Insights
                <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
          </div>

          {/* Feature Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {features.map((feature) => {
              const Icon = feature.icon
              return (
                <div
                  key={feature.href}
                  className="group bg-white border border-gray-200 rounded-lg p-6 hover:shadow-lg transition-all"
                >
                  <div className="flex items-start gap-4 mb-4">
                    <div className={`p-3 rounded-lg ${feature.color} shrink-0`}>
                      <Icon className="w-6 h-6" />
                    </div>
                    <div className="flex-1">
                      <h3 className="text-lg font-semibold text-gray-900 mb-2">
                        {feature.title}
                      </h3>
                      <p className="text-sm text-gray-600 leading-relaxed">
                        {feature.description}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4">
                    <Link
                      href={feature.href}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-blue-900 hover:bg-blue-800 text-white font-medium rounded-lg transition-colors"
                    >
                      {feature.cta}
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                </div>
              )
            })}
            
            {/* Business Rules Card */}
            <div className="group bg-white border border-gray-200 rounded-lg p-6 hover:shadow-lg transition-all">
              <div className="flex items-start gap-4 mb-4">
                <div className="p-3 rounded-lg bg-amber-50 text-amber-600 shrink-0">
                  <FileCheck2 className="w-6 h-6" />
                </div>
                <div className="flex-1">
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">
                    Business Rules
                  </h3>
                  <p className="text-sm text-gray-600 leading-relaxed">
                    Manage conservative savings calculations, validation criteria, and CFO-grade compliance rules for insight generation and evidence validation.
                  </p>
                </div>
              </div>
              <div className="mt-4">
                <Link
                  href="/insights/assumptions"
                  className="inline-flex items-center gap-2 px-4 py-2 bg-blue-900 hover:bg-blue-800 text-white font-medium rounded-lg transition-colors"
                >
                  View Rules
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>

          {/* Quick Stats or Additional Info */}
          <div className="mt-8 p-6 bg-gradient-to-r from-blue-50 to-purple-50 rounded-lg border border-blue-100">
            <div className="flex items-start gap-4">
              <div className="shrink-0">
                <div className="h-10 w-10 bg-blue-600 rounded-lg flex items-center justify-center">
                  <span className="text-white font-bold text-lg">?</span>
                </div>
              </div>
              <div>
                <h3 className="font-semibold text-gray-900 mb-1">Need Help Getting Started?</h3>
                <p className="text-sm text-gray-600 mb-3">
                  Try asking the AI Chat: "Show me top suppliers by spend" or "Analyze P2P match rates for Q2 2024"
                </p>
                <Link 
                  href="/chat"
                  className="text-sm text-blue-600 hover:text-blue-700 font-medium inline-flex items-center gap-1"
                >
                  Ask AI Assistant
                  <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            </div>
          </div>

          {/* Feedback Section */}
          <div className="mt-8 p-6 bg-gradient-to-r from-amber-50 to-orange-50 rounded-lg border border-amber-200">
            <div className="flex items-start gap-4">
              <div className="shrink-0">
                <div className="h-10 w-10 bg-amber-500 rounded-lg flex items-center justify-center">
                  <MessageCircle className="w-6 h-6 text-white" />
                </div>
              </div>
              <div className="flex-1">
                <h3 className="font-semibold text-gray-900 mb-1">Send Feedback</h3>
                <p className="text-sm text-gray-600 mb-3">
                  Help us improve FinSight! Share your thoughts on insights, data quality, or feature requests. 
                  <strong className="text-amber-700"> Include the insight number (e.g., #12) when providing feedback about specific insights.</strong>
                </p>
                <Link 
                  href="/feedback"
                  className="inline-flex items-center gap-2 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-medium rounded-lg transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  Send Feedback
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Sidebar>
  )
}
