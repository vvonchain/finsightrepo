import { Sidebar } from "@/components/ui/sidebar"
import { requireUser } from '@/lib/auth'
import FeedbackClient from "./feedback-client"

export const dynamic = 'force-dynamic';

export default async function FeedbackPage() {
  await requireUser()
  
  return (
    <Sidebar>
      <FeedbackClient />
    </Sidebar>
  )
}
