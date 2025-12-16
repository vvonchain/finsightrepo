/**
 * EvidenceViewer Component - Usage Examples
 * 
 * This file demonstrates various ways to use the EvidenceViewer component
 * in the FinSight chat system.
 */

import React from 'react'
import { EvidenceViewer } from './EvidenceViewer'

/**
 * Example 1: Basic Evidence Table
 * Shows minimal configuration with just data and columns
 */
export function BasicEvidenceExample() {
  const data = [
    { id: 1, supplier: 'Acme Corp', amount: 50000, category: 'IT Services' },
    { id: 2, supplier: 'Tech Inc', amount: 75000, category: 'Software' },
    { id: 3, supplier: 'Office Plus', amount: 12000, category: 'Supplies' },
  ]

  const columns = [
    { id: 'id', header: 'ID', accessor: 'id', type: 'number' as const, sortable: true },
    { id: 'supplier', header: 'Supplier Name', accessor: 'supplier', type: 'string' as const, sortable: true },
    { id: 'amount', header: 'Amount', accessor: 'amount', type: 'currency' as const, sortable: true },
    { id: 'category', header: 'Category', accessor: 'category', type: 'string' as const, sortable: true },
  ]

  return (
    <EvidenceViewer
      data={data}
      columns={columns}
    />
  )
}

/**
 * Example 2: Evidence with Query and Metadata
 * Shows full configuration with query context and filtering info
 */
export function DetailedEvidenceExample() {
  const transactionData = [
    { 
      date: '2024-01-15', 
      vendor: 'Acme Corp', 
      invoice: 'INV-001', 
      amount: 50000,
      status: 'Paid' 
    },
    { 
      date: '2024-01-20', 
      vendor: 'Tech Inc', 
      invoice: 'INV-002', 
      amount: 75000,
      status: 'Pending' 
    },
    // ... more transactions
  ]

  const columns = [
    { id: 'date', header: 'Date', accessor: 'date', type: 'date' as const, sortable: true },
    { id: 'vendor', header: 'Vendor', accessor: 'vendor', type: 'string' as const, sortable: true },
    { id: 'invoice', header: 'Invoice #', accessor: 'invoice', type: 'string' as const, sortable: true },
    { id: 'amount', header: 'Amount', accessor: 'amount', type: 'currency' as const, sortable: true },
    { id: 'status', header: 'Status', accessor: 'status', type: 'string' as const, sortable: true },
  ]

  return (
    <EvidenceViewer
      data={transactionData}
      columns={columns}
      query="Show all transactions over $10,000 in Q1 2024"
      metadata={{
        timestamp: new Date().toISOString(),
        filters: {
          minAmount: 10000,
          quarter: 'Q1',
          year: 2024,
          status: 'all'
        }
      }}
      defaultCollapsed={false}
    />
  )
}

/**
 * Example 3: Large Dataset with Pagination
 * Demonstrates handling of datasets larger than 100 rows
 */
export function LargeDatasetExample() {
  // Generate sample data (500 rows)
  const largeDataset = Array.from({ length: 500 }, (_, i) => ({
    id: i + 1,
    date: new Date(2024, 0, (i % 30) + 1).toISOString(),
    supplier: `Supplier ${String.fromCharCode(65 + (i % 26))}`,
    po_number: `PO-${String(10000 + i).padStart(6, '0')}`,
    amount: Math.floor(Math.random() * 100000) + 1000,
    category: ['IT', 'Marketing', 'Operations', 'HR'][i % 4]
  }))

  const columns = [
    { id: 'id', header: 'ID', accessor: 'id', type: 'number' as const },
    { id: 'date', header: 'Date', accessor: 'date', type: 'date' as const },
    { id: 'supplier', header: 'Supplier', accessor: 'supplier', type: 'string' as const },
    { id: 'po_number', header: 'PO Number', accessor: 'po_number', type: 'string' as const },
    { id: 'amount', header: 'Amount', accessor: 'amount', type: 'currency' as const },
    { id: 'category', header: 'Category', accessor: 'category', type: 'string' as const },
  ]

  return (
    <EvidenceViewer
      data={largeDataset}
      columns={columns}
      query="All procurement transactions for 2024"
      metadata={{
        timestamp: new Date().toISOString(),
        filters: { year: 2024 }
      }}
    />
  )
}

