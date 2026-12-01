/**
 * PropMate logo (Brand Identity v1.0): a rook whose battlements crown a P drawn
 * in one stroke, with the coral lead dot inside. Geometry traced from the
 * official mark (1024 grid). Never add shadows, gradients or outlines, and
 * never recolour the dot.
 */
export const MARK = {
  viewBox: "176 96 608 912",
  crown:
    "M208 112H336a16 16 0 0 1 16 16V208H400V128a16 16 0 0 1 16-16H544a16 16 0 0 1 16 16V208H608V128a16 16 0 0 1 16-16H752a16 16 0 0 1 16 16V368a16 16 0 0 1-16 16H208a16 16 0 0 1-16-16V128a16 16 0 0 1 16-16Z",
  // Outer P plus the bowl cut-out (even-odd), so the background shows through.
  p: "M240 512a64 64 0 0 1 64-64H529a207 207 0 0 1 0 414H368V928a64 64 0 0 1-128 0ZM368 576V736H528a80 80 0 0 0 0-160Z",
  dot: { cx: 496, cy: 656, r: 54 },
} as const;

export const BRAND = { ink: "#0b1b2b", teal: "#0f766e", mint: "#5eead4", coral: "#f97362" } as const;

export function LogoMark({ light = false, size = 28 }: { light?: boolean; size?: number }) {
  return (
    <svg height={size} width={(size * 608) / 912} viewBox={MARK.viewBox} aria-hidden className="shrink-0">
      <path d={MARK.crown} fill={light ? BRAND.mint : BRAND.teal} />
      <path d={MARK.p} fill={light ? "#ffffff" : BRAND.ink} fillRule="evenodd" />
      <circle {...MARK.dot} fill={BRAND.coral} />
    </svg>
  );
}

/** Square app icon: teal tile, light-mint crown, white P. */
export function AppIcon({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 1024 1024" aria-hidden className="shrink-0">
      <rect width="1024" height="1024" rx="232" fill={BRAND.teal} />
      <g transform="translate(512 552) scale(0.66) translate(-480 -552)">
        <path d={MARK.crown} fill="#9df5e5" />
        <path d={MARK.p} fill="#ffffff" fillRule="evenodd" />
        <circle {...MARK.dot} fill={BRAND.coral} />
      </g>
    </svg>
  );
}

export function Logo({ light = false, size = 28 }: { light?: boolean; size?: number }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark light={light} size={size} />
      <span className={`font-display text-xl font-bold tracking-tight ${light ? "text-white" : "text-ink"}`}>
        Prop<span className={light ? "text-mint" : "text-brand"}>Mate</span>
      </span>
    </span>
  );
}
