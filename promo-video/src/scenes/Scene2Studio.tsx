import React from "react";
import { Easing, interpolate, useCurrentFrame } from "remotion";
import { ArrowUp, BookOpen, Brain, Copy, FilePenLine, FolderSearch, Plus, Server, Settings, Volume2 } from "lucide-react";
import { FONT_MONO, Locale, PALETTE, SCENES, WALLPAPER_DAYLIGHT, WALLPAPER_TWILIGHT } from "../theme";
import { getCopy } from "../i18n";
import { getButtonPressScale, MacCursor, SceneStage, TopStageHeader, TrafficLights, WindowCard } from "../components/Primitives";

const LiveWorkbench: React.FC<{ locale: Locale; dark: boolean; frame: number }> = ({ locale, dark, frame }) => {
  const t = getCopy(locale).s2;
  const bgMain = dark ? "#181C24" : "#FFFFFF";
  const bgSidebar = dark ? "#131720" : "#F6F7FA";
  const bgBubble = dark ? "#242A36" : "#F1F3F7";
  const bgInput = dark ? "#1F242F" : "#F8F9FB";
  const border = dark ? "rgba(255,255,255,0.09)" : "rgba(24,32,48,0.08)";
  const ink = dark ? "#F5F7FA" : "#181B20";
  const muted = dark ? "#9AA3B2" : "#5C6470";

  const charsShown = Math.floor(
    interpolate(frame, [16, 175], [0, t.replyBody.length], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    })
  );
  const isStreaming = frame >= 16 && frame < 180;
  const liveTok = interpolate(frame, [16, 175], [58.4, 64.2], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  }).toFixed(1);
  const ctxPct = interpolate(frame, [16, 180], [0.8, 2.5], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  }).toFixed(1);

  return (
    <WindowCard dark={dark} radius={22} style={{ width: 1460, height: 790, display: "flex", flexDirection: "row" }}>
      <div
        style={{
          width: 280,
          backgroundColor: bgSidebar,
          borderRight: `1px solid ${border}`,
          padding: "20px 18px",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <TrafficLights />
        <div style={{ marginTop: 22, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontSize: 20, fontWeight: 700, color: ink, letterSpacing: "-0.025em" }}>SimpleUI</span>
          <div style={{ display: "flex", gap: 10, color: muted }}>
            <FilePenLine size={16} />
            <FolderSearch size={16} />
            <Settings size={16} />
          </div>
        </div>
        <div
          style={{
            marginTop: 18,
            padding: "10px 14px",
            borderRadius: 11,
            backgroundColor: dark ? "rgba(255,255,255,0.07)" : "#FFFFFF",
            border: `1px solid ${border}`,
            display: "flex",
            alignItems: "center",
            gap: 8,
            fontSize: 14,
            fontWeight: 500,
            color: ink,
          }}
        >
          <Plus size={15} /> {t.newChat}
        </div>
        <div style={{ marginTop: 24, fontSize: 12, color: muted, paddingLeft: 6, marginBottom: 8 }}>{t.recent}</div>
        {t.history.map((item, idx) => (
          <div
            key={item}
            style={{
              padding: "10px 12px",
              borderRadius: 10,
              fontSize: 14,
              fontWeight: idx === 0 ? 600 : 400,
              color: idx === 0 ? ink : muted,
              backgroundColor: idx === 0 ? (dark ? "rgba(255,255,255,0.09)" : "rgba(24,32,48,0.06)") : "transparent",
              marginBottom: 4,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {item}
          </div>
        ))}
        <div style={{ marginTop: "auto", fontSize: 12, color: muted, paddingLeft: 6 }}>
          {dark ? t.themeDark : t.themeLight}
        </div>
      </div>

      <div style={{ flex: 1, backgroundColor: bgMain, display: "flex", flexDirection: "column" }}>
        <div
          style={{
            height: 58,
            borderBottom: `1px solid ${border}`,
            padding: "0 28px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "inline-flex", alignItems: "center", gap: 9 }}>
            <span style={{ fontSize: 17, fontWeight: 600, color: ink }}>Qwen4 35B</span>
            <span style={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: PALETTE.accentEmerald }} />
          </div>
          <span style={{ fontFamily: FONT_MONO, fontSize: 12, color: muted }}>{t.localPort}</span>
        </div>

        <div style={{ flex: 1, padding: "32px 72px", display: "flex", flexDirection: "column", gap: 24 }}>
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <div
              style={{
                maxWidth: 660,
                padding: "15px 22px",
                borderRadius: 18,
                backgroundColor: bgBubble,
                color: ink,
                fontSize: 17,
                lineHeight: 1.55,
              }}
            >
              {t.userPrompt}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 15 }}>
            <div style={{ fontSize: 22, fontWeight: 600, color: ink, letterSpacing: "-0.02em" }}>{t.replyTitle}</div>
            <div style={{ fontSize: 18, lineHeight: 1.72, color: dark ? "#E5E8EE" : "#272B33", height: 94, overflow: "hidden" }}>
              {t.replyBody.slice(0, charsShown)}
              {isStreaming && (
                <span
                  style={{
                    display: "inline-block",
                    width: 2.5,
                    height: 19,
                    backgroundColor: PALETTE.accentBlue,
                    marginLeft: 3,
                    verticalAlign: "text-bottom",
                  }}
                />
              )}
            </div>

            <div
              style={{
                padding: "18px 24px",
                borderRadius: 14,
                backgroundColor: dark ? "rgba(255,255,255,0.04)" : "#F7F8FB",
                border: `1px solid ${border}`,
                display: "grid",
                gridTemplateColumns: "1fr 1fr 1fr",
                gap: 18,
              }}
            >
              <div>
                <div style={{ fontSize: 12, color: muted }}>{t.metric1Label}</div>
                <div style={{ marginTop: 6, fontSize: 18, fontWeight: 600, color: ink }}>Qwen4 35B</div>
              </div>
              <div>
                <div style={{ fontSize: 12, color: muted }}>{t.metric2Label}</div>
                <div style={{ marginTop: 6, fontFamily: FONT_MONO, fontSize: 18, fontWeight: 600, color: PALETTE.accentSky }}>
                  Unified Memory
                </div>
              </div>
              <div>
                <div style={{ fontSize: 12, color: muted }}>{t.metric3Label}</div>
                <div
                  style={{
                    marginTop: 6,
                    fontFamily: FONT_MONO,
                    fontVariantNumeric: "tabular-nums",
                    fontSize: 18,
                    fontWeight: 600,
                    color: PALETTE.accentEmerald,
                  }}
                >
                  {liveTok} tok/s
                </div>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 16, color: muted, fontSize: 13 }}>
              <Copy size={15} />
              <Volume2 size={15} />
              <span style={{ fontFamily: FONT_MONO, fontVariantNumeric: "tabular-nums" }}>
                {t.telemetryPrefix} {liveTok} tok/s
              </span>
            </div>
          </div>
        </div>

        <div style={{ padding: "0 72px 26px" }}>
          <div
            style={{
              borderRadius: 18,
              backgroundColor: bgInput,
              border: `1px solid ${border}`,
              padding: "15px 20px",
              display: "flex",
              flexDirection: "column",
              gap: 12,
            }}
          >
            <div style={{ fontSize: 16, color: muted }}>{t.askPlaceholder}</div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div style={{ display: "flex", gap: 10 }}>
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "6px 12px",
                    borderRadius: 999,
                    backgroundColor: "rgba(37, 99, 235, 0.13)",
                    color: PALETTE.accentBlue,
                    fontSize: 13,
                    fontWeight: 500,
                  }}
                >
                  <Brain size={14} /> {t.thinkBtn}
                </span>
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "6px 12px",
                    borderRadius: 999,
                    border: `1px solid ${border}`,
                    color: muted,
                    fontSize: 13,
                  }}
                >
                  <BookOpen size={14} /> {t.kbBtn}
                </span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                <span
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: "50%",
                    backgroundColor: dark ? "rgba(255,255,255,0.12)" : "#E5E7ED",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: ink,
                  }}
                >
                  <ArrowUp size={16} />
                </span>
                <span style={{ fontFamily: FONT_MONO, fontVariantNumeric: "tabular-nums", fontSize: 13, color: muted }}>
                  {ctxPct}%
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </WindowCard>
  );
};

