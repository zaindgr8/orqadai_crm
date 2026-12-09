import { describe, expect, it } from "vitest";
import { keepTrustworthy, trustworthy } from "@/lib/brochure-design";
import { photoUrl } from "@/lib/photo";

const facts = "Homes: 2-4 bed\nSizes: 1,836 to 3,662 sq ft\nHandover: Q4 2026";

describe("brochure words", () => {
  it("drops made-up numbers and keeps real ones", () => {
    expect(trustworthy("From 1836 sq ft, ready in 2026.", facts)).toBe(true);
    expect(trustworthy("It has 999 floors.", facts)).toBe(false);
  });
  it("drops claims about returns", () => {
    expect(trustworthy("Guaranteed income for you.", facts)).toBe(false);
    expect(trustworthy("Strong rental yields.", facts)).toBe(false);
  });
  it("removes only the bad sentence, and keeps paragraphs", () => {
    expect(keepTrustworthy("Calm rooms. It has 999 floors. Wide views.\n\nHandover is 2026.", facts)).toBe("Calm rooms. Wide views.\n\nHandover is 2026.");
  });
});

describe("brochure photos", () => {
  it("resizes catalogue photos only", () => {
    expect(photoUrl("https://reelly-backend.s3.amazonaws.com/a b.png")).toBe("/api/photo?w=1600&src=a%20b.png");
    expect(photoUrl("https://evil.example/x.png")).toBe("https://evil.example/x.png");
  });
});
