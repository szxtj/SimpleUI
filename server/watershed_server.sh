#!/usr/bin/env bash

# ==============================================================================
# watershed-next (Qwen4-35B-A3B) 服务管理脚本
#
# 常用命令:
#   ./watershed_server.sh start | stop | restart | status | logs | help
# ==============================================================================

PORT="${WATERSHED_PORT:-1245}"
MAX_CONTEXT="${WATERSHED_MAX_CONTEXT:-16384}"
EXPERT_POOL_MB="${WATERSHED_EXPERT_POOL_MB:-6144}"
POOL_NOCACHE="${Q4G_POOL_NOCACHE:-1}"
IO_THREADS="${WATERSHED_IO_THREADS:-0}"
KEEP_WARM="${WATERSHED_KEEP_WARM:-1}"
KV_HALF="${WATERSHED_KV_HALF:-1}"
API_KEY="${WATERSHED_API_KEY:-}"

DEFAULT_DIR="$HOME/watershed-next"
WATERSHED_DIR="${WATERSHED_DIR:-$DEFAULT_DIR}"

if [[ "$WATERSHED_DIR" == ~* ]]; then
    WATERSHED_DIR="${WATERSHED_DIR/#~/$HOME}"
fi
if [ -L "$WATERSHED_DIR" ]; then
    WATERSHED_DIR="$(cd -P "$WATERSHED_DIR" 2>/dev/null && pwd -P)"
fi

PROJECT_DIR="$WATERSHED_DIR"
BINARY="$PROJECT_DIR/Packages/WatershedNextCore/.build/release/watershed-next-cli"
LOG_FILE="$HOME/Library/Logs/watershed.log"
PID_FILE="/tmp/watershed_server.pid"

has_watershed_weights() {
    local d="$1"
    [ -d "$d" ] || return 1
    [ -f "$d/config.json" ] && [ -f "$d/tokenizer.json" ] || return 1
    compgen -G "$d/*.safetensors" >/dev/null
}

