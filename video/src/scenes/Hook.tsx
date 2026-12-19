import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { COLORS } from "../constants";
import { INTER } from "../fonts";

export const Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const titleProg = spring({ frame: frame - 10, fps, config: { damping: 18, stiffness: 140 } });
  const titleOp = interpolate(titleProg, [0, 0.35], [0, 1], { extrapolateRight: "clamp" });
  const titleY = interpolate(titleProg, [0, 1], [40, 0], { extrapolateRight: "clamp" });

  const line2Op = interpolate(frame, [70, 100], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const line3Op = interpolate(frame, [140, 170], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const painOp = interpolate(frame, [220, 250], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  return (
    <AbsoluteFill style={{ background: `radial-gradient(ellipse at 50% 40%, #102015 0%, ${COLORS.bg} 65%)`, justifyContent: "center", alignItems: "center" }}>
      <div style={{ width: 1200, textAlign: "center" }}>
        <div style={{ fontFamily: INTER, fontSize: 28, fontWeight: 700, color: COLORS.accent, letterSpacing: 4, opacity: titleOp, transform: `translateY(${titleY}px)` }}>
          WHEN THE RAIN DOES NOT COME
        </div>
        <div style={{ fontFamily: INTER, fontSize: 72, fontWeight: 800, color: COLORS.white, marginTop: 30, lineHeight: 1.1, opacity: titleOp, transform: `translateY(${titleY}px)` }}>
          Small farmers lose months waiting for insurance claims.
        </div>
        <div style={{ fontFamily: INTER, fontSize: 34, color: COLORS.offWhite, marginTop: 36, opacity: line2Op }}>
          Drought hits fast. Payouts arrive slow.
        </div>
        <div style={{ fontFamily: INTER, fontSize: 30, color: COLORS.muted, marginTop: 24, opacity: line3Op }}>
          Manual inspections. Paperwork. Uncertainty.
        </div>
        <div style={{ fontFamily: INTER, fontSize: 34, color: COLORS.red, marginTop: 40, opacity: painOp, fontWeight: 600 }}>
          The people who need help most wait the longest.
        </div>
      </div>
    </AbsoluteFill>
  );
};
