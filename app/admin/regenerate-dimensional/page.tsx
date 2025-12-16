'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function RegenerateDimensionalPage() {
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const regenerateEvidence = async () => {
    setLoading(true);
    setError(null);
    setResults(null);

    try {
      const response = await fetch('/api/admin/insights/regenerate-dimensional', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ insightIds: [3, 7, 8] }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to regenerate evidence');
      }

      setResults(data);
    } catch (err: any) {
      setError(err.message || 'An error occurred');
      console.error('Error regenerating evidence:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container mx-auto py-8 px-4">
      <Card>
        <CardHeader>
          <CardTitle>Regenerate Dimensional Evidence</CardTitle>
          <CardDescription>
            Regenerate evidence tables for insights #3, #7, and #8 using the InsightEvidenceRegenerator service.
            This runs the full pipeline: EvidenceGenerator → DimensionalEnricher → ExecutiveSummaryEnhancer.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="flex gap-4">
              <Button 
                onClick={regenerateEvidence} 
                disabled={loading}
                size="lg"
              >
                {loading ? 'Regenerating...' : 'Regenerate Evidence for Insights 3, 7, 8'}
              </Button>
            </div>

            {error && (
              <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
                <h3 className="text-red-800 font-semibold">Error</h3>
                <p className="text-red-600">{error}</p>
              </div>
            )}

            {results && (
              <div className="space-y-4">
                <div className="p-4 bg-green-50 border border-green-200 rounded-lg">
                  <h3 className="text-green-800 font-semibold mb-2">Summary</h3>
                  <ul className="text-green-700 space-y-1">
                    <li>Total: {results.summary.total}</li>
                    <li>Successful: {results.summary.successful}</li>
                    <li>Failed: {results.summary.failed}</li>
                  </ul>
                </div>

                <div className="border rounded-lg p-4">
                  <h3 className="font-semibold mb-2">Results</h3>
                  <div className="space-y-4">
                    {results.results.map((result: any) => (
                      <div
                        key={result.insightId}
                        className={`p-3 rounded border ${
                          result.success ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'
                        }`}
                      >
                        <div className="font-medium">
                          Insight #{result.insightId} {result.success ? '✅' : '❌'}
                        </div>
                        {result.success ? (
                          <div className="text-sm mt-2 space-y-1">
                            <div>Evidence files: {result.evidenceFiles}</div>
                            <div>Completeness: {result.completenessPercentage}%</div>
                            <div>Hierarchy: {result.hierarchyPath}</div>
                            <div>Fact tables: {Object.keys(result.factTableSources || {}).join(', ')}</div>
                          </div>
                        ) : (
                          <div className="text-sm mt-2 text-red-600">
                            Error: {result.error}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {results.verification && results.verification.length > 0 && (
                  <div className="border rounded-lg p-4">
                    <h3 className="font-semibold mb-2">Verification</h3>
                    <div className="space-y-2">
                      {results.verification.map((row: any) => (
                        <div key={row.id} className="text-sm p-2 bg-gray-50 rounded">
                          <div className="font-medium">Insight #{row.id}: {row.title}</div>
                          <div className="mt-1">
                            <span className={`inline-block px-2 py-1 rounded text-xs ${
                              row.evidence_status === 'POPULATED' 
                                ? 'bg-green-100 text-green-800' 
                                : 'bg-red-100 text-red-800'
                            }`}>
                              {row.evidence_status}
                            </span>
                            <span className="ml-2">Completeness: {row.data_completeness_percentage || 0}%</span>
                          </div>
                          <div className="text-xs text-gray-600 mt-1">
                            Hierarchy: {row.hierarchy_path || 'Not set'}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
