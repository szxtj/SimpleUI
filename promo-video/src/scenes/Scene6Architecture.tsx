import React from "react";
import { Easing, interpolate, useCurrentFrame } from "remotion";
import { Check, Cpu, HardDrive, Layers, Volume2 } from "lucide-react";
import { FONT_MONO, Locale, PALETTE, SCENES, WALLPAPER_DAYLIGHT, WALLPAPER_TWILIGHT } from "../theme";
import { getCopy } from "../i18n";
import { AnchoredCursor, getButtonPressScale, SceneStage, TopStageHeader, WindowCard } from "../components/Primitives";

const PILLAR_ICONS = [Cpu, Layers, HardDrive];

export const Scene6Architecture: React.FC<{ locale: Locale }> = ({ locale }) => {
  const frame = useCurrentFrame();
  const dur = SCENES.arch.duration; // 720 frames (12.0s = 288f Live 2x2 Demos + 432f 16GB Architecture)
  const splitFrame = 288; // 4.8s live 2x2 real-action demos, then 7.2s 16GB Memory Engine
  const t = getCopy(locale).s6;

  const isArch = frame >= splitFrame;
  const local = isArch ? frame - splitFrame : frame;

  const demoOut = interpolate(frame, [splitFrame - 16, splitFrame], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const archIn = interpolate(frame, [splitFrame, splitFrame + 18], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });

  // --- PART A: Live 2x2 Real-Action Micro Demos (0..288f = 4.8s, Plan B Daylight Wallpaper!) ---
  // Demo 1 (Mermaid): Nodes light up 0->1->2->3, then copy HD badge turns emerald
  const mStep = Math.min(4, Math.floor(Math.max(0, frame - 20) / 36));
  const mCopied = frame >= 186;

  // Demo 2 (Pyodide): Pixel-locked cursor clicks ▶ Run at frame 104 -> output pops cleanly!
  const pyClick = 104;
  const pyScale = getButtonPressScale(frame, pyClick);
  const pyOutP = interpolate(frame, [112, 132], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });

  // Demo 3 (Qwen3-TTS): Reads part 1 -> visibly SKIPS formula -> reads part 2!
  const ttsPhase = frame < 130 ? 1 : frame < 156 ? 0 : 2;

  // Demo 4 (Markdown Editor): Switches Edit -> Split -> Read!
  const mdMode = frame < 95 ? 0 : frame < 205 ? 1 : 2;

  // --- PART B: 16 GB Unified Memory Lifecycle (432 frames = 7.2s, Plan B Twilight Wallpaper!) ---
  const phase = local < 104 ? 0 : local < 292 ? 1 : 2;
  const memChat =
    interpolate(local, [94, 146], [0, 5.4], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.inOut(Easing.cubic),
    }) -
    interpolate(local, [290, 344], [0, 5.4], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.inOut(Easing.cubic),
    });
  const memShared =
    interpolate(local, [120, 168], [0, 1.3], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.inOut(Easing.cubic),
    }) -
    interpolate(local, [282, 332], [0, 1.3], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.inOut(Easing.cubic),
    });
  const memBase = 0.2;
  const totalMem = memBase + memChat + memShared;

  return (
    <SceneStage duration={dur} fadeIn={12} fadeOut={14} dark={isArch}>
      {/* PART A: Plan B Daylight Live 2x2 Real-Action Demos (Zero AI-slop icon cards!) */}
      {!isArch && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: WALLPAPER_DAYLIGHT,
            padding: "36px 96px 52px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            opacity: demoOut,
          }}
        >
          <TopStageHeader title={t.topTitleLive4} subtitle={t.topSubLive4} dark={false} />

          <div
            style={{
              flex: 1,
              marginTop: 18,
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gridTemplateRows: "1fr 1fr",
              gap: 26,
            }}
          >
            {/* Grid 1: Mermaid Live Flowchart Rendering */}
            <WindowCard radius={22} style={{ padding: "24px 28px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <span style={{ fontSize: 20, fontWeight: 600, color: PALETTE.lightInk }}>{t.demo1Title}</span>
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    fontFamily: FONT_MONO,
                    fontSize: 12,
                    fontWeight: 600,
                    padding: "5px 12px",
                    borderRadius: 8,
                    backgroundColor: mCopied ? "rgba(16,185,129,0.14)" : "rgba(37,99,235,0.10)",
                    color: mCopied ? "#047857" : PALETTE.accentBlue,
                  }}
                >
                  {mCopied && <Check size={13} strokeWidth={2.6} />}
                  {mCopied ? t.demo1BtnDone : t.demo1Btn}
                </span>
              </div>

              <div
                style={{
                  flex: 1,
                  marginTop: 14,
                  backgroundColor: PALETTE.lightInner,
                  borderRadius: 14,
                  border: `1px solid ${PALETTE.lightBorder}`,
                  padding: "18px 20px",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "center",
                  gap: 16,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10 }}>
                  {t.demo1Nodes.map((node, i) => {
                    const lit = i <= mStep;
                    return (
                      <React.Fragment key={node}>
                        <div
                          style={{
                            padding: "11px 16px",
                            borderRadius: 10,
                            fontSize: 14,
                            fontWeight: 600,
                            backgroundColor: lit ? "#FFFFFF" : "rgba(255,255,255,0.5)",
                            border: lit ? "1.5px solid #2563EB" : `1px solid ${PALETTE.lightBorder}`,
                            color: lit ? PALETTE.accentBlue : PALETTE.lightMuted,
                          }}
                        >
                          {node}
                        </div>
                        {i < t.demo1Nodes.length - 1 && (
                          <span style={{ fontFamily: FONT_MONO, fontSize: 14, color: lit ? PALETTE.accentBlue : PALETTE.lightSubtle }}>→</span>
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>
                <div style={{ fontFamily: FONT_MONO, fontSize: 13, color: PALETTE.lightMuted, textAlign: "center" }}>
                  {t.demo1Foot}
                </div>
              </div>
            </WindowCard>

            {/* Grid 2: Pyodide WASM Live Python Execution + HTML Tag */}
            <WindowCard
              radius={22}
              style={{
                padding: "24px 28px",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                overflow: "visible",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <span style={{ fontSize: 20, fontWeight: 600, color: PALETTE.lightInk }}>{t.demo2Title}</span>
                <div style={{ display: "flex", gap: 8 }}>
                  <span
                    style={{
                      fontFamily: FONT_MONO,
                      fontSize: 12,
                      padding: "5px 10px",
                      borderRadius: 8,
                      backgroundColor: "#F1F3F7",
                      color: PALETTE.lightMuted,
                    }}
                  >
                    {t.demo2HtmlTag}
                  </span>
                  <span
                    style={{
                      position: "relative",
                      fontFamily: FONT_MONO,
                      fontSize: 12,
                      fontWeight: 600,
                      padding: "5px 12px",
                      borderRadius: 8,
                      backgroundColor: frame >= pyClick ? "#1D4ED8" : PALETTE.accentBlue,
                      color: "#FFFFFF",
                      ...(Math.abs(pyScale - 1) > 0.001 ? { transform: `scale(${pyScale.toFixed(4)})` } : {}),
                    }}
                  >
                    {t.demo2RunBtn}
                    <AnchoredCursor
                      frame={frame}
                      enterFrame={58}
                      clickFrame={pyClick}
                      exitFrame={146}
                      fromX={54}
                      fromY={68}
                    />
                  </span>
                </div>
              </div>

              <div
                style={{
                  flex: 1,
                  marginTop: 14,
                  backgroundColor: PALETTE.lightInner,
                  borderRadius: 14,
                  border: `1px solid ${PALETTE.lightBorder}`,
                  padding: "16px 20px",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "center",
                  gap: 12,
                }}
              >
                <div style={{ fontFamily: FONT_MONO, fontSize: 14, lineHeight: 1.6, color: PALETTE.lightInk }}>
                  import numpy as np<br />
                  x = np.linspace(0, np.pi, 5)<br />
                  np.round(np.sin(x), 3)
                </div>
                <div
                  style={{
                    height: 40,
                    padding: "0 14px",
                    borderRadius: 9,
                    backgroundColor: "rgba(16,185,129,0.11)",
                    color: "#047857",
                    fontFamily: FONT_MONO,
                    fontSize: 13.5,
                    display: "flex",
                    alignItems: "center",
                    opacity: pyOutP,
                    transform: pyOutP < 0.999 ? `translate(0, ${((1 - pyOutP) * 6).toFixed(3)}px)` : "none",
                  }}
                >
                  Out [0.04s]: array([0. , 0.707, 1. , 0.707, 0. ])
                </div>
                <div style={{ fontSize: 13, color: PALETTE.lightMuted }}>{t.demo2Foot}</div>
              </div>
            </WindowCard>

            {/* Grid 3: Qwen3-TTS Live Segmented Read-Aloud (Visibly Skips Formula!) */}
            <WindowCard radius={22} style={{ padding: "24px 28px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <span style={{ fontSize: 20, fontWeight: 600, color: PALETTE.lightInk }}>{t.demo3Title}</span>
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    fontFamily: FONT_MONO,
                    fontSize: 12,
                    fontWeight: 600,
                    padding: "5px 11px",
                    borderRadius: 8,
                    backgroundColor: "rgba(37,99,235,0.10)",
                    color: PALETTE.accentBlue,
                  }}
                >
                  <Volume2 size={13} /> {t.demo3Badge}
                </span>
              </div>

              <div
                style={{
                  flex: 1,
                  marginTop: 14,
                  backgroundColor: PALETTE.lightInner,
                  borderRadius: 14,
                  border: `1px solid ${PALETTE.lightBorder}`,
                  padding: "18px 22px",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "center",
                  gap: 14,
                }}
              >
                <div style={{ fontSize: 16.5, lineHeight: 1.85, color: PALETTE.lightMuted }}>
                  <span
                    style={{
                      backgroundColor: ttsPhase === 1 ? "rgba(37,99,235,0.14)" : "transparent",
                      color: ttsPhase === 1 ? PALETTE.lightInk : PALETTE.lightMuted,
                      fontWeight: ttsPhase === 1 ? 600 : 400,
                      padding: "2px 6px",
                      borderRadius: 6,
                    }}
                  >
                    {t.demo3Part1}
                  </span>
                  <span
                    style={{
                      opacity: 0.34,
                      textDecoration: "line-through",
                      fontFamily: FONT_MONO,
                      fontSize: 13.5,
                      padding: "0 4px",
                    }}
                  >
                    {t.demo3Skip}
                  </span>
                  <span
                    style={{
                      backgroundColor: ttsPhase === 2 ? "rgba(37,99,235,0.14)" : "transparent",
                      color: ttsPhase === 2 ? PALETTE.lightInk : PALETTE.lightMuted,
                      fontWeight: ttsPhase === 2 ? 600 : 400,
                      padding: "2px 6px",
                      borderRadius: 6,
                    }}
                  >
                    {t.demo3Part2}
                  </span>
                </div>

                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <span style={{ fontSize: 13, color: PALETTE.lightMuted }}>{t.demo3Foot}</span>
                  <div style={{ display: "flex", alignItems: "center", gap: 3, height: 18 }}>
                    {[0, 1, 2, 3, 4].map((b) => {
                      const sy = ttsPhase > 0 ? 0.3 + Math.abs(Math.sin(frame * 0.22 + b * 0.9)) * 0.7 : 0.2;
                      return (
                        <span
                          key={b}
                          style={{
                            width: 3,
                            height: 16,
                            borderRadius: 2,
                            backgroundColor: PALETTE.accentBlue,
                            transform: `scaleY(${sy.toFixed(3)})`,
                          }}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>
            </WindowCard>

            {/* Grid 4: Standalone 3-Mode Markdown Editor Live Switch */}
            <WindowCard radius={22} style={{ padding: "24px 28px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <span style={{ fontSize: 20, fontWeight: 600, color: PALETTE.lightInk }}>{t.demo4Title}</span>
                <div style={{ display: "flex", gap: 4, padding: 3, borderRadius: 9, backgroundColor: "#EEF0F5" }}>
                  {t.demo4Modes.map((m, i) => (
                    <span
                      key={m}
                      style={{
                        padding: "4px 11px",
                        borderRadius: 7,
                        fontSize: 12,
                        fontWeight: mdMode === i ? 600 : 500,
                        backgroundColor: mdMode === i ? "#FFFFFF" : "transparent",
                        color: mdMode === i ? PALETTE.accentBlue : PALETTE.lightMuted,
                        boxShadow: mdMode === i ? "0 1px 3px rgba(0,0,0,0.08)" : "none",
                      }}
                    >
                      {m}
                    </span>
                  ))}
                </div>
              </div>

              <div
                style={{
                  flex: 1,
                  marginTop: 14,
                  backgroundColor: PALETTE.lightInner,
                  borderRadius: 14,
                  border: `1px solid ${PALETTE.lightBorder}`,
                  padding: "12px 14px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                }}
              >
                <div
                  style={{
                    flex: 1,
                    display: "grid",
                    gridTemplateColumns: mdMode === 1 ? "1fr 1fr" : "1fr",
                    gap: 12,
                  }}
                >
                  {mdMode !== 2 && (
                    <div
                      style={{
                        backgroundColor: "#FFFFFF",
                        border: `1px solid ${PALETTE.lightBorder}`,
                        borderRadius: 10,
                        padding: "12px 14px",
                        fontFamily: FONT_MONO,
                        fontSize: 13,
                        lineHeight: 1.65,
                        color: PALETTE.lightMuted,
                      }}
                    >
                      {t.demo4MdHead}
                      <br />
                      {"$$O(n \\cdot d)$$"}
                      <br />
                      | KV Cache | 15ms |
                    </div>
                  )}
                  {mdMode !== 0 && (
                    <div
                      style={{
                        backgroundColor: "#FFFFFF",
                        border: `1px solid ${PALETTE.lightBorder}`,
                        borderRadius: 10,
                        padding: "12px 16px",
                        display: "flex",
                        flexDirection: "column",
                        justifyContent: "center",
                        gap: 6,
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: 15, color: PALETTE.lightInk }}>{t.demo4PreviewHead}</div>
                      <div style={{ fontFamily: "Georgia, serif", fontStyle: "italic", fontSize: 18, color: PALETTE.lightInk }}>
                        O(n · d)
                      </div>
                      <div style={{ fontSize: 13, color: PALETTE.accentBlue, borderTop: `1px solid ${PALETTE.lightBorder}`, paddingTop: 5 }}>
                        KV Cache — 15 ms
                      </div>
                    </div>
                  )}
                </div>
                <div style={{ fontSize: 12.5, color: PALETTE.lightMuted }}>{t.demo4Foot}</div>
              </div>
            </WindowCard>
          </div>
        </div>
      )}

      {/* PART B: 16 GB MacBook Air Unified Memory Architecture (Plan B Twilight Wallpaper!) */}
      {isArch && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: WALLPAPER_TWILIGHT,
            padding: "36px 96px 56px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            opacity: archIn,
          }}
        >
          <TopStageHeader title={t.topTitleArch} subtitle={t.topSubArch} dark />

          <div style={{ flex: 1, display: "flex", alignItems: "center" }}>
            <div style={{ width: "100%", display: "grid", gridTemplateColumns: "560px 1fr", gap: 44, alignItems: "stretch" }}>
              {/* Authentic 8-Service Menu Bar Card */}
              <WindowCard dark radius={22} style={{ padding: "22px 24px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    paddingBottom: 14,
                    borderBottom: "1px solid rgba(255,255,255,0.08)",
                    fontSize: 15,
                    fontWeight: 600,
                    color: PALETTE.darkInk,
                  }}
                >
                  <span>{t.menuBarTitle}</span>
                  <span style={{ fontFamily: FONT_MONO, fontSize: 12, color: PALETTE.darkMuted }}>:31235 LOCAL</span>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 5, marginTop: 10 }}>
                  {t.services.map((s, idx) => {
                    const isActiveRow = phase === 1 && (idx === 0 || idx === 4 || idx === 5);
                    const dot = isActiveRow ? PALETTE.accentEmerald : PALETTE.accentSky;
                    const state = isActiveRow ? s.activeState : s.idleState;
                    return (
                      <div
                        key={s.name}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          padding: "10px 12px",
                          borderRadius: 10,
                          backgroundColor: isActiveRow ? "rgba(16,185,129,0.10)" : "transparent",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <span style={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: dot }} />
                          <span style={{ fontSize: 15, fontWeight: 500, color: PALETTE.darkInk }}>{s.name}</span>
                          <span style={{ fontFamily: FONT_MONO, fontSize: 12, color: PALETTE.darkSubtle }}>{s.model}</span>
                        </div>
                        <span
                          style={{
                            fontFamily: FONT_MONO,
                            fontSize: 12,
                            color: isActiveRow ? "#34D399" : PALETTE.darkMuted,
                          }}
                        >
                          {state}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </WindowCard>

              {/* Right 16 GB Unified Memory Meter (tabular-nums!) + 3 Pillars */}
              <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 24 }}>
                <WindowCard dark radius={22} style={{ padding: "30px 34px" }}>
                  <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
                    <div>
                      <div style={{ fontSize: 28, fontWeight: 600, color: PALETTE.darkInk, letterSpacing: "-0.02em" }}>
                        {t.phases[phase].title}
                      </div>
                      <div style={{ marginTop: 6, fontSize: 15, color: PALETTE.darkMuted }}>{t.phases[phase].sub}</div>
                    </div>
                    <div style={{ flexShrink: 0, marginLeft: 16 }}>
                      <span
                        style={{
                          fontFamily: FONT_MONO,
                          fontVariantNumeric: "tabular-nums",
                          fontSize: 48,
                          fontWeight: 600,
                          color: PALETTE.darkInk,
                        }}
                      >
                        {totalMem.toFixed(1)}
                      </span>
                      <span style={{ fontFamily: FONT_MONO, fontSize: 17, color: PALETTE.darkMuted, marginLeft: 6 }}>
                        / 16 GB
                      </span>
                    </div>
                  </div>

                  <div
                    style={{
                      marginTop: 26,
                      height: 22,
                      borderRadius: 999,
                      backgroundColor: "rgba(255,255,255,0.08)",
                      display: "flex",
                      padding: 3,
                      gap: 3,
                    }}
                  >
                    <div style={{ width: `${(memBase / 16) * 100}%`, minWidth: 12, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.42)" }} />
                    {memChat > 0.05 && (
                      <div style={{ width: `${(memChat / 16) * 100}%`, borderRadius: 999, backgroundColor: PALETTE.accentSky }} />
                    )}
                    {memShared > 0.05 && (
                      <div style={{ width: `${(memShared / 16) * 100}%`, borderRadius: 999, backgroundColor: PALETTE.accentEmerald }} />
                    )}
                  </div>

                  <div
                    style={{
                      marginTop: 16,
                      display: "flex",
                      justifyContent: "space-between",
                      fontFamily: FONT_MONO,
                      fontSize: 12,
                      color: PALETTE.darkMuted,
                    }}
                  >
                    <div style={{ display: "flex", gap: 20 }}>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                        <span style={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: PALETTE.accentSky }} />
                        {t.legendChat}
                      </span>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                        <span style={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: PALETTE.accentEmerald }} />
                        {t.legendShared}
                      </span>
                    </div>
                    <span>0 GB ──── 8 GB ──── 16 GB</span>
                  </div>
                </WindowCard>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 18 }}>
                  {t.pillars.map((p, i) => {
                    const Icon = PILLAR_ICONS[i];
                    return (
                      <WindowCard dark radius={18} key={p.t} style={{ padding: "22px 20px" }}>
                        <Icon size={19} color={PALETTE.darkInk} strokeWidth={1.8} />
                        <div style={{ marginTop: 14, fontSize: 17, fontWeight: 600, color: PALETTE.darkInk }}>{p.t}</div>
                        <div style={{ marginTop: 6, fontSize: 13.5, lineHeight: 1.55, color: PALETTE.darkMuted }}>{p.d}</div>
                      </WindowCard>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </SceneStage>
  );
};
