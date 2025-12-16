'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';
import {
  Database,
  FileCode,
  GitBranch,
  Shield,
  History,
  Check,
  X,
  Edit,
  Trash2,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  ArrowRight,
  Eye,
} from 'lucide-react';

type TabType = 'patterns' | 'metrics' | 'join_paths' | 'rules' | 'history';

interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface QueryPattern {
  id: number;
  pattern_name: string;
  natural_language_query: string;
  intent_category: string;
  suggested_sql: string;
  required_fields: string[];
  status: string;
  created_at: string;
  updated_at: string;
}

interface Metric {
  id: number;
  metric_name: string;
  display_name: string;
  description: string;
  base_table: string;
  aggregation_column: string;
  aggregation_function: string;
  category: string;
  status: string;
}

interface JoinPath {
  id: number;
  source_table: string;
  target_table: string;
  join_type: string;
  join_condition: string;
  usage_count: number;
  success_rate: number;
  is_preferred: boolean;
  status: string;
}

interface QueryRule {
  id: number;
  rule_name: string;
  description: string;
  rule_type: string;
  condition: string;
  action: string;
  priority: number;
  is_mandatory: boolean;
  status: string;
}

interface RunHistory {
  id: number;
  natural_language_query: string;
  category: string;
  response_text: string;
  execution_success: boolean;
  used_strategy: string;
  execution_time_ms: number;
  judge_overall_score: number;
  created_at: string;
}

