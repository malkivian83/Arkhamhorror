// RR: Moving Damage/Horror, Defeat, Assigning Damage, Costs and Effects, Ownership and Control.
import { expect, it } from 'vitest'
import {
  availableActions,
  dispatch,
  playerCardBehavior,
  playerCardDef,
  playableCards,
  type GameState,
  type Message,
} from '@lcg/engine'
import { choose } from '@lcg/engine/testing'
import { game as base, me, patch, withAsset } from '../dunwich-pilot/testing'
import '../index'
const clear = (s: GameState): GameState => ({ ...s, queue: [], pending: null })
const run = (s: GameState, ...m: Message[]) => dispatch(clear(s), ...m)
const game = () =>
  patch({
    hand: ['08102', '10115'],
    deck: ['01088', '01087', '01089', '01090', '01093', '01088'],
    discard: [],
    resources: 10,
    damage: 0,
    horror: 0,
    actionsRemaining: 3,
  })({ ...clear(base(['a', 'b'])), interactive: true, phase: 'investigation', activeTurn: 'a' })
const ally = (s: GameState, owner = 'a') => withAsset(s, '01018', { owner, id: 'ally' })
const reaction = (s: GameState) => choose(s, 'ability.playCard', { card: 'Protecting the Anirniq' })
const finish = (s: GameState) => choose(s, 'choice.rescueFinish')
const play = (s: GameState) =>
  run(s, { type: 'TakeAction', investigator: 'a', action: { kind: 'play', card: '10115' } })
const options = (s: GameState) => s.pending?.question.choices ?? []
const bracelet = (s: GameState, owner = 'a') => withAsset(s, '09024', { owner, id: 'bracelet' })
const treachery = (s: GameState): GameState => ({
  ...s,
  treacheries: {
    ...s.treacheries,
    injury: {
      id: 'injury',
      code: '01164',
      name: 'Rotting Remains',
      kind: 'treachery',
      keywords: [],
      placement: { type: 'limbo' },
    },
  },
})

