import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { getCurrentUser, orgHasAccess } from '@/server/auth';
import { orgHasProduct } from '@/server/products';
import { linkCrmUser, type LinkResult } from './link';

/** Platform admins' "open this workspace" choice (Engage admin console). Only honoured for platform admins. */
export const ADMIN_WORKSPACE_COOKIE = 'engage_ws';

/** Engage access for the person signed in to Orqad AI CRM, or why there is none. */
export const engageAccess = cache(async (): Promise<LinkResult | null> => {
  const s = await getCurrentUser();
  if (!s) return null;
  const admin = s.user.isPlatformAdmin;
  if (!admin && !orgHasAccess(s.org)) return { error: 'Your company is not active yet.' };
  if (!admin && !orgHasProduct(s.org, 'engage')) return { error: 'Engage is not switched on for your company yet. Ask the Orqad AI team.' };
  return linkCrmUser(
    { org: { id: s.org.id, name: s.org.name }, user: { email: s.user.email, name: s.user.name, role: s.user.role, isPlatformAdmin: admin } },
    admin ? (await cookies()).get(ADMIN_WORKSPACE_COOKIE)?.value : undefined,
  );
});

/** The signed-in Engage user, for server components and route handlers. */
export async function currentUser() {
  const r = await engageAccess();
  return r && 'user' in r ? r.user : null;
}
