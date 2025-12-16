import { Sidebar } from '@/components/ui/sidebar'

export default function UserProfilePage() {
  return (
    <Sidebar>
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="bg-white p-8 rounded-lg shadow-xl max-w-md">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">User Profile</h2>
          <p className="text-gray-600 mb-4">
            Authentication has been removed from this application. User profiles are managed through the Settings page.
          </p>
          <a 
            href="/settings"
            className="inline-block w-full text-center bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded"
          >
            Go to Settings
          </a>
        </div>
      </div>
    </Sidebar>
  )
}
