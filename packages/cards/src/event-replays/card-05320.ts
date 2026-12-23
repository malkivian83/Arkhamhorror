import { canReplayEvent } from '@lcg/engine'
import { cardName, exhaust, option, registerAdvancedCard } from '../advanced-tests/common'
registerAdvancedCard({
  code: '05320',
  observesEventPlay: true,
  replaysEvents: true,
  // FAQ v2.5: an event that removed itself from the game cannot be played again.
  reactions: (s, t, a) =>
    t.type === 'afterEventPlayed' &&
    t.investigator === a.owner &&
    t.resting &&
    !a.exhausted &&
    canReplayEvent(s, a.owner, t.code, t.resting)
      ? [
          {
            ...option(a, [
              exhaust(a),
              { type: 'ReplayEvent', investigator: a.owner, code: t.code, from: t.resting },
            ]),
            label: 'ability.replayEvent',
            params: { card: cardName(a.code), event: cardName(t.code) },
          },
        ]
      : [],
})
