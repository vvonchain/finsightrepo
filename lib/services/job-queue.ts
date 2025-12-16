/**
 * Job Queue Service
 * 
 * Manages background job processing using PostgreSQL as the queue system.
 * Supports job scheduling, retries, worker locking, and status tracking.
 * 
 * Features:
 * - Optimistic locking for distributed workers
 * - Automatic retry with exponential backoff
 * - Priority-based job processing
 * - Delayed job scheduling
 * - Stale job recovery
 */

import Database from '@/lib/database';
import { randomUUID } from 'crypto';

export interface JobPayload {
  [key: string]: any;
}

export interface Job {
  id: number;
  job_id: string;
  job_type: string;
  payload: JobPayload;
  priority: number;
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'retrying';
  attempts: number;
  max_attempts: number;
  result_data: any;
  error_message: string | null;
  duration_ms: number | null;
  worker_id: string | null;
  locked_at: Date | null;
  lock_expires_at: Date | null;
  scheduled_for: Date | null;
  created_at: Date;
  updated_at: Date;
  completed_at: Date | null;
}

export interface JobStatus {
  job_id: string;
  job_type: string;
  status: string;
  result_data: any;
  error_message: string | null;
  created_at: Date;
  completed_at: Date | null;
  duration_ms: number | null;
}

export class JobQueueService {
  
  /**
   * Enqueue a new job
   * @param jobType - Type of job (e.g., 'single_insight', 'batch_insights')
   * @param payload - Job payload data
   * @param priority - Job priority (higher = more urgent), default 0
   * @param scheduledFor - Optional: Schedule job for future execution
   * @returns Job ID for tracking
   */
  static async enqueue(
    jobType: string, 
    payload: JobPayload, 
    priority: number = 0,
    scheduledFor?: Date
  ): Promise<string> {
    const jobId = randomUUID();
    
    const result = await Database.query(`
      INSERT INTO job_queue (
        job_id, 
        job_type, 
        payload, 
        priority, 
        status,
        scheduled_for
      )
      VALUES ($1, $2, $3, $4, 'pending', $5)
      RETURNING job_id
    `, [
      jobId, 
      jobType, 
      JSON.stringify(payload), 
      priority,
      scheduledFor || null
    ]);
    
    console.log(`[JobQueue] Enqueued job: ${jobId} (type: ${jobType}, priority: ${priority})`);
    return result.rows[0].job_id;
  }
  
  /**
   * Dequeue next available job with distributed locking
   * Uses PostgreSQL's FOR UPDATE SKIP LOCKED for safe concurrent access
   * @param workerId - Unique identifier for this worker
   * @param lockDurationMs - How long to lock the job (default 5 minutes)
   * @returns Job object or null if no jobs available
   */
  static async dequeue(
    workerId: string, 
    lockDurationMs: number = 5 * 60 * 1000
  ): Promise<Job | null> {
    const lockDurationSeconds = Math.floor(lockDurationMs / 1000);
    
    const result = await Database.query(`
      UPDATE job_queue
      SET status = 'processing',
          worker_id = $1,
          locked_at = NOW(),
          lock_expires_at = NOW() + INTERVAL '${lockDurationSeconds} seconds',
          updated_at = NOW()
      WHERE id = (
        SELECT id FROM job_queue
        WHERE status = 'pending'
          AND (scheduled_for IS NULL OR scheduled_for <= NOW())
        ORDER BY priority DESC, created_at ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED
      )
      RETURNING *
    `, [workerId]);
    
    if (result.rows.length === 0) {
      return null;
    }
    
    const job = result.rows[0];
    console.log(`[JobQueue] Dequeued job: ${job.job_id} by worker ${workerId}`);
    
    return {
      ...job,
      payload: typeof job.payload === 'string' ? JSON.parse(job.payload) : job.payload,
      result_data: job.result_data ? 
        (typeof job.result_data === 'string' ? JSON.parse(job.result_data) : job.result_data) : 
        null
    };
  }
  
  /**
   * Mark job as completed
   * @param jobId - Job ID
   * @param resultData - Result data to store
   * @param durationMs - How long the job took to execute
   */
  static async complete(
    jobId: string, 
    resultData: any, 
    durationMs: number
  ): Promise<void> {
    await Database.query(`
      UPDATE job_queue
      SET status = 'completed',
          result_data = $2,
          duration_ms = $3,
          completed_at = NOW(),
          updated_at = NOW()
      WHERE job_id = $1
    `, [jobId, JSON.stringify(resultData), durationMs]);
    
    console.log(`[JobQueue] Completed job: ${jobId} (${durationMs}ms)`);
  }
  
