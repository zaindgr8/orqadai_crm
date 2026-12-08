import { json, route } from '@/engage/lib/voice/server/http';
import { getConcurrency, isRestricted, listAgents, listPhoneNumbers } from '@/engage/lib/voice/server/retell';
import { aiEnabled } from '@/engage/lib/voice/server/ai';
import type { DashboardConfig } from '@/engage/lib/voice/types';

export const GET = route(async () => {
  const [agents, phoneNumbers, concurrency] = await Promise.all([listAgents(), listPhoneNumbers(), getConcurrency()]);
  return json({ agents, phoneNumbers, concurrency, restricted: await isRestricted(), aiEnabled: aiEnabled() } satisfies DashboardConfig);
});
