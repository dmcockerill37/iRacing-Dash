#!/bin/bash
# Start the dev server, wait for it to be ready, then open the browser.

echo "Starting iRacing Stats..."

npm run dev &
DEV_PID=$!

# Poll until the server responds (up to 30s)
for i in $(seq 1 30); do
  if curl -s -o /dev/null http://localhost:3000; then
    open http://localhost:3000
    break
  fi
  sleep 1
done

# Keep the script alive so Ctrl+C stops the server cleanly
wait $DEV_PID
