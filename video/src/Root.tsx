import "./fonts";
import { Composition, registerRoot } from "remotion";
import { DryTriggerDemo } from "./DryTriggerDemo";
import { FPS, W, H } from "./constants";

export const RemotionRoot: React.FC = () => (
  <>
    <Composition
      id="DryTriggerDemo"
      component={DryTriggerDemo}
      durationInFrames={2700}
      fps={FPS}
      width={W}
      height={H}
    />
  </>
);

registerRoot(RemotionRoot);
