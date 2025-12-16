/**
 * Test a single query to debug the response format
 */

async function testQuery() {
  const query = 'What was LEAsheville total spending in FY2023 and FY2024?'
  
  console.log(`Testing query: "${query}"\n`)
  
  const response = await fetch('http://localhost:5000/api/chat/analyst', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Internal-Request': 'true'
    },
    body: JSON.stringify({
      message: query,
      persona: 'pro',
      threadId: `test-${Date.now()}`
    })
  })

  console.log('Response status:', response.status)
  console.log('Response headers:', Object.fromEntries(response.headers.entries()))
  console.log('\nResponse body:\n')

  const reader = response.body?.getReader()
  if (!reader) {
    console.error('No response body')
    return
  }

  const decoder = new TextDecoder()
  let fullResponse = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break

    const chunk = decoder.decode(value, { stream: true })
    fullResponse += chunk
    console.log('Chunk:', chunk.substring(0, 200))
  }

  console.log('\n\n=== FULL RESPONSE ===\n')
  console.log(fullResponse)
  
  // Try to parse events
  console.log('\n\n=== PARSING EVENTS ===\n')
  const lines = fullResponse.split('\n')
  lines.forEach((line, i) => {
    if (line.startsWith('data: ')) {
      const data = line.slice(6)
      if (data === '[DONE]') {
        console.log(`Line ${i}: [DONE]`)
      } else {
        try {
          const event = JSON.parse(data)
          console.log(`Line ${i}: ${event.type} - ${JSON.stringify(event).substring(0, 100)}`)
        } catch (e) {
          console.log(`Line ${i}: Parse error - ${data.substring(0, 50)}`)
        }
      }
    }
  })
}

testQuery().catch(console.error)
