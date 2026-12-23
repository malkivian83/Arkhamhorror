import type { InvestigatorId, Message } from '@lcg/engine'
/** "Search your bonded cards for …": take set-aside copies. */
export const take = (
  investigator: InvestigatorId,
  code: string,
  count: number,
  to: 'deck' | 'play' | 'asset',
  more: { asset?: string; uses?: number } = {},
): Message => ({ type: 'TakeSetAside', investigator, code, count, to, bonded: true, ...more })