/**
 * Example 4: Streaming Integration
 * Shows how to use with the chat streaming API
 */
export function StreamingIntegrationExample() {
  // This would typically come from the streaming API
  const artifactContent = {
    columns: [
      { id: 'supplier', header: 'Supplier', accessor: 'supplier_name', type: 'string' as const },
      { id: 'total', header: 'Total Spend', accessor: 'total_amount', type: 'currency' as const },
      { id: 'count', header: 'Transaction Count', accessor: 'transaction_count', type: 'number' as const },
    ],
    data: [
      { supplier_name: 'Acme Corp', total_amount: 250000, transaction_count: 45 },
      { supplier_name: 'Tech Inc', total_amount: 180000, transaction_count: 32 },
      { supplier_name: 'Office Plus', total_amount: 95000, transaction_count: 78 },
    ],
    query: 'Top 3 suppliers by total spending in 2024',
    filters: { year: 2024, limit: 3 }
  }

  return (
    <EvidenceViewer
      data={artifactContent.data}
      columns={artifactContent.columns}
      query={artifactContent.query}
      metadata={{
        timestamp: new Date().toISOString(),
        filters: artifactContent.filters
      }}
      defaultCollapsed={true}
    />
  )
}

/**
 * Example 5: API Integration Pattern
 * Shows how to fetch data from an API and display in EvidenceViewer
 */
export function APIIntegrationExample() {
  const [evidenceData, setEvidenceData] = React.useState<any[]>([])
  const [loading, setLoading] = React.useState(true)

  React.useEffect(() => {
    const fetchEvidence = async () => {
      try {
        const response = await fetch('/api/evidence/sample/123/spending')
        const result = await response.json()
        setEvidenceData(result.data || [])
      } catch (error) {
        console.error('Failed to fetch evidence:', error)
      } finally {
        setLoading(false)
      }
    }

    fetchEvidence()
  }, [])

  const columns = [
    { id: 'vendor', header: 'Vendor', accessor: 'vendor_name', type: 'string' as const },
    { id: 'amount', header: 'Amount', accessor: 'total_amount', type: 'currency' as const },
    { id: 'date', header: 'Date', accessor: 'transaction_date', type: 'date' as const },
  ]

  if (loading) {
    return <div className="animate-pulse bg-gray-100 rounded-lg p-4 h-48" />
  }

  return (
    <EvidenceViewer
      data={evidenceData}
      columns={columns}
      query="Vendor spending analysis"
      metadata={{
        timestamp: new Date().toISOString(),
        dataSource: 'procurement_database'
      }}
    />
  )
}

/**
 * Example 6: Custom Styling
 * Shows how to apply custom styling to the component
 */
export function CustomStyledExample() {
  const data = [
    { metric: 'Total Spend', value: 1250000, change: 15.5 },
    { metric: 'Avg Transaction', value: 8500, change: -3.2 },
    { metric: 'Supplier Count', value: 145, change: 8.0 },
  ]

  const columns = [
    { id: 'metric', header: 'Metric', accessor: 'metric', type: 'string' as const },
    { id: 'value', header: 'Value', accessor: 'value', type: 'currency' as const },
    { id: 'change', header: 'Change %', accessor: 'change', type: 'number' as const },
  ]

  return (
    <div className="max-w-4xl mx-auto">
      <EvidenceViewer
        data={data}
        columns={columns}
        query="Key performance metrics"
        className="shadow-lg"
      />
    </div>
  )
}
