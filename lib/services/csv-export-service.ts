/**
 * CSV Export Service
 * Handles conversion of query results to CSV format with metadata headers
 */

interface ExportMetadata {
  query?: string
  timestamp?: string
  filters?: Record<string, any>
  rowCount?: number
  [key: string]: any
}

interface ExportOptions {
  filename?: string
  includeMetadata?: boolean
  metadata?: ExportMetadata
}

/**
 * Escapes CSV field values to handle special characters
 */
function escapeCsvField(value: any): string {
  if (value === null || value === undefined) {
    return ''
  }

  const stringValue = String(value)

  // If value contains comma, quote, or newline, wrap in quotes and escape internal quotes
  if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n')) {
    return `"${stringValue.replace(/"/g, '""')}"`
  }

  return stringValue
}

/**
 * Formats a value based on its type for CSV export
 */
function formatCsvValue(value: any): string {
  if (value === null || value === undefined) {
    return ''
  }

  // Handle dates
  if (value instanceof Date) {
    return value.toISOString()
  }

  // Handle numbers - preserve precision
  if (typeof value === 'number') {
    return String(value)
  }

  // Handle booleans
  if (typeof value === 'boolean') {
    return value ? 'TRUE' : 'FALSE'
  }

  // Handle objects/arrays - stringify them
  if (typeof value === 'object') {
    return JSON.stringify(value)
  }

  return String(value)
}

/**
 * Generates metadata header rows for CSV
 */
function generateMetadataHeader(metadata: ExportMetadata): string {
  const lines: string[] = []
  
  lines.push('# Export Metadata')
  
  if (metadata.query) {
    lines.push(`# Query: ${metadata.query.replace(/\n/g, ' ')}`)
  }
  
  if (metadata.timestamp) {
    lines.push(`# Generated: ${metadata.timestamp}`)
  } else {
    lines.push(`# Generated: ${new Date().toISOString()}`)
  }
  
  if (metadata.rowCount !== undefined) {
    lines.push(`# Row Count: ${metadata.rowCount.toLocaleString()}`)
  }
  
  if (metadata.filters && Object.keys(metadata.filters).length > 0) {
    lines.push(`# Filters: ${JSON.stringify(metadata.filters)}`)
  }
  
  // Add any additional metadata fields
  Object.entries(metadata).forEach(([key, value]) => {
    if (!['query', 'timestamp', 'rowCount', 'filters'].includes(key)) {
      lines.push(`# ${key}: ${value}`)
    }
  })
  
  lines.push('') // Empty line separator
  
  return lines.join('\n')
}

/**
 * Converts an array of objects to CSV format
 */
export function arrayToCSV(
  data: any[],
  columns?: string[] | { header: string; accessor: string; type?: string }[]
): string {
  if (!data || data.length === 0) {
    return ''
  }

  // Determine columns
  let headers: string[]
  let accessors: string[]
  let columnTypes: (string | undefined)[]

  if (!columns) {
    // Auto-detect columns from first row
    headers = Object.keys(data[0])
    accessors = headers
    columnTypes = headers.map(() => undefined)
  } else if (typeof columns[0] === 'string') {
    // Simple string array of column names
    headers = columns as string[]
    accessors = columns as string[]
    columnTypes = headers.map(() => undefined)
  } else {
    // Column definition objects
    const colDefs = columns as { header: string; accessor: string; type?: string }[]
    headers = colDefs.map(c => c.header)
    accessors = colDefs.map(c => c.accessor)
    columnTypes = colDefs.map(c => c.type)
  }

  // Build CSV header row
  const csvHeaders = headers.map(escapeCsvField).join(',')

  // Build CSV data rows
  const csvRows = data.map(row => {
    return accessors
      .map((accessor, index) => {
        const value = row[accessor]
        const formattedValue = formatCsvValue(value)
        return escapeCsvField(formattedValue)
      })
      .join(',')
  })

  return [csvHeaders, ...csvRows].join('\n')
}

/**
 * Downloads CSV data as a file
 */
export function downloadCSV(
  data: any[],
  options: ExportOptions = {}
): void {
  const {
    filename = `export-${new Date().toISOString().split('T')[0]}.csv`,
    includeMetadata = true,
    metadata = {}
  } = options

  // Add row count to metadata if not provided
  if (metadata.rowCount === undefined) {
    metadata.rowCount = data.length
  }

  // Generate CSV content
  let csvContent = ''

  // Add metadata header if requested
  if (includeMetadata && Object.keys(metadata).length > 0) {
    csvContent += generateMetadataHeader(metadata)
    csvContent += '\n'
  }

  // Add data rows
  csvContent += arrayToCSV(data)

  // Create blob and download
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const link = document.createElement('a')
  const url = URL.createObjectURL(blob)

  link.setAttribute('href', url)
  link.setAttribute('download', filename)
  link.style.visibility = 'hidden'

  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)

  // Clean up
  URL.revokeObjectURL(url)
}

/**
 * Downloads CSV with column definitions
 */
export function downloadCSVWithColumns(
  data: any[],
  columns: { header: string; accessor: string; type?: string }[],
  options: ExportOptions = {}
): void {
  const {
    filename = `export-${new Date().toISOString().split('T')[0]}.csv`,
    includeMetadata = true,
    metadata = {}
  } = options

  // Add row count to metadata if not provided
  if (metadata.rowCount === undefined) {
    metadata.rowCount = data.length
  }

  // Generate CSV content
  let csvContent = ''

  // Add metadata header if requested
  if (includeMetadata && Object.keys(metadata).length > 0) {
    csvContent += generateMetadataHeader(metadata)
    csvContent += '\n'
  }

  // Add data with column definitions
  csvContent += arrayToCSV(data, columns)

  // Create blob and download
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const link = document.createElement('a')
  const url = URL.createObjectURL(blob)

  link.setAttribute('href', url)
  link.setAttribute('download', filename)
  link.style.visibility = 'hidden'

  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)

  // Clean up
  URL.revokeObjectURL(url)
}

/**
 * Generates a CSV string with metadata (for testing or API responses)
 */
export function generateCSVString(
  data: any[],
  columns?: { header: string; accessor: string; type?: string }[],
  metadata?: ExportMetadata
): string {
  let csvContent = ''

  // Add metadata header if provided
  if (metadata && Object.keys(metadata).length > 0) {
    csvContent += generateMetadataHeader(metadata)
    csvContent += '\n'
  }

  // Add data
  csvContent += arrayToCSV(data, columns)

  return csvContent
}
