// RR Investigate, additional costs, skill test timing ST.8, Max, Exile.
// Testing Sprint FAQ 2.5: the first unsuccessful investigation ends the sequence.
import {
  getInvestigator,
  shroudOf,
  investigationBlocked,
  type GameState,
  type Message,
} from '@lcg/engine'
import { registerAdvancedCard, ask, cardName, continuation } from '../advanced-tests/common'
const sprint = '10047',
  lifeline = '09110'
function destinations(s: GameState, by: string, visited: Record<string, unknown>) {
  const i = getInvestigator(s, by),
    here = i.location
  if (i.eliminated || !here || !s.locations[here]) return []
  const eligible = [...new Set([here, ...s.locations[here].connections])].filter(
    (id) => !visited['visited:' + id] && s.locations[id]?.revealed && !investigationBlocked(s, id),
  )
  const min = Math.min(...eligible.map((id) => shroudOf(s, id)))
  return eligible.filter((id) => shroudOf(s, id) === min)
}
function next(
  s: GameState,
  by: string,
  visited: Record<string, string | number | boolean>,
): Message[] {
  const choices = destinations(s, by, visited).map((id) => ({
    label: 'choice.location',
    params: { location: s.locations[id]!.name },
    target: { type: 'location' as const, id },
    then: [
      {
        type: 'BeginSkillTest' as const,
        investigator: by,
        skill: 'intellect' as const,
        difficulty: shroudOf(s, id),
        kind: {
          type: 'investigate' as const,
          location: id,
          onSuccess: [
            {
              type: 'AfterCurrentSkillTest' as const,
              then: [continuation(sprint, by, 'next', { ...visited, ['visited:' + id]: true })],
            },
          ],
        },
      },
    ],
  }))
  return choices.length === 1 ? choices[0]!.then : ask(by, choices, true)
}
function eligible(s: GameState) {
  return (
    s.phase === 'investigation' &&
    s.activeTurn !== null &&
    (s.failedTestsThisTurn ?? 0) > 0 &&
    !s.turnExtensions?.includes(lifeline) &&
    s.queue.some((m) => m.type === 'EndTurn' && m.windowResolved && m.investigator === s.activeTurn)
  )
}
export function registerSprintLifeline(code: string) {
  if (code === sprint) {
    registerAdvancedCard({
      code,
      investigateAction: true,
      investigatesElsewhere: true,
      additionalPlayActions: 1,
      canPlay: (s, by) => destinations(s, by, {}).length > 0,
      play: (s, by) => next(s, by, {}),
      effect: (s, by, step, d) => (step === 'next' ? next(s, by, d) : []),
    })
    return
  }
  if (code !== lifeline) throw Error(code)
  registerAdvancedCard({
    code,
    observesTurnEnding: true,
    canPlay: eligible,
    handReactions: (s, t, by) =>
      t.type === 'whenTurnWouldEnd' && t.investigator === s.activeTurn && eligible(s)
        ? [
            {
              key: code,
              investigator: by,
              label: 'ability.playCard',
              params: { card: cardName(code) },
              target: { type: 'hand', code },
              then: [
                {
                  type: 'PlayCard',
                  investigator: by,
                  code,
                  effect: [
                    {
                      type: 'ExtendTurn',
                      investigator: t.investigator,
                      amount: s.failedTestsThisTurn!,
                      code,
                    },
                    { type: 'ExileCard', investigator: by, code, playedEvent: true },
                  ],
                },
              ],
            },
          ]
        : [],
  })
}
