import React from "react";
import { Easing, Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { FONT_MONO, FONT_SANS, Locale, PALETTE, SCENES } from "../theme";
import { getCopy } from "../i18n";
import { HairlinePill, SceneStage } from "../components/Primitives";

export const Scene7Closing: React.FC<{ locale: Locale }> = ({ locale }) => {
  const frame = useCurrentFrame();
  const dur = SCENES.closing.duration; // 288 frames (4.8s)
  const t = getCopy(locale).s7;

  const ease = (start: number, len = 24) =>
    interpolate(frame, [start, start + len], [0, 1], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.out(Easing.cubic),
    });

  const iconP = ease(6, 26);
  const titleP = ease(20, 24);
  const subP = ease(34, 24);
  const metaP = ease(48, 24);

  return (
    <SceneStage duration={dur} fadeIn={14} fadeOut={26} dark={false}>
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
            width: 176,
            height: 176,
            opacity: iconP,
            transform: iconP < 0.999 ? `translate(0, ${((1 - iconP) * 14).toFixed(3)}px)` : "none",
            marginBottom: 22,
            filter: "drop-shadow(0 24px 36px rgba(24,32,48,0.22))",
          }}
        >
          <Img src={staticFile("assets/icon.png")} style={{ width: "100%", height: "100%", objectFit: "contain" }} />
        </div>

        <div
          style={{
            fontFamily: FONT_SANS,
            fontSize: 88,
            fontWeight: 700,
            letterSpacing: "-0.045em",
            lineHeight: 1.05,
            color: PALETTE.lightInk,
            opacity: titleP,
            transform: titleP < 0.999 ? `translate(0, ${((1 - titleP) * 16).toFixed(3)}px)` : "none",
          }}
        >
          SimpleUI
        </div>

        <div
          style={{
            marginTop: 18,
            fontFamily: FONT_SANS,
            fontSize: 33,
            fontWeight: 500,
            letterSpacing: "-0.02em",
            color: PALETTE.lightMuted,
            opacity: subP,
            transform: subP < 0.999 ? `translate(0, ${((1 - subP) * 12).toFixed(3)}px)` : "none",
          }}
        >
          {t.tagline}
        </div>

        <div
          style={{
            marginTop: 44,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 20,
            opacity: metaP,
            transform: metaP < 0.999 ? `translate(0, ${((1 - metaP) * 10).toFixed(3)}px)` : "none",
          }}
        >
          <div style={{ display: "flex", gap: 12 }}>
            {t.pills.map((p, i) => (
              <HairlinePill key={p} mono={i !== 2}>
                {p}
              </HairlinePill>
            ))}
          </div>
          <div
            style={{
              fontFamily: FONT_MONO,
              fontSize: 18,
              fontWeight: 600,
              color: PALETTE.lightInk,
              letterSpacing: "0.02em",
            }}
          >
            github.com/szxtj/SimpleUI
          </div>
        </div>
      </div>
    </SceneStage>
  );
};
