#!/usr/bin/env bash
set -euo pipefail

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_ROOT"

DO_INSTALL=0
FETCH_RUNTIMES=0
VERIFY_BUNDLE=0
IS_CI=0

usage() {
  cat <<EOF
Usage: $0 [install] [--install] [--fetch-runtimes] [--verify] [--skip-metal-check] [--ci]

Modes & options:
  install, --install   Copy built SimpleUI.app to /Applications/SimpleUI.app
  --fetch-runtimes     Download missing bin/tts_runtime & bin/maple_runtime via scripts/fetch_runtimes.sh
  --verify             Run scripts/verify_bundle.py after signing (version, lproj, codesign, minos <= 15.0)
  --skip-metal-check   Skip llama-server --list-devices Metal check (for headless VMs / CI)
  --ci                 CI preset (--skip-metal-check --verify, ignores .env.local)
  -h, --help           Show this help message

Environment (also read from gitignored .env.local in non-CI builds):
  CODESIGN_IDENTITY    Signing identity (default: ad-hoc "-"; set your Apple Development cert in .env.local
                       to preserve macOS TCC permissions across local installs)
  NODE_BIN_OVERRIDE    Explicit path to a standalone arm64 node binary to bundle
  RUNTIMES_TAG         Release tag for --fetch-runtimes (default: runtimes-v2)
EOF
}

while [ $# -gt 0 ]; do
  case "$1" in
    install|--install) DO_INSTALL=1 ;;
    --fetch-runtimes) FETCH_RUNTIMES=1 ;;
    --verify) VERIFY_BUNDLE=1 ;;
    --skip-metal-check) CI_SKIP_METAL_CHECK=1 ;;
    --ci)
      IS_CI=1
      CI_SKIP_METAL_CHECK=1
      VERIFY_BUNDLE=1
      ;;
    -h|--help) usage; exit 0 ;;
    *) echo "error: unknown option: $1" >&2; usage >&2; exit 1 ;;
  esac
  shift
done

# Load whitelisted local overrides from gitignored .env.local (non-CI only; never overrides caller env).
load_env_local() {
  [ "$IS_CI" -eq 1 ] && return 0
  [ -f "$PROJECT_ROOT/.env.local" ] || return 0
  local line key val
  while IFS= read -r line || [ -n "$line" ]; do
    line="${line#"${line%%[![:space:]]*}"}"
    [ -z "$line" ] && continue
    case "$line" in \#*) continue ;; esac
    case "$line" in *=*) ;; *) continue ;; esac
    key="${line%%=*}"
    val="${line#*=}"
    key="${key%"${key##*[![:space:]]}"}"
    val="${val#"${val%%[![:space:]]*}"}"
    val="${val%"${val##*[![:space:]]}"}"
    case "$val" in
      \"*\") val="${val#\"}"; val="${val%\"}" ;;
      \'*\') val="${val#\'}"; val="${val%\'}" ;;
    esac
    case "$key" in
      CODESIGN_IDENTITY)  [ -z "${CODESIGN_IDENTITY:-}" ]  && export CODESIGN_IDENTITY="$val" ;;
      NODE_BIN_OVERRIDE)  [ -z "${NODE_BIN_OVERRIDE:-}" ]  && export NODE_BIN_OVERRIDE="$val" ;;
      RUNTIMES_TAG)       [ -z "${RUNTIMES_TAG:-}" ]       && export RUNTIMES_TAG="$val" ;;
      RUNTIMES_REPO)      [ -z "${RUNTIMES_REPO:-}" ]      && export RUNTIMES_REPO="$val" ;;
    esac
  done < "$PROJECT_ROOT/.env.local"
}
load_env_local

# Preserve caller's node (e.g. actions/setup-node / nvm / fnm) before prepending Homebrew.
CALLER_NODE_BIN="${NODE_BIN_OVERRIDE:-$(command -v node 2>/dev/null || true)}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
unset NODE_OPTIONS

STALE_PREFIX="${TMPDIR:-/tmp}/simpleui_stale_${USER:-user}"

# Fall back to moving into a user/PID-scoped temp dir when rm -rf is blocked by a restricted environment.
safe_remove() {
  local target="$1"
  [ ! -e "$target" ] && return 0
  if rm -rf "$target" 2>/dev/null; then
    return 0
  fi
  local dest="${STALE_PREFIX}_$$/$(basename "$target")"
  mkdir -p "$(dirname "$dest")"
  if mv -f "$target" "$dest" 2>/dev/null; then
    echo "  warn: moved $target -> $dest" >&2
  else
    echo "  warn: failed to remove $target" >&2
  fi
}

