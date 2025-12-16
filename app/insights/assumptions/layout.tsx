'use client'

import { Sidebar } from '@/components/ui/sidebar'
import { FileText } from 'lucide-react'

export default function AssumptionsLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <Sidebar>
      <div className="min-h-screen bg-gray-50">
        <div className="max-w-5xl mx-auto px-6 py-8">
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-2">
              <FileText className="h-7 w-7 text-gray-700" />
              <h1 className="text-3xl font-semibold text-gray-900">
                Business Rules & Assumptions
              </h1>
            </div>
            <p className="text-gray-600 text-base">
              Living documentation for finance team review - assumptions and calculation logic for cost savings insights
            </p>
          </div>

          {children}
        </div>
      </div>
    </Sidebar>
  )
}
