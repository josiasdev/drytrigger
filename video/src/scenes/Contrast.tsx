import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { COLORS } from "../constants";
import { INTER } from "../fonts";

const Row: React.FC<{ text: string; bad?: boolean }> = ({ text, bad }) => (
  <div style={{ fontFamily: INTER, fontSize: 28, color: bad ? "#fca5a5" : "#bbf7d0", marginBottom: 18 }}>
    {bad ? "x " : "+ "}{text}
  </div>
);

export const Contrast: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const left = spring({ frame: frame - 10, fps, config: { damping: 18, stiffness: 150 } });
  const right = spring({ frame: frame - 60, fps, config: { damping: 18, stiffness: 150 } });
  const divider = interpolate(frame, [40, 60], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const leftOp = interpolate(left, [0, 0.35], [0, 1], { extrapolateRight: "clamp" });
  const rightOp = interpolate(right, [0, 0.35], [0, 1], { extrapolateRight: "clamp" });

  return (
    <AbsoluteFill style={{ background: COLORS.bg, padding: 90 }}>
      <div style={{ fontFamily: INTER, fontSize: 26, fontWeight: 700, color: COLORS.muted, letterSpacing: 4, marginBottom: 30 }}>THE GAP</div>
      <div style={{ display: "flex", gap: 40, alignItems: "stretch", flex: 1 }}>
        <div style={{ flex: 1, background: "#1a1212", border: `1px solid #3f1d1d`, borderRadius: 20, padding: 40, opacity: leftOp, transform: `scale(${interpolate(left,[0,1],[0.95,1])})` }}>
          <div style={{ fontFamily: INTER, fontSize: 42, fontWeight: 800, color: COLORS.red, marginBottom: 28 }}>Traditional insurance</div>
          <Row bad text="Manual field inspections" />
          <Row bad text="Weeks or months to settle" />
          <Row bad text="Opaque decisions" />
          <Row bad text="High operational cost" />
        </div>
        <div style={{ width: 2, background: COLORS.border, opacity: divider }} />
        <div style={{ flex: 1, background: "#0f1a14", border: `1px solid ${COLORS.accentDim}`, borderRadius: 20, padding: 40, opacity: rightOp, transform: `scale(${interpolate(right,[0,1],[0.95,1])})` }}>
          <div style={{ fontFamily: INTER, fontSize: 42, fontWeight: 800, color: COLORS.accent, marginBottom: 28 }}>DryTrigger</div>
          <Row text="Rainfall data from two sources" />
          <Row text="Automatic on-chain payout" />
          <Row text="Transparent payload hash and TX" />
          <Row text="Built for fast settlement" />
        </div>
      </div>
    </AbsoluteFill>
  );
};
