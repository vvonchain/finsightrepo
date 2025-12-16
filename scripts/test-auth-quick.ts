import { authenticateForTests } from './test-auth-helper'

async function quickTest() {
  console.log('Testing authentication flow...\n')
  
  try {
    const session = await authenticateForTests()
    console.log('✅ Authentication successful!')
    console.log('Session details:', {
      userId: session.userId,
      email: session.email,
      hasToken: !!session.sessionToken
    })
    
    // Quick test of /api/chat/analyst
    console.log('\nTesting /api/chat/analyst endpoint...')
    const response = await fetch('http://localhost:5000/api/chat/analyst', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Cookie': session.cookieHeader
      },
      body: JSON.stringify({
        message: 'What is our total spend in 2024?',
        mode: 'quick'
      })
    })
    
    console.log('Response status:', response.status, response.statusText)
    
    if (response.ok) {
      console.log('✅ Chat API is responding!')
      
      // Read first chunk of streaming response
      const reader = response.body?.getReader()
      if (reader) {
        const decoder = new TextDecoder()
        const { value } = await reader.read()
        if (value) {
          const chunk = decoder.decode(value)
          console.log('\nFirst chunk of response:')
          console.log(chunk.substring(0, 200) + '...')
        }
      }
    } else {
      const errorText = await response.text()
      console.error('❌ Chat API error:', errorText)
    }
    
  } catch (error) {
    console.error('❌ Test failed:', error)
    throw error
  }
}

quickTest()
