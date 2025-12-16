import { Metadata } from 'next'
import { Sidebar } from "@/components/ui/sidebar"
import { requireUser } from '@/lib/auth'
import { TransactionSearchClient } from './transaction-search-client'
import { Search, Database, FileSpreadsheet, TrendingUp } from 'lucide-react'

export const metadata: Metadata = {
  title: 'Transaction Search | FinSight',
  description: 'Search and explore transactions across all spending tables'
}

export const dynamic = 'force-dynamic'

const TABLE_INFO = [
  {
    name: 'baanspending',
    label: 'Baan Spending',
    description: 'Supplier and commodity transactions from Baan ERP',
    keyFilters: ['supplier', 'commodity', 'invoice_number', 'location'],
    icon: '📦',
    color: 'blue'
  },
  {
    name: 'coupaspending', 
    label: 'Coupa Spending',
    description: 'HFM entity and cost group transactions from Coupa',
    keyFilters: ['hfm_entity', 'hfm_cost_group', 'fim_account', 'reference'],
    icon: '📊',
    color: 'purple'
  },
  {
    name: 'baan_coupa_matched',
    label: 'Matched Records',
    description: 'Cross-system matched transactions for dimensional analysis',
    keyFilters: ['baan_supplier', 'coupa_hfm_entity', 'baan_commodity'],
    icon: '🔗',
    color: 'green'
  }
]

export default async function TransactionsPage() {
  await requireUser()

  return (
    <Sidebar>
      <div className="p-8">
        <div className="max-w-[1600px] mx-auto space-y-6">
          {/* Header */}
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-lg bg-blue-50 text-blue-600">
                  <Search className="w-6 h-6" />
                </div>
                <div>
                  <h1 className="text-2xl font-bold text-gray-900">
                    Transaction Search
                  </h1>
                  <p className="text-gray-600">
                    Search and explore transactions across Baan, Coupa, and matched records
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Stats Cards */}
          <div className="grid grid-cols-3 gap-4">
            {TABLE_INFO.map((table) => (
              <div
                key={table.name}
                className={`bg-gradient-to-br ${
                  table.color === 'blue' ? 'from-blue-50 to-indigo-50 border-blue-200' :
                  table.color === 'purple' ? 'from-purple-50 to-violet-50 border-purple-200' :
                  'from-green-50 to-emerald-50 border-green-200'
                } border rounded-lg p-4`}
              >
                <div className="flex items-center gap-3">
                  <span className="text-2xl">{table.icon}</span>
                  <div>
                    <h3 className="font-semibold text-gray-900">{table.label}</h3>
                    <p className="text-xs text-gray-600">{table.description}</p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1">
                  {table.keyFilters.map((filter) => (
                    <span
                      key={filter}
                      className={`text-xs px-2 py-0.5 rounded-full ${
                        table.color === 'blue' ? 'bg-blue-100 text-blue-700' :
                        table.color === 'purple' ? 'bg-purple-100 text-purple-700' :
                        'bg-green-100 text-green-700'
                      }`}
                    >
                      {filter.replace(/_/g, ' ')}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Search Interface */}
          <TransactionSearchClient />
        </div>
      </div>
    </Sidebar>
  )
}
