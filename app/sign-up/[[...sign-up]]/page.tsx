export default function SignUpPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold text-gray-900">FinSight</h1>
          <p className="mt-2 text-gray-600">AI-Powered Manufacturing Overhead Analytics</p>
        </div>
        <div className="bg-white p-8 rounded-lg shadow-xl">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">Authentication Disabled</h2>
          <p className="text-gray-600 mb-4">
            Authentication has been removed from this application. You can access all features without signing up.
          </p>
          <a 
            href="/"
            className="inline-block w-full text-center bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded"
          >
            Go to Dashboard
          </a>
        </div>
      </div>
    </div>
  )
}
