// RR Forced, Leaves Play. FAQ 2018: only horror placed on the investigator.
import { registerPlayerCard } from '@lcg/engine'
registerPlayerCard({
  code: '03315',
  takesOwnerHorror: true,
  skillModifier: (_s, a) => a.horror,
  afterLeavingPlay: (_s, a) => [{ type: 'MillDeck', investigator: a.owner, amount: 10 }],
})
