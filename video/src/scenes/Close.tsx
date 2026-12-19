import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { COLORS, CONTRACT_ID } from "../constants";
import { INTER, MONO } from "../fonts";

export const Close: React.FC = () => {
  const frame = useCurrentFrame();
  const phase1 = interpolate(frame, [0, 20, 220, 260], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const phase2 = interpolate(frame, [260, 300], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  return (
    <AbsoluteFill style={{ background: `radial-gradient(ellipse at 50% 40%, #0a1a0f 0%, ${COLORS.bg} 65%)`, justifyContent: "center", alignItems: "center" }}>
      <div style={{ position: "absolute", inset: 0, opacity: phase1, display: "flex", justifyContent: "center", alignItems: "center" }}>
        <div style={{ textAlign: "center", width: 1200 }}>
          <div style={{ fontFamily: INTER, fontSize: 28, color: COLORS.accent, fontWeight: 700, letterSpacing: 4 }}>BUILT FOR THE REAL WORLD</div>
          <div style={{ fontFamily: INTER, fontSize: 68, color: COLORS.white, fontWeight: 800, marginTop: 24, lineHeight: 1.15 }}>
            Drought insurance that pays when the data says it should.
          </div>
          <div style={{ fontFamily: INTER, fontSize: 30, color: COLORS.offWhite, marginTop: 28 }}>
            Open-Meteo + NASA POWER + Soroban + Stellar Testnet
          </div>
        </div>
      </div>

      <div style={{ position: "absolute", inset: 0, opacity: phase2, display: "flex", justifyContent: "center", alignItems: "center" }}>
        <div style={{ textAlign: "center", width: 1300 }}>
          <div style={{ fontFamily: INTER, fontSize: 84, color: COLORS.white, fontWeight: 900 }}>DryTrigger</div>
          <div style={{ fontFamily: INTER, fontSize: 34, color: COLORS.accent, marginTop: 16, fontWeight: 600 }}>
            Parametric drought protection on Stellar
          </div>
          <div style={{ marginTop: 40, fontFamily: MONO, fontSize: 20, color: COLORS.muted }}>
            {CONTRACT_ID}
          </div>
          <div style={{ marginTop: 20, fontFamily: INTER, fontSize: 24, color: COLORS.offWhite }}>
            github.com/josiasdev/drytrigger
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