// Faithful to UnifiedSettingsModal.tsx + ModelServiceCard.tsx
const LiveSettingsModelModal: React.FC<{ locale: Locale; localFrame: number }> = ({ locale, localFrame }) => {
  const t = getCopy(locale).s2;
  const models = t.models;

  const click1 = 92;  // Maple 20B-A1B
  const click2 = 184; // DeepSeek API
  const click3 = 276; // Qwen4 35B
  const activeIdx =
    localFrame < click1 ? 0 : localFrame < click2 ? 1 : localFrame < click3 ? 3 : 2;
  const activeModel = models[activeIdx];

  const cursorOpacity = interpolate(localFrame, [28, 42, 342, 362], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Exact card centers inside fixed 1220 x 720 modal (sidebar 248px, right pad 36px -> cards 442px wide)
  let cx = 505;
  let cy = 225;
  if (localFrame < click1) {
    const p = interpolate(localFrame, [38, click1 - 6], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) });
    cx = interpolate(p, [0, 1], [560, 963]);
    cy = interpolate(p, [0, 1], [280, 225]);
  } else if (localFrame < click2) {
    const p = interpolate(localFrame, [click1 + 36, click2 - 6], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) });
    cx = 963;
    cy = interpolate(p, [0, 1], [225, 355]);
  } else {
    const p = interpolate(localFrame, [click2 + 36, click3 - 6], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) });
    cx = interpolate(p, [0, 1], [963, 505]);
    cy = 355;
  }

  const pressStyle = (scale: number): React.CSSProperties =>
    Math.abs(scale - 1) > 0.001 ? { transform: `scale(${scale.toFixed(4)})` } : {};

  const clickProg = (cf: number) =>
    localFrame >= cf && localFrame <= cf + 16
      ? interpolate(localFrame, [cf, cf + 16], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
      : 0;
  const activeClick = Math.max(clickProg(click1), clickProg(click2), clickProg(click3));

  return (
    <WindowCard
      dark
      radius={22}
      style={{
        width: 1220,
        height: 720,
        display: "flex",
        flexDirection: "row",
        position: "relative",
        backgroundColor: "#181C24",
      }}
    >
      {/* Real Settings Left Nav matching UnifiedSettingsModal.tsx */}
      <div
        style={{
          width: 248,
          backgroundColor: "#131720",
          borderRight: "1px solid rgba(255,255,255,0.08)",
          padding: "20px 16px",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <TrafficLights />
        <div style={{ marginTop: 18, fontSize: 17, fontWeight: 600, color: PALETTE.darkInk, paddingLeft: 10 }}>
          {t.settingsTitle}
        </div>
        <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 2 }}>
          {t.navApp.map((name) => (
            <div key={name} style={{ padding: "8px 12px", borderRadius: 9, fontSize: 13.5, color: PALETTE.darkMuted }}>
              {name}
            </div>
          ))}
        </div>
        <div style={{ margin: "12px 10px 8px", height: 1, backgroundColor: "rgba(255,255,255,0.07)" }} />
        <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
          {t.navSvc.map((name, idx) => (
            <div
              key={name}
              style={{
                padding: "8px 12px",
                borderRadius: 9,
                fontSize: 13.5,
                fontWeight: idx === 0 ? 600 : 400,
                color: idx === 0 ? "#FFFFFF" : PALETTE.darkMuted,
                backgroundColor: idx === 0 ? "rgba(37, 99, 235, 0.22)" : "transparent",
                border: idx === 0 ? "1px solid rgba(59, 130, 246, 0.36)" : "1px solid transparent",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <span>{name}</span>
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: "50%",
                  backgroundColor: idx === 0 ? activeModel.dot : PALETTE.accentSky,
                }}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Right Settings Panel */}
      <div style={{ flex: 1, padding: "28px 36px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: 10,
                backgroundColor: "rgba(37, 99, 235, 0.18)",
                color: "#60A5FA",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Server size={19} />
            </div>
            <div>
              <div style={{ fontSize: 22, fontWeight: 600, color: PALETTE.darkInk }}>{t.cardHeaderTitle}</div>
              <div style={{ fontSize: 13, color: PALETTE.darkMuted, marginTop: 2 }}>{t.cardHeaderSub}</div>
            </div>
          </div>

          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "6px 14px",
              borderRadius: 999,
              backgroundColor: "rgba(255,255,255,0.06)",
              border: "1px solid rgba(255,255,255,0.1)",
              fontFamily: FONT_MONO,
              fontSize: 13,
              color: activeModel.dot === PALETTE.accentEmerald ? "#34D399" : PALETTE.darkInk,
            }}
          >
            <span style={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: activeModel.dot }} />
            {activeModel.status}
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginTop: 20 }}>
          {models.map((m, idx) => {
            const selected = idx === activeIdx;
            const clickAt = idx === 1 ? click1 : idx === 3 ? click2 : idx === 2 ? click3 : -999;
            const pressScale = getButtonPressScale(localFrame, clickAt);
            return (
              <div
                key={m.id}
                style={{
                  height: 114,
                  borderRadius: 15,
                  padding: "18px 20px",
                  backgroundColor: selected ? "rgba(37, 99, 235, 0.16)" : "rgba(255,255,255,0.035)",
                  border: selected ? "1.5px solid #3B82F6" : "1px solid rgba(255,255,255,0.09)",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  ...pressStyle(pressScale),
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span
                      style={{
                        width: 17,
                        height: 17,
                        borderRadius: "50%",
                        border: selected ? "5px solid #3B82F6" : "1.5px solid rgba(255,255,255,0.3)",
                        backgroundColor: selected ? "#FFFFFF" : "transparent",
                        boxSizing: "border-box",
                      }}
                    />
                    <span style={{ fontSize: 18, fontWeight: 600, color: PALETTE.darkInk }}>{m.name}</span>
                  </div>
                  <span
                    style={{
                      fontFamily: FONT_MONO,
                      fontSize: 11,
                      padding: "3px 9px",
                      borderRadius: 999,
                      backgroundColor: selected ? "rgba(59,130,246,0.22)" : "rgba(255,255,255,0.06)",
                      color: selected ? "#93C5FD" : PALETTE.darkMuted,
                    }}
                  >
                    {m.group}
                  </span>
                </div>

                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingLeft: 27 }}>
                  <span style={{ fontSize: 14, color: PALETTE.darkMuted }}>{m.subtitle}</span>
                  <span style={{ fontFamily: FONT_MONO, fontSize: 12, color: PALETTE.darkSubtle }}>{m.size}</span>
                </div>
              </div>
            );
          })}
        </div>

        <div
          style={{
            marginTop: 18,
            borderRadius: 16,
            backgroundColor: "rgba(255,255,255,0.035)",
            border: "1px solid rgba(255,255,255,0.09)",
            padding: "22px 24px",
            display: "flex",
            flexDirection: "column",
            gap: 14,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontSize: 16, fontWeight: 600, color: PALETTE.darkInk }}>
              {t.selectedPrefix}
              {activeModel.name}
            </span>
            <div style={{ display: "flex", gap: 6 }}>
              {activeModel.contexts.map((ctx) => (
                <span
                  key={ctx}
                  style={{
                    fontFamily: FONT_MONO,
                    fontSize: 12,
                    padding: "4px 10px",
                    borderRadius: 7,
                    backgroundColor: ctx === activeModel.activeCtx ? "#2563EB" : "rgba(255,255,255,0.06)",
                    color: ctx === activeModel.activeCtx ? "#FFFFFF" : PALETTE.darkMuted,
                    fontWeight: ctx === activeModel.activeCtx ? 600 : 400,
                  }}
                >
                  {ctx}
                </span>
              ))}
            </div>
          </div>
          <div style={{ fontSize: 15, lineHeight: 1.6, color: PALETTE.darkMuted, height: 48 }}>{activeModel.note}</div>
        </div>
      </div>

      {cursorOpacity > 0.01 && <MacCursor x={cx} y={cy} clickProgress={activeClick} opacity={cursorOpacity} />}
    </WindowCard>
  );
};

