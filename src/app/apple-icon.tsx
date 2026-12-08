import { ImageResponse } from "next/og";
import { BRAND, FACE } from "@/components/logo";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Home-screen icon for iPhone and iPad: Coral tile, white face, violet tail. */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: BRAND.coral }}>
        <svg width={116} height={116} viewBox="0 0 100 100">
          <circle cx={FACE.head.cx} cy={FACE.head.cy} r={FACE.head.r} fill="#ffffff" />
          {FACE.eyes.map((e, i) => (
            <rect key={i} x={e.x} y={e.y} width={e.width} height={e.height} rx={e.rx} fill={BRAND.ink} />
          ))}
          <path d={FACE.smile} fill="none" stroke={BRAND.ink} strokeWidth={6.5} strokeLinecap="round" />
          <circle cx={FACE.tail.cx} cy={FACE.tail.cy} r={FACE.tail.r} fill={BRAND.violet} />
        </svg>
      </div>
    ),
    size,
  );
}
