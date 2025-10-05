#!/bin/bash

echo "🧪 Testing Vibeflow with simple workflow"
echo ""

# Simple Hello World workflow
curl -X POST http://localhost:7576/execute \
  -H "Content-Type: application/json" \
  -d '{
    "workflow": {
      "nodes": [
        {
          "id": "code-1",
          "name": "Hello World",
          "type": "n8n-nodes-base.code",
          "typeVersion": 1,
          "position": [250, 300],
          "parameters": {
            "mode": "runOnceForAllItems",
            "language": "javaScript",
            "jsCode": "return [{json: {message: \"Hello from Vibeflow!\", timestamp: new Date().toISOString()}}];"
          }
        }
      ],
      "connections": {}
    }
  }' | python3 -m json.tool

echo ""
echo "✅ Test completed!"
