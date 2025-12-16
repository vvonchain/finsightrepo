import { requireUser } from '@/lib/auth'
import { AssumptionsClient } from './assumptions-client'

export const dynamic = 'force-dynamic';

export default async function AssumptionsPage() {
  await requireUser()
  
  return <AssumptionsClient />
}