function StatusBadge({ status }: { status: string }) {
  const variants: Record<string, { className: string; label: string }> = {
    active: { className: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200', label: 'Active' },
    draft: { className: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200', label: 'Draft' },
    deprecated: { className: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200', label: 'Deprecated' },
  };
  const v = variants[status] || variants.draft;
  return <Badge className={v.className}>{v.label}</Badge>;
}

function truncate(text: string | null | undefined, maxLength: number = 60): string {
  if (!text) return '—';
  return text.length > maxLength ? text.slice(0, maxLength) + '...' : text;
}

export default function KnowledgeGraphAdminPage() {
  const [activeTab, setActiveTab] = useState<TabType>('patterns');
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [successFilter, setSuccessFilter] = useState('all');
  
  const [patterns, setPatterns] = useState<QueryPattern[]>([]);
  const [metrics, setMetrics] = useState<Metric[]>([]);
  const [joinPaths, setJoinPaths] = useState<JoinPath[]>([]);
  const [rules, setRules] = useState<QueryRule[]>([]);
  const [history, setHistory] = useState<RunHistory[]>([]);
  
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0,
  });

  const [detailModal, setDetailModal] = useState<{
    open: boolean;
    title: string;
    content: string;
  }>({ open: false, title: '', content: '' });

  const fetchData = async (tab: TabType, page: number = 1) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        tab,
        page: String(page),
        limit: String(pagination.limit),
      });

      if (tab !== 'history' && statusFilter !== 'all') {
        params.set('status', statusFilter);
      }
      if (tab === 'history' && successFilter !== 'all') {
        params.set('success', successFilter);
      }

      const response = await fetch(`/api/knowledge-graph/admin?${params}`);
      const result = await response.json();

      if (result.success) {
        switch (tab) {
          case 'patterns':
            setPatterns(result.data);
            break;
          case 'metrics':
            setMetrics(result.data);
            break;
          case 'join_paths':
            setJoinPaths(result.data);
            break;
          case 'rules':
            setRules(result.data);
            break;
          case 'history':
            setHistory(result.data);
            break;
        }
        setPagination(result.pagination);
      } else {
        toast.error(result.error || 'Failed to fetch data');
      }
    } catch (error) {
      toast.error('Failed to fetch data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData(activeTab);
  }, [activeTab, statusFilter, successFilter]);

  const handleUpdate = async (
    type: 'pattern' | 'metric' | 'join_path' | 'rule',
    id: number,
    updates: Record<string, any>
  ) => {
    try {
      const response = await fetch('/api/knowledge-graph/admin', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, id, updates }),
      });
      const result = await response.json();

      if (result.success) {
        toast.success('Updated successfully');
        fetchData(activeTab);
      } else {
        toast.error(result.error || 'Update failed');
      }
    } catch (error) {
      toast.error('Update failed');
    }
  };

  const handleDelete = async (type: 'pattern' | 'metric' | 'join_path' | 'rule', id: number) => {
    if (!confirm('Are you sure you want to deprecate this item?')) return;

    try {
      const response = await fetch('/api/knowledge-graph/admin', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, id }),
      });
      const result = await response.json();

      if (result.success) {
        toast.success('Deprecated successfully');
        fetchData(activeTab);
      } else {
        toast.error(result.error || 'Delete failed');
      }
    } catch (error) {
      toast.error('Delete failed');
    }
  };

  const openDetail = (title: string, content: string) => {
    setDetailModal({ open: true, title, content });
  };

  return (
    <div className="container mx-auto py-8 px-4 max-w-7xl">
      <div className="mb-8">
        <h1 className="text-4xl font-bold mb-2">Knowledge Graph Governance</h1>
        <p className="text-muted-foreground">
          Review query patterns, manage metrics, and govern the Knowledge Graph
        </p>
      </div>

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as TabType)} className="w-full">
        <TabsList className="grid w-full grid-cols-5 mb-8">
          <TabsTrigger value="patterns" className="flex items-center gap-2">
            <FileCode className="w-4 h-4" />
            Query Patterns
          </TabsTrigger>
          <TabsTrigger value="metrics" className="flex items-center gap-2">
            <Database className="w-4 h-4" />
            Metrics
          </TabsTrigger>
          <TabsTrigger value="join_paths" className="flex items-center gap-2">
            <GitBranch className="w-4 h-4" />
            Join Paths
          </TabsTrigger>
          <TabsTrigger value="rules" className="flex items-center gap-2">
            <Shield className="w-4 h-4" />
            Query Rules
          </TabsTrigger>
          <TabsTrigger value="history" className="flex items-center gap-2">
            <History className="w-4 h-4" />
            Run History
          </TabsTrigger>
        </TabsList>

        <TabsContent value="patterns">
          <Card>
            <CardHeader>
              <div className="flex justify-between items-center">
                <div>
                  <CardTitle>Query Patterns</CardTitle>
                  <CardDescription>
                    Manage SQL query patterns and templates
                  </CardDescription>
                </div>
                <div className="flex items-center gap-4">
                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger className="w-[150px]">
                      <SelectValue placeholder="Filter by status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Status</SelectItem>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="draft">Draft</SelectItem>
                      <SelectItem value="deprecated">Deprecated</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button variant="outline" size="sm" onClick={() => fetchData('patterns')}>
                    <RefreshCw className="w-4 h-4 mr-2" />
                    Refresh
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="flex justify-center py-8">
                  <RefreshCw className="w-6 h-6 animate-spin" />
                </div>
              ) : (
                <>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Pattern Name</TableHead>
                        <TableHead>Query Template</TableHead>
                        <TableHead>Intent</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Updated</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {patterns.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                            No query patterns found
                          </TableCell>
                        </TableRow>
                      ) : (
                        patterns.map((pattern) => (
                          <TableRow
                            key={pattern.id}
                            className="cursor-pointer"
                            onClick={() => openDetail('SQL Template', pattern.suggested_sql || 'No SQL template')}
                          >
                            <TableCell className="font-medium">{pattern.pattern_name}</TableCell>
                            <TableCell className="max-w-xs">
                              <code className="text-xs bg-muted px-2 py-1 rounded">
                                {truncate(pattern.suggested_sql, 50)}
                              </code>
                            </TableCell>
                            <TableCell>{pattern.intent_category || '—'}</TableCell>
                            <TableCell><StatusBadge status={pattern.status} /></TableCell>
                            <TableCell className="text-sm text-muted-foreground">
                              {pattern.updated_at ? new Date(pattern.updated_at).toLocaleDateString() : '—'}
                            </TableCell>
                            <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                              <div className="flex justify-end gap-2">
                                {pattern.status !== 'active' && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handleUpdate('pattern', pattern.id, { status: 'active' })}
                                  >
                                    <Check className="w-4 h-4" />
                                  </Button>
                                )}
                                {pattern.status === 'active' && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handleUpdate('pattern', pattern.id, { status: 'deprecated' })}
                                  >
                                    <X className="w-4 h-4" />
                                  </Button>
                                )}
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  onClick={() => handleDelete('pattern', pattern.id)}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                  <PaginationControls
                    pagination={pagination}
                    onPageChange={(page) => fetchData('patterns', page)}
                  />
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="metrics">
          <Card>
            <CardHeader>
              <div className="flex justify-between items-center">
                <div>
                  <CardTitle>Metric Definitions</CardTitle>
                  <CardDescription>
                    Manage metrics and aggregation functions
                  </CardDescription>
                </div>
                <div className="flex items-center gap-4">
                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger className="w-[150px]">
                      <SelectValue placeholder="Filter by status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Status</SelectItem>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="deprecated">Deprecated</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button variant="outline" size="sm" onClick={() => fetchData('metrics')}>
                    <RefreshCw className="w-4 h-4 mr-2" />
                    Refresh
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="flex justify-center py-8">
                  <RefreshCw className="w-6 h-6 animate-spin" />
                </div>
              ) : (
                <>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Metric Name</TableHead>
                        <TableHead>Display Name</TableHead>
                        <TableHead>Base Table</TableHead>
                        <TableHead>Aggregation</TableHead>
                        <TableHead>Category</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {metrics.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                            No metrics found
                          </TableCell>
                        </TableRow>
                      ) : (
                        metrics.map((metric) => (
                          <TableRow key={metric.id}>
                            <TableCell className="font-medium font-mono text-sm">
                              {metric.metric_name}
                            </TableCell>
                            <TableCell>{metric.display_name}</TableCell>
                            <TableCell>
                              <code className="text-xs bg-muted px-2 py-1 rounded">
                                {metric.base_table}
                              </code>
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline">{metric.aggregation_function}</Badge>
                            </TableCell>
                            <TableCell>{metric.category || '—'}</TableCell>
                            <TableCell><StatusBadge status={metric.status} /></TableCell>
                            <TableCell className="text-right">
                              <div className="flex justify-end gap-2">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    handleUpdate('metric', metric.id, {
                                      status: metric.status === 'active' ? 'deprecated' : 'active',
                                    })
                                  }
                                >
                                  {metric.status === 'active' ? <X className="w-4 h-4" /> : <Check className="w-4 h-4" />}
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                  <PaginationControls
                    pagination={pagination}
                    onPageChange={(page) => fetchData('metrics', page)}
                  />
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="join_paths">
          <Card>
            <CardHeader>
              <div className="flex justify-between items-center">
                <div>
                  <CardTitle>Join Paths</CardTitle>
                  <CardDescription>
                    Manage table relationships and join conditions
                  </CardDescription>
                </div>
                <Button variant="outline" size="sm" onClick={() => fetchData('join_paths')}>
                  <RefreshCw className="w-4 h-4 mr-2" />
                  Refresh
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="flex justify-center py-8">
                  <RefreshCw className="w-6 h-6 animate-spin" />
                </div>
              ) : (
                <>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Path</TableHead>
                        <TableHead>Join Type</TableHead>
                        <TableHead>Join Condition</TableHead>
                        <TableHead>Preferred</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {joinPaths.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                            No join paths found
                          </TableCell>
                        </TableRow>
                      ) : (
                        joinPaths.map((jp) => (
                          <TableRow
                            key={jp.id}
                            className="cursor-pointer"
                            onClick={() => openDetail('Join Condition', jp.join_condition || 'No condition defined')}
                          >
                            <TableCell>
                              <div className="flex items-center gap-2">
                                <code className="text-xs bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 px-2 py-1 rounded">
                                  {jp.source_table}
                                </code>
                                <ArrowRight className="w-4 h-4 text-muted-foreground" />
                                <code className="text-xs bg-green-50 dark:bg-green-950 text-green-700 dark:text-green-300 px-2 py-1 rounded">
                                  {jp.target_table}
                                </code>
                              </div>
                            </TableCell>
                            <TableCell>
                              <Badge variant="secondary">{jp.join_type}</Badge>
                            </TableCell>
                            <TableCell className="max-w-xs">
                              <code className="text-xs bg-muted px-2 py-1 rounded block truncate">
                                {truncate(jp.join_condition, 40)}
                              </code>
                            </TableCell>
                            <TableCell>
                              {jp.is_preferred ? (
                                <Badge className="bg-green-100 text-green-800">Yes</Badge>
                              ) : (
                                <Badge variant="outline">No</Badge>
                              )}
                            </TableCell>
                            <TableCell><StatusBadge status={jp.status} /></TableCell>
                            <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                              <div className="flex justify-end gap-2">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    handleUpdate('join_path', jp.id, { is_preferred: !jp.is_preferred })
                                  }
                                >
                                  {jp.is_preferred ? 'Unprefer' : 'Prefer'}
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                  <PaginationControls
                    pagination={pagination}
                    onPageChange={(page) => fetchData('join_paths', page)}
                  />
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="rules">
          <Card>
            <CardHeader>
              <div className="flex justify-between items-center">
                <div>
                  <CardTitle>Query Rules</CardTitle>
                  <CardDescription>
                    Manage constraints and transformation rules
                  </CardDescription>
                </div>
                <div className="flex items-center gap-4">
                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger className="w-[150px]">
                      <SelectValue placeholder="Filter by status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Rules</SelectItem>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="inactive">Inactive</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button variant="outline" size="sm" onClick={() => fetchData('rules')}>
                    <RefreshCw className="w-4 h-4 mr-2" />
                    Refresh
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="flex justify-center py-8">
                  <RefreshCw className="w-6 h-6 animate-spin" />
                </div>
              ) : (
                <>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Rule Name</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Priority</TableHead>
                        <TableHead>Condition</TableHead>
                        <TableHead>Mandatory</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rules.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                            No query rules found
                          </TableCell>
                        </TableRow>
                      ) : (
                        rules.map((rule) => (
                          <TableRow
                            key={rule.id}
                            className="cursor-pointer"
                            onClick={() =>
                              openDetail(
                                rule.rule_name,
                                `Condition: ${rule.condition}\n\nAction: ${rule.action}`
                              )
                            }
                          >
                            <TableCell className="font-medium">{rule.rule_name}</TableCell>
                            <TableCell>
                              <Badge variant="outline">{rule.rule_type}</Badge>
                            </TableCell>
                            <TableCell>
                              <Badge
                                className={
                                  rule.priority >= 80
                                    ? 'bg-red-100 text-red-800'
                                    : rule.priority >= 50
                                    ? 'bg-yellow-100 text-yellow-800'
                                    : 'bg-gray-100 text-gray-800'
                                }
                              >
                                {rule.priority}
                              </Badge>
                            </TableCell>
                            <TableCell className="max-w-xs text-sm">
                              {truncate(rule.condition, 40)}
                            </TableCell>
                            <TableCell>
                              {rule.is_mandatory ? (
                                <Badge className="bg-purple-100 text-purple-800">Required</Badge>
                              ) : (
                                <Badge variant="outline">Optional</Badge>
                              )}
                            </TableCell>
                            <TableCell><StatusBadge status={rule.status} /></TableCell>
                            <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                              <div className="flex justify-end gap-2">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    handleUpdate('rule', rule.id, { is_mandatory: !rule.is_mandatory })
                                  }
                                >
                                  {rule.is_mandatory ? 'Make Optional' : 'Make Required'}
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                  <PaginationControls
                    pagination={pagination}
                    onPageChange={(page) => fetchData('rules', page)}
                  />
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="history">
          <Card>
            <CardHeader>
              <div className="flex justify-between items-center">
                <div>
                  <CardTitle>Run History</CardTitle>
                  <CardDescription>
                    View query execution history and scores
                  </CardDescription>
                </div>
                <div className="flex items-center gap-4">
                  <Select value={successFilter} onValueChange={setSuccessFilter}>
                    <SelectTrigger className="w-[150px]">
                      <SelectValue placeholder="Filter by result" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Results</SelectItem>
                      <SelectItem value="true">Success</SelectItem>
                      <SelectItem value="false">Failed</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button variant="outline" size="sm" onClick={() => fetchData('history')}>
                    <RefreshCw className="w-4 h-4 mr-2" />
                    Refresh
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="flex justify-center py-8">
                  <RefreshCw className="w-6 h-6 animate-spin" />
                </div>
              ) : (
                <>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Query</TableHead>
                        <TableHead>Category</TableHead>
                        <TableHead>Success</TableHead>
                        <TableHead>Score</TableHead>
                        <TableHead>Time (ms)</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {history.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                            No run history found
                          </TableCell>
                        </TableRow>
                      ) : (
                        history.map((run) => (
                          <TableRow key={run.id}>
                            <TableCell className="max-w-xs">
                              {truncate(run.natural_language_query, 50)}
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline">{run.category}</Badge>
                            </TableCell>
                            <TableCell>
                              {run.execution_success ? (
                                <Badge className="bg-green-100 text-green-800">
                                  <Check className="w-3 h-3 mr-1" />
                                  Success
                                </Badge>
                              ) : (
                                <Badge className="bg-red-100 text-red-800">
                                  <X className="w-3 h-3 mr-1" />
                                  Failed
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell>
                              {run.judge_overall_score ? (
                                <Badge
                                  className={
                                    run.judge_overall_score >= 8
                                      ? 'bg-green-100 text-green-800'
                                      : run.judge_overall_score >= 6
                                      ? 'bg-yellow-100 text-yellow-800'
                                      : 'bg-red-100 text-red-800'
                                  }
                                >
                                  {Number(run.judge_overall_score).toFixed(1)}
                                </Badge>
                              ) : (
                                '—'
                              )}
                            </TableCell>
                            <TableCell className="text-sm text-muted-foreground">
                              {run.execution_time_ms || '—'}
                            </TableCell>
                            <TableCell className="text-sm text-muted-foreground">
                              {new Date(run.created_at).toLocaleDateString()}
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  openDetail(
                                    'Query Details',
                                    `Query: ${run.natural_language_query}\n\nResponse:\n${truncate(run.response_text, 2000)}`
                                  )
                                }
                              >
                                <Eye className="w-4 h-4" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                  <PaginationControls
                    pagination={pagination}
                    onPageChange={(page) => fetchData('history', page)}
                  />
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={detailModal.open} onOpenChange={(open) => setDetailModal({ ...detailModal, open })}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{detailModal.title}</DialogTitle>
          </DialogHeader>
          <div className="bg-muted p-4 rounded-lg">
            <pre className="whitespace-pre-wrap text-sm font-mono">{detailModal.content}</pre>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDetailModal({ ...detailModal, open: false })}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PaginationControls({
  pagination,
  onPageChange,
}: {
  pagination: Pagination;
  onPageChange: (page: number) => void;
}) {
  if (pagination.totalPages <= 1) return null;

  return (
    <div className="flex items-center justify-between mt-4 pt-4 border-t">
      <div className="text-sm text-muted-foreground">
        Showing {(pagination.page - 1) * pagination.limit + 1} -{' '}
        {Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total}
      </div>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={pagination.page <= 1}
          onClick={() => onPageChange(pagination.page - 1)}
        >
          <ChevronLeft className="w-4 h-4" />
          Previous
        </Button>
        <span className="text-sm px-2">
          Page {pagination.page} of {pagination.totalPages}
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={pagination.page >= pagination.totalPages}
          onClick={() => onPageChange(pagination.page + 1)}
        >
          Next
          <ChevronRight className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
}
