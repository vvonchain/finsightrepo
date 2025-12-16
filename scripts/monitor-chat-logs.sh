#!/bin/bash
# Monitor chat API logs in real-time
# Usage: ./scripts/monitor-chat-logs.sh

echo "🔍 Monitoring Chat API Logs..."
echo "Press Ctrl+C to stop"
echo ""
echo "What to look for:"
echo "  ✅ [Followup] Generating Pro/Insight mode followup recommendations..."
echo "  ✅ [Followup] Generated X followups in XXXms"
echo "  ✅ [Query Execution] Executing standalone query..."
echo "  ✅ [InsightContext] FULL context provided for Insight #X"
echo ""
echo "What NOT to see:"
echo "  ❌ [Conversational] Detected strategic question"
echo "  ❌ Previous conversation: ..."
echo "  ❌ conversationHistory"
echo ""
echo "─────────────────────────────────────────────────"
echo ""

# Watch for chat-related logs
tail -f /tmp/logs/Frontend_*.log | grep -E "(Followup|InsightContext|Query Execution|Conversational|conversationHistory)" --color=always
