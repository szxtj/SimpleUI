#!/usr/bin/env python3
"""Verify a built SimpleUI.app bundle (version, localizations, signature, and minos <= target).

Shared by local builds (`./build_mac_app.sh --verify`), contributor builds, and CI (`release.yml`).
"""
import argparse
import json
import os
import subprocess
import sys
from pathlib import Path

# Optional acceleration kernel for Maple 20B-A1B; mlx_lm/models/maple.py catches ImportError
# on macOS 15 and falls back to stock MLX ops automatically.
ALLOW_OPTIONAL_26 = (
    "mlx_lm_maple/_maple_native.cpython-312-darwin.so",
)


def parse_version_tuple(raw: str) -> tuple[int, int]:
    parts = raw.strip().split(".")
    major = int(parts[0]) if parts and parts[0].isdigit() else 0
    minor = int(parts[1]) if len(parts) > 1 and parts[1].isdigit() else 0
    return (major, minor)


def read_plist_value(plist_path: Path, key: str) -> str:
    return subprocess.check_output(
        ["/usr/libexec/PlistBuddy", "-c", f"Print :{key}", str(plist_path)],
        text=True,
    ).strip()


def run_checked(cmd: list[str], label: str) -> None:
    res = subprocess.run(cmd, text=True, capture_output=True)
    if res.returncode != 0:
        print(f"ERROR: {label} failed:", file=sys.stderr)
        if res.stdout:
            print(res.stdout, file=sys.stderr)
        if res.stderr:
            print(res.stderr, file=sys.stderr)
        sys.exit(1)


def check_minos(app_dir: Path, max_minos: tuple[int, int]) -> tuple[int, tuple[int, int], list[tuple[str, str]]]:
    scan_roots = [
        app_dir / "Contents/MacOS",
        app_dir / "Contents/Resources/bin",
        app_dir / "Contents/Resources/node",
        app_dir / "Contents/Resources/llama",
        app_dir / "Contents/Resources/asr",
        app_dir / "Contents/Resources/node_modules",
        app_dir / "Contents/Resources/server/tts/python/lib/python3.12/site-packages/mlx",
        app_dir / "Contents/Resources/server/maple-mlx/lib/python3.12/site-packages/mlx",
        app_dir / "Contents/Resources/server/maple-mlx/lib/python3.12/site-packages/mlx_lm_maple",
    ]
    checked = 0
    highest = (0, 0)
    violations: list[tuple[str, str]] = []

    for root in scan_roots:
        if not root.is_dir():
            continue
        for dp, _, fns in os.walk(root):
            for fn in fns:
                fp = os.path.join(dp, fn)
                if os.path.islink(fp):
                    continue
                if not (fn.endswith((".dylib", ".so", ".node")) or os.access(fp, os.X_OK)):
                    continue
                try:
                    out = subprocess.check_output(["otool", "-l", fp], text=True, stderr=subprocess.DEVNULL)
                except Exception:
                    continue
                for line in out.splitlines():
                    if "minos " in line:
                        mv = line.split("minos ", 1)[1].strip()
                        vt = parse_version_tuple(mv)
                        checked += 1
                        rel = os.path.relpath(fp, app_dir)
                        if any(rel.endswith(allow) for allow in ALLOW_OPTIONAL_26):
                            break
                        if vt > highest:
                            highest = vt
                        if vt > max_minos:
                            violations.append((mv, rel))
                        break

    return checked, highest, violations


def main() -> None:
    parser = argparse.ArgumentParser(description="Verify built SimpleUI.app bundle")
    parser.add_argument("--app", default="build/SimpleUI.app", help="Path to SimpleUI.app")
    parser.add_argument("--version-file", default="version.json", help="Path to version.json")
    parser.add_argument("--max-minos", default="15.0", help="Maximum allowed macOS minos (default: 15.0)")
    parser.add_argument("--skip-signature", action="store_true", help="Skip codesign verification")
    parser.add_argument("--skip-minos", action="store_true", help="Skip minos binary scan")
    args = parser.parse_args()

    app_dir = Path(args.app)
    info_plist = app_dir / "Contents/Info.plist"
    if not info_plist.is_file():
        print(f"ERROR: missing {info_plist}", file=sys.stderr)
        sys.exit(1)

    version_meta = json.loads(Path(args.version_file).read_text(encoding="utf-8"))
    expected_version = str(version_meta["version"])
    expected_build = str(version_meta["build"])

    short_ver = read_plist_value(info_plist, "CFBundleShortVersionString")
    build_ver = read_plist_value(info_plist, "CFBundleVersion")
    if short_ver != expected_version or build_ver != expected_build:
        print(
            f"ERROR: bundle version mismatch: got {short_ver} ({build_ver}), "
            f"expected {expected_version} ({expected_build})",
            file=sys.stderr,
        )
        sys.exit(1)
    print(f"  ✓ Version OK: {short_ver} (build {build_ver})")

    plists = [
        info_plist,
        app_dir / "Contents/Resources/en.lproj/InfoPlist.strings",
        app_dir / "Contents/Resources/zh-Hans.lproj/InfoPlist.strings",
    ]
    for p in plists:
        if not p.is_file():
            print(f"ERROR: missing localization/plist file: {p}", file=sys.stderr)
            sys.exit(1)
    run_checked(["plutil", "-lint", *[str(p) for p in plists]], "plutil -lint")
    print("  ✓ Info.plist & en/zh-Hans InfoPlist.strings OK")

    if not args.skip_signature:
        run_checked(["codesign", "--verify", "--deep", "--strict", str(app_dir)], "codesign verify")
        info = subprocess.run(["codesign", "-dvv", str(app_dir)], text=True, capture_output=True)
        auth = next((l.strip() for l in info.stderr.splitlines() if l.startswith("Authority=")), "Authority=(ad-hoc)")
        dr = subprocess.run(["codesign", "-d", "-r", "-", str(app_dir)], text=True, capture_output=True)
        dr_line = next((l.strip() for l in (dr.stdout + "\n" + dr.stderr).splitlines() if l.startswith("designated =>")), "")
        print(f"  ✓ Code signature verified (--deep --strict) · {auth}")
        if dr_line:
            print(f"    {dr_line}")

    if not args.skip_minos:
        max_minos = parse_version_tuple(args.max_minos)
        checked, highest, violations = check_minos(app_dir, max_minos)
        if violations:
            print(f"ERROR: bundled binaries with minos > {args.max_minos} found:", file=sys.stderr)
            for mv, rel in violations:
                print(f"  - minos={mv}  {rel}", file=sys.stderr)
            sys.exit(1)
        print(f"  ✓ minos OK: scanned {checked} Mach-O binaries (max required={highest[0]}.{highest[1]} <= {args.max_minos})")

    print(f"✅ Bundle verified: {app_dir}")


if __name__ == "__main__":
    main()