resolve_model_dir() {
    if [ -n "${WATERSHED_MODEL_PATH:-}" ] && [ -d "$WATERSHED_MODEL_PATH" ]; then
        echo "$WATERSHED_MODEL_PATH"
        return 0
    fi
    local candidates=(
        "$PROJECT_DIR/models/Qwen4-35B-A3B-MLX-4bit"
        "$PROJECT_DIR/models/Qwen4-35B-A3B-mlx-3bit"
        "$PROJECT_DIR/models/Qwen4-35B-A3B-mlx-3bit-dwq"
    )
    for d in "${candidates[@]}"; do
        if has_watershed_weights "$d"; then
            echo "$d"
            return 0
        fi
    done
    if [ -d "$PROJECT_DIR/models" ]; then
        for d in "$PROJECT_DIR/models"/*; do
            if has_watershed_weights "$d"; then
                echo "$d"
                return 0
            fi
        done
    fi
    return 1
}

is_running() {
    if [ -f "$PID_FILE" ]; then
        local pid
        pid=$(cat "$PID_FILE" 2>/dev/null)
        if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
            return 0
        fi
    fi
    return 1
}

start() {
    if is_running; then
        echo "⚠️  watershed-next-cli 已经在运行中 (PID: $(cat "$PID_FILE"), 端口: $PORT)"
        exit 0
    fi

    if [ ! -f "$PROJECT_DIR/Packages/WatershedNextCore/Package.swift" ]; then
        echo "❌ 未找到 watershed-next 仓库: $PROJECT_DIR"
        exit 1
    fi

    local model_path
    model_path=$(resolve_model_dir) || {
        echo "❌ 未在 $PROJECT_DIR/models/ 下找到 Qwen4 模型权重"
        exit 1
    }

    mkdir -p "$(dirname "$LOG_FILE")"

    if [ ! -f "$BINARY" ]; then
        echo "📦 正在编译发布版本 watershed-next-cli..."
        (cd "$PROJECT_DIR/Packages/WatershedNextCore" && swift build -c release)
        if [ $? -ne 0 ] || [ ! -f "$BINARY" ]; then
            echo "❌ 编译失败，请检查 Xcode / Swift 工具链。"
            exit 1
        fi
    fi

    local args=(
        --model "$model_path"
        --port "$PORT"
        --context "$MAX_CONTEXT"
        --expert-pool-mb "$EXPERT_POOL_MB"
    )
    if [ "$IO_THREADS" -gt 0 ] 2>/dev/null; then
        args+=(--io-threads "$IO_THREADS")
    fi
    if [ "$KEEP_WARM" = "1" ] || [ "$KEEP_WARM" = "true" ]; then
        args+=(--keep-warm)
    fi
    if [ "$KV_HALF" = "1" ] || [ "$KV_HALF" = "true" ]; then
        args+=(--kv-half)
    fi
    if [ -n "$API_KEY" ]; then
        args+=(--api-key "$API_KEY")
    fi

    echo "🚀 正在后台启动 Watershed 服务 (Qwen4-35B-A3B)..."
    echo "   ├─ 端口: $PORT"
    echo "   ├─ 上下文: $MAX_CONTEXT"
    echo "   ├─ 专家池: ${EXPERT_POOL_MB} MB"
    echo "   ├─ IO 线程: $IO_THREADS"
    echo "   ├─ Keep-Warm: $KEEP_WARM · KV-Half: $KV_HALF · NoCache: $POOL_NOCACHE"
    echo "   └─ 模型路径: $model_path"

    nohup env Q4G_POOL_NOCACHE="$POOL_NOCACHE" "$BINARY" "${args[@]}" > "$LOG_FILE" 2>&1 &
    local pid=$!
    echo "$pid" > "$PID_FILE"

    local waited=0
    while [ $waited -lt 30 ]; do
        sleep 0.5
        waited=$((waited + 1))
        if ! kill -0 "$pid" 2>/dev/null; then
            break
        fi
        if curl -s -m 1 "http://127.0.0.1:$PORT/health" >/dev/null 2>&1; then
            break
        fi
    done

    if is_running; then
        echo "✅ Watershed 启动成功 (PID: $pid)"
    else
        echo "❌ Watershed 启动失败，日志末尾:"
        tail -n 20 "$LOG_FILE" 2>/dev/null || true
        rm -f "$PID_FILE"
        exit 1
    fi
}

stop() {
    local pid=""
    if [ -f "$PID_FILE" ]; then
        pid=$(cat "$PID_FILE" 2>/dev/null)
    fi
    if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
        kill -15 "$pid" 2>/dev/null
        local waited=0
        while kill -0 "$pid" 2>/dev/null && [ $waited -lt 10 ]; do
            sleep 0.5
            waited=$((waited + 1))
        done
        if kill -0 "$pid" 2>/dev/null; then
            kill -9 "$pid" 2>/dev/null
        fi
        rm -f "$PID_FILE"
        echo "✅ Watershed 已停止。"
    else
        if pgrep -x "watershed-next-cli" >/dev/null 2>&1; then
            pkill -x "watershed-next-cli" 2>/dev/null || true
        fi
        rm -f "$PID_FILE"
    fi
}

case "${1:-start}" in
    start)   start ;;
    stop)    stop ;;
    restart) stop; sleep 1; start ;;
    status)
        if is_running && curl -s -m 1 "http://127.0.0.1:$PORT/health" >/dev/null 2>&1; then
            echo "🟢 watershed-next-cli 运行中 (PID: $(cat "$PID_FILE"), 端口: $PORT)"
        else
            echo "🔴 watershed-next-cli 未运行"
        fi
        ;;
    logs)    tail -f "$LOG_FILE" ;;
    *)       echo "用法: $0 {start|stop|restart|status|logs}" ;;
esac
