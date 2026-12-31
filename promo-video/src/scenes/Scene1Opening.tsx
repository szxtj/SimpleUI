import React from "react";
import { Easing, Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { WifiOff } from "lucide-react";
import { FONT_SANS, Locale, PALETTE, SCENES } from "../theme";
import { getCopy } from "../i18n";
import { HairlinePill, SceneStage } from "../components/Primitives";

export const Scene1Opening: React.FC<{ locale: Locale }> = ({ locale }) => {
  const frame = useCurrentFrame();
  const dur = SCENES.opening.duration; // 360 frames (6.0s)
  const t = getCopy(locale).s1;

  // Beat 1 (0..124f = 2.06s): Enlarged 92x92 offline badge + bold hook (ZERO slow driftScale!)
  const introIn = interpolate(frame, [0, 18], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const introOut = interpolate(frame, [100, 124], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const introY = interpolate(frame, [100, 124], [0, -14], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Beat 2 (122..360f = 3.96s): SimpleUI hero — pure translate/opacity entrances, rock-steady at scale(1) once landed!
  const ease = (start: number, len = 24) =>
    interpolate(frame, [start, start + len], [0, 1], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.out(Easing.cubic),
    });
  const iconP = ease(124, 26);
  const titleP = ease(140, 24);
  const subP = ease(154, 24);
  const specsP = ease(170, 24);

  return (
    <SceneStage duration={dur} fadeIn={6} fadeOut={14} dark={false}>
      {/* Beat 1: Enlarged Offline Emblem */}
      {frame < 130 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 28,
            opacity: introIn * introOut,
            transform: `translate(0, ${((1 - introIn) * 14 + introY).toFixed(3)}px)`,
          }}
        >
          <div
            style={{
              width: 96,
              height: 96,
              borderRadius: 26,
              backgroundColor: "rgba(255,255,255,0.92)",
              border: "1px solid rgba(255,255,255,0.95)",
              boxShadow: "0 20px 44px -10px rgba(24,32,48,0.16), 0 4px 12px rgba(24,32,48,0.06)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: PALETTE.lightInk,
            }}
          >
            <WifiOff size={44} strokeWidth={1.75} />
          </div>
          <div
            style={{
              fontFamily: FONT_SANS,
              fontSize: 68,
              fontWeight: 700,
              letterSpacing: "-0.038em",
              color: PALETTE.lightInk,
            }}
          >
            {t.hook}
          </div>
        </div>
      )}

      {/* Beat 2: SimpleUI Brand Reveal */}
      {frame >= 120 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              width: 180,
              height: 180,
              opacity: iconP,
              transform: iconP < 0.999 ? `translate(0, ${((1 - iconP) * 16).toFixed(3)}px)` : "none",
              marginBottom: 24,
              filter: "drop-shadow(0 24px 36px rgba(24,32,48,0.22))",
            }}
          >
            <Img src={staticFile("assets/icon.png")} style={{ width: "100%", height: "100%", objectFit: "contain" }} />
          </div>

          <div
            style={{
              fontFamily: FONT_SANS,
              fontSize: 96,
              fontWeight: 700,
              letterSpacing: "-0.045em",
              lineHeight: 1.04,
              color: PALETTE.lightInk,
              opacity: titleP,
              transform: titleP < 0.999 ? `translate(0, ${((1 - titleP) * 18).toFixed(3)}px)` : "none",
            }}
          >
            SimpleUI
          </div>

          <div
            style={{
              marginTop: 18,
              fontFamily: FONT_SANS,
              fontSize: 35,
              fontWeight: 500,
              letterSpacing: "-0.02em",
              color: PALETTE.lightMuted,
              opacity: subP,
              transform: subP < 0.999 ? `translate(0, ${((1 - subP) * 14).toFixed(3)}px)` : "none",
            }}
          >
            {t.subtitle}
          </div>

          <div
            style={{
              marginTop: 44,
              display: "flex",
              gap: 14,
              alignItems: "center",
              opacity: specsP,
              transform: specsP < 0.999 ? `translate(0, ${((1 - specsP) * 10).toFixed(3)}px)` : "none",
            }}
          >
            {t.pills.map((p, i) => (
              <HairlinePill key={p} mono={i < 2}>
                {p}
              </HairlinePill>
            ))}
          </div>
        </div>
      )}
    </SceneStage>
  );
};
