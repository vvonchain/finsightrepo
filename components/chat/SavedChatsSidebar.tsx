'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Input } from '@/components/ui/input'
import { 
  Plus, 
  MessageSquare,
  FolderPlus,
  Folder,
  ChevronRight,
  ChevronDown,
  Search,
  MessageCircle,
  Clock,
  Lightbulb,
  MoreHorizontal,
  MessageSquarePlus
} from 'lucide-react'
import { cn } from '@/lib/utils'

interface SavedChat {
  id: string
  title: string
  folderId?: string
  createdAt: string
  messageCount: number
  category?: string
}

interface RecentChat {
  id: number
  title: string
  lastMessageAt: string
  messageCount: number
}

interface ChatFolder {
  id: string
  name: string
  isExpanded: boolean
  icon?: 'lightbulb' | 'folder'
}

interface SavedChatsSidebarProps {
  isCollapsed: boolean
  onToggle: () => void
  onNewChat: () => void
  onInsightSelected?: (contextPrompt: string, insightData: any) => void
  onQuerySelected?: (query: string) => void
}

export function SavedChatsSidebar({
  isCollapsed,
  onToggle,
  onNewChat,
  onInsightSelected,
  onQuerySelected
}: SavedChatsSidebarProps) {
  const router = useRouter()
  const [folders, setFolders] = useState<ChatFolder[]>([
    { id: 'insights', name: 'Insights', isExpanded: true, icon: 'lightbulb' },
    { id: 'others', name: 'Others', isExpanded: true, icon: 'folder' }
  ])
  const [savedChats, setSavedChats] = useState<SavedChat[]>([])
  const [recentChats, setRecentChats] = useState<RecentChat[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [isCreatingFolder, setIsCreatingFolder] = useState(false)
  const [newFolderName, setNewFolderName] = useState('')

  useEffect(() => {
    loadSavedChats()
    loadRecentChats()
  }, [])

  const loadSavedChats = async () => {
    try {
      const response = await fetch('/api/chats/saved')
      if (response.ok) {
        const data = await response.json()
        setSavedChats(data.chats || [])
      }
    } catch (error) {
      console.error('Failed to load saved chats:', error)
    }
  }

  const loadRecentChats = async () => {
    try {
      const response = await fetch('/api/chat/sessions?limit=5')
      if (response.ok) {
        const data = await response.json()
        setRecentChats(data.sessions || [])
      }
    } catch (error) {
      console.error('Failed to load recent chats:', error)
    }
  }

  const handleCreateFolder = () => {
    if (!newFolderName.trim()) return
    
    const newFolder: ChatFolder = {
      id: `folder-${Date.now()}`,
      name: newFolderName.trim(),
      isExpanded: true
    }
    setFolders([...folders, newFolder])
    setNewFolderName('')
    setIsCreatingFolder(false)
  }

  const toggleFolder = (folderId: string) => {
    setFolders(folders.map(f => 
      f.id === folderId ? { ...f, isExpanded: !f.isExpanded } : f
    ))
  }

  const filteredChats = savedChats.filter(chat => 
    chat.title.toLowerCase().includes(searchQuery.toLowerCase())
  )

  if (isCollapsed) {
    return (
      <aside className="w-14 border-r border-gray-200 bg-white flex flex-col items-center py-4 gap-3">
        <Button
          variant="ghost"
          size="sm"
          onClick={onNewChat}
          className="h-10 w-10 p-0"
          title="New Chat"
        >
          <Plus className="h-5 w-5" />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          asChild
          className="h-10 w-10 p-0"
          title="Saved Chats"
        >
          <Link href="/chats">
            <MessageSquare className="h-5 w-5" />
          </Link>
        </Button>
      </aside>
    )
  }

  return (
    <aside className="w-72 border-r border-gray-200 bg-gray-50 flex flex-col h-full">
      <div className="p-3 border-b bg-white">
        <Button
          onClick={onNewChat}
          className="w-full gap-2 h-10 bg-blue-600 hover:bg-blue-700 text-white"
        >
          <Plus className="h-4 w-4" />
          New Chat
        </Button>
      </div>

      <div className="p-3 border-b bg-white">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <Input
            placeholder="Search chats..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 h-9 text-sm"
          />
        </div>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-2">
          {/* Recent Chats Section - Top 5 */}
          <div className="mb-4">
            <div className="flex items-center gap-2 px-2 py-2 text-xs font-semibold text-gray-500 uppercase tracking-wide">
              <Clock className="h-3.5 w-3.5" />
              Recent Chats
            </div>
            <div className="space-y-1">
              {recentChats.length > 0 ? (
                recentChats.slice(0, 5).map((chat) => (
                  <button
                    key={chat.id}
                    onClick={() => router.push(`/chat?session=${chat.id}`)}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-white transition-colors group text-left"
                  >
                    <MessageCircle className="h-4 w-4 text-gray-400 group-hover:text-blue-500 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm text-gray-700 truncate group-hover:text-gray-900">
                        {chat.title}
                      </div>
                    </div>
                  </button>
                ))
              ) : (
                <div className="px-3 py-2 text-xs text-gray-400">
                  No recent chats
                </div>
              )}
            </div>
          </div>

          <div className="border-t border-gray-200 my-2" />

          {/* Folders Section */}
          {folders.map((folder) => {
            const FolderIcon = folder.icon === 'lightbulb' ? Lightbulb : Folder
            const folderChats = filteredChats.filter(chat => {
              if (folder.id === 'insights') {
                return chat.category === 'insight' || chat.folderId === 'insights'
              }
              return chat.folderId === folder.id || (!chat.folderId && folder.id === 'others')
            })
            
            return (
              <div key={folder.id} className="mb-2">
                <button
                  onClick={() => toggleFolder(folder.id)}
                  className="w-full flex items-center gap-2 px-2 py-2 rounded-lg hover:bg-gray-100 transition-colors"
                >
                  {folder.isExpanded ? (
                    <ChevronDown className="h-4 w-4 text-gray-400" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-gray-400" />
                  )}
                  <FolderIcon className={cn(
                    "h-4 w-4",
                    folder.icon === 'lightbulb' ? 'text-amber-500' : 'text-blue-500'
                  )} />
                  <span className="text-sm font-medium text-gray-700 flex-1 text-left">
                    {folder.name}
                  </span>
                  <span className="text-xs text-gray-400">
                    {folderChats.length}
                  </span>
                </button>

                {folder.isExpanded && (
                  <div className="ml-6 mt-1 space-y-1">
                    {folderChats.length > 0 ? (
                      folderChats.map((chat) => (
                        <Link
                          key={chat.id}
                          href={`/chat?session=${chat.id}`}
                          className="flex items-center gap-2 px-2 py-2 rounded-lg hover:bg-white transition-colors group"
                        >
                          <MessageCircle className="h-4 w-4 text-gray-400 group-hover:text-blue-500" />
                          <div className="flex-1 min-w-0">
                            <div className="text-sm text-gray-700 truncate group-hover:text-gray-900">
                              {chat.title}
                            </div>
                            <div className="flex items-center gap-2 text-xs text-gray-400">
                              <Clock className="h-3 w-3" />
                              {new Date(chat.createdAt).toLocaleDateString()}
                            </div>
                          </div>
                        </Link>
                      ))
                    ) : (
                      <div className="px-2 py-3 text-xs text-gray-400 text-center italic">
                        Empty folder
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}

          {isCreatingFolder ? (
            <div className="px-2 py-2">
              <Input
                autoFocus
                placeholder="Folder name..."
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCreateFolder()
                  if (e.key === 'Escape') setIsCreatingFolder(false)
                }}
                onBlur={() => {
                  if (!newFolderName.trim()) setIsCreatingFolder(false)
                }}
                className="h-8 text-sm"
              />
            </div>
          ) : (
            <button
              onClick={() => setIsCreatingFolder(true)}
              className="w-full flex items-center gap-2 px-2 py-2 text-sm text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <FolderPlus className="h-4 w-4" />
              Create Folder
            </button>
          )}
        </div>
      </ScrollArea>

      <div className="p-3 border-t bg-white">
        <Link href="/chats" className="block">
          <Button variant="outline" size="sm" className="w-full gap-2">
            <MessageSquare className="h-4 w-4" />
            View All Saved Chats
          </Button>
        </Link>
      </div>
    </aside>
  )
}
