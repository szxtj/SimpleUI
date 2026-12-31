import React from "react";
import { Easing, interpolate, useCurrentFrame } from "remotion";
import { BookOpen, Check, ExternalLink, FileText, Search, X } from "lucide-react";
import { FONT_MONO, Locale, PALETTE, SCENES } from "../theme";
import { getCopy } from "../i18n";
import { AnchoredCursor, getButtonPressScale, SceneStage, TopStageHeader, TrafficLights, WindowCard } from "../components/Primitives";

export const Scene5Workspaces: React.FC<{ locale: Locale }> = ({ locale }) => {
  const frame = useCurrentFrame();
  const dur = SCENES.workspaces.duration; // 648 frames (10.8s = 324f Wiki RAG + 324f Folder Search)
  const slotLen = 324;
  const t = getCopy(locale).s5;

  const isFolder = frame >= slotLen;
  const local = isFolder ? frame - slotLen : frame;

  const partOpacity =
    interpolate(local, [0, 18], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) *
    (!isFolder
      ? interpolate(local, [slotLen - 18, slotLen], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
      : 1);

  const citeClickFrame = 96;
  const citeClicked = local >= citeClickFrame;
  const citeScale = getButtonPressScale(local, citeClickFrame);
  const sidePanelP = interpolate(local, [104, 150], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const sidePanelTx = (1 - sidePanelP) * 468;

  const queryChars = Math.floor(
    interpolate(local, [20, 66], [0, t.folderQuery.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
  );
  const resultsReady = local >= 78;
  const blink = Math.floor(frame / 16) % 2 === 0 ? 1 : 0;

  return (
    <SceneStage duration={dur} fadeIn={12} fadeOut={14} dark={false}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          padding: "36px 96px 48px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "space-between",
          opacity: partOpacity,
        }}
      >
        <TopStageHeader
          title={isFolder ? t.topTitleFolder : t.topTitleWiki}
          subtitle={isFolder ? t.topSubFolder : t.topSubWiki}
          dark={false}
        />

        {!isFolder && (
          <WindowCard
            radius={22}
            style={{
              width: 1460,
              height: 800,
              position: "relative",
              overflow: "hidden",
              backgroundColor: "#FFFFFF",
            }}
          >
            <div style={{ width: 992, height: "100%", display: "flex", flexDirection: "column", backgroundColor: "#FFFFFF" }}>
              <div
                style={{
                  height: 58,
                  borderBottom: `1px solid ${PALETTE.lightBorder}`,
                  padding: "0 24px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                  <TrafficLights />
                  <span style={{ fontSize: 16, fontWeight: 600, color: PALETTE.lightInk }}>Qwen4 35B</span>
                  <span style={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: PALETTE.accentEmerald }} />
                </div>
                <span style={{ fontFamily: FONT_MONO, fontSize: 12, color: PALETTE.accentEmerald }}>{t.kbActive}</span>
              </div>

              <div style={{ flex: 1, padding: "34px 56px", display: "flex", flexDirection: "column", gap: 20 }}>
                <div style={{ display: "flex", justifyContent: "flex-end" }}>
                  <div
                    style={{
                      padding: "14px 20px",
                      borderRadius: 16,
                      backgroundColor: "#F1F3F7",
                      fontSize: 17,
                      color: PALETTE.lightInk,
                      maxWidth: 590,
                    }}
                  >
                    {t.userQ}
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 14, color: PALETTE.accentBlue }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <Check size={15} /> {t.ragSteps}
                  </span>
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 5,
                      padding: "4px 10px",
                      borderRadius: 8,
                      border: `1px solid ${PALETTE.lightBorder}`,
                      color: PALETTE.lightMuted,
                      fontSize: 13,
                    }}
                  >
                    <FileText size={13} /> {t.rawSource}
                  </span>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  <div style={{ fontSize: 20, fontWeight: 600, color: PALETTE.lightInk }}>{t.ansTitle}</div>
                  <div style={{ fontSize: 17, lineHeight: 1.7, color: "#272B33" }}>{t.ansBody}</div>
                  <div
                    style={{
                      padding: "16px 24px",
                      borderRadius: 12,
                      backgroundColor: "#F7F8FB",
                      fontFamily: "Georgia, serif",
                      fontStyle: "italic",
                      fontSize: 22,
                      textAlign: "center",
                      color: PALETTE.lightInk,
                    }}
                  >
                    Attention(Q, K, V) = softmax( QKᵀ / √dₖ ) V
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 8 }}>
                    <span style={{ fontSize: 14, color: PALETTE.lightMuted }}>{t.citePrefix}</span>
                    <span
                      style={{
                        position: "relative",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 8,
                        padding: "8px 16px",
                        borderRadius: 10,
                        backgroundColor: citeClicked ? "#059669" : "rgba(16, 185, 129, 0.12)",
                        color: citeClicked ? "#FFFFFF" : "#047857",
                        border: "1px solid rgba(16, 185, 129, 0.3)",
                        fontSize: 15,
                        fontWeight: 600,
                        ...(Math.abs(citeScale - 1) > 0.001 ? { transform: `scale(${citeScale.toFixed(4)})` } : {}),
                      }}
                    >
                      <BookOpen size={15} /> {t.citeLabel} <ExternalLink size={13} />
                      <AnchoredCursor
                        frame={local}
                        enterFrame={44}
                        clickFrame={citeClickFrame}
                        exitFrame={140}
                        fromX={120}
                        fromY={95}
                      />
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div
              style={{
                position: "absolute",
                top: 0,
                right: 0,
                bottom: 0,
                width: 468,
                borderLeft: `1px solid ${PALETTE.lightBorder}`,
                backgroundColor: "#FAFBFD",
                boxShadow: sidePanelP > 0.02 ? "-12px 0 32px rgba(24,32,48,0.06)" : "none",
                display: "flex",
                flexDirection: "column",
                transform: sidePanelTx > 0.01 ? `translate(${sidePanelTx.toFixed(3)}px, 0)` : "none",
              }}
            >
              <div
                style={{
                  height: 58,
                  borderBottom: `1px solid ${PALETTE.lightBorder}`,
                  padding: "0 18px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "6px 12px",
                    borderRadius: 8,
                    backgroundColor: "#FFFFFF",
                    border: `1px solid ${PALETTE.lightBorder}`,
                    fontSize: 14,
                    fontWeight: 600,
                    color: PALETTE.lightInk,
                  }}
                >
                  <BookOpen size={14} color={PALETTE.accentEmerald} />
                  {t.citeLabel}
                  <X size={13} color={PALETTE.lightMuted} />
                </span>
                <span style={{ fontFamily: FONT_MONO, fontSize: 11, color: PALETTE.lightMuted }}>{t.sideZimTag}</span>
              </div>

              <div style={{ padding: "24px 28px", display: "flex", flexDirection: "column", gap: 14 }}>
                <div style={{ fontSize: 12, color: PALETTE.accentEmerald, fontWeight: 600 }}>{t.sideEyebrow}</div>
                <div style={{ fontSize: 24, fontWeight: 700, color: PALETTE.lightInk }}>{t.citeLabel}</div>
                <div style={{ fontSize: 14, lineHeight: 1.72, color: "#3A3A3C" }}>
                  <strong>{t.sideMeta1Label}</strong>
                  {t.sideMeta1Val}
                  <br />
                  <strong>{t.sideMeta2Label}</strong>
                  {t.sideMeta2Val}
                </div>
                <div style={{ fontSize: 16, fontWeight: 600, color: PALETTE.accentEmerald, marginTop: 4 }}>{t.sideSec1}</div>
                <div style={{ fontSize: 14, lineHeight: 1.75, color: "#3A3A3C" }}>{t.sideBody1}</div>
                <div style={{ fontSize: 16, fontWeight: 600, color: PALETTE.accentEmerald, marginTop: 4 }}>{t.sideSec2}</div>
                <div style={{ fontSize: 14, lineHeight: 1.75, color: "#3A3A3C" }}>{t.sideBody2}</div>
              </div>
            </div>
          </WindowCard>
        )}

        {isFolder && (
          <WindowCard
            radius={22}
            style={{
              width: 1460,
              height: 800,
              display: "flex",
              flexDirection: "row",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: 340,
                backgroundColor: "#F6F7FA",
                borderRight: `1px solid ${PALETTE.lightBorder}`,
                padding: "22px 22px",
                display: "flex",
                flexDirection: "column",
              }}
            >
              <TrafficLights />
              <div style={{ marginTop: 24, fontSize: 28, fontWeight: 700, color: PALETTE.lightInk, letterSpacing: "-0.03em" }}>
                {t.folderTitle}
              </div>
              <div
                style={{
                  marginTop: 18,
                  padding: "11px 16px",
                  borderRadius: 12,
                  backgroundColor: "#FFFFFF",
                  border: `1px solid ${PALETTE.lightBorder}`,
                  textAlign: "center",
                  fontSize: 15,
                  fontWeight: 600,
                  color: PALETTE.lightInk,
                }}
              >
                {t.folderAdd}
              </div>

              <div style={{ marginTop: 26, fontSize: 13, color: PALETTE.lightMuted, marginBottom: 10 }}>
                {t.folderIndexed}
              </div>
              {t.folderList.map((f, i) => (
                <div
                  key={f.name}
                  style={{
                    padding: "14px 16px",
                    borderRadius: 14,
                    backgroundColor: i === 0 ? "rgba(37, 99, 235, 0.08)" : "transparent",
                    border: i === 0 ? "1px solid rgba(37, 99, 235, 0.25)" : "1px solid transparent",
                  }}
                >
                  <div style={{ fontSize: 16, fontWeight: i === 0 ? 600 : 500, color: PALETTE.lightInk }}>{f.name}</div>
                  <div style={{ fontSize: 13, color: i === 0 ? PALETTE.accentBlue : PALETTE.lightMuted, marginTop: 4 }}>
                    {f.meta}
                  </div>
                </div>
              ))}

              <div style={{ marginTop: "auto", fontFamily: FONT_MONO, fontSize: 12, color: PALETTE.lightMuted, lineHeight: 1.6 }}>
                EmbeddingGemma-2 (ONNX int8)
                <br />
                {t.folderEngineSub}
              </div>
            </div>

            <div style={{ flex: 1, backgroundColor: "#FFFFFF", padding: "28px 36px", display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                <div
                  style={{
                    flex: 1,
                    height: 54,
                    borderRadius: 14,
                    backgroundColor: "#F5F7FA",
                    border: `1.5px solid ${queryChars > 0 ? PALETTE.accentBlue : PALETTE.lightBorder}`,
                    padding: "0 18px",
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    fontSize: 20,
                    color: PALETTE.lightInk,
                  }}
                >
                  <Search size={20} color={PALETTE.lightMuted} />
                  <span>{t.folderQuery.slice(0, queryChars)}</span>
                  {!resultsReady && (
                    <span style={{ width: 2, height: 22, backgroundColor: PALETTE.accentBlue, opacity: blink }} />
                  )}
                </div>
                <div style={{ display: "flex", padding: 4, borderRadius: 12, backgroundColor: "#F1F3F7", fontSize: 14 }}>
                  <span style={{ padding: "7px 14px", borderRadius: 9, backgroundColor: "#FFFFFF", fontWeight: 600, color: PALETTE.lightInk }}>
                    {t.folderListTab}
                  </span>
                  <span style={{ padding: "7px 14px", color: PALETTE.lightMuted }}>{t.folderGridTab}</span>
                </div>
              </div>

              <div
                style={{
                  marginTop: 22,
                  marginBottom: 18,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  fontSize: 14,
                  color: PALETTE.lightMuted,
                  opacity: resultsReady ? 1 : 0,
                }}
              >
                <span>{t.folderSummary}</span>
                <span style={{ fontFamily: FONT_MONO, color: PALETTE.accentEmerald, fontWeight: 600 }}>
                  {t.folderLatency}
                </span>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                {t.folderHits.map((h, i) => {
                  const rowP = interpolate(local, [78 + i * 14, 98 + i * 14], [0, 1], {
                    extrapolateLeft: "clamp",
                    extrapolateRight: "clamp",
                    easing: Easing.out(Easing.cubic),
                  });
                  return (
                    <div
                      key={h.title}
                      style={{
                        padding: "18px 22px",
                        borderRadius: 16,
                        border: `1px solid ${PALETTE.lightBorder}`,
                        backgroundColor: "#FFFFFF",
                        boxShadow: "0 4px 14px rgba(24,32,48,0.03)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 20,
                        opacity: rowP,
                        transform: rowP < 0.999 ? `translate(0, ${((1 - rowP) * 12).toFixed(3)}px)` : "none",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
                        {h.type === "IMG" ? (
                          <div
                            style={{
                              width: 88,
                              height: 60,
                              borderRadius: 10,
                              background: "linear-gradient(180deg, #FB923C 0%, #F472B6 55%, #3B82F6 56%, #1E3A8A 100%)",
                              position: "relative",
                              overflow: "hidden",
                              flexShrink: 0,
                            }}
                          >
                            <div
                              style={{
                                position: "absolute",
                                left: "50%",
                                top: 18,
                                transform: "translateX(-50%)",
                                width: 24,
                                height: 24,
                                borderRadius: "50%",
                                backgroundColor: "#FEF08A",
                              }}
                            />
                          </div>
                        ) : (
                          <div
                            style={{
                              width: 58,
                              height: 58,
                              borderRadius: 12,
                              backgroundColor:
                                h.type === "PDF"
                                  ? "rgba(37,99,235,0.09)"
                                  : h.type === "DOCX"
                                    ? "rgba(16,185,129,0.1)"
                                    : "#F1F3F7",
                              color:
                                h.type === "PDF"
                                  ? PALETTE.accentBlue
                                  : h.type === "DOCX"
                                    ? "#059669"
                                    : PALETTE.lightInk,
                              fontFamily: FONT_MONO,
                              fontSize: 13,
                              fontWeight: 700,
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              flexShrink: 0,
                            }}
                          >
                            {h.type}
                          </div>
                        )}

                        <div>
                          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                            <span style={{ fontSize: 18, fontWeight: 600, color: PALETTE.lightInk }}>{h.title}</span>
                            {h.badge && (
                              <span
                                style={{
                                  padding: "3px 9px",
                                  borderRadius: 6,
                                  fontSize: 12,
                                  fontWeight: 600,
                                  backgroundColor: h.type === "IMG" ? "rgba(217, 119, 6, 0.14)" : "rgba(37, 99, 235, 0.1)",
                                  color: h.type === "IMG" ? "#D97706" : PALETTE.accentBlue,
                                }}
                              >
                                {h.badge}
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: 14, color: PALETTE.lightMuted, marginTop: 5 }}>{h.sub}</div>
                        </div>
                      </div>

                      <span style={{ fontFamily: FONT_MONO, fontSize: 16, fontWeight: 600, color: PALETTE.lightMuted }}>
                        {h.score}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </WindowCard>
        )}
      </div>
    </SceneStage>
  );
};
