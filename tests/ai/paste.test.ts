import { describe, expect, it } from "vitest";
import { pasteFields } from "@/lib/ai-paste";

const allowed = { name: "text", budgetMax: "number", purpose: ["buy", "rent"], dueAt: "when" } as const;

describe("pasteFields", () => {
  it("reads JSON out of a chatty answer", () => {
    expect(pasteFields('Sure!\n```json\n{"name":"Aisha","budgetMax":"1,800,000 AED","purpose":"buy"}\n```', allowed)).toEqual({ name: "Aisha", budgetMax: "1800000", purpose: "buy" });
  });
  it("drops fields it does not know, choices that do not exist and bad values", () => {
    expect(pasteFields('{"role":"owner","purpose":"steal","budgetMax":"lots","dueAt":"tomorrow","name":"null"}', allowed)).toEqual({});
  });
  it("survives an answer that is not JSON", () => {
    expect(pasteFields("I could not find anything", allowed)).toEqual({});
    expect(pasteFields("{broken", allowed)).toEqual({});
  });
});
