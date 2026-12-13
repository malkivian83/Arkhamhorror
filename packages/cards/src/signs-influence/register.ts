// RR Investigate, Triggering Condition, Delayed Effects. FAQ 2.1: static restrictions still apply.
import {
  getInvestigator,
  investigationBlocked,
  registerPlayerCard,
  skillValueFor,
} from '@lcg/engine'
import { registerBasicEvent, returnAtEndOfTurn } from '../basic-events/register'
import { continuation } from '../dunwich-pilot/effects'
export function registerSignsInfluence(code: string) {
  if (code === '10096') {
    registerPlayerCard({ code, ignoreTriggersWhileCommitted: true })
    return
  }
  if (code !== '06117' && code !== '10101') throw Error(code)
  registerBasicEvent(
    code,
    {
      action: 'investigate',
      extraClues: 1,
      tags: ['spell'],
      after: ({ investigator }) =>
        code === '10101'
          ? [{ type: 'IfSymbolRevealed', then: [continuation(code, investigator, 'return')] }]
          : [],
    },
    {
      canPlay: (s, by) => {
        const here = getInvestigator(s, by).location
        return here !== null && !investigationBlocked(s, here)
      },
      ignoreLocalTriggersDuringInvestigation: true,
      effectSkillModifier: (s, t) => skillValueFor(s, t.investigator, 'willpower', t.kind),
      effect: (s, by, step) => {
        // The copied event or an event placed under the deck has no card to retrieve from discard.
        const id = s.skillTest?.origin?.eventCopy
        return step === 'return' &&
          code === '10101' &&
          s.resolvingPlayerEvents?.some(
            (f) => f.id === id && f.investigator === by && f.code === code && f.provisional,
          )
          ? [returnAtEndOfTurn(by, code)]
          : []
      },
    },
  )
}
