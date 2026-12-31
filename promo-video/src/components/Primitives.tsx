import React from "react";
import { Easing, interpolate, useCurrentFrame } from "remotion";
import { Check } from "lucide-react";
import { FONT_MONO, FONT_SANS, PALETTE, WALLPAPER_DAYLIGHT, WALLPAPER_TWILIGHT } from "../theme";

/**
 * Unified Top Editorial Header shared by EVERY content scene (Scenes 2–6).
 * Keeps title scale, visual weight, and vertical anchor 100% consistent across the whole video.
 */
export const TopStageHeader: React.FC<{
  title: string;
  subtitle: string;
  dark?: boolean;
  opacity?: number;
}> = ({ title, subtitle, dark = false, opacity = 1 }) => {
  return (
    <div
      style={{
        height: 118,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        opacity,
        flexShrink: 0,
      }}
    >
      <div
        style={{
          fontFamily: FONT_SANS,
          fontSize: 44,
          fontWeight: 700,
          letterSpacing: "-0.035em",
          lineHeight: 1.15,
          color: dark ? PALETTE.darkInk : PALETTE.lightInk,
        }}
      >
        {title}
      </div>
      <div
        style={{
          marginTop: 8,
          fontFamily: FONT_SANS,
          fontSize: 21,
          fontWeight: 450,
          letterSpacing: "-0.01em",
          color: dark ? PALETTE.darkMuted : PALETTE.lightMuted,
        }}
      >
        {subtitle}
      </div>
    </div>
  );
};

export const HairlinePill: React.FC<{
  children: React.ReactNode;
  dark?: boolean;
  mono?: boolean;
  active?: boolean;
  style?: React.CSSProperties;
}> = ({ children, dark = false, mono = false, active = false, style }) => {
  const bg = active
    ? dark
      ? "rgba(255,255,255,0.16)"
      : "#181B20"
    : dark
      ? "rgba(255,255,255,0.08)"
      : "rgba(255,255,255,0.75)";
  const fg = active
    ? "#FFFFFF"
    : dark
      ? "rgba(245,247,250,0.9)"
      : "#181B20";
  const border = active
    ? "transparent"
    : dark
      ? "rgba(255,255,255,0.14)"
      : "rgba(24,32,48,0.10)";

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: "8px 16px",
        borderRadius: 999,
        backgroundColor: bg,
        color: fg,
        border: `1px solid ${border}`,
        fontFamily: mono ? FONT_MONO : FONT_SANS,
        fontSize: mono ? 14 : 15,
        fontWeight: 500,
        letterSpacing: mono ? "0.01em" : "-0.01em",
        whiteSpace: "nowrap",
        ...style,
      }}
    >
      {children}
    </span>
  );
};

export const Keycap: React.FC<{
  label: string;
  pressed?: boolean;
  dark?: boolean;
  wide?: boolean;
}> = ({ label, pressed = false, dark = true, wide = false }) => {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        minWidth: wide ? 76 : 40,
        height: 38,
        padding: wide ? "0 15px" : "0 11px",
        borderRadius: 9,
        fontFamily: FONT_MONO,
        fontSize: 15,
        fontWeight: 600,
        color: dark ? "#F5F7FA" : "#181B20",
        background: pressed
          ? dark
            ? "#323A4A"
            : "#E2E6EE"
          : dark
            ? "linear-gradient(180deg, #2A3140 0%, #1D222D 100%)"
            : "linear-gradient(180deg, #FFFFFF 0%, #EEF0F4 100%)",
        border: dark
          ? "1px solid rgba(255,255,255,0.18)"
          : "1px solid rgba(24,32,48,0.14)",
        boxShadow: pressed
          ? "0 1px 0 rgba(0,0,0,0.4) inset"
          : dark
            ? "0 3px 0 #10141C, 0 8px 16px rgba(0,0,0,0.38)"
            : "0 3px 0 #CBD1DC, 0 6px 12px rgba(24,32,48,0.08)",
        transform: pressed ? "translate(0, 2px)" : "none",
      }}
    >
      {label}
    </span>
  );
};

