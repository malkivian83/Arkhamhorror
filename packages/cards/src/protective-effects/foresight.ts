// RR: Defeat, Threat Area, Discard Piles, Copy, Peril, Drawing Cards, Cancel, Remove from Game.
import {
  enemiesAt,
  getInvestigator,
  playerCardDef,
  type GameState,
  type Message,
} from '@lcg/engine'
import { ask, cardName, event, option, registerAdvancedCard } from '../advanced-tests/common'

const CHEAT = '03310'
const FOOL = '06156'
const FORESIGHT = '08064'

registerAdvancedCard({
  code: CHEAT,
  canPlay: () => false,
  handReactions: (s, t, by) =>
    t.type !== 'whenWouldBeDefeated' || t.investigator !== by
      ? []
      : event(CHEAT, by, [
          { type: 'DisengageAll', investigator: by },
          ...Object.values(s.treacheries)
            .filter(
              (c) =>
                c.placement.type === 'threatArea' && c.placement.investigator === by && !c.hidden,
            )
            .map((c): Message => ({ type: 'DiscardTreachery', treachery: c.id })),
          { type: 'Heal', investigator: by, healer: by, damage: 2, horror: 2 },
          { type: 'PlayerCardEffect', code: CHEAT, investigator: by, step: 'escape' },
          { type: 'RemoveFromDiscard', investigator: by, code: CHEAT, playedEvent: true },
        ]),
  effect: (s, by, step) =>
    step !== 'escape'
      ? []
      : [
          ...ask(
            by,
            Object.values(s.locations)
              .filter(
                (l) =>
                  l.revealed &&
                  l.id !== getInvestigator(s, by).location &&
                  !enemiesAt(s, l.id).length,
              )
              .map((l) => ({
                label: 'choice.location',
                params: { location: l.name },
                target: { type: 'location', id: l.id },
                then: [{ type: 'MoveTo', investigator: by, location: l.id }],
              })),
          ),
          ...(s.activeTurn === by ? [{ type: 'EndTurn' as const, investigator: by }] : []),
        ],
})

registerAdvancedCard({
  code: FOOL,
  canPlay: () => false,
  observesTreacheryDiscard: true,
  handReactions: (s, t, by) =>
    t.type === 'whenTreacheryDiscarded' && t.investigator === by && s.treacheries[t.treachery]
      ? event(FOOL, by, [
          { type: 'PutEventIntoPlay', investigator: by, code: FOOL, treachery: t.treachery },
        ])
      : [],
  reactions: (s, t, a) => {
    if (t.type !== 'whenTreacheryDrawn') return []
    const c = s.treacheries[t.treachery]
    return !c ||
      c.canceled ||
      c.name !== a.attachedTreachery?.name ||
      (t.investigator !== a.owner && c.keywords.includes('peril'))
      ? []
      : [
          {
            ...option(a, [
              { type: 'DiscardAsset', asset: a.id, asCost: true },
              { type: 'CancelRevelation', treachery: c.id },
            ]),
            label: 'ability.cancelRevelationOf',
            params: { card: cardName(FOOL), treachery: c.name },
          },
        ]
  },
})

/** Every title this investigator could draw, without revealing where each card is. */
export function drawableNames(s: GameState, by: string, deck: 'player' | 'encounter'): string[] {
  const i = getInvestigator(s, by)
  const names =
    deck === 'encounter'
      ? [...s.encounterDeck, ...s.encounterDiscard].map((c) => c.name)
      : [
          ...i.deck,
          ...i.discard,
          ...i.hand,
          ...Object.values(s.assets)
            .filter((a) => (a.originalOwner ?? a.owner) === by)
            .map((a) => a.code),
        ].map((c) => playerCardDef(c)?.name ?? c)
  return [...new Set(names)].sort()
}
registerAdvancedCard({
  code: FORESIGHT,
  canPlay: () => false,
  observesEncounterDraw: true,
  observesPlayerDraw: true,
  handReactions: (s, t, by) => {
    if (t.type !== 'wouldDrawTopEncounter' && t.type !== 'wouldDrawPlayerCard') return []
    const at = getInvestigator(s, by).location
    if (at === null || getInvestigator(s, t.investigator).location !== at) return []
    const deck = t.type === 'wouldDrawTopEncounter' ? 'encounter' : 'player'
    const names = drawableNames(s, t.investigator, deck)
    return names.length
      ? event(
          FORESIGHT,
          by,
          ask(
            by,
            names.map((name) => ({
              label: 'choice.card',
              params: { card: name },
              then: [{ type: 'NameCard', investigator: t.investigator, deck, name }],
            })),
            true,
          ),
        )
      : []
  },
})
