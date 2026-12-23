// RR: Action Designators, Attacks of Opportunity, Uses, Peril.
import { describe, expect, it } from 'vitest'
import {
  actionKinds,
  allPlayerCardDefs,
  playableCards,
  playerCardBehavior,
  provokesAttacksOfOpportunity,
  type EncounterCard,
  type GameState,
} from '@lcg/engine'
import { choose, during, ghoul, labels, spawnAt } from '@lcg/engine/testing'
import { game, me, patch, withAsset } from './dunwich-pilot/testing'

/** Bold designators printed on each event; "play" is implicit. */
const DESIGNATORS: Record<string, string[]> = {
  '01051': ['fight'],
  '01551': ['fight'],
  '02107': ['fight'],
  '04266': ['fight'],
  '53001': ['fight'],
  '05037': ['fight'],
  '06201': ['fight'],
  '10102': ['fight'],
  '08022': ['fight'],
  '60111': ['fight'],
  '60217': ['fight'],
  '12055': ['fight'],
  '04033': ['fight'],
  '11092': ['fight'],
  '10037': ['fight'],
  '60114': ['fight', 'engage'],
  '60123': ['fight', 'engage'],
  '07114': ['investigate'],
  '12050': ['investigate'],
  '12070': ['investigate'],
  '03034': ['move'],
  '60413': ['move'],
  '60164': ['move'],
  '60174': ['move'],
  // It deals damage without a designator.
  '60125': [],
}

describe('action designators of events', () => {
  it.each(Object.entries(DESIGNATORS))('%s: %j', (code, kinds) => {
    expect(actionKinds({ kind: 'play', card: code })).toEqual(['play', ...kinds])
    if (kinds.includes('fight'))
      expect(provokesAttacksOfOpportunity({ kind: 'play', card: code })).toBe(false)
  })

  it('resigning with "I\'m outta here!" does not provoke; investigating with Augur does', () => {
    expect(provokesAttacksOfOpportunity({ kind: 'play', card: '02151' })).toBe(false)
    expect(provokesAttacksOfOpportunity({ kind: 'play', card: '12070' })).toBe(true)
  })

  it('Frozen in Fear charges its additional action for a Fight event', () => {
    const spend = (frozen: boolean) => {
      let s = during(
        game(),
        (state) => ({
          ...patch({ hand: ['01051'], resources: 10 })(state),
          treacheries: frozen
            ? {
                fear: {
                  id: 'fear',
                  kind: 'treachery',
                  code: '03226',
                  name: 'Frozen in Fear',
                  keywords: [],
                  placement: { type: 'threatArea', investigator: 'a' },
                },
              }
            : {},
        }),
        spawnAt('A', ghoul, 'a'),
      )
      const before = me(s).actionsRemaining
      s = choose(s, 'action.play', { card: 'Backstab' })
      return before - me(s).actionsRemaining
    }
    expect(spend(false)).toBe(1)
    expect(spend(true)).toBe(2)
  })

  it('Eldritch Tongue plays Paint the Town Red from the discard pile', () => {
    expect(playerCardBehavior('12051')!.parley).toBe(true)
    const s = during(withAsset(game(), '10128'), patch({ discard: ['12051'], resources: 10 }))
    expect(playableCards(s, 'a', false)).toContain('12051')
  })
})

describe('types of uses', () => {
  it('are always registered in singular', () => {
    const types = new Set(allPlayerCardDefs().flatMap((d) => (d.uses ? [d.uses.type] : [])))
    for (const plural of ['charges', 'secrets', 'supplies', 'supplie', 'offerings', 'resources'])
      expect(types).not.toContain(plural)
  })

  // One card printed as "supply" and another as "supplies" in the data.
  it.each(['03031', '01087', '01019'])('Contraband accepts the supplies of %s', (code) => {
    const s = during(withAsset(game(), code), patch({ hand: ['02109'], resources: 10 }))
    expect(playableCards(s, 'a', false)).toContain('02109')
  })
})

describe('Peril', () => {
  const marked = (keywords: ('peril' | 'surge')[]): EncounterCard => ({
    kind: 'treachery',
    code: '03104',
    name: 'Marked by the Sign',
    traits: ['Pact'],
    keywords,
  })
  const drawn = (keywords: ('peril' | 'surge')[], other = '01089') =>
    during(
      game(['a', 'b']),
      (state) => patch({ hand: [other], resources: 10 }, 'b')(patch({ hand: ['01089'] })(state)),
      { type: 'ResolveEncounterCard', investigator: 'a', card: marked(keywords) },
    )
  const helper = (s: GameState) =>
    s.pending!.question.kind === 'chooseOne' &&
    s.pending!.question.choices.some((c) => JSON.stringify(c.then).includes('"investigator":"b"'))

  it('nobody else commits cards, plays or triggers abilities while it resolves', () => {
    let s = drawn(['peril'])
    expect(s.skillTest?.investigator, labels(s).join()).toBe('a')
    expect(helper(s)).toBe(false)
    s = drawn([])
    expect(s.skillTest?.investigator).toBe('a')
    expect(helper(s)).toBe(true)
  })

  it('nobody else cancels it with Ward of Protection (2) when it is drawn', () => {
    expect(drawn([], '03270').pending!.investigator).toBe('b')
    expect(drawn(['peril'], '03270').pending!.investigator).toBe('a')
  })
})
