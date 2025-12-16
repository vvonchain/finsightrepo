'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { ExternalLink, Database, CheckCircle2, TrendingUp, AlertCircle, BookOpen, FileText } from 'lucide-react';
import Link from 'next/link';

export function AssumptionsClient() {
  return (
    <div className="space-y-8">
      {/* Framework Overview Card */}
      <Card className="border border-gray-200 shadow-sm bg-white">
        <CardHeader className="bg-gradient-to-r from-gray-50 to-white border-b border-gray-100">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-xl">Framework Overview</CardTitle>
              <CardDescription className="mt-1.5">
                Comprehensive system for CFO-grade insight validation
              </CardDescription>
            </div>
            <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-300">
              v3.0
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="pt-6 space-y-6">
          <p className="text-gray-700 leading-relaxed">
            The FinSight Business Rules Framework establishes a systematic approach to validating 
            financial insights, ensuring every savings claim and recommendation is backed by 
            verifiable evidence and transparent assumptions.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-lg bg-blue-50 border border-blue-200">
              <div className="flex items-center gap-2 mb-2">
                <CheckCircle2 className="h-5 w-5 text-blue-600" />
                <h3 className="font-semibold text-gray-900">Data Grounding</h3>
              </div>
              <p className="text-sm text-gray-600">
                All insights backed by transaction-level evidence from Baan and Coupa systems
              </p>
            </div>

            <div className="p-4 rounded-lg bg-purple-50 border border-purple-200">
              <div className="flex items-center gap-2 mb-2">
                <TrendingUp className="h-5 w-5 text-purple-600" />
                <h3 className="font-semibold text-gray-900">Temporal Accuracy</h3>
              </div>
              <p className="text-sm text-gray-600">
                2023-2024 historical data with H2 2025 projections based on validated trends
              </p>
            </div>

            <div className="p-4 rounded-lg bg-green-50 border border-green-200">
              <div className="flex items-center gap-2 mb-2">
                <AlertCircle className="h-5 w-5 text-green-600" />
                <h3 className="font-semibold text-gray-900">Assumption Transparency</h3>
              </div>
              <p className="text-sm text-gray-600">
                Every calculation method, baseline, and projection clearly documented
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Data Sources Section */}
      <Card className="border border-gray-200 shadow-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Database className="h-5 w-5 text-gray-600" />
            Data Sources & Coverage
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h3 className="text-base font-semibold text-gray-900 mb-3">Authoritative Financial Data</h3>
              <p className="text-sm text-gray-600 mb-3">
                All grand totals, temporal aggregations, and hierarchical spend figures are sourced from
                <strong className="text-blue-700"> Coupa P2P</strong> (coupaspending) as the authoritative financial system.
              </p>
              <ul className="space-y-2 text-gray-700">
                <li className="flex items-start">
                  <span className="mr-2">•</span>
                  <span><strong>Coupa P2P:</strong> Purchase-to-pay transactions, HFM hierarchy, fiscal periods</span>
                </li>
                <li className="flex items-start">
                  <span className="mr-2">•</span>
                  <span><strong>HFM Integration:</strong> Entity structure, cost groups, FIM accounts</span>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-base font-semibold text-gray-900 mb-3">Fiscal Year Grand Totals</h3>
              <ul className="space-y-2 text-gray-700">
                <li className="flex items-start">
                  <span className="mr-2">•</span>
                  <span><strong>FY2023:</strong> $19.67M total spend (9,158 records)</span>
                </li>
                <li className="flex items-start">
                  <span className="mr-2">•</span>
                  <span><strong>FY2024:</strong> $19.22M total spend (9,957 records)</span>
                </li>
                <li className="flex items-start">
                  <span className="mr-2">•</span>
                  <span><strong>FY2025:</strong> $7.92M YTD (4,599 records, partial year)</span>
                </li>
              </ul>
            </div>
          </div>

          <Separator />

          <div>
            <h3 className="text-base font-semibold text-gray-900 mb-3">Dimensional Coverage by Year</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="border border-gray-200 rounded-lg p-4">
                <div className="text-sm font-semibold text-gray-900 mb-2">HFM Entities</div>
                <ul className="space-y-1 text-sm text-gray-600">
                  <li>FY2023: 8 entities</li>
                  <li>FY2024: 8 entities</li>
                  <li>FY2025: 8 entities</li>
                </ul>
              </div>
              <div className="border border-gray-200 rounded-lg p-4">
                <div className="text-sm font-semibold text-gray-900 mb-2">Cost Groups</div>
                <ul className="space-y-1 text-sm text-gray-600">
                  <li>FY2023: 6 cost groups</li>
                  <li>FY2024: 6 cost groups</li>
                  <li>FY2025: 6 cost groups</li>
                </ul>
              </div>
              <div className="border border-gray-200 rounded-lg p-4">
                <div className="text-sm font-semibold text-gray-900 mb-2">Cost Centers</div>
                <ul className="space-y-1 text-sm text-gray-600">
                  <li>FY2023: 85 cost centers</li>
                  <li>FY2024: 103 cost centers</li>
                  <li>FY2025: 98 cost centers</li>
                </ul>
              </div>
            </div>
          </div>

          <Separator />

          <div>
            <h3 className="text-base font-semibold text-gray-900 mb-3">Financial Hierarchy (PN5 3-Tier)</h3>
            <div className="border border-gray-200 rounded-lg p-4 space-y-3">
              <div className="flex items-start gap-3">
                <Badge variant="outline" className="text-xs">L1</Badge>
                <div>
                  <div className="font-semibold text-gray-900">HFM Entity</div>
                  <div className="text-sm text-gray-600">Top-level location (e.g., LEAshevilleFacility, LEAshevilleOther)</div>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Badge variant="outline" className="text-xs">L2</Badge>
                <div>
                  <div className="font-semibold text-gray-900">HFM Cost Group</div>
                  <div className="text-sm text-gray-600">Functional department (e.g., Manufacturing, SG&A, R&D)</div>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Badge variant="outline" className="text-xs">L3</Badge>
                <div>
                  <div className="font-semibold text-gray-900">FIM Account</div>
                  <div className="text-sm text-gray-600">Expense account (e.g., Professional Services, IT Equipment)</div>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Validation Framework Section */}
      <Card className="border border-gray-200 shadow-sm">
        <CardHeader>
          <CardTitle>7-Layer Validation Architecture</CardTitle>
          <CardDescription>GPT-5 Powered Verification System for CFO-grade accuracy</CardDescription>
        </CardHeader>
        <CardContent>
          <ol className="space-y-3 text-gray-700">
            <li className="flex items-start gap-3">
              <Badge variant="secondary" className="text-xs mt-0.5">1</Badge>
              <span><strong>Business Rules Validation:</strong> Procurement logic, financial hierarchies, cost group mappings</span>
            </li>
            <li className="flex items-start gap-3">
              <Badge variant="secondary" className="text-xs mt-0.5">2</Badge>
              <span><strong>Multi-Table Cross-Validation:</strong> 6 data tables, 64,944+ transactions per insight</span>
            </li>
            <li className="flex items-start gap-3">
              <Badge variant="secondary" className="text-xs mt-0.5">3</Badge>
              <span><strong>Semantic Intelligence Layer:</strong> Ontology, hierarchy, fuzzy matching, entity relationships</span>
            </li>
            <li className="flex items-start gap-3">
              <Badge variant="secondary" className="text-xs mt-0.5">4</Badge>
              <span><strong>Pre-Aggregated Metrics:</strong> 7 summary tables, 129 metrics for verification</span>
            </li>
            <li className="flex items-start gap-3">
              <Badge variant="secondary" className="text-xs mt-0.5">5</Badge>
              <span><strong>Temporal Accuracy:</strong> H2 projections based on validated trends</span>
            </li>
            <li className="flex items-start gap-3">
              <Badge variant="secondary" className="text-xs mt-0.5">6</Badge>
              <span><strong>Evidence Quality Thresholds:</strong> Min 10,000 transactions, multi-source triangulation</span>
            </li>
            <li className="flex items-start gap-3">
              <Badge variant="secondary" className="text-xs mt-0.5">7</Badge>
              <span><strong>Post-Processing Quality Gate:</strong> Weighted confidence scoring (88% avg confidence)</span>
            </li>
          </ol>
        </CardContent>
      </Card>

      {/* Savings Calculations Section */}
      <Card className="border border-gray-200 shadow-sm">
        <CardHeader>
          <CardTitle>Savings Calculation Methodologies</CardTitle>
          <CardDescription>Industry-standard rates used for conservative savings estimates</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <h3 className="text-base font-semibold text-gray-900 mb-2">Volume Discounts (5-8%)</h3>
                <ul className="space-y-1 text-sm text-gray-700">
                  <li>• 5% discount for $1M-$2M annual spend</li>
                  <li>• 8% discount for $2M+ annual spend</li>
                </ul>
              </div>

              <div>
                <h3 className="text-base font-semibold text-gray-900 mb-2">Payment Terms (2-3%)</h3>
                <ul className="space-y-1 text-sm text-gray-700">
                  <li>• 2% discount for 10-day payment vs 30-day terms</li>
                  <li>• Requires cash flow availability</li>
                </ul>
              </div>

              <div>
                <h3 className="text-base font-semibold text-gray-900 mb-2">Waste Elimination (100%)</h3>
                <ul className="space-y-1 text-sm text-gray-700">
                  <li>• Full recovery of unnecessary fees</li>
                  <li>• Eliminate redundant spend</li>
                </ul>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <h3 className="text-base font-semibold text-gray-900 mb-2">Supplier Consolidation (5-10%)</h3>
                <ul className="space-y-1 text-sm text-gray-700">
                  <li>• 5% operational efficiency gains minimum</li>
                  <li>• 10% if combined with volume pricing</li>
                </ul>
              </div>

              <div>
                <h3 className="text-base font-semibold text-gray-900 mb-2">Strategic Initiatives (10-30%)</h3>
                <ul className="space-y-1 text-sm text-gray-700">
                  <li>• Budget smoothing: 10-15%</li>
                  <li>• Competitive RFP: 15-25%</li>
                </ul>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Core Assumptions Section */}
      <Card className="border border-gray-200 shadow-sm">
        <CardHeader>
          <CardTitle>Core Assumptions & Risk Factors</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div>
            <h3 className="text-base font-semibold text-gray-900 mb-3">Foundational Principles</h3>
            <ul className="space-y-2 text-gray-700">
              <li className="flex items-start">
                <span className="mr-2">•</span>
                <span><strong>Conservative estimates:</strong> All savings use industry-standard conservative ranges</span>
              </li>
              <li className="flex items-start">
                <span className="mr-2">•</span>
                <span><strong>Data-grounded evidence:</strong> Every insight backed by actual transaction data</span>
              </li>
              <li className="flex items-start">
                <span className="mr-2">•</span>
                <span><strong>Fiscal calendar alignment:</strong> All temporal analysis follows corporate fiscal calendar</span>
              </li>
              <li className="flex items-start">
                <span className="mr-2">•</span>
                <span><strong>Multi-year baseline:</strong> 2-year average for stability, single-year for recent trends</span>
              </li>
            </ul>
          </div>

          <Separator />

          <div>
            <h3 className="text-base font-semibold text-gray-900 mb-3">Implementation Requirements</h3>
            <ul className="space-y-2 text-gray-700">
              <li className="flex items-start">
                <span className="mr-2">•</span>
                <span>Cross-functional coordination and executive sponsorship required</span>
              </li>
              <li className="flex items-start">
                <span className="mr-2">•</span>
                <span>Vendor participation and contract renegotiation for payment terms</span>
              </li>
              <li className="flex items-start">
                <span className="mr-2">•</span>
                <span>Process change and alternative fulfillment channels for waste elimination</span>
              </li>
              <li className="flex items-start">
                <span className="mr-2">•</span>
                <span>RFP process and vendor selection for consolidation initiatives</span>
              </li>
            </ul>
          </div>

          <Separator />

          <div>
            <h3 className="text-base font-semibold text-gray-900 mb-3">Risk Factors & Limitations</h3>
            <ul className="space-y-2 text-gray-700">
              <li className="flex items-start">
                <span className="mr-2">•</span>
                <span>H2 2025 projections are estimates based on historical trends</span>
              </li>
              <li className="flex items-start">
                <span className="mr-2">•</span>
                <span>Actual savings depend on implementation quality and vendor cooperation</span>
              </li>
              <li className="flex items-start">
                <span className="mr-2">•</span>
                <span>Market conditions and supplier pricing may affect negotiated rates</span>
              </li>
              <li className="flex items-start">
                <span className="mr-2">•</span>
                <span>Data quality varies across source systems; reconciliation tolerance of 2%</span>
              </li>
            </ul>
          </div>
        </CardContent>
      </Card>

      {/* Data Catalog Link */}
      <div className="text-center pt-4">
        <Link 
          href="/data-catalog" 
          className="inline-flex items-center gap-2 text-blue-600 hover:text-blue-800 font-medium"
        >
          <Database className="h-4 w-4" />
          View Full Data Catalog
          <ExternalLink className="h-4 w-4" />
        </Link>
      </div>

      {/* Footer Note */}
      <div className="text-center text-sm text-gray-500 italic border-t pt-6">
        This is a living document. Framework methodologies are continuously refined based on 
        feedback and evolving business requirements.
      </div>
    </div>
  );
}
