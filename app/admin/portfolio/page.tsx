'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { 
  FileText, 
  Download, 
  ExternalLink,
  Database,
  TrendingUp,
  FileCheck
} from 'lucide-react';

interface PortfolioInsight {
  id: number;
  title: string;
  category: string;
  annualized_baseline: number;
  savings_amount: number;
  savings_percent: number;
  calculation_method: string;
  evidence_files: string[];
  deep_dive_summary: string;
  impact_range: string;
  data_quality_score: number;
  validation_status: string;
  evidence_table_count: number;
  created_at: string;
}

export default function PortfolioReview() {
  const [insights, setInsights] = useState<PortfolioInsight[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  useEffect(() => {
    fetchPortfolio();
  }, []);

  const fetchPortfolio = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/portfolio');
      const data = await res.json();
      
      if (data.success) {
        setInsights(data.insights);
      } else {
        toast.error('Failed to load portfolio');
      }
    } catch (error) {
      toast.error('Error loading portfolio');
    } finally {
      setLoading(false);
    }
  };

  const handleExportPDF = async (insightId: number) => {
    try {
      const res = await fetch(`/api/insights/${insightId}/pdf`);
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `insight-${insightId}-deep-dive.pdf`;
      a.click();
      toast.success('PDF downloaded!');
    } catch (error) {
      toast.error('Failed to export PDF');
    }
  };

  const handleViewEvidence = (insightId: number) => {
    window.open(`/insights/${insightId}`, '_blank');
  };

  const formatCurrency = (amount: number) => {
    if (amount >= 1000000) {
      return `$${(amount / 1000000).toFixed(1)}M`;
    } else if (amount >= 1000) {
      return `$${Math.round(amount / 1000)}K`;
    }
    return `$${Math.round(amount)}`;
  };

  const getSavingsRangeColor = (percent: number) => {
    if (percent >= 10) return 'text-green-600 dark:text-green-400';
    if (percent >= 5) return 'text-blue-600 dark:text-blue-400';
    return 'text-yellow-600 dark:text-yellow-400';
  };

  const getQualityBadge = (score: number) => {
    if (score >= 90) return <Badge variant="default">High Quality</Badge>;
    if (score >= 70) return <Badge variant="secondary">Good Quality</Badge>;
    return <Badge variant="outline">Needs Review</Badge>;
  };

  if (loading) {
    return (
      <div className="container mx-auto py-8 px-4">
        <div className="text-center py-12">
          <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full mx-auto"></div>
          <p className="mt-4 text-muted-foreground">Loading portfolio...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-8 px-4 max-w-7xl">
      <div className="mb-8">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-4xl font-bold mb-2">Insight Portfolio Review</h1>
            <p className="text-muted-foreground">
              Comprehensive view of all insights with baselines, savings ranges, and evidence
            </p>
          </div>
          <Button onClick={() => window.print()}>
            <Download className="w-4 h-4 mr-2" />
            Print Portfolio
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Portfolio Baseline
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatCurrency(insights.reduce((sum, i) => sum + i.annualized_baseline, 0))}
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Savings Identified
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">
              {formatCurrency(insights.reduce((sum, i) => sum + i.savings_amount, 0))}
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Average Savings %
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {Math.round(insights.reduce((sum, i) => sum + i.savings_percent, 0) / insights.length)}%
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Insights
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{insights.length}</div>
          </CardContent>
        </Card>
      </div>

      {/* Portfolio Table */}
      <Card>
        <CardHeader>
          <CardTitle>Complete Portfolio Details</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b">
                  <th className="text-left p-3 font-semibold">ID</th>
                  <th className="text-left p-3 font-semibold">Insight Title</th>
                  <th className="text-left p-3 font-semibold">Category</th>
                  <th className="text-right p-3 font-semibold">Baseline</th>
                  <th className="text-right p-3 font-semibold">Savings</th>
                  <th className="text-right p-3 font-semibold">%</th>
                  <th className="text-center p-3 font-semibold">Quality</th>
                  <th className="text-center p-3 font-semibold">Evidence</th>
                  <th className="text-center p-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {insights.map((insight) => (
                  <>
                    <tr 
                      key={insight.id} 
                      className="border-b hover:bg-muted/50 cursor-pointer"
                      onClick={() => setExpandedId(expandedId === insight.id ? null : insight.id)}
                    >
                      <td className="p-3 font-mono">#{insight.id}</td>
                      <td className="p-3">
                        <div className="font-medium">{insight.title}</div>
                      </td>
                      <td className="p-3">
                        <Badge variant="outline">{insight.category}</Badge>
                      </td>
                      <td className="p-3 text-right font-semibold">
                        {formatCurrency(insight.annualized_baseline)}
                      </td>
                      <td className="p-3 text-right font-semibold text-green-600">
                        {formatCurrency(insight.savings_amount)}
                      </td>
                      <td className={`p-3 text-right font-bold text-lg ${getSavingsRangeColor(insight.savings_percent)}`}>
                        {insight.savings_percent}%
                      </td>
                      <td className="p-3 text-center">
                        {getQualityBadge(insight.data_quality_score)}
                      </td>
                      <td className="p-3 text-center">
                        <Badge variant="secondary">
                          {insight.evidence_table_count} tables
                        </Badge>
                      </td>
                      <td className="p-3 text-center">
                        <div className="flex gap-1 justify-center">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleViewEvidence(insight.id);
                            }}
                          >
                            <ExternalLink className="w-4 h-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleExportPDF(insight.id);
                            }}
                          >
                            <Download className="w-4 h-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                    
                    {/* Expanded Details Row */}
                    {expandedId === insight.id && (
                      <tr className="bg-muted/30">
                        <td colSpan={9} className="p-6">
                          <div className="grid grid-cols-2 gap-6">
                            <div>
                              <h4 className="font-semibold mb-2 flex items-center gap-2">
                                <FileCheck className="w-4 h-4" />
                                Calculation Method
                              </h4>
                              <p className="text-sm text-muted-foreground">{insight.calculation_method}</p>
                            </div>
                            
                            <div>
                              <h4 className="font-semibold mb-2 flex items-center gap-2">
                                <TrendingUp className="w-4 h-4" />
                                Impact Range
                              </h4>
                              <p className="text-sm text-muted-foreground">{insight.impact_range}</p>
                            </div>
                            
                            <div className="col-span-2">
                              <h4 className="font-semibold mb-2 flex items-center gap-2">
                                <FileText className="w-4 h-4" />
                                Deep Dive Summary
                              </h4>
                              <p className="text-sm text-muted-foreground">{insight.deep_dive_summary}</p>
                            </div>
                            
                            <div className="col-span-2">
                              <h4 className="font-semibold mb-2 flex items-center gap-2">
                                <Database className="w-4 h-4" />
                                Evidence Files ({insight.evidence_files.length})
                              </h4>
                              <div className="flex flex-wrap gap-2">
                                {insight.evidence_files.map((file, idx) => (
                                  <Badge key={idx} variant="outline" className="font-mono text-xs">
                                    {file}
                                  </Badge>
                                ))}
                              </div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 font-bold">
                  <td colSpan={3} className="p-3">PORTFOLIO TOTAL</td>
                  <td className="p-3 text-right">
                    {formatCurrency(insights.reduce((sum, i) => sum + i.annualized_baseline, 0))}
                  </td>
                  <td className="p-3 text-right text-green-600">
                    {formatCurrency(insights.reduce((sum, i) => sum + i.savings_amount, 0))}
                  </td>
                  <td className="p-3 text-right">
                    {Math.round(
                      (insights.reduce((sum, i) => sum + i.savings_amount, 0) /
                      insights.reduce((sum, i) => sum + i.annualized_baseline, 0)) * 100
                    )}%
                  </td>
                  <td colSpan={3}></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
