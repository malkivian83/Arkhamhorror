// RR: Damage and Horror, Cancel, Triggered Abilities, Ownership and Control.
import {
  getInvestigator,
  effectiveVitals,
  scenarioBehavior,
  stuckInPlay,
  type GameState,
  type Message,
} from '@lcg/engine'
import { registerAdvancedCard as registerPlayerCard, ask, cardName } from '../advanced-tests/common'
const pending = (s: GameState, by: string) =>
  s.queue.find(
    (m): m is Extract<Message, { type: 'TakeDamage' }> =>
      m.type === 'TakeDamage' && m.investigator === by && !!m.assignmentWindowResolved,
  )
const lethal = (s: GameState, by: string) => {
  const p = pending(s, by),
    i = getInvestigator(s, by),
    v = effectiveVitals(s, i)
  return p &&
    ((p.damage > 0 && i.damage + p.damage >= v.health) ||
      (p.horror > 0 &&
        !scenarioBehavior(s.scenarioId)?.noHorrorDefeat &&
        i.horror + p.horror >= v.sanity))
    ? p
    : null
}
function cancel(s: GameState, by: string, cap: number): Message[] {
  const p = pending(s, by)
  if (!p) return []
  const choices = []
  for (let damage = 0; damage <= Math.min(cap, p.damage); damage++)
    for (let horror = 0; horror <= Math.min(cap - damage, p.horror); horror++)
      if (damage + horror > 0)
        choices.push({
          label: 'choice.windowCancel',
          params: { damage, horror },
          then: [
            { type: 'ReduceAssignedInvestigatorDamage' as const, investigator: by, damage, horror },
          ],
        })
  return ask(by, [...choices, { label: 'choice.skip', then: [] }], true)
}
export function registerLastResort(code: string): void {
  if (code === '04111') {
    registerPlayerCard({
      code,
      observesLethalAssignments: true,
      canPlay: (s, by) => s.phase !== 'setup' && !!lethal(s, by),
      handReactions: (s, t, by) =>
        s.phase !== 'setup' &&
        t.type === 'whenAssignedLethalDamage' &&
        t.investigator === by &&
        lethal(s, by)
          ? [
              {
                key:
                  code +
                  ':' +
                  (getInvestigator(s, by).roundPlays?.round === s.round
                    ? getInvestigator(s, by).roundPlays!.codes.filter((c) => c === code).length
                    : 0),
                investigator: by,
                label: 'ability.playCard',
                params: { card: cardName(code) },
                target: { type: 'hand', code },
                then: [{ type: 'PlayCard', investigator: by, code, effect: cancel(s, by, 4) }],
              },
            ]
          : [],
    })
    return
  }
  if (code === '08116') {
    registerPlayerCard({
      code,
      observesLethalAssignments: true,
      canPlay: (s, by) => s.phase === 'investigation' && s.activeTurn === by,
      playAsset: (s, by, entry) =>
        ask(
          by,
          s.investigators
            .filter(
              (i) =>
                !i.eliminated &&
                i.location !== null &&
                i.location === getInvestigator(s, by).location,
            )
            .map((i) => ({
              label: 'choice.investigator',
              params: { name: i.name },
              target: { type: 'investigator' as const, id: i.id },
              then: [
                {
                  ...entry,
                  investigator: i.id,
                  playedBy: by,
                  originalOwner: entry.originalOwner ?? by,
                },
              ],
            })),
        ),
      reactions: (s, t, a) =>
        s.phase !== 'setup' &&
        t.type === 'whenAssignedLethalDamage' &&
        t.investigator === a.owner &&
        !stuckInPlay(s, a) &&
        lethal(s, a.owner)
          ? [
              {
                key: a.id,
                investigator: a.owner,
                label: 'ability.lastResort',
                params: { card: cardName(code) },
                target: { type: 'asset', id: a.id },
                then: [
                  { type: 'DiscardAsset', asset: a.id, asCost: true },
                  ...cancel(s, a.owner, 2),
                ],
              },
            ]
          : [],
    })
    return
  }
  throw Error('Unreviewed last resort card ' + code)
}
