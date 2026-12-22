import { distancesFrom, getInvestigator, shroudOf, type Choice } from '@lcg/engine'
import { registerBasicAsset } from '../basic-abilities/register'
import { ask, continuation, cardName } from '../dunwich-pilot/effects'
const code = '05322'
registerBasicAsset(code, [{ action: 'investigate', skills: ['willpower'], modifier: 2 }], () => ({
  onTokenRevealed: (s, token, a) =>
    ['skull', 'cultist', 'tablet', 'elderThing'].includes(String(token)) &&
    s.skillTest?.kind.type === 'investigate' &&
    !s.skillTest.tokens.some((t) =>
      ['skull', 'cultist', 'tablet', 'elderThing'].includes(String(t)),
    )
      ? [continuation(code, a.owner, 'expand')]
      : [],
  effect: (s, by, step) => {
    const k = s.skillTest?.kind,
      from = getInvestigator(s, by).location
    if (step !== 'expand' || k?.type !== 'investigate' || !from) return []
    const current = k.selectedShroud ?? shroudOf(s, k.location)
    const choices: Choice[] = []
    for (const [id, d] of distancesFrom(s, from)) {
      const l = s.locations[id]
      if (!l?.revealed || d > 2 || id === k.location || k.additionalLocations?.includes(id))
        continue
      for (const shroud of new Set([current, shroudOf(s, id)])) {
        choices.push({
          label: 'choice.sixthAdditional',
          params: { card: cardName(code), location: l.name, shroud },
          target: { type: 'location', id },
          then: [
            {
              type: 'ModifySkillTest',
              additionalLocation: id,
              selectedShroud: shroud,
              difficultyDelta: shroud - current,
            },
          ],
        })
      }
    }
    return choices.length ? ask(by, [...choices, { label: 'choice.skip', then: [] }], true) : []
  },
}))
