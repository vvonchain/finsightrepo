export class RetryService {
  private maxRetries = 3
  private baseDelay = 1000

  async retryWithBackoff<T>(
    fn: () => Promise<T>,
    attempt: number = 0
  ): Promise<T> {
    try {
      return await fn()
    } catch (error) {
      if (attempt >= this.maxRetries) {
        throw error
      }
      
      const delay = this.baseDelay * Math.pow(2, attempt)
      console.log(`[RetryService] Retry attempt ${attempt + 1}/${this.maxRetries} after ${delay}ms delay`)
      
      await this.sleep(delay)
      return this.retryWithBackoff(fn, attempt + 1)
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms))
  }

  getRetryDelay(attempt: number): number {
    return this.baseDelay * Math.pow(2, attempt)
  }

  get maxAttempts(): number {
    return this.maxRetries
  }
}

export const retryService = new RetryService()
