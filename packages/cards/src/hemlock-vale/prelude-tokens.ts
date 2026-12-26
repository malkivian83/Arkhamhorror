import { getInvestigator, valleyTime, type ScenarioBehavior } from '@lcg/engine'

/** Tarjeta de referencia El Valle (10704): fichas de símbolo de los preludios jugables. */
export const preludeTokenEffect: NonNullable<ScenarioBehavior['tokenEffect']> = (
  state,
  token,
  investigator,
) => {
  const hard = state.difficulty === 'hard' || state.difficulty === 'expert'
  const parley = !!state.skillTest?.tags?.includes('parley')
  const hand = getInvestigator(state, investigator).hand.length
  switch (token) {
    case 'skull':
      return { modifier: -((valleyTime(state.campaignLog)?.day ?? 3) + (hard ? 1 : 0)) }
    case 'cultist':
      return hard ? { modifier: parley ? 1 : -1 } : { modifier: 1, autoSucceed: parley }
    case 'tablet':
      return hard ? { modifier: hand < 2 ? -2 : -4 } : { modifier: hand < 3 ? 0 : -2 }
    case 'elderThing':
      return { modifier: hard ? -3 : -1, revealAnother: parley }
  }
  return { modifier: 0 }
}
