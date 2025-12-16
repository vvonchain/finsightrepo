'use client'

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/react-query-client'

// Message-related API hooks
export function useMessageEvidence(messageId: string) {
  return useQuery({
    queryKey: queryKeys.message.evidence(messageId),
    queryFn: async () => {
      const response = await fetch(`/api/message/${messageId}/evidence`)
      if (!response.ok) throw new Error('Failed to fetch evidence')
      return response.json()
    },
    enabled: !!messageId,
    staleTime: 15 * 60 * 1000, // Evidence data changes less frequently
  })
}

export function useMessageChart(messageId: string) {
  return useQuery({
    queryKey: queryKeys.message.chart(messageId),
    queryFn: async () => {
      const response = await fetch(`/api/message/${messageId}/chart`)
      if (!response.ok) throw new Error('Failed to fetch chart')
      return response.json()
    },
    enabled: !!messageId,
    staleTime: 15 * 60 * 1000, // Chart data changes less frequently
  })
}

export function useMessageSql(messageId: string) {
  return useQuery({
    queryKey: queryKeys.message.sql(messageId),
    queryFn: async () => {
      const response = await fetch(`/api/message/${messageId}/sql`)
      if (!response.ok) throw new Error('Failed to fetch SQL')
      return response.json()
    },
    enabled: !!messageId,
    staleTime: 30 * 60 * 1000, // SQL rarely changes
  })
}

// Insights-related API hooks
export function useInsights(filters?: any) {
  return useQuery({
    queryKey: queryKeys.insights.list(filters),
    queryFn: async () => {
      const response = await fetch('/api/insights')
      if (!response.ok) throw new Error('Failed to fetch insights')
      return response.json()
    },
    staleTime: 10 * 60 * 1000, // 10 minutes
  })
}

export function useInsightTemplates() {
  return useQuery({
    queryKey: queryKeys.insights.templates(),
    queryFn: async () => {
      const response = await fetch('/api/bulk-insights/templates')
      if (!response.ok) throw new Error('Failed to fetch templates')
      return response.json()
    },
    staleTime: 30 * 60 * 1000, // Templates change rarely
  })
}

export function useBulkInsightStatus(jobId: string) {
  return useQuery({
    queryKey: queryKeys.insights.bulkStatus(jobId),
    queryFn: async () => {
      const response = await fetch(`/api/bulk-insights/status?jobId=${jobId}`)
      if (!response.ok) throw new Error('Failed to fetch bulk status')
      return response.json()
    },
    enabled: !!jobId,
    refetchInterval: 2000, // Poll every 2 seconds for job status
    staleTime: 0, // Always fetch fresh data for job status
  })
}

// Data catalog API hooks
export function useDataCatalog() {
  return useQuery({
    queryKey: queryKeys.dataCatalog.list(),
    queryFn: async () => {
      const response = await fetch('/api/data-catalog')
      if (!response.ok) throw new Error('Failed to fetch data catalog')
      return response.json()
    },
    staleTime: 15 * 60 * 1000, // 15 minutes
  })
}

export function useSemanticCatalog() {
  return useQuery({
    queryKey: queryKeys.dataCatalog.semantic(),
    queryFn: async () => {
      const response = await fetch('/api/semantic-catalog')
      if (!response.ok) throw new Error('Failed to fetch semantic catalog')
      return response.json()
    },
    staleTime: 20 * 60 * 1000, // 20 minutes - semantic data changes infrequently
  })
}

// Settings API hooks
export function useSettings() {
  return useQuery({
    queryKey: queryKeys.settings.get(),
    queryFn: async () => {
      const response = await fetch('/api/settings')
      if (!response.ok) throw new Error('Failed to fetch settings')
      return response.json()
    },
    staleTime: 30 * 60 * 1000, // 30 minutes
  })
}