it('returns a nearby discarded ally to its original owner rather than its controller', () => {
  let s = ally(game(), 'b')
  s = { ...s, assets: { ally: { ...s.assets.ally!, originalOwner: 'a' } } }
  s = run(s, { type: 'DiscardAsset', asset: 'ally' })
  s = reaction(s)
  s = choose(s, 'choice.returnToHand')
  expect(me(s).hand).toContain('01018')
  expect(me(s).resources).toBe(9)
  expect(s.investigators[1]!.hand).not.toContain('01018')
  expect(s.assets.ally).toBeUndefined()
})
it('can instead let the owner of the defeated ally draw three cards', () => {
  let s = run(ally(game()), { type: 'DamageAsset', asset: 'ally', damage: 2, horror: 0 })
  s = reaction(s)
  s = choose(s, 'choice.drawCards')
  expect(me(s).hand).toHaveLength(4)
  expect(me(s).discard).toContain('01018')
  expect(me(s).discard).toContain('08102')
})
it('two physical copies can each draw three cards in the same window', () => {
  let s = patch({ hand: ['08102', '08102'] })(ally(game()))
  s = run(s, { type: 'DiscardAsset', asset: 'ally' })
  s = choose(reaction(s), 'choice.drawCards')
  s = choose(reaction(s), 'choice.drawCards')
  expect(me(s).hand).toHaveLength(6)
  expect(me(s).discard.filter((c) => c === '08102')).toHaveLength(2)
  expect(me(s).resources).toBe(8)
})
it.each([{ byGameRule: true }, { asCost: true }])(
  'does not react to a discard caused by %j',
  (flags) => {
    const s = run(ally(game()), { type: 'DiscardAsset', asset: 'ally', ...flags })
    expect(options(s).some((c) => c.label === 'ability.playCard')).toBe(false)
  },
)
it('does not react to leaving play without discard or defeat', () => {
  const s = run(ally(game()), { type: 'ReturnAssetToHand', asset: 'ally' })
  expect(options(s).some((c) => c.label === 'ability.playCard')).toBe(false)
})
it('does not react to a non-ally or an ally at another location', () => {
  let s = run(withAsset(game(), '01087'), { type: 'DiscardAsset', asset: '01087' })
  expect(options(s).some((c) => c.label === 'ability.playCard')).toBe(false)
  s = ally(game(), 'b')
  s = {
    ...s,
    investigators: s.investigators.map((i) => (i.id === 'b' ? { ...i, location: 'B' } : i)),
  }
  s = run(s, { type: 'DiscardAsset', asset: 'ally' })
  expect(options(s).some((c) => c.label === 'ability.playCard')).toBe(false)
})
it('does not offer Anirniq as an ordinary event outside its triggering window', () => {
  expect(playableCards(game(), 'a', true)).not.toContain('08102')
})
it('discarding an ally as an activation cost does not open Anirniq', () => {
  let s = ally(game())
  s = run(s, {
    type: 'UseAbility',
    investigator: 'a',
    key: 'test:discard',
    actions: 0,
    provokes: false,
    costs: [{ type: 'DiscardAsset', asset: 'ally' }],
    then: [],
  })
  expect(options(s).some((c) => c.label === 'ability.playCard')).toBe(false)
})
it('freeing the ally slot is a game rule and does not open Anirniq', () => {
  let s = ally(game())
  s = run(s, { type: 'PutAssetIntoPlay', investigator: 'a', code: '01021' })
  expect(options(s).some((c) => c.label === 'ability.playCard')).toBe(false)
  expect(Object.values(s.assets).map((a) => a.code)).toContain('01021')
})
it('respects the resource cost of the fast reaction', () => {
  const s = run(ally(patch({ resources: 0 })(game())), { type: 'DiscardAsset', asset: 'ally' })
  expect(options(s).some((c) => c.label === 'ability.playCard')).toBe(false)
})
it('only offers Bracelets for treachery damage/horror and not enemy or unknown sources', () => {
  for (const source of ['Ghoul', 'rule:deckExhausted', undefined]) {
    const s = run(bracelet(game()), {
      type: 'TakeDamage',
      investigator: 'a',
      damage: 1,
      horror: 1,
      ...(source ? { source } : {}),
    })
    expect(options(s).some((c) => c.target?.type === 'asset' && c.target.id === 'bracelet')).toBe(
      false,
    )
  }
})
it.each(['a', 'b'])(
  'can assign treachery horror to a nearby Bracelet controlled by %s',
  (owner) => {
    let s = run(treachery(bracelet(game(), owner)), {
      type: 'TakeDamage',
      investigator: 'a',
      damage: 0,
      horror: 1,
      source: 'Rotting Remains',
    })
    expect(options(s).some((c) => c.target?.type === 'asset' && c.target.id === 'bracelet')).toBe(
      true,
    )
    s = choose(s, 'choice.assignToAsset')
    expect(s.assets.bracelet!.horror).toBe(1)
    expect(me(s).horror).toBe(0)
  },
)
it('does not lend the Bracelet across locations or to direct damage', () => {
  let s = bracelet(game(), 'b')
  s = {
    ...s,
    investigators: s.investigators.map((i) => (i.id === 'b' ? { ...i, location: 'B' } : i)),
  }
  s = run(treachery(s), {
    type: 'TakeDamage',
    investigator: 'a',
    damage: 1,
    horror: 0,
    source: 'Rotting Remains',
  })
  expect(me(s).damage).toBe(1)
  s = run(treachery(bracelet(game())), {
    type: 'TakeDamage',
    investigator: 'a',
    damage: 1,
    horror: 0,
    direct: true,
    source: 'Rotting Remains',
  })
  expect(me(s).damage).toBe(1)
  expect(s.assets.bracelet!.damage).toBe(0)
})
it('moving damage to a Bracelet is not assigning treachery damage', () => {
  const s = run(bracelet(patch({ damage: 1 })(game())), {
    type: 'MoveDamage',
    from: { type: 'investigator', id: 'a' },
    to: { type: 'asset', id: 'bracelet' },
    kind: 'damage',
  })
  expect(me(s).damage).toBe(0)
  expect(s.assets.bracelet!.damage).toBe(1)
})
it('requires two available actions, not just the printed action', () => {
  const s = ally(patch({ damage: 2, actionsRemaining: 1 })(game()))
  expect(availableActions(s, 'a').some((a) => a.kind === 'play' && a.card === '10115')).toBe(false)
  expect(playerCardBehavior('10115')!.additionalPlayActions).toBe(1)
})
it('moves up to five tokens simultaneously, can exceed health, and draws once per defeated asset', () => {
  let s = withAsset(ally(patch({ damage: 3, horror: 3, hand: ['10115'] })(game())), '01072', {
    id: 'coat',
    owner: 'b',
  })
  s = play(s)
  expect(me(s).actionsRemaining).toBe(1)
  for (let n = 0; n < 3; n++) s = choose(s, 'choice.rescueMoveDamage', { card: 'Leather Coat' })
  expect(s.assets.coat!.damage).toBe(0)
  expect(me(s).damage).toBe(3)
  for (let n = 0; n < 2; n++) s = choose(s, 'choice.rescueMoveHorror', { card: 'Beat Cop' })
  expect(me(s).damage).toBe(0)
  expect(me(s).horror).toBe(1)
  expect(s.assets.coat).toBeUndefined()
  expect(s.assets.ally).toBeUndefined()
  expect(me(s).hand).toHaveLength(2)
  expect(me(s).discard).not.toContain('10115')
  expect([...me(s).hand, ...me(s).deck, ...me(s).discard]).not.toContain('10115')
})
it('can finish with fewer than five tokens without drawing for surviving assets', () => {
  let s = bracelet(patch({ damage: 1, hand: ['10115'] })(game()))
  s = choose(play(s), 'choice.rescueMoveDamage', { card: 'Obsidian Bracelet' })
  s = finish(s)
  expect(me(s).damage).toBe(0)
  expect(s.assets.bracelet!.damage).toBe(1)
  expect(me(s).hand).toEqual([])
})
it('never offers horror for an asset without sanity or a remote destination', () => {
  let s = withAsset(patch({ horror: 1, hand: ['10115'] })(game()), '01072', { id: 'coat' })
  s = withAsset(s, '09024', { id: 'remote', owner: 'b' })
  s = {
    ...s,
    investigators: s.investigators.map((i) => (i.id === 'b' ? { ...i, location: 'B' } : i)),
  }
  expect(playerCardBehavior('10115')!.canPlay!(s, 'a')).toBe(false)
})
it('Tommy can recover an asset defeated by the moved tokens, while the event still draws for that defeat', () => {
  let s = game()
  s = {
    ...s,
    activeTurn: '06001',
    investigators: s.investigators.map((i, n) =>
      n ? i : { ...i, id: '06001', hand: ['10115'], damage: 2, deck: ['01088'], resources: 5 },
    ),
  }
  s = withAsset(s, '01072', { id: 'coat', owner: '06001' })
  s = run(s, { type: 'PlayCard', investigator: '06001', code: '10115' })
  s = choose(s, 'choice.rescueMoveDamage')
  s = choose(s, 'choice.rescueMoveDamage')
  s = finish(s)
  s = choose(s, 'ability.tommyRecover')
  expect(s.investigators[0]!.hand).toHaveLength(1)
  expect(s.investigators[0]!.resources).toBe(7)
  expect(s.investigators[0]!.damage).toBe(0)
})
it('rejects malformed, remote, duplicated or unsupported simultaneous allocations atomically', () => {
  const initial = bracelet(patch({ damage: 1 })(game()))
  for (const allocation of [
    [{ asset: 'bracelet', damage: 2, horror: 0 }],
    [{ asset: 'bracelet', damage: -1, horror: 0 }],
    [{ asset: 'missing', damage: 1, horror: 0 }],
    [
      { asset: 'bracelet', damage: 1, horror: 0 },
      { asset: 'bracelet', damage: 0, horror: 0 },
    ],
  ]) {
    const s = run(initial, { type: 'MoveDamageToAssets', investigator: 'a', allocation })
    expect(me(s).damage).toBe(1)
    expect(s.assets.bracelet!.damage).toBe(0)
  }
})
it('all three distinct cards are registered with official dual-class and slot metadata', () => {
  expect(playerCardDef('08102')!.classes).toEqual(['seeker', 'mystic'])
  expect(playerCardDef('09024')).toMatchObject({ health: 3, sanity: 3, slots: ['hand'] })
  for (const code of ['08102', '09024', '10115']) expect(playerCardBehavior(code)).toBeDefined()
})
it('never returns an older discarded copy in place of Tommy’s recovered ally', () => {
  let s = game()
  s = {
    ...s,
    activeTurn: '06001',
    investigators: s.investigators.map((i, n) =>
      n
        ? { ...i, hand: ['08102'], resources: 5 }
        : {
            ...i,
            id: '06001',
            hand: [],
            discard: ['01018'],
            deck: ['01088', '01087', '01089', '01090', '01093', '01088'],
          },
    ),
  }
  s = withAsset(s, '01018', { id: 'ally', owner: '06001' })
  s = run(s, { type: 'DamageAsset', asset: 'ally', damage: 2, horror: 0 })
  s = choose(s, 'ability.tommyRecover')
  s = choose(s, 'ability.playCard')
  expect(options(s).some((c) => c.label === 'choice.returnToHand')).toBe(false)
  s = choose(s, 'choice.drawCards')
  expect(s.investigators[0]!.discard).toEqual(['01018'])
})
it.each([false, true])(
  'two copies cannot return the same ally twice (defeated: %s) when an older copy is discarded',
  (defeated) => {
    let s = patch({ hand: ['08102', '08102'], discard: ['01018'] })(ally(game()))
    s = run(
      s,
      defeated
        ? { type: 'DamageAsset', asset: 'ally', damage: 2, horror: 0 }
        : { type: 'DiscardAsset', asset: 'ally' },
    )
    s = choose(reaction(s), 'choice.returnToHand')
    s = reaction(s)
    expect(options(s).some((c) => c.label === 'choice.returnToHand')).toBe(false)
    s = choose(s, 'choice.drawCards')
    expect(me(s).hand.filter((c) => c === '01018')).toHaveLength(1)
  },
)

