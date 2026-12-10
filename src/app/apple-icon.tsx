import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Home-screen icon for iPhone and iPad: the supplied Orqad AI icon tile. */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#0C182A" }}>
        <svg width={180} height={180} viewBox="0 0 112 112">
          <rect width="112" height="112" fill="#0C182A" />
          <g transform="translate(30 13) scale(0.52)">
            <circle cx="45" cy="45" r="37" fill="#EFF1F5" />
            <rect x="31" y="31" width="9" height="17" rx="4.5" fill="#0C182A" />
            <rect x="50" y="31" width="9" height="17" rx="4.5" fill="#0C182A" />
            <path d="M33 57 Q45 66 57 57" fill="none" stroke="#0C182A" strokeWidth={5} strokeLinecap="round" />
            <circle cx="83" cy="83" r="10" fill="#EFF1F5" />
          </g>
          <text x="56" y="94" textAnchor="middle" fontFamily="Arial, sans-serif" fontSize="26" fontWeight="800" letterSpacing="1.5" fill="#EFF1F5">
            AI
          </text>
        </svg>
      </div>
    ),
    size,
  );
}