// Mutation hooks with optimistic updates
export function useStoreMessage() {
  const queryClient = useQueryClient()
  
  return useMutation({
    mutationFn: async (messageData: any) => {
      const response = await fetch('/api/message/store', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(messageData),
      })
      if (!response.ok) throw new Error('Failed to store message')
      return response.json()
    },
    onSuccess: (data, variables) => {
      // Invalidate related chat messages
      if (variables.chatId) {
        queryClient.invalidateQueries({ 
          queryKey: queryKeys.chat.messages(variables.chatId) 
        })
      }
    },
  })
}

// Chat sessions and folders API hooks (non-streaming, safe for TanStack Query)
export function useChatSessions() {
  return useQuery({
    queryKey: queryKeys.chat.sessions.all(),
    queryFn: async () => {
      const response = await fetch('/api/chat/sessions')
      if (!response.ok) throw new Error('Failed to fetch chat sessions')
      return response.json()
    },
    staleTime: 5 * 60 * 1000, // 5 minutes - sessions change frequently
  })
}

export function useChatSession(sessionId: string) {
  return useQuery({
    queryKey: queryKeys.chat.sessions.detail(sessionId),
    queryFn: async () => {
      const response = await fetch(`/api/chat/sessions/${sessionId}`)
      if (!response.ok) throw new Error('Failed to fetch chat session')
      return response.json()
    },
    enabled: !!sessionId,
    staleTime: 5 * 60 * 1000,
  })
}

export function useChatFolders() {
  return useQuery({
    queryKey: queryKeys.chat.folders.all(),
    queryFn: async () => {
      const response = await fetch('/api/chat/folders')
      if (!response.ok) throw new Error('Failed to fetch chat folders')
      return response.json()
    },
    staleTime: 10 * 60 * 1000, // 10 minutes - folders change less frequently
  })
}

export function useChatFolder(folderId: string) {
  return useQuery({
    queryKey: queryKeys.chat.folders.detail(folderId),
    queryFn: async () => {
      const response = await fetch(`/api/chat/folders/${folderId}`)
      if (!response.ok) throw new Error('Failed to fetch chat folder')
      return response.json()
    },
    enabled: !!folderId,
    staleTime: 10 * 60 * 1000,
  })
}

// Mutation hooks for chat sessions and folders
export function useCreateChatSession() {
  const queryClient = useQueryClient()
  
  return useMutation({
    mutationFn: async (sessionData: any) => {
      const response = await fetch('/api/chat/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sessionData),
      })
      if (!response.ok) throw new Error('Failed to create chat session')
      return response.json()
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.chat.sessions.all() })
    },
  })
}

export function useUpdateChatSession(sessionId: string) {
  const queryClient = useQueryClient()
  
  return useMutation({
    mutationFn: async (updates: any) => {
      const response = await fetch(`/api/chat/sessions/${sessionId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      })
      if (!response.ok) throw new Error('Failed to update chat session')
      return response.json()
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.chat.sessions.all() })
      queryClient.invalidateQueries({ queryKey: queryKeys.chat.sessions.detail(sessionId) })
    },
  })
}

export function useDeleteChatSession(sessionId: string) {
  const queryClient = useQueryClient()
  
  return useMutation({
    mutationFn: async () => {
      const response = await fetch(`/api/chat/sessions/${sessionId}`, {
        method: 'DELETE',
      })
      if (!response.ok) throw new Error('Failed to delete chat session')
      return response.json()
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.chat.sessions.all() })
    },
  })
}

// Prefetch utilities for performance
export function usePrefetchInsights() {
  const queryClient = useQueryClient()
  
  return () => {
    queryClient.prefetchQuery({
      queryKey: queryKeys.insights.list(),
      queryFn: async () => {
        const response = await fetch('/api/insights')
        if (!response.ok) throw new Error('Failed to fetch insights')
        return response.json()
      },
      staleTime: 10 * 60 * 1000,
    })
  }
}

export function usePrefetchDataCatalog() {
  const queryClient = useQueryClient()
  
  return () => {
    queryClient.prefetchQuery({
      queryKey: queryKeys.dataCatalog.list(),
      queryFn: async () => {
        const response = await fetch('/api/data-catalog')
        if (!response.ok) throw new Error('Failed to fetch data catalog')
        return response.json()
      },
      staleTime: 15 * 60 * 1000,
    })
  }
}