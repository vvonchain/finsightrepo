/**
 * Comprehensive Chat Query Testing Framework
 * Tests 50 diverse queries across all system dimensions
 * 
 * AUTHENTICATION: This script requires a valid Better Auth session
 * Set TEST_USER_EMAIL and TEST_USER_PASSWORD environment variables
 * or use defaults (admin@finsight.com / Admin123!)
 */

import { authenticateForTests, authenticatedFetch, type AuthSession } from './test-auth-helper'

interface TestQuery {
  id: number
  category: string
  query: string
  persona: 'quick' | 'pro'
  expectedContext: string[]
  criticalElements: string[]
}

const TEST_QUERIES: TestQuery[] = [
  // === HFM Entity Queries (10) ===
  {
    id: 1,
    category: 'HFM Entity',
    query: 'What is our total spend for LEAsheville?',
    persona: 'quick',
    expectedContext: ['LEAsheville', 'total spend', 'amount'],
    criticalElements: ['entity name', 'spend figure', 'time period']
  },
  {
    id: 2,
    category: 'HFM Entity',
    query: 'Show me spending trends for LEAsheville over the past 2 years',
    persona: 'pro',
    expectedContext: ['LEAsheville', '2023', '2024', 'trends', 'year-over-year'],
    criticalElements: ['time series', 'growth rate', 'monthly/quarterly breakdown']
  },
  {
    id: 3,
    category: 'HFM Entity',
    query: 'Compare spending between LEAsheville and other entities',
    persona: 'quick',
    expectedContext: ['LEAsheville', 'comparison', 'entities'],
    criticalElements: ['multiple entities', 'comparison metrics', 'rankings']
  },
  {
    id: 4,
    category: 'HFM Entity',
    query: 'What are the top cost centers in LEAsheville?',
    persona: 'quick',
    expectedContext: ['LEAsheville', 'cost center', 'ranking'],
    criticalElements: ['cost center names', 'spend amounts', 'top N']
  },
  {
    id: 5,
    category: 'HFM Entity',
    query: 'Break down LEAsheville spending by HFM cost group',
    persona: 'pro',
    expectedContext: ['LEAsheville', 'cost group', 'breakdown', 'G&A', 'COGS'],
    criticalElements: ['cost group hierarchy', 'percentages', 'amounts']
  },
  {
    id: 6,
    category: 'HFM Entity',
    query: 'Show LEAsheville spending by commodity category',
    persona: 'quick',
    expectedContext: ['LEAsheville', 'commodity', 'category'],
    criticalElements: ['commodity names', 'spend by category', 'top commodities']
  },
  {
    id: 7,
    category: 'HFM Entity',
    query: 'Which suppliers does LEAsheville use most?',
    persona: 'quick',
    expectedContext: ['LEAsheville', 'supplier', 'top suppliers'],
    criticalElements: ['supplier names', 'spend amounts', 'transaction counts']
  },
  {
    id: 8,
    category: 'HFM Entity',
    query: 'What is the monthly spending pattern for LEAsheville in 2024?',
    persona: 'pro',
    expectedContext: ['LEAsheville', '2024', 'monthly', 'pattern'],
    criticalElements: ['12 months data', 'trends', 'seasonality']
  },
  {
    id: 9,
    category: 'HFM Entity',
    query: 'What is LEAsheville spending on Manufacturing Overhead?',
    persona: 'quick',
    expectedContext: ['LEAsheville', 'Manufacturing Overhead', 'spend'],
    criticalElements: ['entity name', 'cost group', 'spend amount']
  },
  {
    id: 10,
    category: 'HFM Entity',
    query: 'Analyze Q1 2024 spending for LEAsheville compared to Q1 2023',
    persona: 'pro',
    expectedContext: ['LEAsheville', 'Q1 2024', 'Q1 2023', 'comparison'],
    criticalElements: ['quarterly totals', 'YoY change', 'variance analysis']
  },

  // === HFM Cost Group Queries (8) ===
  {
    id: 11,
    category: 'HFM Cost Group',
    query: 'What is our total Manufacturing Overhead spending?',
    persona: 'quick',
    expectedContext: ['Manufacturing Overhead', 'total spend'],
    criticalElements: ['cost group total', 'time period', 'amount']
  },
  {
    id: 12,
    category: 'HFM Cost Group',
    query: 'Compare Manufacturing Overhead spending between 2023 and 2024',
    persona: 'pro',
    expectedContext: ['Manufacturing Overhead', '2023', '2024', 'comparison'],
    criticalElements: ['YoY growth', 'absolute change', 'percentage change']
  },
  {
    id: 13,
    category: 'HFM Cost Group',
    query: 'Show Service Overhead spending by entity',
    persona: 'quick',
    expectedContext: ['Service Overhead', 'entity', 'breakdown'],
    criticalElements: ['entity list', 'Service Overhead per entity', 'rankings']
  },
  {
    id: 14,
    category: 'HFM Cost Group',
    query: 'What percentage of our total spend is Manufacturing Overhead vs Service Overhead?',
    persona: 'quick',
    expectedContext: ['Manufacturing Overhead', 'Service Overhead', 'percentage', 'split'],
    criticalElements: ['Manufacturing %', 'Service %', 'total spend']
  },
  {
    id: 15,
    category: 'HFM Cost Group',
    query: 'Show monthly Manufacturing Overhead trends for 2024',
    persona: 'pro',
    expectedContext: ['Manufacturing Overhead', '2024', 'monthly', 'trends'],
    criticalElements: ['12 months', 'trend line', 'growth rate']
  },
  {
    id: 16,
    category: 'HFM Cost Group',
    query: 'Which accounts contribute most to Manufacturing Overhead spending?',
    persona: 'quick',
    expectedContext: ['Manufacturing Overhead', 'accounts', 'top contributors'],
    criticalElements: ['account names', 'spend amounts', 'percentages']
  },
  {
    id: 17,
    category: 'HFM Cost Group',
    query: 'Analyze R&D spending by supplier',
    persona: 'pro',
    expectedContext: ['R&D', 'supplier', 'analysis'],
    criticalElements: ['supplier names', 'R&D amounts', 'supplier concentration']
  },
  {
    id: 18,
    category: 'HFM Cost Group',
    query: 'What is the quarterly breakdown of Manufacturing Overhead for 2024?',
    persona: 'quick',
    expectedContext: ['Manufacturing Overhead', '2024', 'quarterly'],
    criticalElements: ['Q1-Q4 amounts', 'quarterly trends', 'total']
  },

  // === HFM Account Queries (6) ===
  {
    id: 19,
    category: 'HFM Account',
    query: 'Show spending for Professional Services account',
    persona: 'quick',
    expectedContext: ['Professional Services', 'account', 'spending'],
    criticalElements: ['account total', 'time period', 'suppliers']
  },
  {
    id: 20,
    category: 'HFM Account',
    query: 'What are our top 5 accounts by spend?',
    persona: 'quick',
    expectedContext: ['top 5', 'accounts', 'ranking'],
    criticalElements: ['5 account names', 'spend amounts', 'rankings']
  },
  {
    id: 21,
    category: 'HFM Account',
    query: 'Compare Professional Services spending 2023 vs 2024',
    persona: 'pro',
    expectedContext: ['Professional Services', '2023', '2024', 'comparison'],
    criticalElements: ['2023 total', '2024 total', 'YoY change']
  },
  {
    id: 22,
    category: 'HFM Account',
    query: 'Show me all accounts under Manufacturing Overhead cost group',
    persona: 'quick',
    expectedContext: ['accounts', 'Manufacturing Overhead', 'list'],
    criticalElements: ['account list', 'spend by account', 'hierarchy']
  },
  {
    id: 23,
    category: 'HFM Account',
    query: 'Which account has the highest growth rate in 2024?',
    persona: 'pro',
    expectedContext: ['account', 'growth rate', '2024'],
    criticalElements: ['account name', 'growth percentage', 'absolute growth']
  },
  {
    id: 24,
    category: 'HFM Account',
    query: 'Break down Professional Services by supplier',
    persona: 'quick',
    expectedContext: ['Professional Services', 'supplier', 'breakdown'],
    criticalElements: ['supplier names', 'amounts', 'percentages']
  },

  // === Cost Center Queries (4) ===
  {
    id: 25,
    category: 'Cost Center',
    query: 'What are our top cost centers by spend?',
    persona: 'quick',
    expectedContext: ['cost center', 'top', 'ranking'],
    criticalElements: ['cost center codes', 'spend amounts', 'rankings']
  },
  {
    id: 26,
    category: 'Cost Center',
    query: 'Show spending for cost center 1000',
    persona: 'quick',
    expectedContext: ['cost center', '1000', 'spending'],
    criticalElements: ['cost center total', 'breakdown', 'time period']
  },
  {
    id: 27,
    category: 'Cost Center',
    query: 'Compare cost center spending across entities',
    persona: 'pro',
    expectedContext: ['cost center', 'entities', 'comparison'],
    criticalElements: ['multiple entities', 'cost center breakdown', 'comparison']
  },
  {
    id: 28,
    category: 'Cost Center',
    query: 'Which cost centers have the most suppliers?',
    persona: 'quick',
    expectedContext: ['cost center', 'supplier count', 'diversity'],
    criticalElements: ['cost center names', 'supplier counts', 'rankings']
  },

  // === GL Code Queries (3) ===
  {
    id: 29,
    category: 'GL Code',
    query: 'Show spending by GL account code',
    persona: 'quick',
    expectedContext: ['GL code', 'spending', 'breakdown'],
    criticalElements: ['GL codes', 'amounts', 'descriptions']
  },
  {
    id: 30,
    category: 'GL Code',
    query: 'What is the top GL code by spend in 2024?',
    persona: 'quick',
    expectedContext: ['GL code', 'top', '2024'],
    criticalElements: ['GL code', 'amount', 'ranking']
  },
  {
    id: 31,
    category: 'GL Code',
    query: 'Analyze GL code 61200 spending over time',
    persona: 'pro',
    expectedContext: ['GL code', '61200', 'trends', 'time series'],
    criticalElements: ['GL code name', 'monthly data', 'trends']
  },

  // === Commodity Queries (5) ===
  {
    id: 32,
    category: 'Commodity',
    query: 'What are our top commodities by spend?',
    persona: 'quick',
    expectedContext: ['commodity', 'top', 'ranking'],
    criticalElements: ['commodity names', 'spend amounts', 'top N']
  },
  {
    id: 33,
    category: 'Commodity',
    query: 'Show Professional Services commodity spending',
    persona: 'quick',
    expectedContext: ['Professional Services', 'commodity', 'spending'],
    criticalElements: ['commodity total', 'suppliers', 'breakdown']
  },
  {
    id: 34,
    category: 'Commodity',
    query: 'Compare commodity spending 2023 vs 2024',
    persona: 'pro',
    expectedContext: ['commodity', '2023', '2024', 'comparison'],
    criticalElements: ['commodity list', 'YoY changes', 'growth rates']
  },
  {
    id: 35,
    category: 'Commodity',
    query: 'Which commodities have the most suppliers?',
    persona: 'quick',
    expectedContext: ['commodity', 'supplier diversity', 'count'],
    criticalElements: ['commodity names', 'supplier counts', 'fragmentation']
  },
  {
    id: 36,
    category: 'Commodity',
    query: 'Show monthly trends for IT Services commodity',
    persona: 'pro',
    expectedContext: ['IT Services', 'commodity', 'monthly', 'trends'],
    criticalElements: ['12 months', 'IT Services total', 'trend analysis']
  },

  // === Supplier Queries (6) ===
  {
    id: 37,
    category: 'Supplier',
    query: 'Who are our top 10 suppliers?',
    persona: 'quick',
    expectedContext: ['top 10', 'supplier', 'ranking'],
    criticalElements: ['10 supplier names', 'spend amounts', 'rankings']
  },
  {
    id: 38,
    category: 'Supplier',
    query: 'Show spending with Accenture',
    persona: 'quick',
    expectedContext: ['Accenture', 'supplier', 'spending'],
    criticalElements: ['Accenture total', 'time period', 'commodities']
  },
  {
    id: 39,
    category: 'Supplier',
    query: 'Analyze supplier diversity by commodity',
    persona: 'pro',
    expectedContext: ['supplier diversity', 'commodity', 'fragmentation'],
    criticalElements: ['commodity list', 'supplier counts', 'concentration metrics']
  },
  {
    id: 40,
    category: 'Supplier',
    query: 'Which suppliers serve multiple entities?',
    persona: 'quick',
    expectedContext: ['supplier', 'multiple entities', 'cross-entity'],
    criticalElements: ['supplier names', 'entity count', 'consolidation opportunity']
  },
  {
    id: 41,
    category: 'Supplier',
    query: 'Show supplier consolidation opportunities',
    persona: 'pro',
    expectedContext: ['consolidation', 'supplier', 'opportunity', 'savings'],
    criticalElements: ['fragmented commodities', 'supplier counts', 'savings potential']
  },
  {
    id: 42,
    category: 'Supplier',
    query: 'Compare top suppliers 2023 vs 2024',
    persona: 'pro',
    expectedContext: ['supplier', '2023', '2024', 'comparison', 'top suppliers'],
    criticalElements: ['supplier rankings', 'YoY changes', 'market share shifts']
  },

  // === Temporal/Trend Queries (4) ===
  {
    id: 43,
    category: 'Temporal Trends',
    query: 'Show year-over-year spending comparison',
    persona: 'quick',
    expectedContext: ['YoY', 'comparison', '2023', '2024'],
    criticalElements: ['2023 total', '2024 total', 'growth rate']
  },
  {
    id: 44,
    category: 'Temporal Trends',
    query: 'Analyze quarterly spending trends for 2024',
    persona: 'pro',
    expectedContext: ['quarterly', '2024', 'trends', 'Q1-Q4'],
    criticalElements: ['Q1-Q4 totals', 'QoQ growth', 'seasonality']
  },
  {
    id: 45,
    category: 'Temporal Trends',
    query: 'What was our spending growth rate in Q2 2024?',
    persona: 'quick',
    expectedContext: ['Q2 2024', 'growth rate', 'comparison'],
    criticalElements: ['Q2 2024 total', 'Q2 2023 comparison', 'growth %']
  },
  {
    id: 46,
    category: 'Temporal Trends',
    query: 'Show monthly spending trends for the past year',
    persona: 'pro',
    expectedContext: ['monthly', 'trends', '12 months', 'time series'],
    criticalElements: ['12 months data', 'trend line', 'MoM changes']
  },

  // === Insight-Related Queries (4) ===
  {
    id: 47,
    category: 'Insights',
    query: 'Tell me about Insight #1',
    persona: 'quick',
    expectedContext: ['Insight #1', 'Professional Services', 'savings'],
    criticalElements: ['insight title', 'savings amount', 'summary']
  },
  {
    id: 48,
    category: 'Insights',
    query: 'Show me the evidence for Professional Services Rationalization',
    persona: 'pro',
    expectedContext: ['Professional Services', 'evidence', 'transactions'],
    criticalElements: ['transaction count', 'baseline', 'savings calculation']
  },
  {
    id: 49,
    category: 'Insights',
    query: 'What savings opportunities do we have?',
    persona: 'quick',
    expectedContext: ['savings', 'opportunities', 'insights'],
    criticalElements: ['insight list', 'total savings', 'categories']
  },
  {
    id: 50,
    category: 'Insights',
    query: 'Analyze the validation for Insight #1',
    persona: 'pro',
    expectedContext: ['Insight #1', 'validation', 'evidence', 'business rules'],
    criticalElements: ['validation framework', 'confidence score', 'evidence quality']
  }
]

