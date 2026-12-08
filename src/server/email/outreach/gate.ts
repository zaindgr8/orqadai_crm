import { unfilledTags } from "./merge";

/**
 * The last check before an email leaves, in code rather than in an AI prompt: a bad draft
 * or a do-not-contact address can never reach anyone. Returns the reasons to stop, or [].
 */
export function preSendCheck(msg: { to: string; subject: string; body: string }, suppressed: Set<string>): string[] {
  const reasons: string[] = [];
  const to = msg.to.trim().toLowerCase();
  const domain = to.split("@")[1] ?? "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) reasons.push("The address isn't a valid email.");
  if (suppressed.has(to)) reasons.push("This address is on your do-not-contact list.");
  else if (domain && suppressed.has(domain)) reasons.push(`${domain} is on your do-not-contact list.`);
  if (!msg.subject.trim()) reasons.push("The subject is empty.");
  if (msg.body.trim().length < 20) reasons.push("The email is empty or too short.");
  const tags = [...new Set([...unfilledTags(msg.subject), ...unfilledTags(msg.body)])];
  if (tags.length) reasons.push(`No value for ${tags.map((t) => `{{${t}}}`).join(", ")}.`);
  if (msg.subject.length > 140) reasons.push("The subject is too long.");
  return reasons;
}
