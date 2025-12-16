// import { requireUser } from '@/lib/auth' // TEMPORARILY DISABLED FOR TESTING
import ChatClient from './chat-client'

export const dynamic = 'force-dynamic';

export default async function ChatPage() {
  // await requireUser() // TEMPORARILY DISABLED FOR TESTING
  return <ChatClient />
}
