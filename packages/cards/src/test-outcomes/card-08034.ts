// RR Fast, ST.2 and ST.8. The effect follows the milled copy only during this turn.
import { getInvestigator, registerPlayerCard } from '@lcg/engine'
registerPlayerCard({
  code: '08034',
  canPlay: (s, by) => s.activeTurn === by && getInvestigator(s, by).deck.length > 0,
  play: (_s, by) => [{ type: 'MarkTopForTests', investigator: by }],
})
