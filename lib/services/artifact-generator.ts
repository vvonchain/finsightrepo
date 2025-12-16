import {
  SqlArtifact,
  ChartArtifact,
  TableArtifact,
  TableColumn
} from '../types/streaming-events'

interface QueryAnalysis {
  intent: string
  entities: Record<string, string>
  strategy: string
  dataSource: string
}

export class ArtifactGenerator {
  generateSQLArtifact(
    analysis: QueryAnalysis,
    retrievedData: any[]
  ): SqlArtifact | null {
    if (!this.shouldGenerateSQLArtifact(analysis)) {
      return null
    }

    const query = this.constructSQLQuery(analysis)

    return {
      query,
      database: analysis.dataSource === 'baan' ? 'baanspending' : 'coupaspending',
      syntaxHighlight: {
        language: 'sql',
        theme: 'github'
      }
    }
  }

  generateChartArtifact(
    analysis: QueryAnalysis,
    retrievedData: any[]
  ): ChartArtifact | null {
    if (!this.shouldGenerateChartArtifact(analysis, retrievedData)) {
      return null
    }

    const chartType = this.detectChartType(analysis, retrievedData)
    const chartData = this.prepareChartData(retrievedData, analysis, chartType)
    const config = this.generateChartConfig(retrievedData, analysis, chartType)

    return {
      chartType,
      data: chartData,
      config,
      rechartsConfig: {
        margin: { top: 20, right: 30, left: 20, bottom: 5 },
        responsive: true
      }
    }
  }

  generateTableArtifact(
    analysis: QueryAnalysis,
    retrievedData: any[]
  ): TableArtifact | null {
    if (!this.shouldGenerateTableArtifact(analysis, retrievedData)) {
      return null
    }

    const columns = this.generateTableColumns(retrievedData, analysis.dataSource)
    const formattedData = this.formatTableData(retrievedData, analysis.dataSource)

    return {
      columns,
      data: formattedData,
      pagination: {
        page: 1,
        pageSize: 20,
        total: retrievedData.length
      }
    }
  }

  private shouldGenerateSQLArtifact(analysis: QueryAnalysis): boolean {
    return (
      analysis.intent.includes('supplier') ||
      analysis.intent.includes('spend') ||
      analysis.strategy === 'AGGREGATION'
    )
  }

  private shouldGenerateChartArtifact(
    analysis: QueryAnalysis,
    data: any[]
  ): boolean {
    if (data.length === 0) return false

    return (
      analysis.strategy === 'AGGREGATION' ||
      analysis.strategy === 'TRENDING' ||
      analysis.intent.includes('spend') ||
      analysis.intent.includes('trend') ||
      (data.length > 1 && data.length <= 100 && this.hasNumericData(data))
    )
  }

  private shouldGenerateTableArtifact(
    analysis: QueryAnalysis,
    data: any[]
  ): boolean {
    if (data.length === 0) return false

    return (
      analysis.intent.includes('supplier') ||
      analysis.intent.includes('spend') ||
      (data.length > 0 && data.length <= 1000)
    )
  }

  private constructSQLQuery(analysis: QueryAnalysis): string {
    const tableName = analysis.dataSource === 'baan' ? 'baan_procurement' : 'coupa_financials'
    
    if (analysis.strategy === 'AGGREGATION') {
      return this.buildAggregationQuery(tableName, analysis)
    } else {
      return this.buildSelectQuery(tableName, analysis)
    }
  }

  private buildSelectQuery(tableName: string, analysis: QueryAnalysis): string {
    const columns = tableName === 'baan_procurement'
      ? ['supplier', 'reporting_total', 'invoice_created_date', 'commodity', 'description']
      : ['account', 'amount', 'fiscal_day', 'cost_center', 'hfm_entity']

    let query = `SELECT ${columns.join(', ')}\nFROM ${tableName}`

    const whereClauses: string[] = []

    whereClauses.push(`location ILIKE '%Asheville NC%'`)

    if (whereClauses.length > 0) {
      query += `\nWHERE ${whereClauses.join('\n  AND ')}`
    }

    query += '\nLIMIT 100;'

    return query
  }

