#!/bin/bash
for i in $(seq 1 30); do
  STATUS=$(curl -sS localhost:3770/agents)
  BACKEND_STATE=$(echo "$STATUS" | jq -r '.agents[] | select(.id=="backend-agent") | .state')
  FRONTEND_STATE=$(echo "$STATUS" | jq -r '.agents[] | select(.id=="frontend-agent") | .state')
  echo "[$i/30] backend=$BACKEND_STATE  frontend=$FRONTEND_STATE"

  if [ "$BACKEND_STATE" = "finished" ] && [ "$FRONTEND_STATE" = "finished" ]; then
    echo "✅ Both agents finished!"
    exit 0
  fi

  sleep 2
done
