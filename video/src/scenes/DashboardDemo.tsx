import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { COLORS, CONTRACT_ID } from "../constants";
import { INTER, MONO } from "../fonts";

const Panel: React.FC<{ title: string; children: React.ReactNode; style?: React.CSSProperties }> = ({ title, children, style }) => (
  <div style={{ background: COLORS.bgCard, border: `1px solid ${COLORS.border}`, borderRadius: 16, padding: 24, ...style }}>
    <div style={{ fontFamily: INTER, fontSize: 18, color: COLORS.muted, marginBottom: 12 }}>{title}</div>
    {children}
  </div>
);

export const DashboardDemo: React.FC = () => {
  const frame = useCurrentFrame();
  const step = frame < 120 ? 0 : frame < 300 ? 1 : 2;
  const cursor = interpolate(frame % 60, [0, 30, 60], [0.3, 1, 0.3]);

  return (
    <AbsoluteFill style={{ background: COLORS.bg, padding: 60 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
        <div>
          <div style={{ fontFamily: INTER, fontSize: 22, color: COLORS.accent, fontWeight: 700, letterSpacing: 3 }}>LIVE DEMO FLOW</div>
          <div style={{ fontFamily: INTER, fontSize: 52, color: COLORS.white, fontWeight: 800 }}>DryTrigger Dashboard</div>
        </div>
        <div style={{ fontFamily: MONO, fontSize: 16, color: COLORS.muted }}>Contract: {CONTRACT_ID.slice(0, 18)}...</div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
        <Panel title="1. Create policy (wallet signed)">
          <div style={{ fontFamily: INTER, fontSize: 26, color: COLORS.white, marginBottom: 10 }}>Preset: Aracoiaba-CE (-4.376, -38.81)</div>
          <div style={{ fontFamily: INTER, fontSize: 24, color: COLORS.offWhite }}>Threshold: 20 mm | Payout: 10 XLM | Divergence: 10 mm</div>
          <div style={{ marginTop: 22, display: "inline-block", padding: "14px 22px", borderRadius: 10, background: step >= 0 ? COLORS.cyan : COLORS.border, color: "#082f49", fontFamily: INTER, fontWeight: 700, fontSize: 22 }}>
            Create Policy {step === 0 ? <span style={{ opacity: cursor }}>|</span> : "Done"}
          </div>
        </Panel>

        <Panel title="2. Real weather check (Open-Meteo + NASA POWER)">
          <div style={{ fontFamily: INTER, fontSize: 24, color: COLORS.offWhite }}>Source A (Open-Meteo): 6 mm</div>
          <div style={{ fontFamily: INTER, fontSize: 24, color: COLORS.offWhite, marginTop: 8 }}>Source B (NASA POWER): 1 mm</div>
          <div style={{ fontFamily: INTER, fontSize: 24, color: COLORS.white, marginTop: 8 }}>Settled average: 3 mm</div>
          <div style={{ fontFamily: MONO, fontSize: 15, color: COLORS.muted, marginTop: 14 }}>payload_hash: 3b45c4a4802e9f16a1dcc2674f1e3819...</div>
          <div style={{ marginTop: 18, display: "inline-block", padding: "12px 20px", borderRadius: 10, border: `1px solid ${COLORS.accent}`, color: COLORS.accent, fontFamily: INTER, fontWeight: 700, fontSize: 20, opacity: step >= 1 ? 1 : 0.35 }}>
            Verificar Clima Real {step === 1 ? <span style={{ opacity: cursor }}>|</span> : step > 1 ? "Done" : ""}
          </div>
        </Panel>

        <Panel title="3. Demo drought settlement (oracle signed)" style={{ gridColumn: "1 / span 2" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <div style={{ fontFamily: INTER, fontSize: 24, color: COLORS.offWhite }}>Demo reading: 2 mm + 4 mm = settled 3 mm (below 20 mm threshold)</div>
              <div style={{ fontFamily: INTER, fontSize: 28, color: COLORS.accent, marginTop: 12, fontWeight: 700, opacity: step >= 2 ? 1 : 0.2 }}>
                Weather Guard passed. Payout transferred automatically.
              </div>
            </div>
            <div style={{ padding: "16px 24px", borderRadius: 10, background: COLORS.amber, color: "#422006", fontFamily: INTER, fontWeight: 800, fontSize: 24, opacity: step >= 2 ? 1 : 0.5 }}>
              Simular Seca (Modo Demo)
            </div>
          </div>
        </Panel>
      </div>
    </AbsoluteFill>
  );
};