/** Plan B Tactile Floating Window Card — consistent luminous rim & warm macOS depth shadow */
export const WindowCard: React.FC<{
  children: React.ReactNode;
  radius?: number;
  dark?: boolean;
  style?: React.CSSProperties;
}> = ({ children, radius = 22, dark = false, style }) => {
  return (
    <div
      style={{
        borderRadius: radius,
        overflow: "hidden",
        border: dark
          ? "1px solid rgba(255,255,255,0.14)"
          : "1px solid rgba(255,255,255,0.85)",
        boxShadow: dark
          ? "0 34px 82px -18px rgba(0,0,0,0.68), 0 10px 26px -8px rgba(0,0,0,0.45), 0 1px 0 rgba(255,255,255,0.10) inset"
          : "0 30px 72px -18px rgba(24,32,48,0.16), 0 6px 18px -6px rgba(24,32,48,0.07), 0 0 0 1px rgba(24,32,48,0.06)",
        backgroundColor: dark ? PALETTE.darkCardSolid : PALETTE.lightCardSolid,
        ...style,
      }}
    >
      {children}
    </div>
  );
};

export const TrafficLights: React.FC<{ style?: React.CSSProperties }> = ({ style }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 8, ...style }}>
    <span style={{ width: 12, height: 12, borderRadius: "50%", backgroundColor: "#FF5F57" }} />
    <span style={{ width: 12, height: 12, borderRadius: "50%", backgroundColor: "#FEBC2E" }} />
    <span style={{ width: 12, height: 12, borderRadius: "50%", backgroundColor: "#28C840" }} />
  </div>
);

/** Smooth toast pill (pure subpixel 2D translate + fade, zero jitter) */
export const SteadyToast: React.FC<{
  text: string;
  age: number;
  holdFrames?: number;
  bottom?: number;
  dark?: boolean;
}> = ({ text, age, holdFrames = 120, bottom = 32, dark = true }) => {
  if (age < 0 || age > holdFrames) return null;
  const enterT = interpolate(age, [0, 16], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const exitT = interpolate(age, [holdFrames - 18, holdFrames], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.in(Easing.cubic),
  });
  const dy = (1 - enterT) * 10;
  const opacity = Math.min(enterT, exitT);

  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom,
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
        zIndex: 45,
      }}
    >
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 10,
          padding: "11px 22px",
          borderRadius: 999,
          backgroundColor: dark ? "rgba(22, 26, 34, 0.96)" : "rgba(255, 255, 255, 0.97)",
          border: dark ? "1px solid rgba(255,255,255,0.16)" : "1px solid rgba(24,32,48,0.1)",
          color: dark ? "#FFFFFF" : "#181B20",
          fontFamily: FONT_SANS,
          fontSize: 15,
          fontWeight: 500,
          boxShadow: "0 14px 36px rgba(0,0,0,0.22)",
          transform: dy > 0.01 ? `translate(0, ${dy.toFixed(3)}px)` : "none",
          opacity,
        }}
      >
        <span
          style={{
            width: 20,
            height: 20,
            borderRadius: "50%",
            backgroundColor: PALETTE.accentEmerald,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <Check size={12} strokeWidth={2.8} color="#FFFFFF" />
        </span>
        <span>{text}</span>
      </div>
    </div>
  );
};

/**
 * Plan B Unified Scene Stage with opaque Daylight or Twilight macOS Wallpaper backdrop.
 * Inner content fades gracefully so Light <-> Dark scene cuts NEVER flash gray.
 */
export const SceneStage: React.FC<{
  duration: number;
  fadeIn?: number;
  fadeOut?: number;
  dark?: boolean;
  children: React.ReactNode;
}> = ({ duration, fadeIn = 12, fadeOut = 14, dark = false, children }) => {
  const frame = useCurrentFrame();
  const inOpacity =
    fadeIn > 0
      ? interpolate(frame, [0, fadeIn], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
      : 1;
  const outOpacity =
    fadeOut > 0
      ? interpolate(frame, [duration - fadeOut, duration], [1, 0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        })
      : 1;

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        background: dark ? WALLPAPER_TWILIGHT : WALLPAPER_DAYLIGHT,
        fontFamily: FONT_SANS,
        overflow: "hidden",
      }}
    >
      <div style={{ position: "absolute", inset: 0, opacity: Math.min(inOpacity, outOpacity) }}>
        {children}
      </div>
    </div>
  );
};

