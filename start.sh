#!/usr/bin/env bash

# ==============================================================================
# SimpleUI Local Startup Script
# ==============================================================================

set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_DIR"

PORT="${PORT:-31235}"
VITE_PORT="${VITE_PORT:-5173}"

echo "=========================================================="
echo "  SimpleUI — Offline AI Workbench for Apple Silicon"
echo "=========================================================="

# 1. Check dependencies
if [ ! -d "node_modules" ]; then
    echo "Installing dependencies..."
    npm install
fi

# 2. Run mode
if [ "${1:-}" = "dev" ]; then
    echo "Starting backend proxy on http://127.0.0.1:$PORT ..."
    PORT="$PORT" node server/proxy.js &
    PROXY_PID=$!

    cleanup() {
        if kill -0 "$PROXY_PID" 2>/dev/null; then
            kill "$PROXY_PID" 2>/dev/null || true
            wait "$PROXY_PID" 2>/dev/null || true
        fi
    }
    trap cleanup EXIT INT TERM

    echo "Starting Vite dev server on http://127.0.0.1:$VITE_PORT ..."
    open "http://127.0.0.1:$VITE_PORT" 2>/dev/null || true
    npx vite --host 127.0.0.1 --port "$VITE_PORT"
else
    if [ ! -d "dist" ]; then
        echo "Building frontend assets..."
        npm run build
    fi
    echo "SimpleUI running at http://127.0.0.1:$PORT"
    open "http://127.0.0.1:$PORT" 2>/dev/null || true
    PORT="$PORT" node server/proxy.js
fi
