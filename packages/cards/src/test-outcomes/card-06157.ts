// RR ST.7. The helper resolves the failure, then chooses who draws.
import { getInvestigator, registerPlayerCard, scenarioBehavior } from '@lcg/engine'
import { ask, continuation } from '../dunwich-pilot/effects'
const code = '06157'
registerPlayerCard({
  code,
  commitWithoutIcons: true,
  resolvesFailedEffects: true,
  canCommit: (s, t, by) => {
    const here = getInvestigator(s, by).location
    return (
      by !== t.investigator && here !== null && here === getInvestigator(s, t.investigator).location
    )
  },
  afterCommittedTest: (_s, t, success, by) =>
    success ? [] : [continuation(code, by, 'draw', { performer: t.investigator })],
  effect: (s, by, step, data) => {
    if (step !== 'draw' || typeof data.performer !== 'string') return []
    return ask(
      by,
      [by, data.performer]
        .filter(
          (id) =>
            !getInvestigator(s, id).eliminated &&
            !scenarioBehavior(s.scenarioId)?.cannotDrawCards?.(s, id),
        )
        .map((id) => ({
          label: 'choice.investigator',
          params: { name: getInvestigator(s, id).name },
          then: [{ type: 'DrawCards', investigator: id, amount: 2 }],
        })),
    )
  },
})
