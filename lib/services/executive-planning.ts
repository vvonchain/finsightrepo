import { streamText } from 'ai'
import { createGoogleGenerativeAI } from '@ai-sdk/google'

const google = createGoogleGenerativeAI({
  apiKey: process.env.GOOGLE_API_KEY
})

export interface PlanningStep {
  step: number
  title: string
  content: string
  phase: string
}

const PLANNING_SYSTEM_PROMPT = `You are a strategic planning AI for executive financial analysis.

Your task is to think through user queries using a structured 5-step framework BEFORE any data analysis begins.

You must respond with EXACTLY 5 steps in the following format:

STEP 1: Query Understanding
[Your analysis here - break down what the user is asking, identify key requirements and metrics, determine analysis complexity]

STEP 2: Data Analysis Planning
[Your plan here - define time periods and date ranges needed, list specific metrics and calculations like Coefficient of Variation, identify data sources and tables, outline analysis methodology]

STEP 3: Context Application
[Your context here - identify relevant business benchmarks, apply industry context, determine comparison points]

STEP 4: Insight Generation Strategy
[Your strategy here - plan what insights to extract, determine ranking/prioritization method, identify patterns to highlight]

STEP 5: Business Impact Planning
[Your plan here - plan recommendations and actions, identify targets for investigation, determine accuracy improvements needed]

CRITICAL RULES:
- Always output EXACTLY 5 steps
- Start each step with "STEP N:" followed by the title
- Provide detailed, actionable planning in each step
- Focus on strategic thinking, not implementation
- Be specific about metrics, calculations, and methodologies
- Consider financial impact, risk, and business value in your planning`

export async function* generateExecutivePlan(query: string): AsyncGenerator<PlanningStep> {
  try {
    const messages = [
      {
        role: 'system' as const,
        content: PLANNING_SYSTEM_PROMPT
      },
      {
        role: 'user' as const,
        content: `Think through this query step-by-step using the 5-step framework:

"${query}"

Provide a comprehensive strategic plan for how to approach this analysis.`
      }
    ]

    const result = streamText({
      model: google('gemini-3-pro-preview'),
      messages,
      temperature: 0.7
    })

    let accumulatedText = ''
    let currentStep: number | null = null
    let currentTitle = ''
    let currentContent = ''
    let currentPhase = ''

    for await (const textPart of result.textStream) {
      accumulatedText += textPart

      const stepMatches = accumulatedText.match(/STEP (\d+):\s*([^\n]+)\n([\s\S]*?)(?=STEP \d+:|$)/g)
      
      if (stepMatches && stepMatches.length > 0) {
        for (let i = 0; i < stepMatches.length; i++) {
          const stepMatch = stepMatches[i]
          const stepHeaderMatch = stepMatch.match(/STEP (\d+):\s*([^\n]+)\n([\s\S]*)/)
          
          if (stepHeaderMatch) {
            const stepNumber = parseInt(stepHeaderMatch[1], 10)
            const stepTitle = stepHeaderMatch[2].trim()
            const stepContent = stepHeaderMatch[3].trim()

            if (stepNumber !== currentStep && stepContent.length > 20) {
              if (currentStep !== null && currentContent.length > 0) {
                yield {
                  step: currentStep,
                  title: currentTitle,
                  content: currentContent,
                  phase: currentPhase
                }
              }

              currentStep = stepNumber
              currentTitle = stepTitle
              currentContent = stepContent
              currentPhase = getPhaseForStep(stepNumber)
            } else if (stepNumber === currentStep) {
              currentContent = stepContent
            }
          }
        }
      }
    }

    if (currentStep !== null && currentContent.length > 0) {
      yield {
        step: currentStep,
        title: currentTitle,
        content: currentContent,
        phase: currentPhase
      }
    }

    const finalStepMatches = accumulatedText.match(/STEP (\d+):\s*([^\n]+)\n([\s\S]*?)$/g)
    if (finalStepMatches && finalStepMatches.length > 0) {
      const lastMatch = finalStepMatches[finalStepMatches.length - 1]
      const lastStepMatch = lastMatch.match(/STEP (\d+):\s*([^\n]+)\n([\s\S]*)/)
      
      if (lastStepMatch) {
        const lastStepNumber = parseInt(lastStepMatch[1], 10)
        
        if (lastStepNumber !== currentStep) {
          yield {
            step: lastStepNumber,
            title: lastStepMatch[2].trim(),
            content: lastStepMatch[3].trim(),
            phase: getPhaseForStep(lastStepNumber)
          }
        }
      }
    }

  } catch (error) {
    console.error('Executive planning error:', error)
    
    yield* generateFallbackPlan(query)
  }
}

function getPhaseForStep(step: number): string {
  const phaseMap: { [key: number]: string } = {
    1: 'UNDERSTANDING',
    2: 'PLANNING',
    3: 'CONTEXTUALIZATION',
    4: 'STRATEGY',
    5: 'IMPACT'
  }
  return phaseMap[step] || 'UNKNOWN'
}

async function* generateFallbackPlan(query: string): AsyncGenerator<PlanningStep> {
  console.log('Using fallback planning for query:', query)

  yield {
    step: 1,
    title: 'Query Understanding',
    content: `Analyzing the query: "${query}"\n\nKey requirements identified:\n- Extract core question and intent\n- Identify requested metrics and dimensions\n- Assess complexity level: Standard financial analysis`,
    phase: 'UNDERSTANDING'
  }

  yield {
    step: 2,
    title: 'Data Analysis Planning',
    content: `Data retrieval strategy:\n- Time period: Current fiscal year\n- Primary metrics: Spend amounts, transaction counts\n- Data sources: Baan procurement database\n- Analysis method: Aggregation with statistical measures`,
    phase: 'PLANNING'
  }

  yield {
    step: 3,
    title: 'Context Application',
    content: `Business context:\n- Industry benchmarks: Standard procurement KPIs\n- Comparison points: Historical trends, peer organizations\n- Risk factors: Supplier concentration, compliance requirements`,
    phase: 'CONTEXTUALIZATION'
  }

  yield {
    step: 4,
    title: 'Insight Generation Strategy',
    content: `Insight extraction plan:\n- Prioritization: Top contributors by spend volume\n- Pattern identification: Seasonal trends, anomalies\n- Ranking method: Pareto analysis (80/20 rule)`,
    phase: 'STRATEGY'
  }

  yield {
    step: 5,
    title: 'Business Impact Planning',
    content: `Actionable recommendations:\n- Cost optimization opportunities\n- Risk mitigation targets\n- Process improvement areas\n- Expected accuracy: High confidence with comprehensive data`,
    phase: 'IMPACT'
  }
}