export const Scene2Studio: React.FC<{ locale: Locale }> = ({ locale }) => {
  const frame = useCurrentFrame();
  const dur = SCENES.studio.duration; // 792 frames (13.2s)
  const splitFrame = 408;
  const t = getCopy(locale).s2;

  const enterP = interpolate(frame, [0, 22], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });

  const wipePct = interpolate(frame, [200, 295], [100, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });

  const modalP = interpolate(frame, [398, 424], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });

  const workbenchOpacity = interpolate(frame, [398, 424], [1, 0.16], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const headerWorkbenchOp = interpolate(frame, [384, 400], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const renderWorkbenchStage = (dark: boolean) => (
    <div
      style={{
        position: "absolute",
        inset: 0,
        background: dark ? WALLPAPER_TWILIGHT : WALLPAPER_DAYLIGHT,
        padding: "36px 96px 48px",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "space-between",
      }}
    >
      <TopStageHeader
        title={t.topTitleWorkbench}
        subtitle={t.topSubWorkbench}
        dark={dark}
        opacity={headerWorkbenchOp}
      />

      {/* Rock-steady scale(1) once landed — ZERO font hinting wobble! */}
      <div
        style={{
          transform: enterP < 0.999 ? `translate(0, ${((1 - enterP) * 20).toFixed(3)}px)` : "none",
          opacity: enterP * workbenchOpacity,
        }}
      >
        <LiveWorkbench locale={locale} dark={dark} frame={frame} />
      </div>
    </div>
  );

  return (
    <SceneStage duration={dur} fadeIn={12} fadeOut={14} dark={wipePct < 50}>
      {renderWorkbenchStage(true)}
      {wipePct > 0.2 && (
        <div style={{ position: "absolute", inset: 0, clipPath: `inset(0 ${100 - wipePct}% 0 0)` }}>
          {renderWorkbenchStage(false)}
        </div>
      )}
      {wipePct > 0.5 && wipePct < 99.5 && (
        <div
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: `${wipePct}%`,
            width: 1.5,
            backgroundColor: "rgba(180,188,202,0.6)",
            zIndex: 25,
          }}
        />
      )}

      {modalP > 0.01 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            padding: "36px 96px 48px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "space-between",
            opacity: modalP,
            zIndex: 35,
          }}
        >
          <TopStageHeader title={t.topTitleSettings} subtitle={t.topSubSettings} dark />
          <div style={{ transform: modalP < 0.999 ? `translate(0, ${((1 - modalP) * 16).toFixed(3)}px)` : "none" }}>
            <LiveSettingsModelModal locale={locale} localFrame={Math.max(0, frame - splitFrame)} />
          </div>
          <div style={{ height: 20 }} />
        </div>
      )}
    </SceneStage>
  );
};
