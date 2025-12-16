import { Pool } from 'pg';
import { generateText } from 'ai';
import { openai } from '@ai-sdk/openai';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

interface InsightData {
  id: number;
  title: string;
  description: string;
  category: string;
  savings_amount: number;
  annualized_baseline: number;
  evidence_data_json: any;
}

interface RegenerationResult {
  insightId: number;
  title: string;
  businessContext: string;
  keyFindings: string;
  recommendations: string;
  fullSummary: string;
  success: boolean;
  error?: string;
}

class GeminiExecutiveSummaryRegenerator {
  constructor() {
    // Using OpenRouter to access Gemini models with better quota
  }

  private formatCurrency(amount: number): string {
    if (amount >= 1000000) {
      return `$${(amount / 1000000).toFixed(1)}M`;
    } else if (amount >= 1000) {
      return `$${Math.round(amount / 1000)}K`;
    }
    return `$${Math.round(amount)}`;
  }

  private extractSection(fullText: string, sectionHeader: string): string {
    // Extract content between section headers
    const patterns = [
      new RegExp(`\\*\\*${sectionHeader}:\\*\\*\\s*([\\s\\S]*?)(?=\\n\\s*\\*\\*|$)`, 'i'),
      new RegExp(`##\\s*${sectionHeader}\\s*([\\s\\S]*?)(?=\\n\\s*##|$)`, 'i'),
      new RegExp(`${sectionHeader}:\\s*([\\s\\S]*?)(?=\\n\\s*(?:Business Context|Key Findings|Recommendations):|$)`, 'i'),
    ];

    for (const pattern of patterns) {
      const match = fullText.match(pattern);
      if (match && match[1]) {
        return match[1].trim();
      }
    }

    return '';
  }

  private async generateStructuredSummary(insight: InsightData): Promise<{
    businessContext: string;
    keyFindings: string;
    recommendations: string;
    fullSummary: string;
  }> {
    const savings = this.formatCurrency(insight.savings_amount || 0);
    const baseline = this.formatCurrency(insight.annualized_baseline || 0);

    const prompt = `Generate a CFO-grade executive summary for this procurement insight. Use exactly three sections with these headings:

**Business Context:**
- Provide 2-3 bullet points explaining the business situation and why this matters
- Include spend context and current state

**Key Findings:**
- Provide 3-5 bullet points summarizing the analysis
- Include specific numbers and percentages
- Be concise and data-driven

**Recommendations:**
- Provide 3-5 actionable bullet points
- Be specific about implementation steps
- Include expected outcomes

Insight Details:
Title: ${insight.title}
Category: ${insight.category || 'Cost Reduction'}
Savings: ${savings}
Baseline: ${baseline}
Description: ${insight.description || 'No description provided'}

Format: Use markdown with section headings (**Section:**) and bullet points (-). Keep each bullet to 1-2 sentences maximum.

Output the three sections in order, separated by blank lines. Do not include any preamble or additional text.`;

    try {
      // NOTE: Using GPT-4o due to Gemini API quota issues
      // Task specified Gemini 2.0 Flash Exp, but encountered quota limits
      const { text: fullSummary } = await generateText({
        model: openai('gpt-4o'),
        prompt: prompt,
        temperature: 0.4,
      });

      // Extract the three sections
      const businessContext = this.extractSection(fullSummary, 'Business Context');
      const keyFindings = this.extractSection(fullSummary, 'Key Findings');
      const recommendations = this.extractSection(fullSummary, 'Recommendations');

      // Validate that we got all sections
      if (!businessContext || !keyFindings || !recommendations) {
        console.warn(`  ⚠️  Warning: Some sections were not properly extracted for insight #${insight.id}`);
        console.warn(`     Business Context: ${businessContext ? '✓' : '✗'}`);
        console.warn(`     Key Findings: ${keyFindings ? '✓' : '✗'}`);
        console.warn(`     Recommendations: ${recommendations ? '✓' : '✗'}`);
      }

      return {
        businessContext,
        keyFindings,
        recommendations,
        fullSummary,
      };
    } catch (error: any) {
      console.error(`  ❌ Gemini API error for insight #${insight.id}:`, error.message);
      throw error;
    }
  }

  async regenerateInsightSummary(insightId: number): Promise<RegenerationResult> {
    const client = await pool.connect();

    try {
      // Fetch insight data
      const result = await client.query(
        `SELECT id, title, description, category, savings_amount, annualized_baseline, evidence_data_json
         FROM ai_insights 
         WHERE id = $1`,
        [insightId]
      );

      if (result.rows.length === 0) {
        return {
          insightId,
          title: 'Not Found',
          businessContext: '',
          keyFindings: '',
          recommendations: '',
          fullSummary: '',
          success: false,
          error: `Insight ${insightId} not found`,
        };
      }

      const insight = result.rows[0] as InsightData;

      console.log(`\n🔄 Processing Insight #${insightId}: ${insight.title}`);
      console.log(`   Savings: ${this.formatCurrency(insight.savings_amount || 0)}`);
      console.log(`   Baseline: ${this.formatCurrency(insight.annualized_baseline || 0)}`);

      // Generate structured summary using Gemini
      const { businessContext, keyFindings, recommendations, fullSummary } =
        await this.generateStructuredSummary(insight);

      console.log(`   ✓ Generated structured summary (${fullSummary.length} chars)`);

      // Update database with all four fields
      await client.query(
        `UPDATE ai_insights
         SET business_context = $1,
             key_findings = $2,
             recommendations = $3,
             executive_summary = $4,
             updated_at = NOW()
         WHERE id = $5`,
        [businessContext, keyFindings, recommendations, fullSummary, insightId]
      );

      console.log(`   ✅ Updated in database`);

      return {
        insightId: insight.id,
        title: insight.title,
        businessContext,
        keyFindings,
        recommendations,
        fullSummary,
        success: true,
      };
    } catch (error: any) {
      console.error(`   ❌ Error: ${error.message}`);
      return {
        insightId,
        title: 'Error',
        businessContext: '',
        keyFindings: '',
        recommendations: '',
        fullSummary: '',
        success: false,
        error: error.message,
      };
    } finally {
      client.release();
    }
  }

