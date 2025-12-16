'use client';

export const dynamic = 'force-dynamic';

import { useState, useEffect } from 'react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { RefreshCw, Clock, CheckCircle, XCircle, Loader2, AlertTriangle } from 'lucide-react';

interface JobStats {
  pending: number;
  processing: number;
  completed: number;
  failed: number;
  retrying: number;
}

interface Job {
  id: number;
  job_id: string;
  job_type: string;
  status: string;
  payload: any;
  result_data: any;
  error_message: string | null;
  duration_ms: number | null;
  attempts: number;
  max_attempts: number;
  worker_id: string | null;
  created_at: string;
  completed_at: string | null;
}

interface AdminData {
  stats: JobStats;
  jobs: Job[];
  timestamp: string;
}

export default function JobQueueAdmin() {
  const [data, setData] = useState<AdminData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [filter, setFilter] = useState<string>('all');
  const [autoRefresh, setAutoRefresh] = useState(true);

  const fetchData = async () => {
    try {
      const res = await fetch(`/api/admin/jobs?status=${filter}&limit=100`);
      
      if (!res.ok) {
        console.error('Failed to fetch job data:', res.status, res.statusText);
        setIsLoading(false);
        return;
      }
      
      const contentType = res.headers.get('content-type');
      if (!contentType || !contentType.includes('application/json')) {
        console.error('Non-JSON response received');
        setIsLoading(false);
        return;
      }
      
      const jsonData = await res.json();
      setData(jsonData);
    } catch (error) {
      console.error('Failed to fetch job data:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [filter]);

  useEffect(() => {
    if (!autoRefresh) return;
    
    const interval = setInterval(() => {
      fetchData();
    }, 3000); // Refresh every 3 seconds
    
    return () => clearInterval(interval);
  }, [autoRefresh, filter]);

  const getStatusBadge = (status: string) => {
    const variants: Record<string, { variant: any; icon: any }> = {
      pending: { variant: 'secondary', icon: Clock },
      processing: { variant: 'default', icon: Loader2 },
      completed: { variant: 'outline', icon: CheckCircle },
      failed: { variant: 'destructive', icon: XCircle },
      retrying: { variant: 'outline', icon: AlertTriangle }
    };
    
    const config = variants[status] || variants.pending;
    const Icon = config.icon;
    
    return (
      <Badge variant={config.variant} className="flex items-center gap-1">
        <Icon className={`w-3 h-3 ${status === 'processing' ? 'animate-spin' : ''}`} />
        {status}
      </Badge>
    );
  };

  const formatDuration = (ms: number | null) => {
    if (!ms) return '-';
    if (ms < 1000) return `${ms}ms`;
    return `${(ms / 1000).toFixed(1)}s`;
  };

  const formatTimestamp = (timestamp: string) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    
    if (diffMins < 1) return 'just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffMins < 1440) return `${Math.floor(diffMins / 60)}h ago`;
    return date.toLocaleDateString();
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }
  
  if (!data) {
    return (
      <div className="flex flex-col items-center justify-center h-screen gap-4">
        <XCircle className="w-12 h-12 text-muted-foreground" />
        <div className="text-center">
          <h2 className="text-xl font-semibold">Failed to load job queue data</h2>
          <p className="text-muted-foreground mt-2">Please check your connection and try again</p>
        </div>
        <Button onClick={fetchData}>
          <RefreshCw className="w-4 h-4 mr-2" />
          Retry
        </Button>
      </div>
    );
  }

  const { stats, jobs } = data;

  return (
    <div className="container mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Job Queue Admin</h1>
          <p className="text-muted-foreground">Monitor background job processing</p>
        </div>
        
        <div className="flex items-center gap-2">
          <Button
            variant={autoRefresh ? 'default' : 'outline'}
            size="sm"
            onClick={() => setAutoRefresh(!autoRefresh)}
          >
            <RefreshCw className={`w-4 h-4 mr-2 ${autoRefresh ? 'animate-spin' : ''}`} />
            Auto-refresh {autoRefresh ? 'ON' : 'OFF'}
          </Button>
          
          <Button
            variant="outline"
            size="sm"
            onClick={fetchData}
          >
            <RefreshCw className="w-4 h-4 mr-2" />
            Refresh Now
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Pending</p>
              <p className="text-2xl font-bold">{stats.pending}</p>
            </div>
            <Clock className="w-8 h-8 text-muted-foreground" />
          </div>
        </Card>

        <Card className="p-4 bg-blue-50 dark:bg-blue-950">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Processing</p>
              <p className="text-2xl font-bold">{stats.processing}</p>
            </div>
            <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
          </div>
        </Card>

        <Card className="p-4 bg-green-50 dark:bg-green-950">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Completed</p>
              <p className="text-2xl font-bold">{stats.completed}</p>
            </div>
            <CheckCircle className="w-8 h-8 text-green-500" />
          </div>
        </Card>

        <Card className="p-4 bg-red-50 dark:bg-red-950">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Failed</p>
              <p className="text-2xl font-bold">{stats.failed}</p>
            </div>
            <XCircle className="w-8 h-8 text-red-500" />
          </div>
        </Card>

        <Card className="p-4 bg-yellow-50 dark:bg-yellow-950">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Retrying</p>
              <p className="text-2xl font-bold">{stats.retrying}</p>
            </div>
            <AlertTriangle className="w-8 h-8 text-yellow-500" />
          </div>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex gap-2">
        {['all', 'pending', 'processing', 'completed', 'failed', 'retrying'].map((status) => (
          <Button
            key={status}
            variant={filter === status ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilter(status)}
          >
            {status.charAt(0).toUpperCase() + status.slice(1)}
            {status !== 'all' && ` (${stats[status as keyof JobStats] || 0})`}
          </Button>
        ))}
      </div>

      {/* Jobs Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-muted/50 border-b">
              <tr>
                <th className="text-left p-3 text-sm font-medium">Status</th>
                <th className="text-left p-3 text-sm font-medium">Type</th>
                <th className="text-left p-3 text-sm font-medium">Job ID</th>
                <th className="text-left p-3 text-sm font-medium">Query/Payload</th>
                <th className="text-left p-3 text-sm font-medium">Worker</th>
                <th className="text-left p-3 text-sm font-medium">Duration</th>
                <th className="text-left p-3 text-sm font-medium">Attempts</th>
                <th className="text-left p-3 text-sm font-medium">Created</th>
              </tr>
            </thead>
            <tbody>
              {jobs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center p-8 text-muted-foreground">
                    No jobs found
                  </td>
                </tr>
              ) : (
                jobs.map((job) => (
                  <tr key={job.job_id} className="border-b hover:bg-muted/30">
                    <td className="p-3">{getStatusBadge(job.status)}</td>
                    <td className="p-3">
                      <Badge variant="outline" className="font-mono text-xs">
                        {job.job_type}
                      </Badge>
                    </td>
                    <td className="p-3">
                      <code className="text-xs bg-muted px-1 py-0.5 rounded">
                        {job.job_id.substring(0, 8)}...
                      </code>
                    </td>
                    <td className="p-3 max-w-xs">
                      <div className="truncate text-sm">
                        {job.payload?.query || job.payload?.category || JSON.stringify(job.payload).substring(0, 50)}
                      </div>
                    </td>
                    <td className="p-3">
                      {job.worker_id ? (
                        <code className="text-xs bg-muted px-1 py-0.5 rounded">
                          {job.worker_id.substring(0, 12)}...
                        </code>
                      ) : (
                        <span className="text-muted-foreground text-sm">-</span>
                      )}
                    </td>
                    <td className="p-3 text-sm">{formatDuration(job.duration_ms)}</td>
                    <td className="p-3 text-sm">
                      <span className={job.attempts > 1 ? 'text-yellow-600 font-medium' : ''}>
                        {job.attempts}/{job.max_attempts}
                      </span>
                    </td>
                    <td className="p-3 text-sm text-muted-foreground">
                      {formatTimestamp(job.created_at)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Footer */}
      <div className="text-center text-sm text-muted-foreground">
        Last updated: {new Date(data.timestamp).toLocaleTimeString()}
      </div>
    </div>
  );
}
