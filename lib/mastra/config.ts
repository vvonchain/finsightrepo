/**
 * AI Model Configuration for FinSight Financial Analytics
 * 
 * Provides centralized model configuration using Vercel AI SDK.
 * Previously used @mastra/core - now uses pure Vercel AI SDK.
 * 
 * @module lib/mastra/config
 * @dependencies @ai-sdk/google, @ai-sdk/openai
 * @exports models, UserContext, AgentConfig
 */

import { createGoogleGenerativeAI } from '@ai-sdk/google'
import { openai } from '@ai-sdk/openai'

const google = createGoogleGenerativeAI({
  apiKey: process.env.GOOGLE_API_KEY
})

export const models = {
  primary: google('gemini-2.0-flash'),
  reasoning: google('gemini-2.0-flash'),
  fast: google('gemini-2.0-flash')
}

export interface UserContext {
  userId: string
  email?: string
  role: 'analyst' | 'finance_team' | 'executive' | 'admin'
  preferences?: {
    defaultDataSource?: 'coupa' | 'baan' | 'combined'
    analysisDepth?: 'basic' | 'detailed' | 'comprehensive'
    visualizationStyle?: 'charts' | 'tables' | 'mixed'
  }
}

export interface AgentConfig {
  name: string
  instructions: string
  model: any
  tools: string[]
  allowedRoles: string[]
  maxExecutionTime?: number
}
