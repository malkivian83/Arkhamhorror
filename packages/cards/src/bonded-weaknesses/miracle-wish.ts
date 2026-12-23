// RR: Bonded, Fast, Cost X, Bless Tokens, Skill Tests ST.6, Elder Sign, Set Aside.
import {
  getInvestigator,
  maximumCostX,
  revealedTestTokens,
  setAsideCards,
  type GameState,
} from '@lcg/engine'
import { cardName, option, registerAdvancedCard } from '../advanced-tests/common'
import { take } from './common'
const WISH = '10038'
const ASCENSION = '10039'
/** X: 1 to the number of bless tokens revealed during this test, as far as it can be paid. */
const values = (s: GameState, by: string, discount = 0) => {
  const revealed = s.skillTest
    ? revealedTestTokens(s.skillTest).filter((t) => t === 'bless').length
    : 0
  return Array.from(
    { length: Math.min(revealed, maximumCostX(s, by, WISH, discount)) },
    (_, n) => n + 1,
  )
}
registerAdvancedCard({
  code: WISH,
  costX: true,
  removeAfterPlay: true,
  xOptions: values,
  canPlay: () => false,
  handReactions: (s, t, by) => {
    const here = getInvestigator(s, by).location
    return t.type === 'afterRevealChaosToken' &&
      s.skillTest &&
      here !== null &&
      getInvestigator(s, s.skillTest.investigator).location === here &&
      values(s, by).length &&
      setAsideCards(s, by, ASCENSION, true).length
      ? [
          {
            key: 'hand:' + WISH,
            investigator: by,
            label: 'ability.playCard',
            params: { card: cardName(WISH) },
            target: { type: 'hand', code: WISH },
            then: [{ type: 'PlayCard', investigator: by, code: WISH }],
          },
        ]
      : []
  },
  play: (_s, by, x = 0) => [take(by, ASCENSION, 1, 'play', { uses: x })],
})
registerAdvancedCard({
  code: ASCENSION,
  setAsideWhenEmpty: true,
  reactions: (s, t, a) => {
    const here = getInvestigator(s, a.owner).location
    if (
      t.type !== 'whenWouldFail' ||
      a.exhausted ||
      a.uses < 1 ||
      here === null ||
      getInvestigator(s, t.investigator).location !== here
    )
      return []
    return [
      {
        ...option(a, [
          { type: 'ExhaustAsset', asset: a.id },
          { type: 'SpendUses', asset: a.id, amount: 1 },
          { type: 'ResolveElderSignEffect' },
        ]),
        label: 'ability.resolveElderSign',
        params: { card: cardName(ASCENSION), name: getInvestigator(s, t.investigator).name },
      },
    ]
  },
})