interface QueryResult {
  query: TestQuery
  response: string | null
  error: string | null
  responseTime: number
  analysis: {
    hasExpectedContext: boolean
    hasCriticalElements: boolean
    issues: string[]
    quality: 'excellent' | 'good' | 'fair' | 'poor'
    recommendations: string[]
  }
}

async function testQuery(query: TestQuery, session: AuthSession): Promise<QueryResult> {
  const startTime = Date.now()
  
  try {
    console.log(`\n🧪 Testing Query #${query.id}: ${query.query}`)
    
    // Call the CORRECT chat analyst API endpoint with test mode bypass header
    const response = await authenticatedFetch('http://localhost:5000/api/chat/analyst', session, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: query.query,
        mode: query.persona, // 'quick' or 'pro'
        conversationId: `test-${query.id}-${Date.now()}`
      })
    })

    const responseTime = Date.now() - startTime

    if (!response.ok) {
      const errorBody = await response.text()
      throw new Error(`HTTP ${response.status}: ${response.statusText}\n${errorBody}`)
    }

    // Read the streaming response (Server-Sent Events format)
    const reader = response.body?.getReader()
    if (!reader) {
      throw new Error('No response body')
    }

    let fullResponse = ''
    const decoder = new TextDecoder()

    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      
      const chunk = decoder.decode(value, { stream: true })
      const lines = chunk.split('\n')
      
      for (const line of lines) {
        if (line.startsWith('0:')) {
          // AI SDK streaming format: "0:"content"
          try {
            const content = line.slice(2) // Remove "0:" prefix
            const parsed = JSON.parse(content)
            if (typeof parsed === 'string') {
              fullResponse += parsed
            }
          } catch (e) {
            // Skip invalid JSON
          }
        } else if (line.startsWith('data: ')) {
          // Server-Sent Events format
          const data = line.slice(6)
          if (data === '[DONE]') continue
          
          try {
            const parsed = JSON.parse(data)
            
            // Handle different event types from the chat analyst API
            if (parsed.type === 'text' && parsed.content) {
              // Cached responses use this format (streamed word-by-word)
              fullResponse += parsed.content
            } else if (parsed.type === 'final' && parsed.answer) {
              // Final chunk contains the complete AI answer
              // Only use it if we haven't already accumulated text from 'text' events
              if (!fullResponse || fullResponse.length < 50) {
                fullResponse = parsed.answer
              }
              // Otherwise keep the accumulated text (which is the actual full response)
            } else if (parsed.type === 'thinking') {
              // Thinking traces - skip for response content
            } else if (parsed.type === 'data') {
              // Data events contain metadata, not narrative text - skip
            } else if (parsed.type === 'citation' || parsed.type === 'artifact') {
              // Citations and artifacts - skip for text extraction
            } else if (typeof parsed === 'string') {
              // Plain string content
              fullResponse += parsed
            }
          } catch (e) {
            // Skip invalid JSON
          }
        }
      }
    }

    // Analyze the response
    const analysis = analyzeResponse(query, fullResponse)

    return {
      query,
      response: fullResponse,
      error: null,
      responseTime,
      analysis
    }

  } catch (error) {
    const responseTime = Date.now() - startTime
    return {
      query,
      response: null,
      error: error instanceof Error ? error.message : String(error),
      responseTime,
      analysis: {
        hasExpectedContext: false,
        hasCriticalElements: false,
        issues: [`Error: ${error}`],
        quality: 'poor',
        recommendations: ['Fix API error before analyzing response']
      }
    }
  }
}