it.each(['a', 'b'])(
  'assigns the full simultaneous damage/horror batch to a Bracelet controlled by %s before defeating it',
  (owner) => {
    let s = run(treachery(bracelet(game(), owner)), {
      type: 'TakeDamage',
      investigator: 'a',
      damage: 3,
      horror: 3,
      source: 'Rotting Remains',
    })
    for (let n = 0; n < 5; n++) {
      s = choose(s, 'choice.assignToAsset')
      expect(s.assets.bracelet).toBeDefined()
    }
    s = choose(s, 'choice.assignToAsset')
    expect(s.assets.bracelet).toBeUndefined()
    expect(me(s).damage).toBe(0)
    expect(me(s).horror).toBe(0)
    expect(s.investigators.find((i) => i.id === owner)!.discard).toContain('09024')
  },
)
it('can play a second copy drawn by the first copy within the same discard window', () => {
  let s = patch({
    hand: ['08102'],
    deck: ['08102', '01088', '01087', '01089', '01090', '01093', '01088'],
  })(ally(game()))
  s = run(s, { type: 'DiscardAsset', asset: 'ally' })
  s = choose(reaction(s), 'choice.drawCards')
  expect(me(s).hand).toContain('08102')
  s = choose(reaction(s), 'choice.drawCards')
  expect(me(s).discard.filter((c) => c === '08102')).toHaveLength(2)
  expect(me(s).resources).toBe(8)
})
it('cannot play Anirniq during setup', () => {
  const s = run({ ...ally(game()), phase: 'setup' }, { type: 'DiscardAsset', asset: 'ally' })
  expect(options(s).some((c) => c.label === 'ability.playCard')).toBe(false)
})
