import { AbsoluteFill, Sequence } from "remotion";
import { COLORS } from "./constants";
import { Hook } from "./scenes/Hook";
import { Contrast } from "./scenes/Contrast";
import { Pitch } from "./scenes/Pitch";
import { DashboardDemo } from "./scenes/DashboardDemo";
import { Proof } from "./scenes/Proof";
import { Close } from "./scenes/Close";

// Timeline (30fps, 2700 frames = 90s)
//    0 -  360  (0:00 - 0:12)  Hook
//  360 -  600  (0:12 - 0:20)  Contrast
//  600 -  960  (0:20 - 0:32)  Pitch
//  960 - 1500  (0:32 - 0:50)  Dashboard demo
// 1500 - 2160  (0:50 - 1:12)  Proof
// 2160 - 2700  (1:12 - 1:30)  Close

export const DryTriggerDemo: React.FC = () => (
  <AbsoluteFill style={{ background: COLORS.bg }}>
    <Sequence from={0} durationInFrames={360}><Hook /></Sequence>
    <Sequence from={360} durationInFrames={240}><Contrast /></Sequence>
    <Sequence from={600} durationInFrames={360}><Pitch /></Sequence>
    <Sequence from={960} durationInFrames={540}><DashboardDemo /></Sequence>
    <Sequence from={1500} durationInFrames={660}><Proof /></Sequence>
    <Sequence from={2160} durationInFrames={540}><Close /></Sequence>
  </AbsoluteFill>
);