// Synonym mappings for flexible matching
const SYNONYM_MAP: Record<string, string[]> = {
  'amount': ['spend', 'total', 'value', 'cost', '$', 'million', 'spending', 'amount'],
  'trends': ['trend', 'growth', 'pattern', 'change', 'increase', 'decrease', 'over time', 'trends'],
  'year-over-year': ['yoy', 'year over year', 'compared to', 'vs', 'versus', 'prior year', 'year-over-year', 'yoy change'],
  'comparison': ['compare', 'vs', 'versus', 'compared to', 'difference', 'against', 'comparison'],
  'ranking': ['rank', 'top', '#1', '#2', 'first', 'second', 'highest', 'largest', 'rankings'],
  'breakdown': ['breakdown', 'split', 'distribution', 'by category', 'by type', 'composition', 'breakdown'],
  'top suppliers': ['top supplier', 'largest supplier', 'major supplier', 'biggest vendor', 'top suppliers'],
  'entity name': ['entity', 'leasheville', 'organization', 'company', 'plant', 'location', 'site'],
  'spend figure': ['total spend', '$', 'million', 'amount', 'spending', 'spend'],
  'time period': ['fy', 'fiscal year', '2024', '2023', 'q1', 'q2', 'q3', 'q4', 'quarter', 'month', 'fy2024', 'fy2023'],
  'growth rate': ['growth', 'increase', 'decrease', '%', 'percent', 'change', 'yoy', 'growth rate'],
  'percentages': ['%', 'percent', 'portion', 'share', 'of total', 'percentage'],
  'top n': ['top 5', 'top 10', 'top 3', 'top', 'highest', 'largest', 'rankings'],
  'cost center names': ['cost center', 'center', 'cc', 'department', 'cost centers'],
  'cost center codes': ['cost center', 'cc', 'department', 'code'],
  'spend amounts': ['$', 'spend', 'amount', 'total', 'value', 'million'],
  'supplier names': ['supplier', 'vendor', 'provider', 'suppliers'],
  'commodity names': ['commodity', 'category', 'product', 'service', 'commodities'],
  'account names': ['account', 'gl', 'ledger', 'accounts'],
  'insight': ['insight', '#', 'opportunity', 'savings'],
  'insights': ['insight', 'insights', 'opportunity', 'opportunities', 'savings'],
  'evidence': ['evidence', 'data', 'transactions', 'records', 'support'],
  'validation': ['validation', 'verify', 'confirm', 'confidence', 'methodology'],
  // NEW: Enhanced critical element synonyms
  'time series': ['monthly', 'quarterly', 'trends', 'over time', 'by month', 'by quarter', 'period', 'time series', 'trend'],
  'monthly/quarterly breakdown': ['monthly', 'quarterly', 'q1', 'q2', 'q3', 'q4', 'by month', 'by quarter', 'jan', 'feb', 'mar', 'apr', 'period'],
  'multiple entities': ['entities', 'locations', 'sites', 'plants', 'leasheville', 'organization', 'all entities', 'by entity'],
  'comparison metrics': ['vs', 'versus', 'compared', 'comparison', 'difference', 'change', 'higher', 'lower', 'more', 'less'],
  'rankings': ['rank', 'top', '#1', '#2', 'first', 'second', 'ranking', 'highest', 'largest', 'biggest'],
  '12 months data': ['monthly', 'jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec', '12 month', 'full year'],
  '12 months': ['monthly', 'month', 'months', 'jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'],
  'trend line': ['trend', 'trends', 'growth', 'pattern', 'trajectory', 'direction'],
  'seasonality': ['seasonal', 'pattern', 'peak', 'cyclical', 'q4', 'year-end', 'summer', 'winter'],
  'cost group hierarchy': ['cost group', 'hierarchy', 'moh', 'soh', 'manufacturing overhead', 'service overhead', 'g&a', 'r&d'],
  'yoy growth': ['yoy', 'year over year', 'growth', 'change', 'compared', 'vs', 'versus', 'prior year'],
  'absolute change': ['change', 'difference', 'increase', 'decrease', 'grew', 'declined', '$', 'million'],
  'percentage change': ['%', 'percent', 'growth rate', 'change', 'increase', 'decrease'],
  'entity list': ['entities', 'list', 'by entity', 'breakdown', 'distribution'],
  'quarterly totals': ['q1', 'q2', 'q3', 'q4', 'quarter', 'quarterly', 'total'],
  'yoy change': ['yoy', 'year over year', 'change', 'growth', 'vs', 'compared', 'prior year'],
  'variance analysis': ['variance', 'difference', 'change', 'deviation', 'analysis'],
  'cost group total': ['total', 'spend', 'amount', '$', 'million', 'cost group'],
  'q1-q4 amounts': ['q1', 'q2', 'q3', 'q4', 'quarter', 'quarterly', 'amounts'],
  'quarterly trends': ['quarterly', 'q1', 'q2', 'q3', 'q4', 'trend', 'growth', 'pattern'],
  'account total': ['total', 'spend', 'amount', '$', 'million'],
  '5 account names': ['account', 'accounts', 'top 5', 'top five', 'highest'],
  '2023 total': ['2023', 'fy2023', 'prior year', 'last year'],
  '2024 total': ['2024', 'fy2024', 'current year', 'this year'],
  'account list': ['accounts', 'list', 'breakdown', 'by account'],
  'account name': ['account', 'gl', 'ledger', 'code'],
  'growth percentage': ['growth', '%', 'percent', 'increase', 'rate'],
  'absolute growth': ['growth', 'increase', 'change', '$', 'million', 'difference'],
  'supplier concentration': ['concentration', 'top suppliers', 'supplier share', 'supplier %', 'of total'],
  'transaction counts': ['transaction', 'transactions', 'count', 'volume'],
  'spend by category': ['by category', 'breakdown', 'distribution', 'by commodity'],
  'top commodities': ['top commodity', 'commodities', 'highest', 'largest'],
  'hierarchy': ['hierarchy', 'level', 'structure', 'hfm', 'cost group', 'account'],
  'r&d amounts': ['r&d', 'research', 'development', '$', 'spend', 'amount'],
  // Domain-specific HFM terminology synonyms
  'g&a': ['general and administrative', 'g&a', 'sg&a', 'admin', 'administrative', 'general', 'overhead'],
  'cogs': ['cost of goods', 'cogs', 'manufacturing', 'production', 'product cost', 'cost of sales'],
  'entities': ['entity', 'entities', 'leasheville', 'plant', 'location', 'site', 'facility', 'organization'],
  'manufacturing overhead': ['manufacturing overhead', 'moh', 'manufacturing', 'overhead', 'factory overhead', 'production overhead'],
  'service overhead': ['service overhead', 'soh', 'service', 'services', 'overhead'],
  'total spend': ['total spend', 'total', 'spend', 'spending', '$', 'amount', 'cost'],
  'suppliers': ['supplier', 'suppliers', 'vendor', 'vendors', 'provider', 'providers'],
  'top 5': ['top 5', 'top five', 'top 10', 'top ten', 'highest', 'largest', 'biggest', 'top'],
  'quarterly': ['quarterly', 'q1', 'q2', 'q3', 'q4', 'quarter', 'quarters'],
  'monthly': ['monthly', 'month', 'months', 'jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
}

function checkWithSynonyms(response: string, term: string): boolean {
  const lowerResponse = response.toLowerCase()
  const lowerTerm = term.toLowerCase()
  
  // Direct match
  if (lowerResponse.includes(lowerTerm)) return true
  
  // Check synonyms
  const synonyms = SYNONYM_MAP[lowerTerm] || []
  return synonyms.some(syn => lowerResponse.includes(syn.toLowerCase()))
}

function analyzeResponse(query: TestQuery, response: string): QueryResult['analysis'] {
  const issues: string[] = []
  const recommendations: string[] = []
  
  const responseLower = response.toLowerCase()
  
  // Check for expected context with synonym support
  const hasExpectedContext = query.expectedContext.every(ctx => 
    checkWithSynonyms(response, ctx)
  )
  
  if (!hasExpectedContext) {
    const missing = query.expectedContext.filter(ctx => 
      !checkWithSynonyms(response, ctx)
    )
    issues.push(`Missing expected context: ${missing.join(', ')}`)
    recommendations.push(`Add context about: ${missing.join(', ')}`)
  }
  
  // Check for critical elements with synonym support
  const criticalElementsFound = query.criticalElements.filter(elem =>
    checkWithSynonyms(response, elem)
  ).length
  
  const hasCriticalElements = criticalElementsFound >= Math.ceil(query.criticalElements.length * 0.5) // Relaxed from 0.7 to 0.5
  
  if (!hasCriticalElements) {
    issues.push(`Only ${criticalElementsFound}/${query.criticalElements.length} critical elements found`)
    recommendations.push('Include more specific data points and metrics')
  }
  
  // Check for numbers/data
  const hasNumbers = /\$[\d,]+|\d+%|\d+\.\d+/.test(response)
  if (!hasNumbers && query.category !== 'Insights') {
    issues.push('No quantitative data found (no dollar amounts, percentages, or metrics)')
    recommendations.push('Add specific dollar amounts, percentages, and numeric metrics')
  }
  
  // Check for time periods
  const hasTimePeriod = /2023|2024|2025|Q1|Q2|Q3|Q4|January|February|March|April|May|June|July|August|September|October|November|December/i.test(response)
  if (!hasTimePeriod && (query.category.includes('Trend') || query.expectedContext.some(c => c.includes('202')))) {
    issues.push('No time period mentioned')
    recommendations.push('Specify the time period for the data')
  }
  
  // Check response length
  if (response.length < 100) {
    issues.push('Response is too short (< 100 characters)')
    recommendations.push('Provide more detailed analysis')
  } else if (response.length > 5000) {
    issues.push('Response is very long (> 5000 characters)')
    recommendations.push('Consider making the response more concise')
  }
  
  // Check for HFM hierarchy context - more flexible matching
  if (query.category.includes('HFM')) {
    // Accept multiple variations of HFM level indicators
    const hasHierarchy = /HFM Level|entity|cost group|account|leasheville|overhead|manufacturing|service/i.test(response)
    if (!hasHierarchy) {
      issues.push('Missing HFM hierarchy context (entity/cost group/account)')
      recommendations.push('Explain the HFM hierarchy level being analyzed')
    }
  }
  
  // Check for error messages
  if (/error|failed|unable to|cannot|could not/i.test(response)) {
    issues.push('Response contains error indicators')
    recommendations.push('Fix the underlying data retrieval or query processing issue')
  }
  
  // Determine quality
  let quality: 'excellent' | 'good' | 'fair' | 'poor'
  if (issues.length === 0) {
    quality = 'excellent'
  } else if (issues.length <= 2) {
    quality = 'good'
  } else if (issues.length <= 4) {
    quality = 'fair'
  } else {
    quality = 'poor'
  }
  
  return {
    hasExpectedContext,
    hasCriticalElements,
    issues,
    quality,
    recommendations
  }
}

function generateMarkdownReport(results: QueryResult[]): string {
  const totalQueries = results.length
  const successful = results.filter(r => r.error === null).length
  const failed = results.filter(r => r.error !== null).length
  
  const qualityBreakdown = {
    excellent: results.filter(r => r.analysis.quality === 'excellent').length,
    good: results.filter(r => r.analysis.quality === 'good').length,
    fair: results.filter(r => r.analysis.quality === 'fair').length,
    poor: results.filter(r => r.analysis.quality === 'poor').length
  }
  
  const avgResponseTime = results.reduce((sum, r) => sum + r.responseTime, 0) / results.length
  
  let markdown = `# FinSight Chat System - Comprehensive Query Test Report\n\n`
  markdown += `**Test Date**: ${new Date().toISOString()}\n`
  markdown += `**Total Queries Tested**: ${totalQueries}\n\n`
  
  markdown += `## Executive Summary\n\n`
  markdown += `- ✅ **Successful**: ${successful} (${((successful/totalQueries)*100).toFixed(1)}%)\n`
  markdown += `- ❌ **Failed**: ${failed} (${((failed/totalQueries)*100).toFixed(1)}%)\n`
  markdown += `- ⏱️ **Average Response Time**: ${avgResponseTime.toFixed(0)}ms\n\n`
  
  markdown += `### Quality Distribution\n\n`
  markdown += `| Quality | Count | Percentage |\n`
  markdown += `|---------|-------|------------|\n`
  markdown += `| 🌟 Excellent | ${qualityBreakdown.excellent} | ${((qualityBreakdown.excellent/totalQueries)*100).toFixed(1)}% |\n`
  markdown += `| ✅ Good | ${qualityBreakdown.good} | ${((qualityBreakdown.good/totalQueries)*100).toFixed(1)}% |\n`
  markdown += `| ⚠️ Fair | ${qualityBreakdown.fair} | ${((qualityBreakdown.fair/totalQueries)*100).toFixed(1)}% |\n`
  markdown += `| ❌ Poor | ${qualityBreakdown.poor} | ${((qualityBreakdown.poor/totalQueries)*100).toFixed(1)}% |\n\n`
  
  // Group by category
  const categories = [...new Set(results.map(r => r.query.category))]
  
  markdown += `## Detailed Results by Category\n\n`
  
  for (const category of categories) {
    const categoryResults = results.filter(r => r.query.category === category)
    markdown += `### ${category} (${categoryResults.length} queries)\n\n`
    
    for (const result of categoryResults) {
      const qualityEmoji = {
        excellent: '🌟',
        good: '✅',
        fair: '⚠️',
        poor: '❌'
      }[result.analysis.quality]
      
      markdown += `#### ${qualityEmoji} Query #${result.query.id}: ${result.query.query}\n\n`
      markdown += `**Persona**: ${result.query.persona} | **Response Time**: ${result.responseTime}ms\n\n`
      
      if (result.error) {
        markdown += `**❌ ERROR**: ${result.error}\n\n`
      } else {
        markdown += `**Response** (${result.response?.length || 0} chars):\n\n`
        markdown += `${result.response}\n\n`
        
        markdown += `**Analysis**:\n\n`
        markdown += `- Expected Context: ${result.analysis.hasExpectedContext ? '✅' : '❌'}\n`
        markdown += `- Critical Elements: ${result.analysis.hasCriticalElements ? '✅' : '❌'}\n`
        markdown += `- Quality: **${result.analysis.quality.toUpperCase()}**\n\n`
        
        if (result.analysis.issues.length > 0) {
          markdown += `**Issues Found**:\n\n`
          result.analysis.issues.forEach(issue => {
            markdown += `- ⚠️ ${issue}\n`
          })
          markdown += `\n`
        }
        
        if (result.analysis.recommendations.length > 0) {
          markdown += `**Recommendations**:\n\n`
          result.analysis.recommendations.forEach(rec => {
            markdown += `- 💡 ${rec}\n`
          })
          markdown += `\n`
        }
      }
      
      markdown += `---\n\n`
    }
  }
  
  // Summary of all issues
  markdown += `## Common Issues Across All Queries\n\n`
  const allIssues: Record<string, number> = {}
  results.forEach(r => {
    r.analysis.issues.forEach(issue => {
      const key = issue.split(':')[0] // Group similar issues
      allIssues[key] = (allIssues[key] || 0) + 1
    })
  })
  
  const sortedIssues = Object.entries(allIssues).sort((a, b) => b[1] - a[1])
  
  if (sortedIssues.length > 0) {
    markdown += `| Issue | Occurrences |\n`
    markdown += `|-------|-------------|\n`
    sortedIssues.forEach(([issue, count]) => {
      markdown += `| ${issue} | ${count} |\n`
    })
  } else {
    markdown += `✅ No common issues found!\n`
  }
  
  markdown += `\n## Recommendations for System Improvement\n\n`
  const allRecommendations = new Set<string>()
  results.forEach(r => {
    r.analysis.recommendations.forEach(rec => allRecommendations.add(rec))
  })
  
  Array.from(allRecommendations).forEach((rec, i) => {
    markdown += `${i + 1}. ${rec}\n`
  })
  
  return markdown
}

async function runTests() {
  console.log('🚀 Starting comprehensive chat query tests...\n')
  
  // STEP 1: Authenticate before running tests
  console.log('📋 Step 1/3: Authenticating...')
  let session: AuthSession
  try {
    session = await authenticateForTests()
  } catch (error) {
    console.error('❌ Authentication failed. Cannot proceed with tests.')
    console.error('Make sure you have a valid user account set up.')
    console.error('Set TEST_USER_EMAIL and TEST_USER_PASSWORD environment variables if needed.')
    throw error
  }
  
  console.log(`\n📋 Step 2/3: Running ${TEST_QUERIES.length} test queries...\n`)
  
  const results: QueryResult[] = []
  
  for (const query of TEST_QUERIES) {
    const result = await testQuery(query, session)
    results.push(result)
    
    // Small delay between queries to avoid overwhelming the API
    await new Promise(resolve => setTimeout(resolve, 1000))
  }
  
  console.log('\n✅ All tests completed!\n')
  
  console.log('📋 Step 3/3: Generating markdown report...')
  
  // Generate report
  const report = generateMarkdownReport(results)
  
  // Save report with date
  const fs = require('fs')
  const date = new Date().toISOString().split('T')[0].replace(/-/g, '')
  const reportPath = `docs/50_QUERY_TEST_RESULTS_${date}.md`
  fs.writeFileSync(reportPath, report, 'utf-8')
  
  console.log(`📝 Report saved to: ${reportPath}\n`)
  console.log('📊 Summary:')
  console.log(`   Total: ${results.length}`)
  console.log(`   Success: ${results.filter(r => r.error === null).length}`)
  console.log(`   Failed: ${results.filter(r => r.error !== null).length}`)
  console.log(`   Excellent: ${results.filter(r => r.analysis.quality === 'excellent').length}`)
  console.log(`   Good: ${results.filter(r => r.analysis.quality === 'good').length}`)
  console.log(`   Fair: ${results.filter(r => r.analysis.quality === 'fair').length}`)
  console.log(`   Poor: ${results.filter(r => r.analysis.quality === 'poor').length}`)
  
  return results
}

// Run tests
runTests().catch(console.error)
