import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { COLORS } from "../constants";
import { INTER } from "../fonts";

const props = [
  { label: "WEATHER GUARD", text: "Two independent rainfall sources with divergence and freshness checks.", accent: COLORS.cyan },
  { label: "AUTOMATIC SETTLEMENT", text: "Soroban contract pays the farmer when rainfall is below the threshold.", accent: COLORS.accent },
  { label: "AUDITABLE PROOF", text: "Payload hash, transaction hash, and Stellar Expert links for every action.", accent: COLORS.amber },
];

export const Pitch: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill style={{ background: COLORS.bg, padding: 100 }}>
      <div style={{ fontFamily: INTER, fontSize: 24, fontWeight: 700, color: COLORS.accent, letterSpacing: 4 }}>DRYTRIGGER ON STELLAR</div>
      <div style={{ fontFamily: INTER, fontSize: 64, fontWeight: 800, color: COLORS.white, marginTop: 20, marginBottom: 50 }}>
        Parametric drought insurance, built to pay fast.
      </div>
      <div style={{ display: "flex", gap: 28 }}>
        {props.map((p, i) => {
          const enter = 20 + i * 70;
          const prog = spring({ frame: frame - enter, fps, config: { damping: 16, stiffness: 140 } });
          const op = interpolate(prog, [0, 0.35], [0, 1], { extrapolateRight: "clamp" });
          const y = interpolate(prog, [0, 1], [30, 0], { extrapolateRight: "clamp" });
          return (
            <div key={p.label} style={{ flex: 1, background: COLORS.bgCard, border: `1px solid ${COLORS.border}`, borderTop: `4px solid ${p.accent}`, borderRadius: 18, padding: 34, opacity: op, transform: `translateY(${y}px)` }}>
              <div style={{ fontFamily: INTER, fontSize: 20, fontWeight: 800, color: p.accent, letterSpacing: 2 }}>{p.label}</div>
              <div style={{ fontFamily: INTER, fontSize: 30, color: COLORS.white, marginTop: 20, lineHeight: 1.35 }}>{p.text}</div>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
