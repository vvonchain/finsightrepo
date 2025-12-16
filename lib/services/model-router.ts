import { openai } from '@ai-sdk/openai';
import { createAnthropic } from '@ai-sdk/anthropic';
import { LanguageModel } from 'ai';

const anthropic = createAnthropic();

export type ModelTask = 
  | 'sql-generation'
  | 'evidence-validation'
  | 'insight-verification'
  | 'cfo-quality-check'
  | 'data-accuracy'
  | 'chat-response'
  | 'ui-narrative'
  | 'executive-summary'
  | 'recommendations'
  | 'artifact-description'
  | 'followup-questions';

export interface ModelConfig {
  provider: 'openai' | 'anthropic';
  model: string;
  costPer1MInput: number;
  costPer1MOutput: number;
  contextWindow: number;
}

const MODEL_CONFIGS: Record<string, ModelConfig> = {
  'claude-sonnet-4': {
    provider: 'anthropic',
    model: 'claude-sonnet-4-20250514',
    costPer1MInput: 3.00,
    costPer1MOutput: 15.00,
    contextWindow: 200000,
  },
  'gpt-5-mini': {
    provider: 'openai',
    model: 'gpt-5-mini',
    costPer1MInput: 0.25,
    costPer1MOutput: 2.00,
    contextWindow: 128000,
  },
};

const TASK_TO_MODEL_MAP: Record<ModelTask, string> = {
  'sql-generation': 'claude-sonnet-4',
  'evidence-validation': 'claude-sonnet-4',
  'insight-verification': 'claude-sonnet-4',
  'cfo-quality-check': 'claude-sonnet-4',
  'data-accuracy': 'claude-sonnet-4',
  'chat-response': 'gpt-5-mini',
  'ui-narrative': 'gpt-5-mini',
  'executive-summary': 'gpt-5-mini',
  'recommendations': 'gpt-5-mini',
  'artifact-description': 'gpt-5-mini',
  'followup-questions': 'gpt-5-mini',
};

export class ModelRouter {
  getModelForTask(task: ModelTask): LanguageModel {
    const modelKey = TASK_TO_MODEL_MAP[task];
    const config = MODEL_CONFIGS[modelKey];

    if (!config) {
      console.warn(`[ModelRouter] Unknown model config for task: ${task}, falling back to GPT-5 Mini`);
      return openai('gpt-5-mini');
    }

    if (config.provider === 'anthropic') {
      return anthropic(config.model);
    } else {
      return openai(config.model);
    }
  }

  getModelConfig(task: ModelTask): ModelConfig {
    const modelKey = TASK_TO_MODEL_MAP[task];
    return MODEL_CONFIGS[modelKey] || MODEL_CONFIGS['gpt-5-mini'];
  }

  estimateCost(task: ModelTask, inputTokens: number, outputTokens: number): number {
    const config = this.getModelConfig(task);
    const inputCost = (inputTokens / 1_000_000) * config.costPer1MInput;
    const outputCost = (outputTokens / 1_000_000) * config.costPer1MOutput;
    return inputCost + outputCost;
  }

  logModelUsage(task: ModelTask, inputTokens: number, outputTokens: number): void {
    const config = this.getModelConfig(task);
    const cost = this.estimateCost(task, inputTokens, outputTokens);
    
    console.log(`[ModelRouter] Task: ${task} | Model: ${config.model} | Tokens: ${inputTokens}→${outputTokens} | Cost: $${cost.toFixed(4)}`);
  }
}

export const modelRouter = new ModelRouter();
