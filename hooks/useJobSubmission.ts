/**
 * useJobSubmission Hook
 * 
 * React hook for submitting background jobs and tracking their status.
 * Supports both Server-Sent Events (SSE) for real-time updates and polling fallback.
 * 
 * Usage:
 * const { submitJob, jobId, status, result, error, isLoading } = useJobSubmission();
 * 
 * await submitJob('single_insight', { query: '...', category: '...' });
 */

import { useState, useCallback, useRef, useEffect } from 'react';

export interface JobSubmissionOptions {
  priority?: number;
  scheduledFor?: string;
  useSSE?: boolean; // Default: true
  pollingInterval?: number; // Default: 2000ms (only used if SSE fails)
}

export interface JobStatus {
  job_id: string;
  job_type: string;
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'retrying';
  result_data: any;
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
  duration_ms: number | null;
}

export function useJobSubmission() {
  const [jobId, setJobId] = useState<string | null>(null);
  const [status, setStatus] = useState<string>('idle');
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  
  const eventSourceRef = useRef<EventSource | null>(null);
  const pollingIntervalRef = useRef<NodeJS.Timeout | null>(null);
  
  /**
   * Cleanup function
   */
  const cleanup = useCallback(() => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    
    if (pollingIntervalRef.current) {
      clearInterval(pollingIntervalRef.current);
      pollingIntervalRef.current = null;
    }
  }, []);
  
  /**
   * Poll for job status (fallback when SSE fails)
   */
  const startPolling = useCallback((
    jobId: string, 
    interval: number = 2000
  ) => {
    console.log('[useJobSubmission] Starting polling fallback');
    
    const poll = async () => {
      try {
        const response = await fetch(`/api/jobs/status/${jobId}`);
        const data: JobStatus = await response.json();
        
        setStatus(data.status);
        
        if (data.status === 'completed') {
          setResult(data.result_data);
          setIsLoading(false);
          cleanup();
        } else if (data.status === 'failed') {
          setError(data.error_message || 'Job failed');
          setIsLoading(false);
          cleanup();
        }
      } catch (err: any) {
        console.error('[useJobSubmission] Polling error:', err);
        setError(err.message);
        setIsLoading(false);
        cleanup();
      }
    };
    
    // Poll immediately, then at intervals
    poll();
    pollingIntervalRef.current = setInterval(poll, interval);
  }, [cleanup]);
  
  /**
   * Start SSE stream for real-time updates
   */
  const startSSE = useCallback((
    jobId: string, 
    pollingInterval: number
  ) => {
    console.log('[useJobSubmission] Starting SSE stream');
    
    try {
      const eventSource = new EventSource(
        `/api/jobs/status/${jobId}?stream=true`,
        { withCredentials: true }
      );
      
      eventSourceRef.current = eventSource;
      
      eventSource.onmessage = (event) => {
        try {
          const data: JobStatus = JSON.parse(event.data);
          
          setStatus(data.status);
          
          if (data.status === 'completed') {
            setResult(data.result_data);
            setIsLoading(false);
            cleanup();
          } else if (data.status === 'failed') {
            setError(data.error_message || 'Job failed');
            setIsLoading(false);
            cleanup();
          }
        } catch (err: any) {
          console.error('[useJobSubmission] SSE parse error:', err);
        }
      };
      
      eventSource.onerror = (err) => {
        console.warn('[useJobSubmission] SSE error, falling back to polling:', err);
        cleanup();
        startPolling(jobId, pollingInterval);
      };
      
    } catch (err: any) {
      console.warn('[useJobSubmission] SSE failed to start, using polling:', err);
      startPolling(jobId, pollingInterval);
    }
  }, [cleanup, startPolling]);
  
  /**
   * Submit a new job
   */
  const submitJob = useCallback(async (
    jobType: string,
    payload: any,
    options: JobSubmissionOptions = {}
  ) => {
    const {
      priority = 0,
      scheduledFor,
      useSSE = true,
      pollingInterval = 2000
    } = options;
    
    setIsLoading(true);
    setError(null);
    setResult(null);
    setStatus('submitting');
    
    try {
      const response = await fetch('/api/jobs/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobType,
          payload,
          priority,
          scheduledFor
        })
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Job submission failed');
      }
      
      const data = await response.json();
      setJobId(data.jobId);
      setStatus('pending');
      
      console.log('[useJobSubmission] Job submitted:', data.jobId);
      
      // Start tracking job status
      if (useSSE && typeof EventSource !== 'undefined') {
        startSSE(data.jobId, pollingInterval);
      } else {
        startPolling(data.jobId, pollingInterval);
      }
      
      return data.jobId;
      
    } catch (err: any) {
      console.error('[useJobSubmission] Submission error:', err);
      setError(err.message);
      setIsLoading(false);
      throw err;
    }
  }, [startSSE, startPolling]);
  
  /**
   * Reset state
   */
  const reset = useCallback(() => {
    cleanup();
    setJobId(null);
    setStatus('idle');
    setResult(null);
    setError(null);
    setIsLoading(false);
  }, [cleanup]);
  
  /**
   * Cleanup on unmount
   */
  useEffect(() => {
    return () => {
      cleanup();
    };
  }, [cleanup]);
  
  return {
    submitJob,
    reset,
    jobId,
    status,
    result,
    error,
    isLoading,
    isComplete: status === 'completed',
    isFailed: status === 'failed'
  };
}