  private buildAggregationQuery(tableName: string, analysis: QueryAnalysis): string {
    let query = ''

    if (tableName === 'baan_procurement') {
      query = `SELECT 
  supplier,
  COUNT(*) as transaction_count,
  SUM(reporting_total) as total_spend,
  AVG(reporting_total) as avg_spend
FROM ${tableName}`
    } else {
      query = `SELECT 
  account,
  cost_center,
  COUNT(*) as transaction_count,
  SUM(amount) as total_amount,
  AVG(amount) as avg_amount
FROM ${tableName}`
    }

    const whereClauses: string[] = []
    whereClauses.push(`location ILIKE '%Asheville NC%'`)

    if (whereClauses.length > 0) {
      query += `\nWHERE ${whereClauses.join('\n  AND ')}`
    }

    if (tableName === 'baan_procurement') {
      query += '\nGROUP BY supplier\nORDER BY total_spend DESC'
    } else {
      query += '\nGROUP BY account, cost_center\nORDER BY total_amount DESC'
    }

    query += '\nLIMIT 50;'

    return query
  }

  private detectChartType(
    analysis: QueryAnalysis,
    data: any[]
  ): 'bar' | 'line' | 'pie' | 'area' | 'scatter' {
    if (analysis.intent === 'trend_analysis') {
      return 'line'
    }

    if (analysis.strategy === 'AGGREGATION' && data.length <= 10) {
      return 'pie'
    }

    if (analysis.strategy === 'AGGREGATION' && data.length > 10) {
      return 'bar'
    }

    if (this.hasTemporalData(data)) {
      return 'area'
    }

    return 'bar'
  }

  private prepareChartData(
    data: any[],
    analysis: QueryAnalysis,
    chartType: string
  ): any[] {
    if (analysis.dataSource === 'baan') {
      if (analysis.strategy === 'AGGREGATION') {
        return data.map(record => ({
          name: record.supplier || 'Unknown',
          value: parseFloat(record.total_spend || record.reporting_total || 0),
          count: record.transaction_count || 1
        }))
      } else {
        return data.map(record => ({
          name: record.supplier || 'Unknown',
          value: parseFloat(record.reporting_total || 0),
          date: record.invoice_created_date
        }))
      }
    }

    if (analysis.dataSource === 'coupa') {
      if (analysis.strategy === 'AGGREGATION') {
        return data.map(record => ({
          name: record.account || 'Unknown',
          value: parseFloat(record.total_amount || record.amount || 0),
          count: record.transaction_count || 1
        }))
      } else {
        return data.map(record => ({
          name: record.account || 'Unknown',
          value: parseFloat(record.amount || 0),
          date: record.fiscal_day
        }))
      }
    }

    return []
  }

  private generateChartConfig(
    data: any[],
    analysis: QueryAnalysis,
    chartType: string
  ): ChartArtifact['config'] {
    const amountField = analysis.dataSource === 'baan' ? 'total_spend' : 'total_amount'
    const dataSource = analysis.dataSource || analysis?.dataSource || 'baan'

    return {
      dataKey: 'value',
      nameKey: 'name',
      xAxis: chartType === 'line' || chartType === 'area' ? 'date' : 'name',
      yAxis: 'value',
      colors: ['#3b82f6', '#8b5cf6', '#ec4899', '#f59e0b', '#10b981', '#06b6d4'],
      title: this.generateChartTitle(analysis),
      subtitle: `${data.length} records | ${dataSource.toUpperCase()} dataset`
    }
  }

  private generateChartTitle(analysis: QueryAnalysis): string {
    if (analysis.intent.includes('supplier')) {
      return 'Supplier Spending Analysis'
    }

    if (analysis.intent.includes('overhead')) {
      return 'Manufacturing Overhead Analysis'
    }

    if (analysis.intent === 'spend_analysis') {
      return 'Spending Analysis'
    }

    if (analysis.intent === 'trend_analysis' || analysis.strategy === 'TRENDING') {
      return 'Trend Analysis'
    }

    return 'Financial Analysis'
  }