# Prefer APFS copy-on-write cloning (clonefile) when supported.
copy_item() {
  local src="$1"
  local dst="$2"
  if cp -Rc "$src" "$dst" 2>/dev/null; then
    return 0
  fi
  cp -R "$src" "$dst"
}

rm -rf "${STALE_PREFIX}_"* 2>/dev/null || true

APP_NAME="SimpleUI"
BUNDLE_NAME="${APP_NAME}.app"
BUILD_DIR="$PROJECT_ROOT/build"
APP_DIR="$BUILD_DIR/$BUNDLE_NAME"
CONTENTS_DIR="$APP_DIR/Contents"
MACOS_DIR="$CONTENTS_DIR/MacOS"
RESOURCES_DIR="$CONTENTS_DIR/Resources"

echo "[0/4] Sync version"
node scripts/sync_version.mjs

echo "[1/4] Build frontend"
safe_remove "dist/assets"
npm run build

echo "[2/4] Prepare app bundle"
safe_remove "$APP_DIR"
mkdir -p "$MACOS_DIR" "$RESOURCES_DIR"

echo "[3/4] Compile native app and bundle runtimes"
SWIFT_SDK_FLAGS=()
SDK_PATH="$(xcrun --show-sdk-path 2>/dev/null || true)"
if [ -n "$SDK_PATH" ] && [ -f "$SDK_PATH/System/Library/Frameworks/AppKit.framework/Headers/NSGlassEffectView.h" ]; then
    SWIFT_SDK_FLAGS+=(-D HAS_MACOS26_SDK)
    echo "  - macOS SDK: $(xcrun --show-sdk-version 2>/dev/null || echo '26+') (Liquid Glass enabled)"
else
    echo "  - macOS SDK: $(xcrun --show-sdk-version 2>/dev/null || echo '15') (Liquid Glass disabled; using NSVisualEffectView)"
fi

swiftc -O \
    -target arm64-apple-macos15.0 \
    ${SWIFT_SDK_FLAGS[@]+"${SWIFT_SDK_FLAGS[@]}"} \
    -framework Cocoa \
    -framework WebKit \
    -framework Carbon \
    -framework AVFoundation \
    -framework ApplicationServices \
    -framework ScreenCaptureKit \
    -framework CoreMedia \
    -framework SwiftUI \
    -framework NaturalLanguage \
    -import-objc-header mac_app/src/SimpleUIBridging.h \
    mac_app/src/AudioTapGuard.m \
    mac_app/src/main.swift \
    mac_app/src/AppDelegate.swift \
    mac_app/src/HotKeyManager.swift \
    mac_app/src/ProcessManager.swift \
    mac_app/src/MainWindowController.swift \
    mac_app/src/SpotlightPanelController.swift \
    mac_app/src/StatusBarController.swift \
    mac_app/src/VoiceInputManager.swift \
    mac_app/src/VoiceOverlayPanelController.swift \
    mac_app/src/SubtitleOverlayPanelController.swift \
    mac_app/src/MarkdownEditorPanelController.swift \
    mac_app/src/FolderSearchPanelController.swift \
    mac_app/src/MarkdownContentBridge.swift \
    mac_app/src/WindowResizeChrome.swift \
    mac_app/src/TranslationConfig.swift \
    mac_app/src/TranslationClipboard.swift \
    mac_app/src/TranslationSpeechManager.swift \
    mac_app/src/TranslationProfileStore.swift \
    mac_app/src/TranslationService.swift \
    mac_app/src/TranslationViewModel.swift \
    mac_app/src/TranslationInputTextView.swift \
    mac_app/src/TranslationResultTextView.swift \
    mac_app/src/TranslationMainView.swift \
    mac_app/src/TranslationPanelController.swift \
    mac_app/src/OCRManager.swift \
    -o "$MACOS_DIR/SimpleUI"

mkdir -p "bin" "$RESOURCES_DIR/bin"
swiftc -O \
    -target arm64-apple-macos15.0 \
    -framework CoreML \
    -framework Foundation \
    mac_app/helper/SubtitleMLHelper.swift \
    -o "bin/subtitle_ml_helper"
