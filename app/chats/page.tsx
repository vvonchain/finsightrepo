'use client'

import React, { useState, useEffect, useMemo, useCallback } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Sidebar } from '@/components/ui/sidebar'
import { 
  ArrowLeft,
  Folder,
  Clock,
  Trash2,
  Search,
  Zap,
  Brain,
  Sparkles,
  Filter,
  X,
  Pencil,
  MoreVertical,
  MessageSquare
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatDistanceToNow } from 'date-fns'
import { useToast } from '@/hooks/use-toast'
import { FolderDialog } from '@/components/chat/FolderDialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

const safeFormatDistance = (dateString: string): string => {
  try {
    const date = new Date(dateString)
    if (isNaN(date.getTime())) {
      return 'recently'
    }
    return formatDistanceToNow(date, { addSuffix: true })
  } catch {
    return 'recently'
  }
}

interface SavedChat {
  id: number
  title: string
  mode: 'quick' | 'pro'
  folder: string
  created_at: string
  updated_at: string
  messages?: any[]
}

interface ChatFolder {
  id: number
  name: string
  icon?: string
  color?: string
  position: number
  chatCount?: number
}

export default function ChatsPage() {
  const router = useRouter()
  const [chats, setChats] = useState<SavedChat[]>([])
  const [folders, setFolders] = useState<ChatFolder[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null)
  const [dateFilter, setDateFilter] = useState<string>('all')
  const [modeFilter, setModeFilter] = useState<string>('all')
  const [sortBy, setSortBy] = useState<'recent' | 'oldest' | 'alphabetical' | 'messages' | 'relevant'>('recent')
  const [showFilters, setShowFilters] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [showFolderDialog, setShowFolderDialog] = useState(false)
  const [editingFolder, setEditingFolder] = useState<ChatFolder | null>(null)
  const [draggedChatId, setDraggedChatId] = useState<number | null>(null)
  const [dragOverFolder, setDragOverFolder] = useState<string | null>(null)
  const { toast } = useToast()

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery)
    }, 300)
    return () => clearTimeout(timer)
  }, [searchQuery])

  useEffect(() => {
    loadChats()
  }, [debouncedSearch, selectedFolder, dateFilter, modeFilter, sortBy])

  useEffect(() => {
    loadFolders()
  }, [])

  const getDateRange = useCallback((): { dateFrom?: Date; dateTo?: Date } => {
    const now = new Date()
    switch (dateFilter) {
      case 'today':
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
        return { dateFrom: startOfToday }
      case 'week':
        const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
        return { dateFrom: weekAgo }
      case 'month':
        const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
        return { dateFrom: monthAgo }
      case 'all':
      default:
        return {}
    }
  }, [dateFilter])

  const loadFolders = async () => {
    try {
      const response = await fetch('/api/chat/folders')
      const data = await response.json()
      
      if (data.success && data.folders) {
        setFolders(data.folders)
      }
    } catch (error) {
      console.error('Error loading folders:', error)
    }
  }

  const loadChats = async () => {
    try {
      setIsLoading(true)
      
      const { dateFrom, dateTo } = getDateRange()
      const params = new URLSearchParams()
      
      if (debouncedSearch) params.append('search', debouncedSearch)
      if (selectedFolder !== null && selectedFolder !== 'all') params.append('folder', selectedFolder)
      if (modeFilter !== 'all') params.append('mode', modeFilter)
      if (dateFrom) params.append('dateFrom', dateFrom.toISOString())
      if (dateTo) params.append('dateTo', dateTo.toISOString())
      params.append('sortBy', sortBy)

      const response = await fetch(`/api/chat/sessions?${params.toString()}`)
      
      if (!response.ok) {
        throw new Error('Failed to load chats')
      }

      const data = await response.json()
      
      if (data.success && data.chats) {
        setChats(data.chats)
      }
    } catch (error) {
      console.error('Error loading chats:', error)
      toast({
        title: 'Error',
        description: 'Failed to load saved chats',
        variant: 'destructive'
      })
    } finally {
      setIsLoading(false)
    }
  }

  const handleCreateFolder = async (folderData: { name: string; icon: string; color: string }) => {
    try {
      const response = await fetch('/api/chat/folders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(folderData)
      })

      const data = await response.json()

      if (data.success) {
        await loadFolders()
        toast({
          title: 'Folder created',
          description: `"${folderData.name}" has been created successfully.`
        })
      } else {
        throw new Error(data.error || 'Failed to create folder')
      }
    } catch (error) {
      console.error('Error creating folder:', error)
      toast({
        title: 'Error',
        description: 'Failed to create folder',
        variant: 'destructive'
      })
      throw error
    }
  }

  const handleUpdateFolder = async (folderData: { name: string; icon: string; color: string }) => {
    if (!editingFolder) return

    try {
      const response = await fetch(`/api/chat/folders/${editingFolder.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(folderData)
      })

      const data = await response.json()

      if (data.success) {
        await loadFolders()
        await loadChats()
        toast({
          title: 'Folder updated',
          description: `"${folderData.name}" has been updated successfully.`
        })
      } else {
        throw new Error(data.error || 'Failed to update folder')
      }
    } catch (error) {
      console.error('Error updating folder:', error)
      toast({
        title: 'Error',
        description: 'Failed to update folder',
        variant: 'destructive'
      })
      throw error
    }
  }

  const handleDeleteFolder = async (folderId: number, folderName: string) => {
    if (!confirm(`Are you sure you want to delete "${folderName}"? All chats will be moved to "Uncategorized".`)) {
      return
    }

    try {
      const response = await fetch(`/api/chat/folders/${folderId}`, {
        method: 'DELETE'
      })

      const data = await response.json()

      if (data.success) {
        if (selectedFolder === folderName) {
          setSelectedFolder(null)
        }
        await loadFolders()
        await loadChats()
        toast({
          title: 'Folder deleted',
          description: `"${folderName}" has been deleted.`
        })
      } else {
        throw new Error(data.error || 'Failed to delete folder')
      }
    } catch (error) {
      console.error('Error deleting folder:', error)
      toast({
        title: 'Error',
        description: 'Failed to delete folder',
        variant: 'destructive'
      })
    }
  }

  const handleDeleteChat = async (chatId: number, e: React.MouseEvent) => {
    e.stopPropagation()
    
    if (!confirm('Are you sure you want to delete this chat?')) {
      return
    }

    try {
      const response = await fetch(`/api/chat/sessions/${chatId}`, {
        method: 'DELETE'
      })

      const data = await response.json()

      if (data.success) {
        setChats(prev => prev.filter(chat => chat.id !== chatId))
        await loadFolders()
        toast({
          title: 'Chat deleted',
          description: 'The chat has been removed successfully.'
        })
      } else {
        throw new Error(data.error || 'Failed to delete chat')
      }
    } catch (error) {
      console.error('Error deleting chat:', error)
      toast({
        title: 'Error',
        description: 'Failed to delete chat',
        variant: 'destructive'
      })
    }
  }

  const handleDragStart = (e: React.DragEvent, chatId: number) => {
    setDraggedChatId(chatId)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('chatId', chatId.toString())
  }

  const handleDragEnd = () => {
    setDraggedChatId(null)
    setDragOverFolder(null)
  }

  const handleDragOver = (e: React.DragEvent, folderName: string | null) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    setDragOverFolder(folderName)
  }

  const handleDragLeave = () => {
    setDragOverFolder(null)
  }

  const handleDrop = async (e: React.DragEvent, folderName: string | null) => {
    e.preventDefault()
    setDragOverFolder(null)

    const chatId = parseInt(e.dataTransfer.getData('chatId'))
    if (!chatId) return

    try {
      const response = await fetch('/api/chat/move', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chatId, folderName })
      })

      const data = await response.json()

      if (data.success) {
        await loadChats()
        await loadFolders()
        toast({
          title: 'Chat moved',
          description: `Chat moved to ${folderName || 'Uncategorized'}`
        })
      } else {
        throw new Error(data.error || 'Failed to move chat')
      }
    } catch (error) {
      console.error('Error moving chat:', error)
      toast({
        title: 'Error',
        description: 'Failed to move chat',
        variant: 'destructive'
      })
    } finally {
      setDraggedChatId(null)
    }
  }

  const handleSelectChat = (chatId: number) => {
    router.push(`/chat?session=${chatId}`)
  }

  const clearAllFilters = () => {
    setSearchQuery('')
    setSelectedFolder(null)
    setDateFilter('all')
    setModeFilter('all')
    setSortBy('recent')
  }

  const activeFiltersCount = useMemo(() => {
    let count = 0
    if (selectedFolder !== null && selectedFolder !== 'all') count++
    if (dateFilter !== 'all') count++
    if (modeFilter !== 'all') count++
    return count
  }, [selectedFolder, dateFilter, modeFilter])

  const getModeIcon = (mode: string) => {
    switch (mode) {
      case 'quick':
        return <Zap className="h-3 w-3" />
      case 'analyst':
        return <Brain className="h-3 w-3" />
      case 'pro':
        return <Brain className="h-3 w-3" />
      case 'executive':
        return <Sparkles className="h-3 w-3" />
      default:
        return <Brain className="h-3 w-3" />
    }
  }

  const getModeColor = (mode: string) => {
    switch (mode) {
      case 'quick':
        return 'bg-emerald-100 text-emerald-700'
      case 'analyst':
        return 'bg-blue-100 text-blue-700'
      case 'pro':
        return 'bg-blue-100 text-blue-700'
      case 'executive':
        return 'bg-purple-100 text-purple-700'
      default:
        return 'bg-gray-100 text-gray-700'
    }
  }

  const allChatsCount = useMemo(() => {
    return folders.reduce((sum, folder) => sum + (folder.chatCount || 0), 0)
  }, [folders])

  return (
    <Sidebar>
      <div className="min-h-screen bg-gray-50">
        <div className="max-w-7xl mx-auto px-6 py-6">
          {/* Header */}
          <div className="mb-6 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Link href="/chat">
                <Button variant="outline" size="sm" className="gap-2">
                  <ArrowLeft className="h-4 w-4" />
                  Back to Chat
                </Button>
              </Link>
              <div>
                <h1 className="text-3xl font-bold text-gray-900">Saved Conversations</h1>
                <p className="text-sm text-gray-600 mt-1">
                  {chats.length} {chats.length === 1 ? 'conversation' : 'conversations'} saved
                </p>
              </div>
            </div>
          </div>

          {/* Filters and Search */}
          <Card className="p-4 mb-6">
            <div className="space-y-3">
              <div className="relative">
                <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
                <Input
                  placeholder="Search conversations..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10"
                />
              </div>

              <div className="flex gap-2 flex-wrap">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowFilters(!showFilters)}
                  className="gap-2"
                >
                  <Filter className="w-4 h-4" />
                  Filters {activeFiltersCount > 0 && `(${activeFiltersCount})`}
                </Button>
                
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  className="h-9 px-3 text-sm border rounded-md bg-white"
                >
                  <option value="recent">Most Recent</option>
                  <option value="oldest">Oldest First</option>
                  <option value="alphabetical">A-Z</option>
                  <option value="messages">Most Messages</option>
                  {debouncedSearch && <option value="relevant">Relevant</option>}
                </select>

                {activeFiltersCount > 0 && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={clearAllFilters}
                    className="gap-2"
                  >
                    <X className="w-4 h-4" />
                    Clear Filters
                  </Button>
                )}
              </div>

              {showFilters && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-3 border-t">
                  <div>
                    <label className="text-xs font-medium text-gray-700 block mb-1">
                      Date Range
                    </label>
                    <select
                      value={dateFilter}
                      onChange={(e) => setDateFilter(e.target.value)}
                      className="w-full h-9 px-2 text-sm border rounded-md bg-white"
                    >
                      <option value="all">All Time</option>
                      <option value="today">Today</option>
                      <option value="week">Last 7 days</option>
                      <option value="month">Last 30 days</option>
                    </select>
                  </div>
                  
                  <div>
                    <label className="text-xs font-medium text-gray-700 block mb-1">
                      Mode
                    </label>
                    <select
                      value={modeFilter}
                      onChange={(e) => setModeFilter(e.target.value)}
                      className="w-full h-9 px-2 text-sm border rounded-md bg-white"
                    >
                      <option value="all">All Modes</option>
                      <option value="quick">Quick</option>
                      <option value="pro">Pro</option>
                    </select>
                  </div>
                  
                  <div>
                    <label className="text-xs font-medium text-gray-700 block mb-1">
                      Folder
                    </label>
                    <select
                      value={selectedFolder || 'all'}
                      onChange={(e) => setSelectedFolder(e.target.value === 'all' ? null : e.target.value)}
                      className="w-full h-9 px-2 text-sm border rounded-md bg-white"
                    >
                      <option value="all">All Folders</option>
                      {folders.map((folder) => (
                        <option key={folder.id} value={folder.name}>
                          {folder.name} ({folder.chatCount || 0})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </div>
          </Card>

          {/* Chats List */}
          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <Card key={i} className="p-4">
                  <div className="animate-pulse space-y-3">
                    <div className="h-4 bg-gray-200 rounded w-3/4"></div>
                    <div className="h-3 bg-gray-200 rounded w-1/2"></div>
                    <div className="h-3 bg-gray-200 rounded w-full"></div>
                  </div>
                </Card>
              ))}
            </div>
          ) : chats.length === 0 ? (
            <Card className="p-12 text-center">
              <MessageSquare className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-gray-900 mb-2">No conversations found</h3>
              <p className="text-gray-600 mb-4">
                {activeFiltersCount > 0 || searchQuery
                  ? 'Try adjusting your filters or search query'
                  : 'Start a new conversation to see it here'}
              </p>
              <Link href="/chat">
                <Button className="gap-2">
                  <MessageSquare className="h-4 w-4" />
                  Start New Chat
                </Button>
              </Link>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {chats.map((chat) => (
                <Card
                  key={chat.id}
                  className={cn(
                    'p-4 cursor-pointer hover:shadow-md transition-all group',
                    draggedChatId === chat.id && 'opacity-50'
                  )}
                  draggable
                  onDragStart={(e) => handleDragStart(e, chat.id)}
                  onDragEnd={handleDragEnd}
                  onClick={() => handleSelectChat(chat.id)}
                >
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-gray-900 truncate mb-1">
                        {chat.title}
                      </h3>
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge className={cn('text-xs gap-1', getModeColor(chat.mode))}>
                          {getModeIcon(chat.mode)}
                          {chat.mode}
                        </Badge>
                        {chat.folder && (
                          <Badge variant="outline" className="text-xs gap-1">
                            <Folder className="h-3 w-3" />
                            {chat.folder}
                          </Badge>
                        )}
                      </div>
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                        <Button variant="ghost" size="sm" className="h-8 w-8 p-0 opacity-0 group-hover:opacity-100">
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={(e) => handleDeleteChat(chat.id, e as any)}>
                          <Trash2 className="h-4 w-4 mr-2" />
                          Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  
                  <div className="flex items-center gap-2 text-xs text-gray-500">
                    <Clock className="h-3 w-3" />
                    <span>{safeFormatDistance(chat.updated_at)}</span>
                    {chat.messages && chat.messages.length > 0 && (
                      <>
                        <span>•</span>
                        <MessageSquare className="h-3 w-3" />
                        <span>{chat.messages.length} messages</span>
                      </>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Folder Dialog */}
      <FolderDialog
        isOpen={showFolderDialog}
        onClose={() => {
          setShowFolderDialog(false)
          setEditingFolder(null)
        }}
        onSave={editingFolder ? handleUpdateFolder : handleCreateFolder}
        folder={editingFolder || undefined}
      />
    </Sidebar>
  )
}
