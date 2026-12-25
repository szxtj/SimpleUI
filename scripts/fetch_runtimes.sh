#!/usr/bin/env bash
# ==============================================================================
# Fetch prebuilt Python/MLX runtimes (bin/tts_runtime & bin/maple_runtime)
# from GitHub Releases so contributors and CI share the exact same binaries.
#
# Usage:
#   ./scripts/fetch_runtimes.sh                # Download only missing runtimes
#   ./scripts/fetch_runtimes.sh --force        # Re-download and overwrite both
#   ./scripts/fetch_runtimes.sh --tag <tag>    # Use a specific release tag
# ==============================================================================
set -euo pipefail

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_ROOT"

RUNTIMES_REPO="${RUNTIMES_REPO:-szxtj/SimpleUI}"
RUNTIMES_TAG="${RUNTIMES_TAG:-runtimes-v2}"
FORCE=0

usage() {
  cat <<EOF
Usage: $0 [--force] [--tag <release-tag>]

Options:
  --force         Re-download and replace existing bin/tts_runtime & bin/maple_runtime
  --tag <tag>     GitHub release tag to download from (default: $RUNTIMES_TAG)
  -h, --help      Show this help message

Environment:
  RUNTIMES_REPO   GitHub repo slug (default: $RUNTIMES_REPO)
  RUNTIMES_TAG    GitHub release tag (default: $RUNTIMES_TAG)
  GH_TOKEN        Optional token; when set with gh CLI installed, uses gh release download
EOF
}

while [ $# -gt 0 ]; do
  case "$1" in
    --force) FORCE=1 ;;
    --tag)
      shift
      [ $# -gt 0 ] || { echo "error: --tag requires a value" >&2; exit 1; }
      RUNTIMES_TAG="$1"
      ;;
    -h|--help) usage; exit 0 ;;
    *) echo "error: unknown option: $1" >&2; usage >&2; exit 1 ;;
  esac
  shift
done

NEED_TTS=0
NEED_MAPLE=0
if [ "$FORCE" -eq 1 ] || [ ! -x "bin/tts_runtime/python/bin/python3" ]; then
  NEED_TTS=1
fi
if [ "$FORCE" -eq 1 ] || [ ! -x "bin/maple_runtime/bin/python3" ]; then
  NEED_MAPLE=1
fi

if [ "$NEED_TTS" -eq 0 ] && [ "$NEED_MAPLE" -eq 0 ]; then
  echo "Prebuilt runtimes already present (bin/tts_runtime & bin/maple_runtime). Use --force to re-download."
  exit 0
fi

TMP_RT="$(mktemp -d "${TMPDIR:-/tmp}/simpleui_runtimes.XXXXXX")"
trap 'rm -rf "$TMP_RT"' EXIT

download_asset() {
  local asset="$1"
  local dest="$TMP_RT/$asset"
  echo "Downloading $asset from ${RUNTIMES_REPO}@${RUNTIMES_TAG}..."
  if [ -n "${GH_TOKEN:-${GITHUB_TOKEN:-}}" ] && command -v gh >/dev/null 2>&1; then
    GH_TOKEN="${GH_TOKEN:-${GITHUB_TOKEN:-}}" \
      gh release download "$RUNTIMES_TAG" -R "$RUNTIMES_REPO" -p "$asset" -D "$TMP_RT"
  else
    local url="https://github.com/${RUNTIMES_REPO}/releases/download/${RUNTIMES_TAG}/${asset}"
    curl -fL --retry 3 --retry-delay 2 --progress-bar "$url" -o "$dest"
  fi
}

mkdir -p bin

if [ "$NEED_TTS" -eq 1 ]; then
  download_asset "tts_runtime.tar.gz"
  rm -rf bin/tts_runtime
  tar -xzf "$TMP_RT/tts_runtime.tar.gz" -C bin
  test -x bin/tts_runtime/python/bin/python3
  echo "  - bin/tts_runtime ready ($(du -sh bin/tts_runtime | awk '{print $1}'))"
fi

if [ "$NEED_MAPLE" -eq 1 ]; then
  download_asset "maple_runtime.tar.gz"
  rm -rf bin/maple_runtime
  tar -xzf "$TMP_RT/maple_runtime.tar.gz" -C bin
  test -x bin/maple_runtime/bin/python3
  echo "  - bin/maple_runtime ready ($(du -sh bin/maple_runtime | awk '{print $1}'))"
fi
