import { requireUser } from '@/lib/auth'
import NotificationsClient from './notifications-client'

export const dynamic = 'force-dynamic';

export default async function NotificationsPage() {
  await requireUser()
  return <NotificationsClient />
}