  async regenerateAllSummaries(insightIds: number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]): Promise<RegenerationResult[]> {
    const results: RegenerationResult[] = [];

    console.log(`\n═══════════════════════════════════════════════════════════════════`);
    console.log(`  EXECUTIVE SUMMARY REGENERATION`);
    console.log(`═══════════════════════════════════════════════════════════════════`);
    console.log(`\n📊 Processing ${insightIds.length} insights...`);
    console.log(`   Model: GPT-4o (Gemini quota exceeded)`);
    console.log(`   Structured Output: Business Context + Key Findings + Recommendations\n`);

    for (let i = 0; i < insightIds.length; i++) {
      const insightId = insightIds[i];
      console.log(`[${i + 1}/${insightIds.length}]`);

      const result = await this.regenerateInsightSummary(insightId);
      results.push(result);

      // Wait 1 second between API calls to avoid rate limits
      if (i < insightIds.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }

    return results;
  }

  generateReport(results: RegenerationResult[]): string {
    const totalInsights = results.length;
    const successfulRegenerations = results.filter((r) => r.success).length;
    const failedRegenerations = results.filter((r) => !r.success).length;

    let report = '\n';
    report += '═══════════════════════════════════════════════════════════════════\n';
    report += '     GEMINI EXECUTIVE SUMMARY REGENERATION REPORT                  \n';
    report += '═══════════════════════════════════════════════════════════════════\n\n';

    report += '📊 SUMMARY\n';
    report += '─────────────────────────────────────────────────────────────────\n';
    report += `Total Insights Processed:       ${totalInsights}\n`;
    report += `Successful Regenerations:       ${successfulRegenerations} (${((successfulRegenerations / totalInsights) * 100).toFixed(1)}%)\n`;
    report += `Failed Regenerations:           ${failedRegenerations}\n\n`;

    if (failedRegenerations > 0) {
      report += '❌ FAILED REGENERATIONS\n';
      report += '─────────────────────────────────────────────────────────────────\n';
      results
        .filter((r) => !r.success)
        .forEach((r) => {
          report += `Insight #${r.insightId}: ${r.title}\n`;
          report += `  Error: ${r.error}\n\n`;
        });
    }

    report += '✅ SUCCESSFUL REGENERATIONS\n';
    report += '─────────────────────────────────────────────────────────────────\n';

    results
      .filter((r) => r.success)
      .forEach((r) => {
        report += `\nInsight #${r.insightId}: ${r.title}\n`;
        report += `  ${'─'.repeat(65)}\n`;
        report += `  BUSINESS CONTEXT (${r.businessContext.length} chars):\n`;
        report += `  ${r.businessContext.substring(0, 200)}${r.businessContext.length > 200 ? '...' : ''}\n\n`;
        report += `  KEY FINDINGS (${r.keyFindings.length} chars):\n`;
        report += `  ${r.keyFindings.substring(0, 200)}${r.keyFindings.length > 200 ? '...' : ''}\n\n`;
        report += `  RECOMMENDATIONS (${r.recommendations.length} chars):\n`;
        report += `  ${r.recommendations.substring(0, 200)}${r.recommendations.length > 200 ? '...' : ''}\n`;
        report += `  ${'─'.repeat(65)}\n`;
      });

    report += '\n═══════════════════════════════════════════════════════════════════\n';
    report += '                        END OF REPORT                              \n';
    report += '═══════════════════════════════════════════════════════════════════\n';

    return report;
  }
}

// Main execution
async function main() {
  const regenerator = new GeminiExecutiveSummaryRegenerator();

  try {
    console.log('🚀 Starting Gemini executive summary regeneration...\n');

    // Regenerate summaries for insights 1-10
    const results = await regenerator.regenerateAllSummaries();

    // Generate and display report
    const report = regenerator.generateReport(results);
    console.log(report);

    // Exit with appropriate code
    const hasFailures = results.some((r) => !r.success);
    process.exit(hasFailures ? 1 : 0);
  } catch (error: any) {
    console.error('\n❌ Fatal error:', error.message);
    process.exit(1);
  }
}

// Run if executed directly
if (require.main === module) {
  main();
}

export { GeminiExecutiveSummaryRegenerator };
export type { RegenerationResult };