chmod +x "bin/subtitle_ml_helper"
copy_item "bin/subtitle_ml_helper" "$RESOURCES_DIR/bin/subtitle_ml_helper"

swiftc -O \
    -target arm64-apple-macos15.0 \
    -framework PDFKit \
    -framework Foundation \
    mac_app/helper/PdfTextHelper.swift \
    -o "bin/pdftext"
chmod +x "bin/pdftext"
copy_item "bin/pdftext" "$RESOURCES_DIR/bin/pdftext"

cp mac_app/Resources/Info.plist "$CONTENTS_DIR/Info.plist"
for lproj in mac_app/Resources/*.lproj; do
    if [ -d "$lproj" ]; then
        copy_item "$lproj" "$RESOURCES_DIR/$(basename "$lproj")"
    fi
done
for res in AppIcon.icns StatusBarIcon.png StatusBarIcon.svg; do
    if [ -f "mac_app/Resources/$res" ]; then
        cp "mac_app/Resources/$res" "$RESOURCES_DIR/$res"
    fi
done
if [ -d "bin/kiwix" ]; then
    copy_item "bin/kiwix" "$RESOURCES_DIR/bin/"
fi

ensure_llama_runtime() {
  local RUNTIME="bin/llama"
  local BIN="$RUNTIME/bin/llama-server"

  if [ ! -x "$BIN" ]; then
    echo "error: missing llama-server runtime at $BIN" >&2
    exit 1
  fi

  if ! ls "$RUNTIME"/lib/libggml-cpu*.dylib >/dev/null 2>&1 || ! ls "$RUNTIME"/lib/libggml-metal*.dylib >/dev/null 2>&1; then
    echo "error: missing ggml backend libraries in $RUNTIME/lib" >&2
    ls "$RUNTIME"/lib >&2
    exit 1
  fi

  if [ "${CI_SKIP_METAL_CHECK:-0}" = "1" ]; then
    "$BIN" --version >/dev/null 2>&1 || true
    mkdir -p "$RESOURCES_DIR/llama"
    copy_item "$RUNTIME/." "$RESOURCES_DIR/llama/"
    chmod +x "$RESOURCES_DIR/llama/bin/llama-server"
    echo "  - llama-server: $(du -sh "$RUNTIME" | cut -f1 | xargs) (Metal check skipped in CI)"
    return 0
  fi

  local DEVICES
  DEVICES="$("$BIN" --list-devices 2>&1 || true)"
  if ! printf '%s' "$DEVICES" | grep -q 'MTL'; then
    echo "error: llama-server failed to enumerate Metal devices" >&2
    printf '%s\n' "$DEVICES" >&2
    exit 1
  fi

  mkdir -p "$RESOURCES_DIR/llama"
  copy_item "$RUNTIME/." "$RESOURCES_DIR/llama/"
  chmod +x "$RESOURCES_DIR/llama/bin/llama-server"

  local PACKED_DEVICES
  PACKED_DEVICES="$("$RESOURCES_DIR/llama/bin/llama-server" --list-devices 2>&1 || true)"
  if ! printf '%s' "$PACKED_DEVICES" | grep -q 'MTL'; then
    echo "error: bundled llama-server failed Metal verification" >&2
    printf '%s\n' "$PACKED_DEVICES" >&2
    exit 1
  fi
  echo "  - llama-server: $(du -sh "$RUNTIME" | cut -f1 | xargs) ($(printf '%s' "$PACKED_DEVICES" | grep MTL | head -1 | xargs))"
}
ensure_llama_runtime

ensure_audiocpp_runtime() {
  # Never bundle user-downloaded ASR models.
  safe_remove "bin/audiocpp/models"
  safe_remove "$RESOURCES_DIR/asr/models"

  if [ ! -x "bin/audiocpp/bin/audiocpp_server" ]; then
    echo "  - audiocpp missing, building via sync_audiocpp.sh"
    ./scripts/sync_audiocpp.sh --build
  fi

  if [ -x "bin/audiocpp/bin/audiocpp_server" ]; then
    mkdir -p "$RESOURCES_DIR/asr/bin"
    copy_item "bin/audiocpp/bin/audiocpp_server" "$RESOURCES_DIR/asr/bin/"
    if [ -d "bin/audiocpp/assets" ]; then
      copy_item "bin/audiocpp/assets" "$RESOURCES_DIR/asr/"
    fi
    chmod +x "$RESOURCES_DIR/asr/bin/audiocpp_server" 2>/dev/null || true
    echo "  - audiocpp: $(du -sh "$RESOURCES_DIR/asr" | cut -f1 | xargs)"
  else
    echo "  warn: bin/audiocpp missing, ASR and subtitle recognition will be unavailable" >&2
  fi
}
ensure_audiocpp_runtime

# Bundle a relocatable Node runtime (fingerprinted cache under build/ so switching Node versions never serves stale binaries).
ensure_node_runtime() {
  local NODE_BIN
  NODE_BIN="${CALLER_NODE_BIN:-$(command -v node 2>/dev/null || true)}"
  if [ -z "$NODE_BIN" ]; then
    echo "  warn: node not found, skipping bundled runtime" >&2
    return 0
  fi
  local NODE_REAL
  NODE_REAL="$(python3 -c 'import os,sys; print(os.path.realpath(sys.argv[1]))' "$NODE_BIN" 2>/dev/null || echo "$NODE_BIN")"
  if [ ! -x "$NODE_REAL" ]; then
    echo "  warn: cannot resolve node binary, skipping bundled runtime" >&2
    return 0
  fi

  local NODE_VER NODE_FP NODE_CACHE_DIR
  NODE_VER="$("$NODE_REAL" --version 2>/dev/null || echo 'unknown')"
  NODE_FP="$(python3 - "$NODE_REAL" "$NODE_VER" <<'PYEOF'
import os, sys
p, ver = sys.argv[1], sys.argv[2]
st = os.stat(p)
print(f"{p}|{ver}|{st.st_size}|{int(st.st_mtime)}")
PYEOF
)"
  NODE_CACHE_DIR="$BUILD_DIR/.node_runtime_cache"
  local CACHED_FP=""
  [ -f "$NODE_CACHE_DIR/.fingerprint" ] && CACHED_FP="$(cat "$NODE_CACHE_DIR/.fingerprint" 2>/dev/null || true)"

  if [ "$CACHED_FP" != "$NODE_FP" ] || [ ! -x "$NODE_CACHE_DIR/bin/node" ] || ! "$NODE_CACHE_DIR/bin/node" --version >/dev/null 2>&1; then
    echo "  - preparing relocatable node runtime ($NODE_VER from $NODE_REAL)"
    safe_remove "$NODE_CACHE_DIR"
    mkdir -p "$NODE_CACHE_DIR/bin" "$NODE_CACHE_DIR/lib"

    python3 - "$NODE_REAL" "$NODE_CACHE_DIR" <<'PYEOF'
import os, sys, shutil, subprocess

src_bin = os.path.realpath(sys.argv[1])
dest_root = os.path.abspath(sys.argv[2])
dest_bin_dir = os.path.join(dest_root, "bin")
dest_lib_dir = os.path.join(dest_root, "lib")
os.makedirs(dest_bin_dir, exist_ok=True)
os.makedirs(dest_lib_dir, exist_ok=True)

dest_bin = os.path.join(dest_bin_dir, "node")
shutil.copy2(src_bin, dest_bin)
os.chmod(dest_bin, 0o755)

search_dirs = [
    os.path.abspath(os.path.join(os.path.dirname(src_bin), "..", "lib")),
    "/opt/homebrew/lib",
    "/opt/homebrew/opt/node/lib",
    "/usr/local/lib",
]

def get_deps(binary_path):
    out = subprocess.check_output(["otool", "-L", binary_path], text=True)
    deps = []
    for line in out.splitlines()[1:]:
        line = line.strip()
        if not line:
            continue
        dep = line.split(" (compatibility ")[0].strip()
        if dep.startswith("/System/") or dep.startswith("/usr/lib/"):
            continue
        deps.append(dep)
    return deps

def resolve_dep(dep_str, origin_dir=None):
    if dep_str.startswith("@"):
        base = os.path.basename(dep_str)
        dirs = ([origin_dir] if origin_dir else []) + search_dirs
        for d in dirs:
            if not d:
                continue
            cand = os.path.join(d, base)
            if os.path.exists(cand):
                return os.path.realpath(cand), base
    elif os.path.exists(dep_str):
        return os.path.realpath(dep_str), os.path.basename(dep_str)
    return None, os.path.basename(dep_str)

queue = [(dest_bin, os.path.dirname(src_bin))]
visited = set()

while queue:
    target, origin_dir = queue.pop(0)
    if target in visited:
        continue
    visited.add(target)
    is_exe = (target == dest_bin)
    for dep in get_deps(target):
        real_src, base_name = resolve_dep(dep, origin_dir)
        if not real_src:
            continue
        dst_lib = os.path.join(dest_lib_dir, base_name)
        if not os.path.exists(dst_lib):
            shutil.copy2(real_src, dst_lib)
            os.chmod(dst_lib, 0o755)
            queue.append((dst_lib, os.path.dirname(real_src)))
        new_ref = f"@loader_path/../lib/{base_name}" if is_exe else f"@loader_path/{base_name}"
        if dep != new_ref:
            subprocess.run(["install_name_tool", "-change", dep, new_ref, target], check=False, stderr=subprocess.DEVNULL)
    if not is_exe:
        base_name = os.path.basename(target)
        subprocess.run(["install_name_tool", "-id", f"@loader_path/{base_name}", target], check=False, stderr=subprocess.DEVNULL)

for f in os.listdir(dest_lib_dir):
    fp = os.path.join(dest_lib_dir, f)
    if os.path.isfile(fp):
        subprocess.run(["codesign", "--force", "--sign", "-", fp], check=False, stderr=subprocess.DEVNULL)
subprocess.run(["codesign", "--force", "--sign", "-", dest_bin], check=False, stderr=subprocess.DEVNULL)
PYEOF
    printf '%s\n' "$NODE_FP" > "$NODE_CACHE_DIR/.fingerprint"
  fi

  if [ -d "$NODE_CACHE_DIR" ] && "$NODE_CACHE_DIR/bin/node" --version >/dev/null 2>&1; then
    mkdir -p "$RESOURCES_DIR/node"
    copy_item "$NODE_CACHE_DIR/bin" "$RESOURCES_DIR/node/bin"
    if [ -d "$NODE_CACHE_DIR/lib" ] && [ -n "$(ls -A "$NODE_CACHE_DIR/lib" 2>/dev/null)" ]; then
      copy_item "$NODE_CACHE_DIR/lib" "$RESOURCES_DIR/node/lib"
    fi
    chmod +x "$RESOURCES_DIR/node/bin/node"
    echo "  - node: $("$RESOURCES_DIR/node/bin/node" --version 2>/dev/null || echo '?') ($(du -sh "$RESOURCES_DIR/node" | cut -f1 | xargs))"
    # Warn if bundled node or its dylibs target newer than macOS 15.0 (common with macOS 26 Homebrew bottles).
    python3 - "$RESOURCES_DIR/node" <<'PYEOF'
import os, subprocess, sys
root = sys.argv[1]
high = []
for dp, _, fns in os.walk(root):
    for fn in fns:
        fp = os.path.join(dp, fn)
        if os.path.islink(fp): continue
        if not (fn.endswith(".dylib") or os.access(fp, os.X_OK)): continue
        try:
            out = subprocess.check_output(["otool", "-l", fp], text=True, stderr=subprocess.DEVNULL)
        except Exception:
            continue
        for line in out.splitlines():
            if "minos " in line:
                mv = line.split("minos ", 1)[1].strip()
                parts = tuple(int(x) for x in mv.split(".")[:2])
                if parts > (15, 0):
                    high.append((mv, os.path.relpath(fp, root)))
                break
if high:
    print(f"  warn: bundled node contains {len(high)} binary/dylib with minos > 15.0 (e.g. {high[0][1]} minos={high[0][0]}); "
          "for macOS 15 compatibility, set NODE_BIN_OVERRIDE to a standalone nodejs.org arm64 binary.", file=sys.stderr)
PYEOF
  else
    echo "  warn: bundled node failed verification, skipping" >&2
    safe_remove "$RESOURCES_DIR/node"
  fi
}
ensure_node_runtime

copy_item dist "$RESOURCES_DIR/dist"
copy_item server "$RESOURCES_DIR/server"
copy_item package.json "$RESOURCES_DIR/package.json"

if [ "$FETCH_RUNTIMES" -eq 1 ]; then
    ./scripts/fetch_runtimes.sh
fi

# Shared Python 3.12 + MLX runtime for TTS and OCR.
if [ -d "bin/tts_runtime/python" ]; then
    copy_item "bin/tts_runtime/python" "$RESOURCES_DIR/server/tts/python"
    find "$RESOURCES_DIR/server/tts/python" -type d -name "__pycache__" -exec rm -rf {} + 2>/dev/null || true
    find "$RESOURCES_DIR/server/tts/python" -type f \( -name "*.pyc" -o -name "*.pyo" \) -delete 2>/dev/null || true
    if [ -d "$RESOURCES_DIR/server/tts/python/lib/python3.12/site-packages" ]; then
      find "$RESOURCES_DIR/server/tts/python/lib/python3.12/site-packages" -type d \( -name "tests" -o -name "test" \) -exec rm -rf {} + 2>/dev/null || true
    fi
    rm -rf "$RESOURCES_DIR/server/tts/python/include" "$RESOURCES_DIR/server/tts/python/share/man" "$RESOURCES_DIR/server/tts/python/share/doc" 2>/dev/null || true
    mkdir -p "$RESOURCES_DIR/server/ocr"
    ln -sfn "../tts/python" "$RESOURCES_DIR/server/ocr/python"
    echo "  - python (tts/ocr): $(du -sh "$RESOURCES_DIR/server/tts/python" | cut -f1 | xargs)"
else
    echo "  warn: bin/tts_runtime/python missing; run ./scripts/fetch_runtimes.sh (or pass --fetch-runtimes)" >&2
fi

# Bundled Maple MLX runtime built by scripts/build_maple_runtime.sh.
if [ -d "bin/maple_runtime" ] && [ -x "bin/maple_runtime/bin/python3" ]; then
    copy_item "bin/maple_runtime" "$RESOURCES_DIR/server/maple-mlx"
    echo "  - maple-mlx: $(du -sh "$RESOURCES_DIR/server/maple-mlx" | cut -f1 | xargs)"
else
    echo "  warn: bin/maple_runtime missing; run ./scripts/fetch_runtimes.sh (or pass --fetch-runtimes)" >&2
fi

SERVER_DEPS=$(node -e '
const fs=require("fs"), path=require("path");
const specs=new Set();
const walkServer=(dir)=>{
  const out=[];
  for (const ent of fs.readdirSync(dir,{withFileTypes:true})) {
    const full=path.join(dir,ent.name);
    if (ent.isDirectory()) out.push(...walkServer(full));
    else if (ent.name.endsWith(".js")) out.push(full);
  }
  return out;
};
for (const f of walkServer("server")) {
  const src=fs.readFileSync(f,"utf8");
  for (const m of src.matchAll(/(?:^|\n)\s*import\s+[^;\n]*?from\s*["\x27]([^"\x27]+)["\x27]/g)) {
    const s=m[1];
    if (s.startsWith(".")||s.startsWith("/")||s.startsWith("node:")) continue;
    specs.add(s.startsWith("@") ? s.split("/").slice(0,2).join("/") : s.split("/")[0]);
  }
  for (const m of src.matchAll(/\bimport\s*\(\s*["\x27]([^"\x27]+)["\x27]\s*\)/g)) {
    const s=m[1];
    if (s.startsWith(".")||s.startsWith("/")||s.startsWith("node:")) continue;
    specs.add(s.startsWith("@") ? s.split("/").slice(0,2).join("/") : s.split("/")[0]);
  }
  for (const m of src.matchAll(/\brequire\s*\(\s*["\x27]([^"\x27]+)["\x27]\s*\)/g)) {
    const s=m[1];
    if (s.startsWith(".")||s.startsWith("/")||s.startsWith("node:")) continue;
    specs.add(s.startsWith("@") ? s.split("/").slice(0,2).join("/") : s.split("/")[0]);
  }
}
const closure=new Set();
const walk=(name)=>{
  if (closure.has(name)) return;
  const p=path.join("node_modules",name,"package.json");
  if (!fs.existsSync(p)) return;
  closure.add(name);
  let meta={}; try{ meta=JSON.parse(fs.readFileSync(p,"utf8")); }catch(e){ return; }
  for (const d of Object.keys(meta.dependencies||{})) walk(d);
};
for (const s of specs) walk(s);
// Include optional sharp/libvips dependencies used by @huggingface/transformers.
for (const opt of ["sharp","@img/colour","@img/sharp-darwin-arm64","@img/sharp-libvips-darwin-arm64"]) closure.add(opt);
console.log([...closure].join(" "));
')

mkdir -p "$RESOURCES_DIR/node_modules"
DEP_COUNT=0
for dep in $SERVER_DEPS; do
    case "$dep" in
        adm-zip|global-agent|onnxruntime-web|@types/node|undici-types|type-fest) continue ;;
    esac
    if [ -d "node_modules/$dep" ]; then
        mkdir -p "$(dirname "$RESOURCES_DIR/node_modules/$dep")"
        copy_item "node_modules/$dep" "$RESOURCES_DIR/node_modules/$dep"
        DEP_COUNT=$((DEP_COUNT + 1))
    else
        echo "error: missing server dependency $dep (run npm install)" >&2
        exit 1
    fi
done
echo "  - node_modules: $DEP_COUNT packages"

# Keep only darwin/arm64 ONNX Runtime binaries and deduplicate dylib via symlink.
ORT_BIN="$RESOURCES_DIR/node_modules/onnxruntime-node/bin"
if [ -d "$ORT_BIN" ]; then
  for v in "$ORT_BIN"/napi-*; do
    for plat in "$v"/*; do
      for archdir in "$plat"/*; do
        case "$archdir" in
          */darwin/arm64) ;;
          *) safe_remove "$archdir" ;;
        esac
      done
      if [ -z "$(ls -A "$plat" 2>/dev/null)" ]; then
        safe_remove "$plat"
      fi
    done
  done
  DYLIB_DIR="$ORT_BIN/napi-v6/darwin/arm64"
  if [ -d "$DYLIB_DIR" ]; then
    MAIN=$(ls "$DYLIB_DIR"/libonnxruntime.1.*.dylib 2>/dev/null | head -n 1)
    if [ -n "$MAIN" ]; then
      rm -f "$DYLIB_DIR/libonnxruntime.1.dylib"
      ln -sf "$(basename "$MAIN")" "$DYLIB_DIR/libonnxruntime.1.dylib"
    fi
  fi
  echo "  - onnxruntime-node (arm64): $(du -sh "$RESOURCES_DIR/node_modules/onnxruntime-node" | cut -f1 | xargs)"
