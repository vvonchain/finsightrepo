'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';
import { 
  RefreshCw, 
  Database, 
  FileText, 
  Users, 
  Settings, 
  MessageSquare,
  BarChart3,
  Download,
  Upload,
  Trash2,
  CheckCircle,
  XCircle,
  Clock
} from 'lucide-react';

interface SampleResponse {
  id: number;
  query_text: string;
  category: string;
  persona: 'quick' | 'pro';
  response_content: string;
  approval_status: 'pending' | 'approved' | 'rejected';
  generated_at: string;
}

interface Insight {
  id: number;
  title: string;
  category: string;
  annualized_baseline: number;
  savings_amount: number;
  approval_status: string;
  created_at: string;
}

interface SystemStats {
  total_insights: number;
  total_users: number;
  pending_responses: number;
  cache_entries: number;
}

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState<SystemStats | null>(null);
  
  // Sample Responses State
  const [responses, setResponses] = useState<SampleResponse[]>([]);
  const [responseFilter, setResponseFilter] = useState<'pending' | 'approved' | 'rejected' | 'all'>('pending');
  const [generating, setGenerating] = useState(false);
  
  // Insights State
  const [insights, setInsights] = useState<Insight[]>([]);
  const [regenerating, setRegenerating] = useState<number | null>(null);

  // Fetch system stats
  const fetchStats = async () => {
    try {
      const res = await fetch('/api/admin/stats');
      const data = await res.json();
      if (data.success) {
        setStats(data.stats);
      }
    } catch (error) {
      console.error('Failed to fetch stats:', error);
    }
  };

  // Fetch insights
  const fetchInsights = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/insights');
      const data = await res.json();
      if (data.success) {
        setInsights(data.insights);
      }
    } catch (error) {
      toast.error('Failed to fetch insights');
    } finally {
      setLoading(false);
    }
  };

  // Fetch sample responses
  const fetchResponses = async () => {
    try {
      const res = await fetch(`/api/admin/sample-responses?status=${responseFilter}`);
      const data = await res.json();
      if (data.success) {
        setResponses(data.responses);
      }
    } catch (error) {
      toast.error('Failed to fetch responses');
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  useEffect(() => {
    if (activeTab === 'insights') {
      fetchInsights();
    } else if (activeTab === 'responses') {
      fetchResponses();
    }
  }, [activeTab, responseFilter]);

  // Sample Response Actions
  const handleGenerateResponses = async () => {
    setGenerating(true);
    toast.info('Generating 16 sample responses... This will take 3-5 minutes.');
    
    try {
      const res = await fetch('/api/admin/sample-responses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'generate' })
      });
      
      const data = await res.json();
      if (data.success) {
        toast.success('Generation started! Responses will appear shortly.');
        setTimeout(() => {
          fetchResponses();
          fetchStats();
        }, 5000);
      } else {
        toast.error(data.error || 'Generation failed');
      }
    } catch (error) {
      toast.error('Error starting generation');
    } finally {
      setGenerating(false);
    }
  };

  const handleApproveResponse = async (id: number) => {
    try {
      const res = await fetch('/api/admin/sample-responses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'approve', responseId: id })
      });
      
      if (res.ok) {
        toast.success('Response approved!');
        fetchResponses();
        fetchStats();
      }
    } catch (error) {
      toast.error('Failed to approve');
    }
  };

  const handleRejectResponse = async (id: number) => {
    const reason = prompt('Reason for rejection:');
    if (!reason) return;
    
    try {
      const res = await fetch('/api/admin/sample-responses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reject', responseId: id, reason })
      });
      
      if (res.ok) {
        toast.success('Response rejected');
        fetchResponses();
        fetchStats();
      }
    } catch (error) {
      toast.error('Failed to reject');
    }
  };

  const handleMoveToCache = async () => {
    try {
      const res = await fetch('/api/admin/sample-responses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'move-to-cache' })
      });
      
      const data = await res.json();
      if (data.success) {
        toast.success(data.message);
        fetchStats();
      }
    } catch (error) {
      toast.error('Failed to move to cache');
    }
  };

  // Insight Actions
  const handleRegenerateInsight = async (insightId: number) => {
    setRegenerating(insightId);
    toast.info('Regenerating insight evidence...');
    
    try {
      const res = await fetch('/api/admin/insights/regenerate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ insightId })
      });
      
      const data = await res.json();
      if (data.success) {
        toast.success('Insight regenerated successfully!');
        fetchInsights();
      } else {
        toast.error(data.error || 'Regeneration failed');
      }
    } catch (error) {
      toast.error('Failed to regenerate insight');
    } finally {
      setRegenerating(null);
    }
  };

  const handleUpdateAllNumbers = async () => {
    toast.info('Updating all insight numbers...');
    
    try {
      const res = await fetch('/api/admin/insights/update-numbers', {
        method: 'POST'
      });
      
      const data = await res.json();
      if (data.success) {
        toast.success(`Updated ${data.count} insights successfully!`);
        fetchInsights();
      } else {
        toast.error('Update failed');
      }
    } catch (error) {
      toast.error('Failed to update numbers');
    }
  };

  const handleExportInsights = async () => {
    try {
      const res = await fetch('/api/admin/insights/export');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `insights-export-${new Date().toISOString().split('T')[0]}.csv`;
      a.click();
      toast.success('Insights exported!');
    } catch (error) {
      toast.error('Export failed');
    }
  };

  // System Actions
  const handleClearCache = async () => {
    if (!confirm('Clear all cached data? This cannot be undone.')) return;
    
    try {
      const res = await fetch('/api/admin/system/clear-cache', {
        method: 'POST'
      });
      
      if (res.ok) {
        toast.success('Cache cleared successfully');
        fetchStats();
      }
    } catch (error) {
      toast.error('Failed to clear cache');
    }
  };

  const formatCurrency = (amount: number) => {
    if (amount >= 1000000) {
      return `$${(amount / 1000000).toFixed(1)}M`;
    } else if (amount >= 1000) {
      return `$${(amount / 1000).toFixed(0)}K`;
    }
    return `$${amount.toFixed(0)}`;
  };

  return (
    <div className="container mx-auto py-8 px-4 max-w-7xl">
      <div className="mb-8">
        <h1 className="text-4xl font-bold mb-2">FinSight Admin Dashboard</h1>
        <p className="text-muted-foreground">
          Complete system administration and management
        </p>
      </div>

      <div className="mb-6">
        <Button
          onClick={() => window.location.href = '/admin/portfolio'}
          size="lg"
          className="w-full"
          variant="outline"
        >
          <FileText className="w-5 h-5 mr-2" />
          📊 View Portfolio Review Table
        </Button>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-5 mb-8">
          <TabsTrigger value="overview" className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4" />
            Overview
          </TabsTrigger>
          <TabsTrigger value="insights" className="flex items-center gap-2">
            <FileText className="w-4 h-4" />
            Insights
          </TabsTrigger>
          <TabsTrigger value="responses" className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4" />
            Sample Responses
          </TabsTrigger>
          <TabsTrigger value="users" className="flex items-center gap-2">
            <Users className="w-4 h-4" />
            Users
          </TabsTrigger>
          <TabsTrigger value="system" className="flex items-center gap-2">
            <Settings className="w-4 h-4" />
            System
          </TabsTrigger>
        </TabsList>

        {/* OVERVIEW TAB */}
        <TabsContent value="overview">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Total Insights
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{stats?.total_insights || 0}</div>
              </CardContent>
            </Card>
            
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Total Users
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{stats?.total_users || 0}</div>
              </CardContent>
            </Card>
            
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Pending Reviews
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{stats?.pending_responses || 0}</div>
              </CardContent>
            </Card>
            
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Cache Entries
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{stats?.cache_entries || 0}</div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Quick Actions</CardTitle>
                <CardDescription>Common administrative tasks</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <Button onClick={handleGenerateResponses} className="w-full" disabled={generating}>
                  <MessageSquare className="w-4 h-4 mr-2" />
                  {generating ? 'Generating...' : 'Generate Sample Responses'}
                </Button>
                <Button onClick={handleUpdateAllNumbers} className="w-full" variant="outline">
                  <RefreshCw className="w-4 h-4 mr-2" />
                  Update All Insight Numbers
                </Button>
                <Button onClick={handleExportInsights} className="w-full" variant="outline">
                  <Download className="w-4 h-4 mr-2" />
                  Export All Insights
                </Button>
                <Button onClick={handleClearCache} className="w-full" variant="destructive">
                  <Trash2 className="w-4 h-4 mr-2" />
                  Clear System Cache
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>System Status</CardTitle>
                <CardDescription>Current system health and metrics</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">Database</span>
                    <Badge variant="default">Connected</Badge>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">Cache System</span>
                    <Badge variant="default">Active</Badge>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">AI Models</span>
                    <Badge variant="default">Ready</Badge>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">Background Jobs</span>
                    <Badge variant="default">Running</Badge>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* INSIGHTS TAB */}
        <TabsContent value="insights">
          <div className="flex justify-between items-center mb-6">
            <div>
              <h2 className="text-2xl font-bold">Insight Management</h2>
              <p className="text-muted-foreground">View and manage all AI-generated insights</p>
            </div>
            <div className="flex gap-2">
              <Button onClick={handleUpdateAllNumbers} variant="outline">
                <RefreshCw className="w-4 h-4 mr-2" />
                Update All Numbers
              </Button>
              <Button onClick={handleExportInsights} variant="outline">
                <Download className="w-4 h-4 mr-2" />
                Export CSV
              </Button>
            </div>
          </div>

          {loading ? (
            <div className="text-center py-12">
              <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full mx-auto"></div>
            </div>
          ) : (
            <div className="space-y-4">
              {insights.map((insight) => (
                <Card key={insight.id}>
                  <CardHeader>
                    <div className="flex justify-between items-start">
                      <div className="flex-1">
                        <CardTitle className="text-lg">
                          #{insight.id} - {insight.title}
                        </CardTitle>
                        <CardDescription className="mt-2">
                          <Badge variant="outline" className="mr-2">{insight.category}</Badge>
                          <span className="text-xs">
                            Created: {new Date(insight.created_at).toLocaleDateString()}
                          </span>
                        </CardDescription>
                      </div>
                      
                      <Button
                        onClick={() => handleRegenerateInsight(insight.id)}
                        disabled={regenerating === insight.id}
                        size="sm"
                        variant="outline"
                      >
                        <RefreshCw className={`w-4 h-4 mr-2 ${regenerating === insight.id ? 'animate-spin' : ''}`} />
                        {regenerating === insight.id ? 'Regenerating...' : 'Regenerate'}
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-3 gap-4">
                      <div>
                        <div className="text-sm text-muted-foreground">Baseline</div>
                        <div className="text-xl font-bold">{formatCurrency(insight.annualized_baseline)}</div>
                      </div>
                      <div>
                        <div className="text-sm text-muted-foreground">Savings</div>
                        <div className="text-xl font-bold text-green-600">
                          {formatCurrency(insight.savings_amount)}
                        </div>
                      </div>
                      <div>
                        <div className="text-sm text-muted-foreground">Savings %</div>
                        <div className="text-xl font-bold">
                          {Math.round((insight.savings_amount / insight.annualized_baseline) * 100)}%
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* SAMPLE RESPONSES TAB */}
        <TabsContent value="responses">
          <div className="flex justify-between items-center mb-6">
            <div>
              <h2 className="text-2xl font-bold">Sample Query Responses</h2>
              <p className="text-muted-foreground">
                Manage pre-generated responses for 8 sample queries × 2 personas (16 total)
              </p>
            </div>
            <div className="flex gap-2">
              <Button onClick={handleGenerateResponses} disabled={generating}>
                {generating ? 'Generating...' : 'Generate All Responses'}
              </Button>
              <Button onClick={handleMoveToCache} variant="outline">
                Move Approved to Cache
              </Button>
            </div>
          </div>

          <Tabs value={responseFilter} onValueChange={(v) => setResponseFilter(v as any)}>
            <TabsList className="grid w-full grid-cols-4 mb-6">
              <TabsTrigger value="pending">
                <Clock className="w-4 h-4 mr-2" />
                Pending
              </TabsTrigger>
              <TabsTrigger value="approved">
                <CheckCircle className="w-4 h-4 mr-2" />
                Approved
              </TabsTrigger>
              <TabsTrigger value="rejected">
                <XCircle className="w-4 h-4 mr-2" />
                Rejected
              </TabsTrigger>
              <TabsTrigger value="all">All</TabsTrigger>
            </TabsList>

            <TabsContent value={responseFilter}>
              {responses.length === 0 ? (
                <Card>
                  <CardContent className="py-12 text-center">
                    <p className="text-muted-foreground">
                      No responses found. Click "Generate All Responses" to create them.
                    </p>
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-4">
                  {responses.map((response) => (
                    <Card key={response.id}>
                      <CardHeader>
                        <div className="flex justify-between items-start">
                          <div className="flex-1">
                            <CardTitle className="text-lg">{response.query_text}</CardTitle>
                            <CardDescription className="mt-2">
                              <Badge variant="outline" className="mr-2">{response.category}</Badge>
                              <Badge variant={response.persona === 'quick' ? 'default' : 'secondary'}>
                                {response.persona.toUpperCase()}
                              </Badge>
                              <span className="ml-2 text-xs">
                                {new Date(response.generated_at).toLocaleString()}
                              </span>
                            </CardDescription>
                          </div>
                          
                          <div className="flex gap-2">
                            {response.approval_status === 'pending' && (
                              <>
                                <Button onClick={() => handleApproveResponse(response.id)} size="sm">
                                  Approve
                                </Button>
                                <Button onClick={() => handleRejectResponse(response.id)} size="sm" variant="destructive">
                                  Reject
                                </Button>
                              </>
                            )}
                            
                            {response.approval_status === 'approved' && (
                              <Badge variant="default">✓ Approved</Badge>
                            )}
                            
                            {response.approval_status === 'rejected' && (
                              <Badge variant="destructive">✗ Rejected</Badge>
                            )}
                          </div>
                        </div>
                      </CardHeader>
                      <CardContent>
                        <div className="bg-muted p-4 rounded-lg max-h-96 overflow-y-auto">
                          <div className="prose prose-sm max-w-none dark:prose-invert whitespace-pre-wrap">
                            {response.response_content}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </TabsContent>
          </Tabs>
        </TabsContent>

        {/* USERS TAB */}
        <TabsContent value="users">
          <Card>
            <CardHeader>
              <CardTitle>User Management</CardTitle>
              <CardDescription>View and manage system users</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground">User management interface coming soon...</p>
            </CardContent>
          </Card>
        </TabsContent>

        {/* SYSTEM TAB */}
        <TabsContent value="system">
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Cache Management</CardTitle>
                <CardDescription>Manage system cache and temporary data</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex justify-between items-center">
                  <div>
                    <div className="font-medium">Sample Query Cache</div>
                    <div className="text-sm text-muted-foreground">
                      Pre-cached responses for instant serving
                    </div>
                  </div>
                  <Button onClick={handleMoveToCache} variant="outline">
                    Refresh Cache
                  </Button>
                </div>
                
                <div className="flex justify-between items-center">
                  <div>
                    <div className="font-medium">Clear All Caches</div>
                    <div className="text-sm text-muted-foreground">
                      Remove all cached data (cannot be undone)
                    </div>
                  </div>
                  <Button onClick={handleClearCache} variant="destructive">
                    Clear Cache
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Database Operations</CardTitle>
                <CardDescription>Database maintenance and utilities</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <div>
                      <div className="font-medium">Dimensional Enhancement</div>
                      <div className="text-sm text-muted-foreground">
                        Run dimensional enrichment on all insights
                      </div>
                    </div>
                    <Button variant="outline">
                      Run Enhancement
                    </Button>
                  </div>
                  
                  <div className="flex justify-between items-center">
                    <div>
                      <div className="font-medium">Database Backup</div>
                      <div className="text-sm text-muted-foreground">
                        Create a backup of all database tables
                      </div>
                    </div>
                    <Button variant="outline">
                      Create Backup
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
