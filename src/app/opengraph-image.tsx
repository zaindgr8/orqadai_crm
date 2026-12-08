import { ImageResponse } from "next/og";
import { BRAND, FACE } from "@/components/logo";

export const alt = "Orqad AI CRM: the AI real estate CRM for Dubai and the UAE";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** The card shown when the site is shared on WhatsApp, LinkedIn, X or Facebook. */
export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: BRAND.cream, padding: 72, fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <svg width={88} height={88} viewBox="0 0 100 100">
            <circle cx={FACE.head.cx} cy={FACE.head.cy} r={FACE.head.r} fill={BRAND.coral} />
            {FACE.eyes.map((e, i) => (
              <rect key={i} x={e.x} y={e.y} width={e.width} height={e.height} rx={e.rx} fill={BRAND.ink} />
            ))}
            <path d={FACE.smile} fill="none" stroke={BRAND.ink} strokeWidth={6.5} strokeLinecap="round" />
            <circle cx={FACE.tail.cx} cy={FACE.tail.cy} r={FACE.tail.r} fill={BRAND.violet} />
          </svg>
          <div style={{ display: "flex", fontSize: 56, fontWeight: 800, color: BRAND.ink, letterSpacing: -2 }}>orqad</div>
          <div style={{ display: "flex", fontSize: 24, fontWeight: 700, color: "white", background: BRAND.violet, borderRadius: 999, padding: "4px 16px" }}>AI CRM</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 28, fontWeight: 700, color: BRAND.coralDeep, textTransform: "uppercase", letterSpacing: 4 }}>AI real estate CRM · Dubai &amp; UAE</div>
          <div style={{ display: "flex", fontSize: 84, fontWeight: 800, color: BRAND.ink, lineHeight: 1.02, letterSpacing: -3, marginTop: 16 }}>Where Business Meets Intelligence.</div>
        </div>
        <div style={{ display: "flex", fontSize: 30, color: "#5b5a6e" }}>Bayut · Property Finder · Dubizzle · Meta · WhatsApp leads in one pipeline</div>
      </div>
    ),
    size,
  );
}
