import React from "react";
import { Easing, interpolate, useCurrentFrame } from "remotion";
import { Copy, FileSpreadsheet, FileText, Image as ImageIcon } from "lucide-react";
import { FONT_MONO, Locale, PALETTE, SCENES } from "../theme";
import { getCopy } from "../i18n";
import { AnchoredCursor, getButtonPressScale, SceneStage, SteadyToast, TopStageHeader, TrafficLights, WindowCard } from "../components/Primitives";

export const Scene3WordExport: React.FC<{ locale: Locale }> = ({ locale }) => {
  const frame = useCurrentFrame();
  const dur = SCENES.wordExport.duration; // 864 frames (14.4s)
  const t = getCopy(locale).s3;

  // Beat 0 (0..118f = 2.0s): Bold kinetic intertitle
  const titleIn = interpolate(frame, [2, 24], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const titleOut = interpolate(frame, [96, 118], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const isTablePhase = frame >= 490;
  const stageEnter = interpolate(frame, [118, 140], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });

  const eqClickFrame = 222;
  const tblClickFrame = 594;

  const wordSlide1 = interpolate(frame, [242, 286], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const wordSlide2 = interpolate(frame, [614, 658], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const activeWordSlide = isTablePhase ? wordSlide2 : wordSlide1;

  const leftWinShift = activeWordSlide * -372;
  const wordX = (1 - activeWordSlide) * 680;

  const eqPasteP = interpolate(frame, [292, 318], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const tblOpenP = interpolate(frame, [660, 686], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });

  const eqBtnScale = getButtonPressScale(frame, eqClickFrame);
  const tblBtnScale = getButtonPressScale(frame, tblClickFrame);

  const blink = Math.floor(frame / 18) % 2 === 0 ? 1 : 0;

  return (
    <SceneStage duration={dur} fadeIn={12} fadeOut={14} dark={false}>
      {frame < 124 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 14,
            opacity: titleIn * titleOut,
            transform: titleIn < 0.999 ? `translate(0, ${((1 - titleIn) * 18).toFixed(3)}px)` : "none",
          }}
        >
          <div style={{ fontSize: 32, fontWeight: 500, color: PALETTE.lightMuted, letterSpacing: "-0.02em" }}>
            {t.eyebrow}
          </div>
          <div style={{ fontSize: locale === "en" ? 58 : 64, fontWeight: 700, color: PALETTE.lightInk, letterSpacing: "-0.04em" }}>
            {t.headline}
          </div>
        </div>
      )}

      {frame >= 118 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            padding: "36px 96px 56px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "space-between",
            opacity: stageEnter,
          }}
        >
          {/* Unified Big Top Header */}
          <TopStageHeader
            title={isTablePhase ? t.topTitleTbl : t.topTitleEq}
            subtitle={isTablePhase ? t.topSubTbl : t.topSubEq}
            dark={false}
          />

          {/* Stage area */}
          <div style={{ flex: 1, width: "100%", position: "relative", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <div style={{ transform: `translate(${leftWinShift.toFixed(3)}px, ${stageEnter < 0.999 ? ((1 - stageEnter) * 18).toFixed(3) : "0"}px)` }}>
              <WindowCard
                radius={22}
                style={{
                  width: 820,
                  height: 610,
                  padding: "28px 34px",
                  display: "flex",
                  flexDirection: "column",
                  overflow: "visible",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    paddingBottom: 18,
                    borderBottom: `1px solid ${PALETTE.lightBorder}`,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                    <TrafficLights />
                    <span style={{ fontSize: 15, fontWeight: 600, color: PALETTE.lightInk }}>
                      SimpleUI · Qwen4 35B
                    </span>
                  </div>
                  <span style={{ fontFamily: FONT_MONO, fontSize: 12, color: PALETTE.accentBlue }}>
                    {isTablePhase ? "WORD NATIVE TABLE" : "WORD NATIVE OMML"}
                  </span>
                </div>

                {!isTablePhase ? (
                  <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap: 22 }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                      <span style={{ fontFamily: FONT_MONO, fontSize: 13, color: PALETTE.lightMuted }}>{t.formulaLabel}</span>
                      <span style={{ fontSize: 13, color: PALETTE.lightMuted }}>{t.formulaHint}</span>
                    </div>

                    <div
                      style={{
                        position: "relative",
                        borderRadius: 16,
                        border: `2px solid ${frame >= 204 ? PALETTE.accentBlue : "rgba(37,99,235,0.28)"}`,
                        backgroundColor: frame >= 204 ? "rgba(37,99,235,0.04)" : "#F8FAFC",
                        padding: "64px 32px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <div
                        style={{
                          fontFamily: '"Times New Roman", Georgia, serif',
                          fontSize: 40,
                          color: PALETTE.lightInk,
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 14,
                          whiteSpace: "nowrap",
                        }}
                      >
                        <span><i>f</i>(<i>x</i>) =</span>
                        <span style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", lineHeight: 1.08 }}>
                          <span style={{ borderBottom: "2px solid #181B20", padding: "0 10px 4px", fontSize: 32 }}>1</span>
                          <span style={{ paddingTop: 4, fontSize: 32 }}><i>σ</i>√(2<i>π</i>)</span>
                        </span>
                        <span>exp</span>
                        <span style={{ fontSize: 48, fontWeight: 300 }}>(</span>
                        <span>−</span>
                        <span style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", lineHeight: 1.08 }}>
                          <span style={{ borderBottom: "2px solid #181B20", padding: "0 10px 4px", fontSize: 30 }}>
                            (<i>x</i> − <i>μ</i>)²
                          </span>
                          <span style={{ paddingTop: 4, fontSize: 30 }}>2<i>σ</i>²</span>
                        </span>
                        <span style={{ fontSize: 48, fontWeight: 300 }}>)</span>
                      </div>

                      <div
                        style={{
                          position: "absolute",
                          top: -20,
                          right: 26,
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                          padding: "6px 8px",
                          borderRadius: 11,
                          backgroundColor: "#181B20",
                          boxShadow: "0 12px 26px rgba(0,0,0,0.22)",
                        }}
                      >
                        <span
                          style={{
                            position: "relative",
                            display: "inline-flex",
                            alignItems: "center",
                            padding: "6px 14px",
                            borderRadius: 7,
                            backgroundColor: frame >= eqClickFrame ? "#1D4ED8" : PALETTE.accentBlue,
                            color: "#FFFFFF",
                            fontSize: 13,
                            fontWeight: 600,
                            ...(Math.abs(eqBtnScale - 1) > 0.001 ? { transform: `scale(${eqBtnScale.toFixed(4)})` } : {}),
                          }}
                        >
                          {t.copyWordBtn}
                          <AnchoredCursor
                            frame={frame}
                            enterFrame={168}
                            clickFrame={eqClickFrame}
                            exitFrame={262}
                            fromX={70}
                            fromY={110}
                          />
                        </span>
                        <span style={{ padding: "5px 9px", color: "#D1D5DB", fontSize: 13 }}>MathML</span>
                        <span style={{ padding: "5px 9px", color: "#D1D5DB", fontSize: 13 }}>LaTeX</span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap: 18 }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                      <span style={{ fontFamily: FONT_MONO, fontSize: 13, color: PALETTE.lightMuted }}>{t.tableLabel}</span>
                      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                        <span
                          style={{
                            position: "relative",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                            padding: "7px 14px",
                            borderRadius: 8,
                            backgroundColor: frame >= tblClickFrame ? "#1D4ED8" : PALETTE.accentBlue,
                            color: "#FFFFFF",
                            fontSize: 13,
                            fontWeight: 600,
                            ...(Math.abs(tblBtnScale - 1) > 0.001 ? { transform: `scale(${tblBtnScale.toFixed(4)})` } : {}),
                          }}
                        >
                          <FileText size={14} /> {t.openWordBtn}
                          <AnchoredCursor
                            frame={frame}
                            enterFrame={544}
                            clickFrame={tblClickFrame}
                            exitFrame={634}
                            fromX={95}
                            fromY={90}
                          />
                        </span>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "7px 10px", borderRadius: 8, backgroundColor: "#F2F4F8", color: PALETTE.lightMuted, fontSize: 12 }}>
                          <ImageIcon size={13} /> {t.copyImgBtn}
                        </span>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "7px 10px", borderRadius: 8, backgroundColor: "#F2F4F8", color: PALETTE.lightMuted, fontSize: 12 }}>
                          <FileSpreadsheet size={13} /> {t.copyTblBtn}
                        </span>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "7px 10px", borderRadius: 8, backgroundColor: "#F2F4F8", color: PALETTE.lightMuted, fontSize: 12 }}>
                          <Copy size={13} /> MD
                        </span>
                      </div>
                    </div>

                    <div style={{ borderRadius: 14, border: `1px solid ${PALETTE.lightBorder}`, overflow: "hidden" }}>
                      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 16 }}>
                        <thead>
                          <tr style={{ backgroundColor: "#F5F7FA", textAlign: "left" }}>
                            {t.tableHeaders.map((h) => (
                              <th key={h} style={{ padding: "14px 18px", fontWeight: 600, color: PALETTE.lightInk }}>
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {t.tableRows.map(([a, b, c]) => (
                            <tr key={a} style={{ borderTop: `1px solid ${PALETTE.lightBorder}` }}>
                              <td style={{ padding: "16px 18px", color: PALETTE.lightInk, fontWeight: 500 }}>{a}</td>
                              <td style={{ padding: "16px 18px", fontFamily: "Georgia, serif", fontStyle: "italic", color: PALETTE.lightInk }}>{b}</td>
                              <td style={{ padding: "16px 18px", fontFamily: FONT_MONO, color: PALETTE.accentBlue }}>{c}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </WindowCard>
            </div>

            {activeWordSlide > 0.005 && (
              <div
                style={{
                  position: "absolute",
                  right: 0,
                  transform: `translate(${wordX.toFixed(3)}px, 0)`,
                  opacity: activeWordSlide,
                }}
              >
                <WindowCard radius={22} style={{ width: 760, height: 610, display: "flex", flexDirection: "column" }}>
                  <div
                    style={{
                      height: 52,
                      backgroundColor: "#185ABD",
                      padding: "0 20px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      color: "#FFFFFF",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      <TrafficLights />
                      <span style={{ fontSize: 14, fontWeight: 600 }}>{t.wordDocTitle}</span>
                    </div>
                    <span style={{ fontSize: 12, opacity: 0.85, fontFamily: FONT_MONO }}>
                      {isTablePhase ? t.wordBadgeTbl : t.wordBadgeEq}
                    </span>
                  </div>

                  <div
                    style={{
                      height: 36,
                      backgroundColor: "#F3F5F8",
                      borderBottom: "1px solid #E1E5EB",
                      padding: "0 22px",
                      display: "flex",
                      alignItems: "center",
                      gap: 20,
                      fontSize: 12,
                      color: "#4A5568",
                    }}
                  >
                    <span>{t.wordRibbon[0]}</span>
                    <span>{t.wordRibbon[1]}</span>
                    <span style={{ color: "#185ABD", fontWeight: 600, borderBottom: "2px solid #185ABD", padding: "8px 0" }}>
                      {isTablePhase ? t.wordRibbon[2] : t.wordRibbon[3]}
                    </span>
                    <span>{t.wordRibbon[4]}</span>
                  </div>

                  <div style={{ flex: 1, backgroundColor: "#ECEFF4", padding: "24px 36px", display: "flex", justifyContent: "center" }}>
                    <div
                      style={{
                        width: "100%",
                        backgroundColor: "#FFFFFF",
                        borderRadius: 4,
                        boxShadow: "0 4px 16px rgba(0,0,0,0.08)",
                        padding: "30px 36px",
                      }}
                    >
                      <div style={{ fontSize: 19, fontWeight: 700, color: "#181B20", marginBottom: 12 }}>
                        {isTablePhase ? t.wordSecTbl : t.wordSecEq}
                      </div>
                      <div style={{ fontSize: 14, lineHeight: 1.7, color: "#48484A", marginBottom: 22 }}>
                        {isTablePhase ? t.wordDescTbl : t.wordDescEq}
                      </div>

                      {!isTablePhase ? (
                        <div
                          style={{
                            opacity: eqPasteP,
                            transform: eqPasteP < 0.999 ? `translate(0, ${((1 - eqPasteP) * 10).toFixed(3)}px)` : "none",
                            border: "1.5px solid #185ABD",
                            borderRadius: 4,
                            padding: "26px 22px",
                            backgroundColor: "rgba(24, 90, 189, 0.03)",
                            position: "relative",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <div
                            style={{
                              position: "absolute",
                              top: -11,
                              left: 10,
                              backgroundColor: "#185ABD",
                              color: "#FFFFFF",
                              fontSize: 11,
                              fontWeight: 600,
                              padding: "1px 8px",
                              borderRadius: 3,
                            }}
                          >
                            {t.wordEqTag}
                          </div>
                          <div
                            style={{
                              fontFamily: '"Cambria Math", "Times New Roman", Georgia, serif',
                              fontSize: 30,
                              color: "#181B20",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 10,
                              whiteSpace: "nowrap",
                            }}
                          >
                            <span><i>f</i>(<i>x</i>) =</span>
                            <span style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", lineHeight: 1.05 }}>
                              <span style={{ borderBottom: "1.5px solid #181B20", padding: "0 8px 3px", fontSize: 23 }}>1</span>
                              <span style={{ paddingTop: 3, fontSize: 23 }}><i>σ</i>√(2<i>π</i>)</span>
                            </span>
                            <span>exp</span>
                            <span style={{ fontSize: 38, fontWeight: 300 }}>(</span>
                            <span>−</span>
                            <span style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", lineHeight: 1.05 }}>
                              <span style={{ borderBottom: "1.5px solid #181B20", padding: "0 8px 3px", fontSize: 22 }}>
                                (<i>x</i> − <i>μ</i>)²
                              </span>
                              <span style={{ paddingTop: 3, fontSize: 22 }}>2<i>σ</i>²</span>
                            </span>
                            <span style={{ fontSize: 38, fontWeight: 300 }}>)</span>
                            <span style={{ width: 2, height: 34, backgroundColor: "#185ABD", marginLeft: 2, opacity: blink }} />
                          </div>
                        </div>
                      ) : (
                        <div style={{ opacity: tblOpenP, transform: tblOpenP < 0.999 ? `translate(0, ${((1 - tblOpenP) * 10).toFixed(3)}px)` : "none" }}>
                          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
                            <thead>
                              <tr style={{ backgroundColor: "#EBF3FC" }}>
                                {t.wordTblHeaders.map((h) => (
                                  <th key={h} style={{ border: "1px solid #C5D7ED", padding: "10px 12px", textAlign: "left", color: "#185ABD" }}>
                                    {h}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {t.tableRows.map(([a, b, c]) => (
                                <tr key={a}>
                                  <td style={{ border: "1px solid #D9E2EC", padding: "11px 12px", color: "#181B20" }}>{a}</td>
                                  <td style={{ border: "1px solid #D9E2EC", padding: "11px 12px", fontFamily: "Georgia, serif", fontStyle: "italic", color: "#185ABD", backgroundColor: "rgba(24,90,189,0.03)" }}>{b}</td>
                                  <td style={{ border: "1px solid #D9E2EC", padding: "11px 12px", fontFamily: FONT_MONO, color: "#181B20" }}>{c}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                </WindowCard>
              </div>
            )}
          </div>

          <SteadyToast text={t.toastEq} age={frame - 226} holdFrames={220} bottom={24} />
          <SteadyToast text={t.toastTbl} age={frame - 598} holdFrames={220} bottom={24} />
        </div>
      )}
    </SceneStage>
  );
};
