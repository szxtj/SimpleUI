// Prepares promo-video/public/assets/ from repo sources and procedural audio synthesis.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const promoRoot = path.resolve(scriptDir, "..");
const repoRoot = path.resolve(promoRoot, "..");
const assetsDir = path.join(promoRoot, "public", "assets");
const docsAssetsDir = path.join(repoRoot, "docs", "assets");
const iconSrc = path.join(repoRoot, "public", "icon.png");
const wavPath = path.join(assetsDir, "soundtrack.wav");
const m4aPath = path.join(assetsDir, "soundtrack.m4a");

fs.mkdirSync(assetsDir, { recursive: true });

// 1. Sync screenshots from docs/assets/
let copied = 0;
for (const entry of fs.readdirSync(docsAssetsDir)) {
  if (!entry.endsWith(".png")) continue;
  fs.copyFileSync(path.join(docsAssetsDir, entry), path.join(assetsDir, entry));
  copied++;
}

// 2. Sync app icon from public/icon.png
if (fs.existsSync(iconSrc)) {
  fs.copyFileSync(iconSrc, path.join(assetsDir, "icon.png"));
  copied++;
}
console.log(`Synced ${copied} image assets into public/assets/`);

// 3. Ensure soundtrack.m4a exists (synthesized procedurally via generate_audio.mjs)
const forceAudio = process.argv.includes("--force-audio");
if (forceAudio || !fs.existsSync(m4aPath)) {
  execFileSync(process.execPath, [path.join(scriptDir, "generate_audio.mjs")], {
    cwd: promoRoot,
    stdio: "inherit",
  });
  try {
    execFileSync("afconvert", ["-f", "m4af", "-d", "aac", "-b", "256000", wavPath, m4aPath], {
      stdio: "inherit",
    });
  } catch {
    execFileSync("ffmpeg", ["-y", "-i", wavPath, "-c:a", "aac", "-b:a", "256k", m4aPath], {
      stdio: "inherit",
    });
  }
  if (fs.existsSync(wavPath)) {
    fs.unlinkSync(wavPath);
  }
  console.log(`Encoded ${m4aPath} (temporary WAV removed)`);
} else {
  console.log(`Soundtrack ready: ${m4aPath}`);
}
