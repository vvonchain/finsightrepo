import Link from 'next/link'
import { Brain, MessageSquare, Lightbulb, ArrowRight, CheckCircle2 } from 'lucide-react'

export default function HomePage() {
  return (
    <div className="min-h-screen bg-white">
      {/* Hero Section */}
      <section className="bg-gradient-to-br from-blue-50 to-indigo-100 py-20 px-4">
        <div className="max-w-6xl mx-auto text-center">
          <div className="flex items-center justify-center gap-3 mb-6">
            <div className="p-3 bg-blue-600 rounded-xl shadow-lg">
              <Brain className="h-12 w-12 text-white" />
            </div>
            <h1 className="text-5xl md:text-6xl font-bold text-gray-900">FinSight</h1>
          </div>
          
          <p className="text-2xl md:text-3xl font-semibold text-gray-800 mb-4">
            AI-Powered Overhead Analytics
          </p>
          
          <p className="text-lg md:text-xl text-gray-600 max-w-3xl mx-auto mb-10">
            Transform your Baan procurement and Coupa financial data into actionable insights 
            with intelligent AI analysis and executive-ready reports.
          </p>

          <Link 
            href="/dashboard"
            className="inline-flex items-center gap-3 px-10 py-5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xl rounded-xl transition-all shadow-xl hover:shadow-2xl hover:scale-105"
          >
            Get Started
            <ArrowRight className="w-6 h-6" />
          </Link>
        </div>
      </section>

      {/* How It Works Section */}
      <section className="py-16 px-4 bg-white">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-3xl md:text-4xl font-bold text-center text-gray-900 mb-12">
            How to Use FinSight
          </h2>
          
          <div className="grid md:grid-cols-2 gap-8 mb-16">
            {/* Insights Center */}
            <div className="bg-gradient-to-br from-purple-50 to-pink-50 p-8 rounded-2xl shadow-lg">
              <div className="flex items-center gap-3 mb-6">
                <div className="p-3 bg-purple-600 rounded-lg">
                  <Lightbulb className="w-8 h-8 text-white" />
                </div>
                <h3 className="text-2xl font-bold text-gray-900">Insights Center</h3>
              </div>
              
              <p className="text-gray-700 mb-6">
                Your centralized hub for AI-generated procurement insights with executive-ready analysis.
              </p>
              
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-purple-600 mt-1 flex-shrink-0" />
                  <div>
                    <p className="font-semibold text-gray-900">View Insights</p>
                    <p className="text-sm text-gray-600">Browse 20+ pre-generated insights categorized by Cost Optimization, Risk Management, and Supplier Performance</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-purple-600 mt-1 flex-shrink-0" />
                  <div>
                    <p className="font-semibold text-gray-900">Filter & Organize</p>
                    <p className="text-sm text-gray-600">Filter by HFM entity, assigned analyst (analyst1-3), priority level, or impact category</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-purple-600 mt-1 flex-shrink-0" />
                  <div>
                    <p className="font-semibold text-gray-900">Deep Dive</p>
                    <p className="text-sm text-gray-600">Click any insight to see detailed analysis, SQL evidence, and actionable recommendations</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-purple-600 mt-1 flex-shrink-0" />
                  <div>
                    <p className="font-semibold text-gray-900">Track Progress</p>
                    <p className="text-sm text-gray-600">Monitor approval status and review notes from finance leadership</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Live Agent Chat */}
            <div className="bg-gradient-to-br from-blue-50 to-cyan-50 p-8 rounded-2xl shadow-lg">
              <div className="flex items-center gap-3 mb-6">
                <div className="p-3 bg-blue-600 rounded-lg">
                  <MessageSquare className="w-8 h-8 text-white" />
                </div>
                <h3 className="text-2xl font-bold text-gray-900">Live Agent Chat</h3>
              </div>
              
              <p className="text-gray-700 mb-6">
                Ask questions in natural language and get instant answers from AI personas trained on your data.
              </p>
              
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-blue-600 mt-1 flex-shrink-0" />
                  <div>
                    <p className="font-semibold text-gray-900">Choose Your Persona</p>
                    <p className="text-sm text-gray-600">Quick Answer (fast responses), Detailed Analysis (in-depth), Executive Brief (board-ready), or Data Ops (technical)</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-blue-600 mt-1 flex-shrink-0" />
                  <div>
                    <p className="font-semibold text-gray-900">Ask Questions</p>
                    <p className="text-sm text-gray-600">Type queries like "What's our total ILENSYS spend in 2024?" or "Analyze cost center 120 variance"</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-blue-600 mt-1 flex-shrink-0" />
                  <div>
                    <p className="font-semibold text-gray-900">View Artifacts</p>
                    <p className="text-sm text-gray-600">See SQL queries, charts, and tables in the Reports Panel with downloadable ZIP files</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-blue-600 mt-1 flex-shrink-0" />
                  <div>
                    <p className="font-semibold text-gray-900">Save & Share</p>
                    <p className="text-sm text-gray-600">Save conversations and share insights with your team via unique links</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Start Guide */}
          <div className="bg-gradient-to-r from-gray-50 to-gray-100 p-8 rounded-2xl">
            <h3 className="text-2xl font-bold text-gray-900 mb-6 text-center">Getting Started in 3 Steps</h3>
            <div className="grid md:grid-cols-3 gap-6">
              <div className="text-center">
                <div className="w-12 h-12 bg-blue-600 text-white rounded-full flex items-center justify-center mx-auto mb-4 text-xl font-bold">
                  1
                </div>
                <h4 className="font-semibold text-gray-900 mb-2">Sign In</h4>
                <p className="text-sm text-gray-600">Click the blue button above to access your secure account</p>
              </div>
              <div className="text-center">
                <div className="w-12 h-12 bg-blue-600 text-white rounded-full flex items-center justify-center mx-auto mb-4 text-xl font-bold">
                  2
                </div>
                <h4 className="font-semibold text-gray-900 mb-2">Explore Insights</h4>
                <p className="text-sm text-gray-600">Browse the Insights Center or start chatting with AI agents</p>
              </div>
              <div className="text-center">
                <div className="w-12 h-12 bg-blue-600 text-white rounded-full flex items-center justify-center mx-auto mb-4 text-xl font-bold">
                  3
                </div>
                <h4 className="font-semibold text-gray-900 mb-2">Take Action</h4>
                <p className="text-sm text-gray-600">Download reports, share insights, and optimize your operations</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="bg-blue-600 py-16 px-4">
        <div className="max-w-4xl mx-auto text-center">
          <h2 className="text-3xl md:text-4xl font-bold text-white mb-6">
            Ready to Transform Your Analytics?
          </h2>
          <p className="text-xl text-blue-100 mb-8">
            Start exploring your manufacturing data with AI-powered insights
          </p>
          <Link 
            href="/dashboard"
            className="inline-flex items-center gap-3 px-10 py-5 bg-white hover:bg-gray-100 text-blue-600 font-semibold text-xl rounded-xl transition-all shadow-xl hover:scale-105"
          >
            Enter Dashboard
            <ArrowRight className="w-6 h-6" />
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-gray-900 text-gray-400 py-8 px-4">
        <div className="max-w-6xl mx-auto text-center">
          <p className="text-sm">FinSight © 2025 | Secure Manufacturing Analytics Platform</p>
        </div>
      </footer>
    </div>
  )
}
