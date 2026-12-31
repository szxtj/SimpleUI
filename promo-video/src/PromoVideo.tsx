import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile } from "remotion";
import { Locale, PALETTE, SCENES } from "./theme";
import { Scene1Opening } from "./scenes/Scene1Opening";
import { Scene2Studio } from "./scenes/Scene2Studio";
import { Scene3WordExport } from "./scenes/Scene3WordExport";
import { Scene4Floating } from "./scenes/Scene4Floating";
import { Scene5Workspaces } from "./scenes/Scene5Workspaces";
import { Scene6Architecture } from "./scenes/Scene6Architecture";
import { Scene7Closing } from "./scenes/Scene7Closing";

export const PromoVideo: React.FC<{ locale?: Locale }> = ({ locale = "zh" }) => {
  return (
    <AbsoluteFill style={{ backgroundColor: PALETTE.darkBg }}>
      <Audio src={staticFile("assets/soundtrack.m4a")} volume={0.92} />

      <Sequence from={SCENES.opening.from} durationInFrames={SCENES.opening.duration}>
        <Scene1Opening locale={locale} />
      </Sequence>

      <Sequence from={SCENES.studio.from} durationInFrames={SCENES.studio.duration}>
        <Scene2Studio locale={locale} />
      </Sequence>

      <Sequence from={SCENES.wordExport.from} durationInFrames={SCENES.wordExport.duration}>
        <Scene3WordExport locale={locale} />
      </Sequence>

      <Sequence from={SCENES.floating.from} durationInFrames={SCENES.floating.duration}>
        <Scene4Floating locale={locale} />
      </Sequence>

      <Sequence from={SCENES.workspaces.from} durationInFrames={SCENES.workspaces.duration}>
        <Scene5Workspaces locale={locale} />
      </Sequence>

      <Sequence from={SCENES.arch.from} durationInFrames={SCENES.arch.duration}>
        <Scene6Architecture locale={locale} />
      </Sequence>

      <Sequence from={SCENES.closing.from} durationInFrames={SCENES.closing.duration}>
        <Scene7Closing locale={locale} />
      </Sequence>
    </AbsoluteFill>
  );
};
