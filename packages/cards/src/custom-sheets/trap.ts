// RR: Customizable, Attach To, Uses, Forced, Fast. Makeshift Trap.
import {
  enemiesAt,
  getInvestigator,
  getLocation,
  immuneToPlayerCards,
  investigatorsAt,
  type Choice,
  type GameState,
  type InvestigatorId,
  type LocationAttachment,
  type Message,
} from '@lcg/engine'
import { registerAdvancedCard } from '../advanced-tests/common'
import { ask, continuation } from '../dunwich-pilot/effects'
import { hereOf, owns } from './common'

const TRAP = '09100'
const places = (s: GameState, by: InvestigatorId) => {
  const here = hereOf(s, by)
  if (here === null) return []
  return [
    here,
    ...(owns(s, by, TRAP, 'remoteConfiguration')
      ? getLocation(s, here).connections.filter((to) => s.locations[to]?.revealed)
      : []),
  ]
}
const timers = (s: GameState, by: InvestigatorId) =>
  owns(s, by, TRAP, 'improvedTimer') ? [1, 2, 3] : [2]
/** Whoever decides for the trap if its owner has left the game. */
const keeper = (s: GameState, self: LocationAttachment) =>
  getInvestigator(s, self.owner).eliminated
    ? s.investigators.find((i) => !i.eliminated)?.id
    : self.owner

registerAdvancedCard({
  code: TRAP,
  canPlay: (s, by) => places(s, by).length > 0,
  play: (s, by) =>
    ask(
      by,
      places(s, by).flatMap((location) =>
        timers(s, by).map((n): Choice => ({
          label: 'choice.trapAttach',
          params: { location: getLocation(s, location).name, n },
          target: { type: 'location', id: location },
          then: [
            { type: 'AttachEventToLocation', location, investigator: by, code: TRAP, resources: n },
          ],
        })),
      ),
    ),
  locationAttachmentEnemyStats: { fight: -1, evade: -1 },
  locationAttachmentHoldsEnemies: (s, self) => owns(s, self.owner, TRAP, 'net'),
  locationAttachmentForced: (s, t, self): Message[] => {
    const by = keeper(s, self)
    return t.type === 'roundEnds' &&
      by &&
      !(owns(s, self.owner, TRAP, 'tripwire') && !enemiesAt(s, self.location).length)
      ? [
          { type: 'SpendLocationAttachment', attachment: self.id, amount: 1 },
          continuation(TRAP, by, 'tick', { trap: self.id }),
        ]
      : []
  },
  locationAttachmentDiscarded: (s, self): Message[] =>
    !self.resources && owns(s, self.owner, TRAP, 'explosiveDevice')
      ? [
          ...enemiesAt(s, self.location).map((e): Message => ({
            type: 'DamageEnemy',
            enemy: e.id,
            amount: 3,
            by: self.owner,
            source: { code: TRAP },
          })),
          ...investigatorsAt(s, self.location)
            .filter((i) => !i.eliminated)
            .map((i): Message => ({
              type: 'TakeDamage',
              investigator: i.id,
              damage: 3,
              horror: 0,
              source: TRAP,
            })),
        ]
      : [],
  effect: (s, by, step, d) => {
    const self = s.locationAttachments?.[String(d.trap)]
    if (step !== 'tick' || !self) return []
    return [
      ...(owns(s, self.owner, TRAP, 'poisonous')
        ? ask(
            by,
            enemiesAt(s, self.location)
              .filter((e) => !immuneToPlayerCards(e))
              .map((e) => ({
                label: 'choice.enemy',
                params: { enemy: e.name },
                target: { type: 'enemy', id: e.id },
                then: [
                  {
                    type: 'DamageEnemy' as const,
                    enemy: e.id,
                    amount: 1,
                    by: self.owner,
                    source: { code: TRAP },
                  },
                ],
              })),
          )
        : []),
      ...(self.resources
        ? []
        : [{ type: 'DiscardLocationAttachment' as const, attachment: self.id }]),
    ]
  },
})
