import React from "react";
import { Easing, Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { Check, Mic, ScanText } from "lucide-react";
import { FONT_MONO, Locale, PALETTE, SCENES } from "../theme";
import { getCopy } from "../i18n";
import { HairlinePill, Keycap, SceneStage, SteadyToast, TopStageHeader, TrafficLights, WindowCard } from "../components/Primitives";

export const Scene4Floating: React.FC<{ locale: Locale }> = ({ locale }) => {
  const frame = useCurrentFrame();
  const dur = SCENES.floating.duration; // 1080 frames (18.0s)
  const t = getCopy(locale).s4;

  const beat = frame < 288 ? 0 : frame < 552 ? 1 : frame < 852 ? 2 : 3;
  const beatStart = beat === 0 ? 0 : beat === 1 ? 288 : beat === 2 ? 552 : 852;
  const beatLen = beat === 0 ? 288 : beat === 1 ? 264 : beat === 2 ? 300 : 228;
  const local = frame - beatStart;

  const enterP = interpolate(local, [0, 18], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const exitP =
    beat < 3
      ? interpolate(local, [beatLen - 16, beatLen], [1, 0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        })
      : 1;
  const beatOpacity = Math.min(enterP, exitP);

  const enChars = Math.floor(
    interpolate(local, [12, 128], [0, t.subEn.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
  );
  const zhChars = Math.floor(
    interpolate(local, [96, 198], [0, t.subZh.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
  );
  const satActive = local >= 92 && local <= 160;

  const holdingCmd = local >= 14 && local < 156;
  const voiceReleased = local >= 156;
  const voiceChars = Math.floor(
    interpolate(local, [24, 146], [0, t.voiceText.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
  );
  const pastedInEditor = local >= 166;
  const pasteFade = interpolate(local, [166, 182], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  const ocrMarquee = interpolate(local, [34, 86], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const ocrScanY = interpolate(local, [92, 144], [0, 100], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.quad),
  });
  const ocrDone = interpolate(local, [148, 168], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });

  const spotP = interpolate(local, [6, 28], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });

  const blink = Math.floor(frame / 18) % 2 === 0 ? 1 : 0;

  return (
    <SceneStage duration={dur} fadeIn={12} fadeOut={14} dark>
      {/* Subtle macOS Top Menu Bar */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: 36,
          backgroundColor: "rgba(22, 26, 35, 0.82)",
          borderBottom: "1px solid rgba(255,255,255,0.08)",
          padding: "0 24px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          fontSize: 13,
          color: "rgba(245,247,250,0.8)",
          zIndex: 20,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <span style={{ fontWeight: 700, color: "#FFFFFF" }}></span>
          <span style={{ fontWeight: 600, color: "#FFFFFF" }}>SimpleUI</span>
          <span style={{ opacity: 0.65 }}>{t.menuSuite}</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 14, fontFamily: FONT_MONO, fontSize: 12 }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <span style={{ width: 6, height: 6, borderRadius: "50%", backgroundColor: PALETTE.accentEmerald }} />
            {t.menuStatus[beat]}
          </span>
          <span style={{ opacity: 0.6 }}>{t.menuOffline}</span>
        </div>
      </div>

      {/* Unified Top Header + Center Stage */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          padding: "54px 96px 52px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "space-between",
          opacity: beatOpacity,
        }}
      >
        <TopStageHeader title={t.topTitles[beat].t} subtitle={t.topTitles[beat].s} dark />

        <div style={{ flex: 1, width: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
          {/* BEAT 0: Live Streaming Bilingual Subtitles */}
          {beat === 0 && (
            <div style={{ width: 1440, display: "flex", flexDirection: "column", alignItems: "center", gap: 32 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 20,
                  padding: "14px 26px",
                  borderRadius: 16,
                  backgroundColor: "rgba(255,255,255,0.05)",
                  border: "1px solid rgba(255,255,255,0.1)",
                }}
              >
                <span style={{ fontSize: 15, fontWeight: 500, color: PALETTE.darkInk }}>{t.subAudioLabel}</span>
                <div style={{ display: "flex", alignItems: "center", gap: 3, height: 24 }}>
                  {Array.from({ length: 18 }).map((_, i) => {
                    const active = local >= 10 && local <= 195;
                    const scaleY = active ? 0.25 + Math.abs(Math.sin(frame * 0.24 + i * 0.7)) * 0.75 : 0.18;
                    return (
                      <span
                        key={i}
                        style={{
                          width: 3,
                          height: 22,
                          borderRadius: 2,
                          backgroundColor: i % 3 === 0 ? PALETTE.accentSky : "rgba(255,255,255,0.38)",
                          transform: `scaleY(${scaleY.toFixed(3)})`,
                        }}
                      />
                    );
                  })}
                </div>
                <span
                  style={{
                    fontFamily: FONT_MONO,
                    fontSize: 12,
                    padding: "4px 10px",
                    borderRadius: 999,
                    backgroundColor: satActive ? "rgba(14,165,233,0.18)" : "rgba(255,255,255,0.06)",
                    color: satActive ? "#38BDF8" : PALETTE.darkMuted,
                  }}
                >
                  {t.subSatBadge}
                </span>
              </div>

              <div
                style={{
                  width: 1360,
                  height: 332,
                  borderRadius: 24,
                  backgroundColor: "rgba(26, 30, 39, 0.94)",
                  border: "1px solid rgba(255,255,255,0.16)",
                  boxShadow: "0 36px 80px rgba(0,0,0,0.62)",
                  padding: "32px 44px 36px",
                  boxSizing: "border-box",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 22 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span style={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: PALETTE.accentEmerald }} />
                    <span style={{ fontSize: 17, fontWeight: 600, color: "#FFFFFF" }}>{t.subDir}</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <span
                      style={{
                        padding: "5px 14px",
                        borderRadius: 8,
                        backgroundColor: "rgba(255,255,255,0.12)",
                        color: "#FFFFFF",
                        fontSize: 14,
                        fontWeight: 500,
                      }}
                    >
                      {t.subMode}
                    </span>
                    <span style={{ fontFamily: FONT_MONO, fontSize: 13, color: PALETTE.darkMuted }}>
                      R2T2 Q8_0 · Index-Translate-2B
                    </span>
                  </div>
                </div>

                <div style={{ fontSize: 27, lineHeight: 1.48, color: "rgba(245,247,250,0.68)", height: 88, overflow: "hidden" }}>
                  {t.subEn.slice(0, enChars)}
                </div>

                <div
                  style={{
                    marginTop: 14,
                    fontSize: 38,
                    fontWeight: 600,
                    lineHeight: 1.4,
                    color: "#FFFFFF",
                    letterSpacing: "-0.02em",
                    height: 112,
                    overflow: "hidden",
                  }}
                >
                  {t.subZh.slice(0, zhChars)}
                </div>
              </div>
            </div>
          )}

          {/* BEAT 1: Global Voice Dictation */}
          {beat === 1 && (
            <div style={{ width: 1320, display: "flex", flexDirection: "column", alignItems: "center", gap: 30 }}>
              <WindowCard dark radius={22} style={{ width: 1080, height: 320, padding: "22px 30px", display: "flex", flexDirection: "column" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingBottom: 16, borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                    <TrafficLights />
                    <span style={{ fontFamily: FONT_MONO, fontSize: 13, color: PALETTE.darkMuted }}>{t.voiceWinTitle}</span>
                  </div>
                  <span style={{ fontFamily: FONT_MONO, fontSize: 12, color: PALETTE.darkSubtle }}>{t.voiceWinHint}</span>
                </div>

                <div style={{ flex: 1, paddingTop: 28, fontSize: 24, lineHeight: 1.65, color: PALETTE.darkMuted }}>
                  <div>{t.voicePrefix}</div>
                  <div style={{ marginTop: 8, color: "#FFFFFF", fontWeight: 500 }}>
                    {pastedInEditor ? <span style={{ opacity: pasteFade }}>{t.voiceText}</span> : null}
                    <span
                      style={{
                        display: "inline-block",
                        width: 2.5,
                        height: 26,
                        backgroundColor: PALETTE.accentSky,
                        marginLeft: 2,
                        verticalAlign: "text-bottom",
                        opacity: blink,
                      }}
                    />
                  </div>
                </div>
              </WindowCard>

              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
                  <Keycap label={t.voiceKey} wide pressed={holdingCmd} />
                  <div
                    style={{
                      width: 312,
                      height: 74,
                      borderRadius: 37,
                      background: voiceReleased
                        ? "linear-gradient(180deg, #34D399 0%, #10B981 100%)"
                        : "linear-gradient(180deg, #4ADE80 0%, #16A34A 100%)",
                      boxShadow: "0 20px 50px rgba(16,185,129,0.28), 0 1px 0 rgba(255,255,255,0.35) inset",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 22,
                    }}
                  >
                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      {[0, 1, 2, 3].map((d) => {
                        const s = holdingCmd ? 0.65 + Math.abs(Math.sin(local * 0.3 + d * 1.1)) * 0.7 : 0.6;
                        return (
                          <span
                            key={d}
                            style={{
                              width: 8,
                              height: 8,
                              borderRadius: "50%",
                              backgroundColor: "#FFFFFF",
                              opacity: voiceReleased ? 0.35 : 0.9,
                              transform: `scale(${s.toFixed(3)})`,
                            }}
                          />
                        );
                      })}
                    </div>

                    <div
                      style={{
                        width: 46,
                        height: 46,
                        borderRadius: "50%",
                        border: "2px solid rgba(255,255,255,0.88)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "#FFFFFF",
                      }}
                    >
                      {voiceReleased ? <Check size={23} strokeWidth={2.6} /> : <Mic size={21} />}
                    </div>

                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      {[0, 1, 2, 3].map((d) => {
                        const s = holdingCmd ? 0.65 + Math.abs(Math.sin(local * 0.3 + (3 - d) * 1.1 + 0.5)) * 0.7 : 0.6;
                        return (
                          <span
                            key={d}
                            style={{
                              width: 8,
                              height: 8,
                              borderRadius: "50%",
                              backgroundColor: "#FFFFFF",
                              opacity: voiceReleased ? 0.35 : 0.9,
                              transform: `scale(${s.toFixed(3)})`,
                            }}
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    width: 640,
                    height: 54,
                    borderRadius: 14,
                    backgroundColor: "rgba(30, 35, 46, 0.94)",
                    border: "1px solid rgba(255,255,255,0.14)",
                    fontSize: 19,
                    color: "#FFFFFF",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    padding: "0 20px",
                  }}
                >
                  {voiceReleased
                    ? `${t.voicePastedPrefix}${t.voiceText}`
                    : t.voiceText.slice(0, Math.max(1, voiceChars))}
                </div>
              </div>
            </div>
          )}

          {/* BEAT 2: Quick Translate (⌥⇧Space) + Screen Capture OCR (⌘⇧2) */}
          {beat === 2 && (
            <div style={{ width: 1640, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 40, alignItems: "center" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <div>
                    <div style={{ fontSize: 26, fontWeight: 600, color: PALETTE.darkInk, letterSpacing: "-0.02em" }}>
                      {t.transTitle}
                    </div>
                    <div style={{ fontSize: 15, color: PALETTE.darkMuted, marginTop: 3 }}>{t.transSub}</div>
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    <Keycap label="⌥" pressed={local >= 10 && local <= 38} />
                    <Keycap label="⇧" pressed={local >= 10 && local <= 38} />
                    <Keycap label="Space" wide pressed={local >= 10 && local <= 38} />
                  </div>
                </div>

                <WindowCard dark radius={22} style={{ height: 480, padding: 12, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <Img src={staticFile(t.transImg)} style={{ width: "100%", height: "100%", objectFit: "contain" }} />
                </WindowCard>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <div>
                    <div style={{ fontSize: 26, fontWeight: 600, color: PALETTE.darkInk, letterSpacing: "-0.02em" }}>
                      {t.ocrTitle}
                    </div>
                    <div style={{ fontSize: 15, color: PALETTE.darkMuted, marginTop: 3 }}>{t.ocrSub}</div>
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    <Keycap label="⌘" pressed={local >= 24 && local <= 54} />
                    <Keycap label="⇧" pressed={local >= 24 && local <= 54} />
                    <Keycap label="2" pressed={local >= 24 && local <= 54} />
                  </div>
                </div>

                <WindowCard
                  dark
                  radius={22}
                  style={{
                    height: 480,
                    padding: 28,
                    position: "relative",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "flex-end", fontFamily: FONT_MONO, fontSize: 12, color: PALETTE.darkMuted }}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                      <ScanText size={14} /> PaddleOCR-VL 1.6 (8-bit)
                    </span>
                  </div>

                  <div style={{ backgroundColor: "#FAFAFC", borderRadius: 14, padding: "24px 28px", color: "#181B20", position: "relative" }}>
                    <div style={{ fontSize: 12, fontFamily: FONT_MONO, color: "#7B8390", marginBottom: 8 }}>
                      SECTION 3.2 — SCALED DOT-PRODUCT ATTENTION
                    </div>
                    <div style={{ fontSize: 16, lineHeight: 1.6 }}>For queries Q, keys K, and values V of dimension d_k:</div>
                    <div
                      style={{
                        margin: "14px 0",
                        padding: "14px 18px",
                        borderRadius: 10,
                        backgroundColor: "#F2F4F8",
                        fontFamily: "Georgia, serif",
                        fontStyle: "italic",
                        fontSize: 22,
                        textAlign: "center",
                      }}
                    >
                      Attention(Q, K, V) = softmax( QKᵀ / √dₖ ) V
                    </div>

                    <div
                      style={{
                        position: "absolute",
                        left: 16,
                        top: 44,
                        right: 16,
                        bottom: 14,
                        border: "1.5px solid #2563EB",
                        backgroundColor: "rgba(37, 99, 235, 0.06)",
                        borderRadius: 6,
                        overflow: "hidden",
                        transformOrigin: "top left",
                        transform: `scale(${ocrMarquee.toFixed(4)})`,
                        opacity: ocrMarquee > 0.02 ? 1 : 0,
                      }}
                    >
                      <div
                        style={{
                          position: "absolute",
                          right: 8,
                          bottom: 5,
                          fontFamily: FONT_MONO,
                          fontSize: 11,
                          color: "#2563EB",
                          backgroundColor: "rgba(255,255,255,0.92)",
                          padding: "1px 6px",
                          borderRadius: 4,
                        }}
                      >
                        542 × 188
                      </div>
                      {local >= 92 && local <= 146 && (
                        <div
                          style={{
                            position: "absolute",
                            left: 0,
                            right: 0,
                            top: 0,
                            height: 2,
                            backgroundColor: "#2563EB",
                            transform: `translate(0, ${(ocrScanY * 1.48).toFixed(2)}px)`,
                          }}
                        />
                      )}
                    </div>
                  </div>

                  <div
                    style={{
                      opacity: ocrDone,
                      transform: ocrDone < 0.999 ? `translate(0, ${((1 - ocrDone) * 8).toFixed(3)}px)` : "none",
                      padding: "12px 16px",
                      borderRadius: 12,
                      backgroundColor: "rgba(255,255,255,0.06)",
                      border: "1px solid rgba(255,255,255,0.12)",
                      fontFamily: FONT_MONO,
                      fontSize: 13,
                      color: "#E5E8EE",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {"$$\\text{Attention}(Q,K,V)=\\text{softmax}\\left(\\frac{QK^\\top}{\\sqrt{d_k}}\\right)V$$"}
                  </div>

                  <SteadyToast text={t.ocrToast} age={local - 148} holdFrames={140} bottom={84} />
                </WindowCard>
              </div>
            </div>
          )}

          {/* BEAT 3: Spotlight Quick Ask (⌥ Space) */}
          {beat === 3 && (
            <div
              style={{
                width: 1480,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 60,
                transform: spotP < 0.999 ? `translate(0, ${((1 - spotP) * 14).toFixed(3)}px)` : "none",
              }}
            >
              <div style={{ width: 470 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 22 }}>
                  <Keycap label="⌥ Option" wide pressed={local >= 8 && local <= 38} />
                  <span style={{ color: PALETTE.darkMuted, fontSize: 18 }}>+</span>
                  <Keycap label="Space" wide pressed={local >= 8 && local <= 38} />
                </div>
                <div style={{ fontSize: 38, fontWeight: 600, color: PALETTE.darkInk, letterSpacing: "-0.025em", lineHeight: 1.18 }}>
                  {t.spotTitle}
                </div>
                <div style={{ marginTop: 14, fontSize: 19, lineHeight: 1.65, color: PALETTE.darkMuted }}>{t.spotDesc}</div>
                <div style={{ display: "flex", gap: 10, marginTop: 24, flexWrap: "wrap" }}>
                  {t.spotPills.map((p) => (
                    <HairlinePill key={p} dark>
                      {p}
                    </HairlinePill>
                  ))}
                </div>
              </div>

              <div
                style={{
                  width: 940,
                  height: 590,
                  borderRadius: 22,
                  overflow: "hidden",
                  filter: "drop-shadow(0 32px 64px rgba(0,0,0,0.65))",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Img src={staticFile(t.spotImg)} style={{ width: "100%", height: "100%", objectFit: "contain" }} />
              </div>
            </div>
          )}
        </div>
      </div>
    </SceneStage>
  );
};
