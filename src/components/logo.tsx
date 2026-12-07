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

/** Square app icon: Coral tile, white face, violet tail. */
export function AppIcon({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden className="shrink-0">
      <rect width="100" height="100" rx="24" fill={BRAND.coral} />
      <g transform="translate(18 18) scale(0.64)">
        <circle {...FACE.head} fill="#ffffff" />
        {FACE.eyes.map((e, i) => (
          <rect key={i} {...e} fill={BRAND.ink} />
        ))}
        <path d={FACE.smile} fill="none" stroke={BRAND.ink} strokeWidth={6.5} strokeLinecap="round" />
        <circle {...FACE.tail} fill={BRAND.violet} />
      </g>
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
