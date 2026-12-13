// RR: Reaction opportunities, Uses, Delayed effects.
import { getInvestigator, playerCardDef, registerPlayerCard } from '@lcg/engine'
import { returnAtEndOfTurn } from '../basic-events/register'
import { react, exhaust } from '../spell-field-tools/common'
registerPlayerCard({
  code: '11020',
  observesEventPlay: true,
  reactions: (state, t, a) => {
    if (t.type !== 'afterEventPlayed' || t.investigator !== a.owner || a.exhausted || a.uses < 1)
      return []
    const event = playerCardDef(t.code)
    if (
      event?.type !== 'event' ||
      !event.traits?.includes('Tactic') ||
      !getInvestigator(state, a.owner).discard.includes(t.code)
    )
      return []
    return [
      react(a, [
        { type: 'SpendUses', asset: a.id, amount: 1 },
        exhaust(a),
        returnAtEndOfTurn(a.owner, t.code),
      ]),
    ]
  },
})
