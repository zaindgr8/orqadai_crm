/**
 * Orqad AI CRM logo (Orqad AI brand identity, CRM 02 "Same face, new colour, violet tail").
 * Nova's face: a Nova Coral circle with ink eyes and smile, plus the Squad Violet tail dot
 * that links every product back to Orqad AI. Wordmark: lowercase "orqad" + AI and CRM pills.
 * The tail stays violet; it turns Ink only on a Coral ground. No shadows, gradients or outlines.
 */
export const BRAND = { coral: "#ff7b5c", coralDeep: "#b8431f", peach: "#ffe6de", violet: "#5b3df5", ink: "#1b1a2e", cream: "#fff8f3" } as const;

/** Face geometry on a 100 × 100 grid. */
export const FACE = {
  head: { cx: 44, cy: 44, r: 40 },
  eyes: [
    { x: 31, y: 29, width: 8, height: 15, rx: 4 },
    { x: 49, y: 29, width: 8, height: 15, rx: 4 },
  ],
  smile: "M28 53 Q44 68 60 53",
  tail: { cx: 85, cy: 86, r: 9.5 },
} as const;

export function LogoMark({ size = 28, face = BRAND.coral, features = BRAND.ink, tail = BRAND.violet }: { size?: number; face?: string; features?: string; tail?: string }) {
  return (
    <svg height={size} width={size} viewBox="0 0 100 100" aria-hidden className="shrink-0">
      <circle {...FACE.head} fill={face} />
      {FACE.eyes.map((e, i) => (
        <rect key={i} {...e} fill={features} />
      ))}
      <path d={FACE.smile} fill="none" stroke={features} strokeWidth={6.5} strokeLinecap="round" />
      <circle {...FACE.tail} fill={tail} />
    </svg>
  );
}

/** Square app icon: the supplied Orqad AI icon tile (ink tile, off-white face and tail, AI). */
export function AppIcon({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 112 112" role="img" aria-label="Orqad AI" className="shrink-0">
      <rect width="112" height="112" rx="26" fill="#0C182A" />
      <g transform="translate(30 13) scale(0.52)">
        <circle cx="45" cy="45" r="37" fill="#EFF1F5" />
        <rect x="31" y="31" width="9" height="17" rx="4.5" fill="#0C182A" />
        <rect x="50" y="31" width="9" height="17" rx="4.5" fill="#0C182A" />
        <path d="M33 57 Q45 66 57 57" fill="none" stroke="#0C182A" strokeWidth={5} strokeLinecap="round" />
        <circle cx="83" cy="83" r="10" fill="#EFF1F5" />
      </g>
      <text x="56" y="94" textAnchor="middle" fontFamily="Inter, 'Helvetica Neue', Arial, sans-serif" fontSize="26" fontWeight="800" letterSpacing="1.5" fill="#EFF1F5">
        AI
      </text>
    </svg>
  );
}

/**
 * Full logo: face + "orqad" + AI pill, with "AI Powered CRM" underneath.
 * `light` is for dark (Ink) grounds. `descriptor={false}` drops the line below (small spaces).
 * `product={false}` shows the parent Orqad AI logo (violet face, no descriptor).
 */
export function Logo({ light = false, size = 28, product = true, descriptor = true }: { light?: boolean; size?: number; product?: boolean; descriptor?: boolean }) {
  const sub = product && descriptor;
  return (
    <span className="flex items-center gap-2" aria-label={product ? "Orqad AI, AI Powered CRM" : "Orqad AI"}>
      <LogoMark size={size} face={product ? BRAND.coral : BRAND.violet} />
      <span className="flex flex-col">
        <span className="flex items-start gap-1">
          <span className={`font-display font-extrabold leading-none tracking-[-0.04em] ${light ? "text-white" : "text-ink"}`} style={{ fontSize: size * 0.82 }}>
            orqad
          </span>
          <span className="pill bg-violet text-white" style={{ fontSize: Math.max(8, size * 0.32), marginTop: -size * 0.06 }}>AI</span>
        </span>
        {sub && (
          <span className={`mt-1 font-extrabold uppercase leading-none tracking-[0.16em] ${light ? "text-coral" : "text-coral-dark"}`} style={{ fontSize: Math.max(8, size * 0.28) }}>
            AI Powered CRM
          </span>
        )}
      </span>
    </span>
  );
}