  private generateTableColumns(data: any[], dataSource: string): TableColumn[] {
    if (data.length === 0) return []

    const sampleRecord = data[0]

    if (dataSource === 'baan') {
      if (sampleRecord.hasOwnProperty('total_spend')) {
        return [
          { id: 'supplier', header: 'Supplier', accessor: 'supplier', type: 'string', sortable: true, filterable: true },
          { id: 'transaction_count', header: 'Transactions', accessor: 'transaction_count', type: 'number', sortable: true },
          { id: 'total_spend', header: 'Total Spend', accessor: 'total_spend', type: 'currency', format: 'USD', sortable: true },
          { id: 'avg_spend', header: 'Avg Spend', accessor: 'avg_spend', type: 'currency', format: 'USD', sortable: true },
          { id: 'first_transaction', header: 'First Transaction', accessor: 'first_transaction', type: 'date', sortable: true },
          { id: 'last_transaction', header: 'Last Transaction', accessor: 'last_transaction', type: 'date', sortable: true }
        ]
      } else {
        return [
          { id: 'id', header: 'ID', accessor: 'id', type: 'number', sortable: true },
          { id: 'supplier', header: 'Supplier', accessor: 'supplier', type: 'string', sortable: true, filterable: true },
          { id: 'reporting_total', header: 'Amount', accessor: 'reporting_total', type: 'currency', format: 'USD', sortable: true },
          { id: 'invoice_created_date', header: 'Date', accessor: 'invoice_created_date', type: 'date', sortable: true },
          { id: 'commodity', header: 'Commodity', accessor: 'commodity', type: 'string', filterable: true },
          { id: 'description', header: 'Description', accessor: 'description', type: 'string' }
        ]
      }
    }

    if (dataSource === 'coupa') {
      if (sampleRecord.hasOwnProperty('total_amount')) {
        return [
          { id: 'account', header: 'Account', accessor: 'account', type: 'string', sortable: true, filterable: true },
          { id: 'cost_center', header: 'Cost Center', accessor: 'cost_center', type: 'string', sortable: true, filterable: true },
          { id: 'transaction_count', header: 'Transactions', accessor: 'transaction_count', type: 'number', sortable: true },
          { id: 'total_amount', header: 'Total Amount', accessor: 'total_amount', type: 'currency', format: 'USD', sortable: true },
          { id: 'avg_amount', header: 'Avg Amount', accessor: 'avg_amount', type: 'currency', format: 'USD', sortable: true }
        ]
      } else {
        return [
          { id: 'id', header: 'ID', accessor: 'id', type: 'number', sortable: true },
          { id: 'account', header: 'Account', accessor: 'account', type: 'string', sortable: true, filterable: true },
          { id: 'amount', header: 'Amount', accessor: 'amount', type: 'currency', format: 'USD', sortable: true },
          { id: 'fiscal_day', header: 'Date', accessor: 'fiscal_day', type: 'date', sortable: true },
          { id: 'cost_center', header: 'Cost Center', accessor: 'cost_center', type: 'string', filterable: true },
          { id: 'hfm_entity', header: 'Entity', accessor: 'hfm_entity', type: 'string', filterable: true }
        ]
      }
    }

    return []
  }

  private formatTableData(data: any[], dataSource: string): any[] {
    return data.map(record => {
      const formatted: any = { ...record }

      if (dataSource === 'baan') {
        if (formatted.reporting_total) {
          formatted.reporting_total = parseFloat(formatted.reporting_total)
        }
        if (formatted.total_spend) {
          formatted.total_spend = parseFloat(formatted.total_spend)
        }
        if (formatted.avg_spend) {
          formatted.avg_spend = parseFloat(formatted.avg_spend)
        }
      }

      if (dataSource === 'coupa') {
        if (formatted.amount) {
          formatted.amount = parseFloat(formatted.amount)
        }
        if (formatted.total_amount) {
          formatted.total_amount = parseFloat(formatted.total_amount)
        }
        if (formatted.avg_amount) {
          formatted.avg_amount = parseFloat(formatted.avg_amount)
        }
      }

      return formatted
    })
  }

  private hasNumericData(data: any[]): boolean {
    if (data.length === 0) return false

    const firstRecord = data[0]
    const numericFields = Object.keys(firstRecord).filter(key => {
      const value = firstRecord[key]
      return typeof value === 'number' || !isNaN(parseFloat(value))
    })

    return numericFields.length > 0
  }

  private hasTemporalData(data: any[]): boolean {
    if (data.length === 0) return false

    const firstRecord = data[0]
    return (
      firstRecord.hasOwnProperty('invoice_created_date') ||
      firstRecord.hasOwnProperty('fiscal_day') ||
      firstRecord.hasOwnProperty('date')
    )
  }
}