fi

TOK_DIR="$RESOURCES_DIR/node_modules/tokenizers"
if [ -d "$TOK_DIR" ]; then
  for f in "$TOK_DIR"/tokenizers.*.node; do
    case "$f" in
      *tokenizers.darwin-arm64.node) ;;
      *)
        if [ -e "$f" ]; then
          safe_remove "$f"
        fi
        ;;
    esac
  done
  echo "  - tokenizers (arm64): $(du -sh "$TOK_DIR" | cut -f1 | xargs)"
fi

safe_remove "$RESOURCES_DIR/node_modules/@img/sharp-wasm32"

echo "[4/4] Sign app bundle"
if [ -n "${CODESIGN_IDENTITY:-}" ]; then
    SIGNING_IDENTITY="$CODESIGN_IDENTITY"
    echo "  - identity: $SIGNING_IDENTITY"
else
    SIGNING_IDENTITY="-"
    echo "  - identity: ad-hoc (-)"
    if [ "$IS_CI" -eq 0 ] && security find-identity -p codesigning -v 2>/dev/null | grep -q "Apple Development"; then
        echo "  - tip: set CODESIGN_IDENTITY in .env.local to keep macOS permissions across local installs"
    fi
fi

CODESIGN_ARGS=(--force --deep --sign "$SIGNING_IDENTITY")
if [ -n "${SIGNING_KEYCHAIN:-}" ]; then
    CODESIGN_ARGS+=(--keychain "$SIGNING_KEYCHAIN")
fi
codesign "${CODESIGN_ARGS[@]}" "$APP_DIR"
touch "$APP_DIR"
echo "Built: $APP_DIR"

if [ "$VERIFY_BUNDLE" -eq 1 ]; then
    echo "[Verify] Running bundle verification"
    PYTHONDONTWRITEBYTECODE=1 python3 scripts/verify_bundle.py --app "$APP_DIR"
fi

if [ "$DO_INSTALL" -eq 1 ]; then
    safe_remove "/Applications/$BUNDLE_NAME"
    copy_item "$APP_DIR" "/Applications/$BUNDLE_NAME"
    echo "Installed: /Applications/$BUNDLE_NAME"
fi
