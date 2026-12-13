// RR 1.4, First Watch FAQ 2.0, Bonded, Max and Revelation.
import { it, expect } from 'vitest'
import {
  dispatch,
  getInvestigator,
  playerCardBehavior,
  bondedCardsFor,
  type GameState,
  type EncounterCard,
} from '@lcg/engine'
import { choose, ghoul } from '@lcg/engine/testing'
import { game, patch, me, withAsset } from '../dunwich-pilot/testing'
const watch = '06110',
  gaze = '06027',
  star = '06028'
const deck: EncounterCard[] = Array.from({ length: 13 }, (_, n) => ({
  ...ghoul,
  code: 'ghoul-' + n,
  name: 'Ghoul ' + n,
}))
function setup(): GameState {
  const s = game(['a', 'b', 'c'])
  return {
    ...s,
    pending: null,
    queue: [],
    interactive: true,
    phase: 'mythos',
    activeTurn: null,
    encounterDeck: deck,
    encounterDiscard: [],
    investigators: s.investigators.map((i) => ({
      ...i,
      hand: i.id === 'a' ? [watch] : [],
      deck: ['01088'],
      discard: [],
      resources: 3,
      outOfPlay: [star, star],
    })),
  }
}
const first = (s: GameState) =>
  choose(dispatch(s, { type: 'BeginMythosEncounterStep' }), 'ability.playCard', {
    card: 'First Watch',
  })
it('deals outside the deck, limits others to one, and only then draws each card', () => {
  let s = first(setup())
  expect(me(s).resources).toBe(2)
  expect(s.encounterDeck).toEqual(deck.slice(3))
  expect(s.pending?.question.choices).toHaveLength(9)
  s = choose(s, 'choice.watchDeal', { card: 'Ghoul 2', name: 'B' })
  expect(s.pending?.question.choices).toHaveLength(4)
  expect(s.pending?.question.choices.some((c) => c.params?.name === 'B')).toBe(false)
  expect(Object.keys(s.enemies)).toHaveLength(0)
  s = choose(JSON.parse(JSON.stringify(s)), 'choice.watchDeal', { card: 'Ghoul 1', name: 'A' })
  s = choose(s, 'choice.watchDeal', { name: 'A' })
  expect(Object.values(s.enemies)).toHaveLength(3)
  expect(Object.values(s.enemies).find((e) => e.code === 'ghoul-2')?.engagedWith).toBe('b')
  expect(s.encounterDeck).toEqual(deck.slice(3))
})
it('can keep every card and cannot replace an already skipped step', () => {
  let s = first(setup())
  for (let n = 0; n < 3; n++) s = choose(s, 'choice.watchDeal', { name: 'A' })
  expect(Object.values(s.enemies).map((e) => e.engagedWith)).toEqual(['a', 'a', 'a'])
  expect(
    playerCardBehavior(watch)!.handReactions!(s, { type: 'whenMythosEncounterStepBegins' }, 'a'),
  ).toEqual([])
  expect(playerCardBehavior(watch)!.canPlay!(s, 'a')).toBe(false)
})
const can = (s: GameState, by = 'a') => playerCardBehavior(gaze)!.canPlay!(s, by)
const play = (s: GameState) =>
  dispatch(patch({ hand: [gaze] })(s), { type: 'PlayCard', investigator: 'a', code: gaze })
it('requires ten cards, consumes physical copies and enforces a group maximum', () => {
  const s = setup()
  expect(bondedCardsFor([gaze, gaze])).toEqual([star, star])
  expect(can({ ...s, encounterDeck: deck.slice(0, 9) })).toBe(false)
  expect(can({ ...s, encounterDeck: deck.slice(0, 10) })).toBe(true)
  expect(can(patch({ outOfPlay: [] })(s))).toBe(false)
  const one = play(s)
  expect(one.encounterDeck.slice(11)).toEqual(deck.slice(10))
  expect(one.encounterDeck.slice(0, 11).map((c) => c.code)).toContain(star)
  expect(me(one).outOfPlay).toEqual([star])
  const two = play(one)
  expect(two.encounterDeck.filter((c) => c.code === star)).toHaveLength(2)
  expect(can(two, 'b')).toBe(false)
})
it.each([true, false])(
  'the drawer chooses another investigator who may take an action (%s)',
  (take) => {
    const one = play(setup())
    const card = one.encounterDeck.find((c) => c.code === star)!
    let s = dispatch(
      { ...one, encounterDeck: [card, ...deck] },
      { type: 'DrawEncounterCard', investigator: 'b' },
    )
    expect(s.pending?.investigator).toBe('b')
    expect(s.removedBondedCards).toEqual([{ owner: 'a', code: star }])
    expect(s.encounterDiscard).toEqual([])
    const before = getInvestigator(s, 'c')
    s = choose(s, 'choice.investigator', { name: 'C' })
    expect(s.pending?.investigator).toBe('c')
    s = take
      ? choose(choose(s, 'choice.takeStarAction'), 'action.resource')
      : choose(s, 'choice.skip')
    expect(getInvestigator(s, 'c')).toMatchObject({
      hand: ['01088'],
      resources: take ? 5 : 4,
      actionsRemaining: before.actionsRemaining,
    })
    expect(s.activeTurn).toBeNull()
    expect(s.pending).toBeNull()
  },
)
it('treachery-only cancellation does not intercept the bonded event', () => {
  const s = withAsset(play(setup()), '10059', { uses: 12 })
  const trigger = { type: 'whenEncounterDrawn', draw: 'watch-test' } as const
  const drawing = (card: EncounterCard): GameState => ({
    ...s,
    chaosBag: [0],
    queue: [
      {
        type: 'ResolveEncounterCard',
        card,
        investigator: 'a',
        draw: { id: trigger.draw, stage: 'after' },
      },
    ],
  })
  const regular = drawing({ kind: 'treachery', code: 'test-curse', keywords: [], name: 'Curse' })
  const linked = drawing(s.encounterDeck.find((c) => c.code === star)!)
  const ward = (state: GameState) =>
    playerCardBehavior('07031')!.handReactions!(state, trigger, 'a')
  const myconid = (state: GameState) =>
    playerCardBehavior('10059')!.reactions!(state, trigger, state.assets['10059']!)
  for (const options of [ward, myconid]) {
    expect(options(regular)).toHaveLength(1)
    expect(options(linked)).toHaveLength(0)
  }
})
