/** Recent Engage sign-in answers (see linkCrmUser), kept on globalThis so dev reloads share it. */
const g = globalThis as unknown as { __engageLinks?: Map<string, { at: number; result: unknown }> };
export const links = (g.__engageLinks ??= new Map());

/** Drops remembered Engage sign-ins, after an Engage account or workspace changes. */
export const forgetLinks = () => links.clear();