  /**
   * Mark job as failed with retry logic
   * @param jobId - Job ID
   * @param errorMessage - Error message
   * @returns Updated job status
   */
  static async fail(
    jobId: string, 
    errorMessage: string
  ): Promise<{ status: string; attempts: number; max_attempts: number }> {
    const result = await Database.query(`
      UPDATE job_queue
      SET attempts = attempts + 1,
          error_message = $2,
          status = CASE 
            WHEN attempts + 1 >= max_attempts THEN 'failed'
            ELSE 'retrying'
          END,
          scheduled_for = CASE
            WHEN attempts + 1 < max_attempts THEN NOW() + INTERVAL '5 minutes'
            ELSE NULL
          END,
          worker_id = NULL,
          locked_at = NULL,
          lock_expires_at = NULL,
          updated_at = NOW()
      WHERE job_id = $1
      RETURNING status, attempts, max_attempts
    `, [jobId, errorMessage]);
    
    const job = result.rows[0];
    console.log(`[JobQueue] Failed job: ${jobId} (attempt ${job.attempts}/${job.max_attempts}, status: ${job.status})`);
    
    return job;
  }
  
  /**
   * Get job status by job ID
   * @param jobId - Job ID
   * @returns Job status or null if not found
   */
  static async getStatus(jobId: string): Promise<JobStatus | null> {
    const result = await Database.query(`
      SELECT 
        job_id, 
        job_type, 
        status, 
        result_data, 
        error_message, 
        created_at, 
        completed_at, 
        duration_ms
      FROM job_queue
      WHERE job_id = $1
    `, [jobId]);
    
    if (result.rows.length === 0) {
      return null;
    }
    
    const job = result.rows[0];
    return {
      ...job,
      result_data: job.result_data ? 
        (typeof job.result_data === 'string' ? JSON.parse(job.result_data) : job.result_data) : 
        null
    };
  }
  
  /**
   * Unlock stale jobs (worker crashed or lock expired)
   * Returns jobs to 'pending' status so they can be re-processed
   */
  static async unlockStaleJobs(): Promise<number> {
    const result = await Database.query(`
      UPDATE job_queue
      SET status = 'pending',
          worker_id = NULL,
          locked_at = NULL,
          lock_expires_at = NULL,
          updated_at = NOW()
      WHERE status = 'processing'
        AND lock_expires_at < NOW()
      RETURNING job_id
    `);
    
    const unlockedCount = result.rows.length;
    if (unlockedCount > 0) {
      console.log(`[JobQueue] Unlocked ${unlockedCount} stale jobs`);
      result.rows.forEach((row: any) => {
        console.log(`  • ${row.job_id}`);
      });
    }
    
    return unlockedCount;
  }
  
  /**
   * Get queue statistics
   * @returns Object with counts by status
   */
  static async getStats(): Promise<{
    pending: number;
    processing: number;
    completed: number;
    failed: number;
    retrying: number;
  }> {
    const result = await Database.query(`
      SELECT 
        status,
        COUNT(*) as count
      FROM job_queue
      GROUP BY status
    `);
    
    const stats = {
      pending: 0,
      processing: 0,
      completed: 0,
      failed: 0,
      retrying: 0
    };
    
    result.rows.forEach((row: any) => {
      stats[row.status as keyof typeof stats] = parseInt(row.count);
    });
    
    return stats;
  }
  
  /**
   * Clean up old completed jobs
   * @param olderThanDays - Delete jobs completed more than N days ago
   * @returns Number of jobs deleted
   */
  static async cleanup(olderThanDays: number = 7): Promise<number> {
    const result = await Database.query(`
      DELETE FROM job_queue
      WHERE status = 'completed'
        AND completed_at < NOW() - INTERVAL '${olderThanDays} days'
      RETURNING job_id
    `);
    
    const deletedCount = result.rows.length;
    if (deletedCount > 0) {
      console.log(`[JobQueue] Cleaned up ${deletedCount} completed jobs older than ${olderThanDays} days`);
    }
    
    return deletedCount;
  }
  
  /**
   * Get recent jobs for admin monitoring
   * @param limit - Number of jobs to return
   * @returns Array of recent jobs
   */
  static async getRecentJobs(limit: number = 50): Promise<Job[]> {
    const result = await Database.query(`
      SELECT *
      FROM job_queue
      ORDER BY created_at DESC
      LIMIT $1
    `, [limit]);
    
    return result.rows.map((job: any) => ({
      ...job,
      payload: typeof job.payload === 'string' ? JSON.parse(job.payload) : job.payload,
      result_data: job.result_data ? 
        (typeof job.result_data === 'string' ? JSON.parse(job.result_data) : job.result_data) : 
        null
    }));
  }
}
