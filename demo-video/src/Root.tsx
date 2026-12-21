import React from "react";
import { Composition } from "remotion";
import { SalvoDemo, INTRO_FRAMES, OUTRO_FRAMES } from "./SalvoDemo";
import scenes from "./scenes.json";

const FPS = 30;
const footageFrames = Math.round((scenes.durationMs / 1000) * FPS);

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="SalvoDemo"
      component={SalvoDemo}
      durationInFrames={INTRO_FRAMES + footageFrames + OUTRO_FRAMES}
      fps={FPS}
      width={1920}
      height={1080}
    />
  );
};
