import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { COLORS, CONTRACT_ID, TX_CREATE_POLICY, TX_PAYOUT } from "../constants";
import { INTER, MONO } from "../fonts";

const Item: React.FC<{ label: string; value: string; delay: number; frame: number; fps: number; color?: string }> = ({ label, value, delay, frame, fps, color }) => {
  const prog = spring({ frame: frame - delay, fps, config: { damping: 18, stiffness: 140 } });
  const op = interpolate(prog, [0, 0.35], [0, 1], { extrapolateRight: "clamp" });
  return (
    <div style={{ marginBottom: 22, opacity: op, transform: `translateY(${interpolate(prog,[0,1],[20,0])}px)` }}>
      <div style={{ fontFamily: INTER, fontSize: 18, color: COLORS.muted, marginBottom: 6 }}>{label}</div>
      <div style={{ fontFamily: MONO, fontSize: 22, color: color || COLORS.offWhite, wordBreak: "break-all" }}>{value}</div>
    </div>
  );
};

export const Proof: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const badge = interpolate(frame, [20, 40], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ background: COLORS.bg, padding: 80 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <div style={{ fontFamily: INTER, fontSize: 24, fontWeight: 700, color: COLORS.accent, letterSpacing: 4 }}>PROOF</div>
          <div style={{ fontFamily: INTER, fontSize: 58, fontWeight: 800, color: COLORS.white, marginTop: 16 }}>Real on-chain evidence (Stellar Testnet)</div>
        </div>
        <div style={{ opacity: badge, border: `2px solid ${COLORS.accent}`, color: COLORS.accent, padding: "10px 18px", borderRadius: 10, fontFamily: INTER, fontWeight: 800, fontSize: 20 }}>
          REAL TESTNET TRANSACTIONS
        </div>
      </div>
      <div style={{ marginTop: 40, background: COLORS.bgCard, border: `1px solid ${COLORS.border}`, borderRadius: 20, padding: 36 }}>
        <Item label="Contract ID (drytrigger_vault)" value={CONTRACT_ID} delay={20} frame={frame} fps={fps} color={COLORS.cyan} />
        <Item label="TX #2 create_policy" value={TX_CREATE_POLICY} delay={70} frame={frame} fps={fps} />
        <Item label="TX #3 report_and_settle (automatic payout)" value={TX_PAYOUT} delay={120} frame={frame} fps={fps} color={COLORS.accent} />
        <div style={{ marginTop: 18, fontFamily: INTER, fontSize: 24, color: COLORS.offWhite, opacity: interpolate(frame, [170, 200], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }}>
          Verified on Stellar Expert. No private keys committed. Open source repository.
        </div>
      </div>
    </AbsoluteFill>
  );
};
