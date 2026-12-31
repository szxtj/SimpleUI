// v5 Plan B — Tactile macOS Wallpaper Studio (Warm Daylight Mist <-> Morandi Twilight Indigo)
// 79.2s (33 bars @ 100 BPM = 4752 frames @ 60fps) · Unified top-header typography & zero jitter

export type Locale = "zh" | "en";

export const FPS = 60;
export const WIDTH = 1920;
export const HEIGHT = 1080;

export const BAR = 144; // 2.4s @ 100 BPM

export const SCENES = {
  opening: { from: 0, duration: 360 },          // 0..360     (0.0s – 6.0s)   2.5 bars
  studio: { from: 360, duration: 792 },         // 360..1152  (6.0s – 19.2s)  5.5 bars
  wordExport: { from: 1152, duration: 864 },    // 1152..2016 (19.2s – 33.6s) 6.0 bars
  floating: { from: 2016, duration: 1080 },     // 2016..3096 (33.6s – 51.6s) 7.5 bars
  workspaces: { from: 3096, duration: 648 },    // 3096..3744 (51.6s – 62.4s) 4.5 bars
  arch: { from: 3744, duration: 720 },          // 3744..4464 (62.4s – 74.4s) 5.0 bars (4.8s live 2x2 + 7.2s 16GB engine)
  closing: { from: 4464, duration: 288 },       // 4464..4752 (74.4s – 79.2s) 2.0 bars
} as const;

export const TOTAL_FRAMES = 4752; // 79.2s exact

export const FONT_SANS =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Hiragino Sans GB", "Helvetica Neue", sans-serif';

export const FONT_MONO =
  '"SF Mono", ui-monospace, Menlo, Monaco, "Cascadia Mono", monospace';

// Plan B Unified Tactile Wallpapers (same cool-mist top-left + warm-sand bottom-right lighting!)
export const WALLPAPER_DAYLIGHT =
  "radial-gradient(ellipse 85% 75% at 22% 18%, #E2E9F2 0%, transparent 60%), radial-gradient(ellipse 80% 70% at 82% 80%, #EFE6DA 0%, transparent 62%), linear-gradient(135deg, #ECEFF4 0%, #F3EFE8 100%)";

export const WALLPAPER_TWILIGHT =
  "radial-gradient(ellipse 85% 75% at 20% 18%, #1F2838 0%, transparent 62%), radial-gradient(ellipse 80% 70% at 82% 80%, #27222B 0%, transparent 62%), linear-gradient(135deg, #131720 0%, #191D26 100%)";

export const PALETTE = {
  // Daylight tokens (Plan B)
  lightBg: "#EEF0F3",
  lightSurface: "rgba(255, 255, 255, 0.92)",
  lightCardSolid: "#FFFFFF",
  lightInner: "rgba(244, 246, 249, 0.95)",
  lightInk: "#181B20",
  lightMuted: "#545B66",
  lightSubtle: "#7B8390",
  lightBorder: "rgba(24, 32, 48, 0.09)",

  // Twilight tokens (Plan B companion)
  darkBg: "#131720",
  darkSurface: "rgba(24, 28, 36, 0.94)",
  darkCardSolid: "#181C24",
  darkInner: "rgba(32, 37, 48, 0.92)",
  darkInk: "#F5F7FA",
  darkMuted: "#A5AEBC",
  darkSubtle: "#727B8A",
  darkBorder: "rgba(255, 255, 255, 0.12)",

  // Restrained accents
  accentBlue: "#2563EB",
  accentSky: "#0EA5E9",
  accentEmerald: "#10B981",
  accentAmber: "#D97706",
} as const;

export const SPRING_CALM = { damping: 30, stiffness: 135, mass: 1 };