/** Pixel-locked macOS cursor mounted inside a target button (position: relative) */
export const AnchoredCursor: React.FC<{
  frame: number;
  enterFrame: number;
  clickFrame: number;
  exitFrame: number;
  fromX?: number;
  fromY?: number;
}> = ({ frame, enterFrame, clickFrame, exitFrame, fromX = 90, fromY = 75 }) => {
  if (frame < enterFrame || frame > exitFrame) return null;

  const approach = interpolate(frame, [enterFrame, clickFrame - 6], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const fadeIn = interpolate(frame, [enterFrame, enterFrame + 12], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const fadeOut = interpolate(frame, [exitFrame - 14, exitFrame], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const clickProgress =
    frame >= clickFrame && frame <= clickFrame + 16
      ? interpolate(frame, [clickFrame, clickFrame + 16], [0, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        })
      : 0;

  const dx = (1 - approach) * fromX;
  const dy = (1 - approach) * fromY;
  const pressScale = clickProgress > 0 ? 1 - Math.sin(clickProgress * Math.PI) * 0.15 : 1;

  return (
    <div
      style={{
        position: "absolute",
        left: "50%",
        top: "56%",
        pointerEvents: "none",
        zIndex: 80,
        opacity: Math.min(fadeIn, fadeOut),
        transform: `translate(${(dx - 3).toFixed(3)}px, ${(dy - 2).toFixed(3)}px)${
          pressScale !== 1 ? ` scale(${pressScale.toFixed(4)})` : ""
        }`,
        transformOrigin: "3px 2px",
        filter: "drop-shadow(0 3px 6px rgba(0,0,0,0.28))",
      }}
    >
      {clickProgress > 0 && clickProgress < 1 && (
        <div
          style={{
            position: "absolute",
            left: -12,
            top: -12,
            width: 30,
            height: 30,
            borderRadius: "50%",
            border: "2px solid rgba(37, 99, 235, 0.72)",
            transform: `scale(${(0.35 + clickProgress * 1.15).toFixed(3)})`,
            opacity: 1 - clickProgress,
          }}
        />
      )}
      <svg width="24" height="28" viewBox="0 0 24 28" fill="none">
        <path
          d="M3 2L3 22L8.4 16.9L12.1 25L15.1 23.6L11.4 15.6L18.5 15.6L3 2Z"
          fill="#181B20"
          stroke="#FFFFFF"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
};

export const getButtonPressScale = (frame: number, clickFrame: number): number => {
  if (frame < clickFrame || frame > clickFrame + 14) return 1;
  const t = interpolate(frame, [clickFrame, clickFrame + 14], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  return 1 - Math.sin(t * Math.PI) * 0.055;
};

export const MacCursor: React.FC<{
  x: number;
  y: number;
  clickProgress?: number;
  opacity?: number;
}> = ({ x, y, clickProgress = 0, opacity = 1 }) => {
  const scale = clickProgress > 0 ? 1 - Math.sin(clickProgress * Math.PI) * 0.15 : 1;
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        opacity,
        transform: `translate(${(x - 3).toFixed(3)}px, ${(y - 2).toFixed(3)}px)${
          scale !== 1 ? ` scale(${scale.toFixed(4)})` : ""
        }`,
        transformOrigin: "3px 2px",
        pointerEvents: "none",
        zIndex: 80,
        filter: "drop-shadow(0 3px 6px rgba(0,0,0,0.28))",
      }}
    >
      {clickProgress > 0 && clickProgress < 1 && (
        <div
          style={{
            position: "absolute",
            left: -12,
            top: -12,
            width: 30,
            height: 30,
            borderRadius: "50%",
            border: "2px solid rgba(37, 99, 235, 0.72)",
            transform: `scale(${(0.35 + clickProgress * 1.15).toFixed(3)})`,
            opacity: 1 - clickProgress,
          }}
        />
      )}
      <svg width="24" height="28" viewBox="0 0 24 28" fill="none">
        <path
          d="M3 2L3 22L8.4 16.9L12.1 25L15.1 23.6L11.4 15.6L18.5 15.6L3 2Z"
          fill="#181B20"
          stroke="#FFFFFF"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
};
