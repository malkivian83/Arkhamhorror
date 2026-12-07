// RR: Healing, Skill Tests, Placing Clues, Triggered Abilities, Blank, FAQ Orphic Theory and Research Notes.
import { expect, it } from 'vitest'
import {
  availableAbilities,
  dispatch,
  investigationBlocked,
  playerCardBehavior,
  playerCardDef,
  registerScenario,
  registerTreachery,
  type GameState,
  type Message,
  type Treachery,
} from '@lcg/engine'
import { choose, ghoul } from '@lcg/engine/testing'
import { game as base, me, patch, withAsset } from '../dunwich-pilot/testing'
import '../index'
const clear = (s: GameState): GameState => ({ ...s, queue: [], pending: null })
const run = (s: GameState, ...m: Message[]) => dispatch(clear(s), ...m)
const game = () =>
  patch({
    hand: [],
    deck: ['01088', '01087', '01089'],
    discard: [],
    resources: 10,
    clues: 3,
    horror: 2,
    actionsRemaining: 3,
  })({
    ...clear(base(['a', 'b'])),
    interactive: true,
    phase: 'investigation',
    activeTurn: 'a',
    chaosBag: [0],
  })
const notes = (s = game(), id = 'notes') => withAsset(s, '09045', { id })
const orphic = (s = game()) => withAsset(s, '09051', { id: 'book' })
const act = (s: GameState, id: string, by = 'a') => {
  const a = availableAbilities(s, by).find((o) => o.key.startsWith(id + ':'))!
  expect(a).toBeDefined()
  return run(s, {
    type: 'UseAbility',
    investigator: by,
    key: a.key,
    actions: a.actions,
    provokes: a.provokes,
    ...(a.costs ? { costs: a.costs } : {}),
    then: a.then,
  })
}
const resolveTest = (s: GameState) => {
  s = run(s, { type: 'RevealChaosToken' }, { type: 'ResolveSkillTest' })
  return s.pending?.question.choices.some((c) => c.label === 'choice.applyResults')
    ? choose(s, 'choice.applyResults')
    : s
}
const options = (s: GameState) => s.pending?.question.choices ?? []
const t = (
  id = 'wall',
  placement: Treachery['placement'] = { type: 'location', location: 'A' },
): Treachery => ({
  id,
  code: 'field-wall',
  kind: 'treachery',
  name: 'Field wall',
  traits: ['Obstacle'],
  keywords: [],
  placement,
})
registerTreachery({
  code: 'field-wall',
  revelation: () => [],
  blocksInvestigation: true,
  cannotDiscard: true,
  forced: (_s, tr, _self) => (tr.type === 'roundEnds' ? [{ type: 'PlaceDoom', amount: 1 }] : []),
  abilities: (_s, self, by) => [
    {
      key: self.id + ':ability',
      label: 'choice.test',
      actions: 1,
      provokes: true,
      then: [{ type: 'GainResources', investigator: by, amount: 1 }],
    },
  ],
})
const wall = (s: GameState, card = t()): GameState => ({
  ...s,
  treacheries: { ...s.treacheries, [card.id]: card },
})
const evidence = (s: GameState, n = 2, source = '09046', by = 'a') =>
  run(s, {
    type: 'PlaceCluesOnLocation',
    investigator: by,
    amount: n,
    effectSource: source,
    effectController: 'a',
  })
const gain = (s: GameState) => choose(s, 'ability.fieldEvidence')
it('Research Notes registers zero initial evidence without inventing supplies or secrets', () => {
  expect(playerCardDef('09045')).toMatchObject({
    slots: ['hand'],
    uses: { count: 0, type: 'evidence' },
  })
  expect(notes().assets.notes!.uses).toBe(0)
})
it('each copy gains the number of your clues actually placed, not the requested amount', () => {
  let s = notes(notes(game(), 'other'))
  s = evidence(s, 7)
  expect(me(s).clues).toBe(0)
  s = gain(s)
  s = gain(s)
  expect(s.assets.notes!.uses).toBe(3)
  expect(s.assets.other!.uses).toBe(3)
})
it.each(['Dark cultist', undefined, '01007'])(
  'does not gain evidence from encounter cards, rules or encounter-type weaknesses (%s)',
  (source) => {
    const s = run(notes(), {
      type: 'PlaceCluesOnLocation',
      investigator: 'a',
      amount: 1,
      ...(source ? { effectSource: source } : {}),
    })
    expect(options(s).some((c) => c.label === 'ability.fieldEvidence')).toBe(false)
  },
)
it('a different player may place your clues using a player card ability', () => {
  let s = evidence(notes(), 1, '09046')
  s = gain(s)
  expect(s.assets.notes!.uses).toBe(1)
})
it('does not trigger for another investigator’s clues', () => {
  const s = evidence(notes(), 1, '09046', 'b')
  expect(options(s).some((c) => c.label === 'ability.fieldEvidence')).toBe(false)
})
it('observes moving owned clues to your location but not to a remote location or from the pool', () => {
  let s = run(notes(), {
    type: 'MoveClues',
    from: { type: 'investigator', id: 'a' },
    to: { type: 'location', id: 'A' },
    amount: 1,
    effectSource: '09046',
  })
  s = gain(s)
  expect(s.assets.notes!.uses).toBe(1)
  for (const message of [
    {
      type: 'MoveClues' as const,
      from: { type: 'investigator' as const, id: 'a' },
      to: { type: 'location' as const, id: 'B' },
      amount: 1,
      effectSource: '09046',
    },
    {
      type: 'MoveClues' as const,
      from: { type: 'pool' as const },
      to: { type: 'location' as const, id: 'A' },
      amount: 1,
      effectSource: '09046',
    },
  ]) {
    const next = run(notes(), message)
    expect(options(next).some((c) => c.label === 'ability.fieldEvidence')).toBe(false)
  }
})
it('observes your controlled asset’s clues when a player ability moves them onto your location', () => {
  let s = withAsset(notes(), '01088', { id: 'holder', clues: 2 })
  s = run(s, {
    type: 'MoveClues',
    from: { type: 'asset', id: 'holder' },
    to: { type: 'location', id: 'A' },
    amount: 2,
    effectSource: '09046',
  })
  s = gain(s)
  expect(s.assets.notes!.uses).toBe(2)
})
it('does not trigger during setup or if placement is prohibited', () => {
  const setup = evidence({ ...notes(), phase: 'setup' })
  expect(options(setup).some((c) => c.label === 'ability.fieldEvidence')).toBe(false)
  registerScenario({ id: 'field-no-clues', cannotPlaceClues: () => true })
  const blocked = evidence({ ...notes(), scenarioId: 'field-no-clues' })
  expect(me(blocked).clues).toBe(3)
  expect(options(blocked).some((c) => c.label === 'ability.fieldEvidence')).toBe(false)
})
it('Quick Study’s actual activation cost triggers Notes while preserving its skill boost', () => {
  let s = withAsset(notes(), '04154', { id: 'study' })
  s = run(s, {
    type: 'BeginSkillTest',
    investigator: 'a',
    skill: 'intellect',
    difficulty: 2,
    kind: { type: 'effect', source: 'Study test', onSuccess: [], onFail: [], onFailEach: [] },
  })
  const option = playerCardBehavior('04154')!.testOptions!(s, s.skillTest!, s.assets.study!)[0]!
  s = run(s, {
    type: 'UseAbility',
    investigator: 'a',
    key: option.key,
    actions: 0,
    provokes: false,
    then: option.then,
  })
  s = gain(s)
  expect(s.assets.notes!.uses).toBe(1)
  expect(s.assets.study!.exhausted).toBe(true)
})
it('the Notes action initiates an intellect test rather than investigating, even without evidence', () => {
  const s = act(notes(), 'notes')
  expect(s.skillTest).toMatchObject({ skill: 'intellect', difficulty: 0, kind: { type: 'effect' } })
  expect(me(s).actionsRemaining).toBe(2)
})
it('successful Notes spends evidence from that instance and discovers clues', () => {
  let s = notes()
  s = {
    ...s,
    assets: { ...s.assets, notes: { ...s.assets.notes!, uses: 4 } },
    locations: { ...s.locations, A: { ...s.locations.A!, clues: 6 } },
  }
  s = act(s, 'notes')
  s = resolveTest(s)
  s = choose(s, 'choice.fieldEvidenceSpend', { n: 1 })
  s = choose(s, 'choice.fieldEvidenceSpend', { n: 1 })
  if (options(s).some((c) => c.label === 'choice.fieldEvidenceSpend')) s = choose(s, 'choice.skip')
  expect(s.assets.notes!.uses).toBe(2)
  expect(me(s).clues).toBe(5)
  expect(s.locations.A!.clues).toBe(4)
})
it('failure and success by zero do not spend evidence', () => {
  for (const token of ['autoFail', 0] as const) {
    let s = notes()
    s = {
      ...s,
      chaosBag: [token],
      investigators: s.investigators.map((i) => ({ ...i, skills: { ...i.skills, intellect: 0 } })),
      assets: { ...s.assets, notes: { ...s.assets.notes!, uses: 2 } },
    }
    s = act(s, 'notes')
    s = resolveTest(s)
    expect(s.assets.notes!.uses).toBe(2)
    expect(options(s).some((c) => c.label === 'choice.fieldEvidenceSpend')).toBe(false)
  }
})
it('Orphic Theory blanks restrictions, forced effects and abilities without removing traits, tokens or placement', () => {
  let s = wall(orphic())
  s = { ...s, treacheries: { wall: { ...s.treacheries.wall!, tokens: 2 } } }
  expect(investigationBlocked(s, 'A')).toBe(true)
  s = act(s, 'book')
  expect(investigationBlocked(s, 'A')).toBe(false)
  expect(availableAbilities(s, 'a').some((o) => o.key === 'wall:ability')).toBe(false)
  expect(s.treacheries.wall).toMatchObject({
    traits: ['Obstacle'],
    tokens: 2,
    placement: { type: 'location', location: 'A' },
  })
  expect(s.assets.book!.uses).toBe(3)
  const doom = s.doom
  s = run(s, { type: 'Forced', trigger: { type: 'roundEnds' } })
  expect(s.doom).toBe(doom)
})
it('blanking lasts through upkeep and expires at the next round without losing restrictions', () => {
  let s = act(wall(orphic()), 'book')
  s = { ...s, phase: 'upkeep' }
  expect(investigationBlocked(s, 'A')).toBe(false)
  s = { ...s, round: s.round + 1 }
  expect(investigationBlocked(s, 'A')).toBe(true)
  expect(run(s, { type: 'DiscardTreachery', treachery: 'wall' }).treacheries.wall).toBeDefined()
})
it('a blanked cannot-discard treachery can leave play and loses blanking when redrawn', () => {
  let s = act(wall(orphic()), 'book')
  s = run(s, { type: 'DiscardTreachery', treachery: 'wall' })
  expect(s.treacheries.wall).toBeUndefined()
  expect(s.encounterDiscard.at(-1)).not.toHaveProperty('blankedUntilRound')
})
it('Orphic cannot target weaknesses, Hidden cards, limbo cards or treacheries attached to Elite enemies', () => {
  let s = orphic()
  s = wall(s, { ...t('weak'), code: '01007', owner: 'a' })
  s = wall(s, { ...t('hidden'), hidden: true, keywords: ['hidden'] })
  s = wall(s, t('limbo', { type: 'limbo' }))
  s = {
    ...s,
    enemies: {
      elite: {
        ...ghoul,
        id: 'elite',
        maxHealth: 3,
        traits: ['Elite'],
        location: 'A',
        engagedWith: null,
        exhausted: false,
        damageTaken: 0,
      },
    },
  }
  s = wall(s, t('elite-attachment', { type: 'enemy', enemy: 'elite' }))
  expect(availableAbilities(s, 'a').filter((o) => o.key.startsWith('book:'))).toEqual([])
})
it('Orphic can target a distant treachery and does not exhaust itself or allow redundant blanking', () => {
  let s = wall(orphic(), t('remote', { type: 'location', location: 'B' }))
  s = act(s, 'book')
  expect(s.assets.book!.exhausted).toBe(false)
  expect(s.treacheries.remote!.blankedUntilRound).toBe(s.round)
  expect(availableAbilities(s, 'a').filter((o) => o.key.startsWith('book:'))).toEqual([])
})
it('fast Orphic options work during another investigator’s test but respect Peril and secret costs', () => {
  let s = wall(orphic())
  s = { ...s, activeTurn: 'b' }
  s = run(s, {
    type: 'BeginSkillTest',
    investigator: 'b',
    skill: 'intellect',
    difficulty: 2,
    kind: { type: 'effect', source: 'Other test', onSuccess: [], onFail: [], onFailEach: [] },
  })
  expect(playerCardBehavior('09051')!.fastOptions!(s, s.assets.book!)).toHaveLength(1)
  s = { ...s, skillTest: { ...s.skillTest!, tags: ['peril'] } }
  expect(playerCardBehavior('09051')!.fastOptions!(s, s.assets.book!)).toEqual([])
  s = { ...s, skillTest: null, assets: { ...s.assets, book: { ...s.assets.book!, uses: 0 } } }
  expect(playerCardBehavior('09051')!.fastOptions!(s, s.assets.book!)).toEqual([])
})
it('there are no optional Orphic activations during setup', () => {
  const s = { ...wall(orphic()), phase: 'setup' as const }
  expect(playerCardBehavior('09051')!.fastOptions!(s, s.assets.book!)).toEqual([])
})
it('Notes resolves each point separately, including Cover Up replacements with only one clue on the location', () => {
  let s = notes()
  s = {
    ...s,
    investigators: s.investigators.map((i) => ({ ...i, skills: { ...i.skills, intellect: 4 } })),
    assets: { ...s.assets, notes: { ...s.assets.notes!, uses: 4 } },
    locations: { ...s.locations, A: { ...s.locations.A!, clues: 1 } },
    treacheries: {
      cover: {
        id: 'cover',
        code: '01007',
        kind: 'treachery',
        name: 'Cover Up',
        owner: 'a',
        keywords: [],
        placement: { type: 'threatArea', investigator: 'a' },
        tokens: 3,
      },
    },
  }
  s = act(s, 'notes')
  s = resolveTest(s)
  for (let n = 0; n < 3; n++) {
    s = choose(s, 'choice.fieldEvidenceSpend')
    s = choose(s, 'ability.originalCoverUp')
  }
  s = choose(s, 'choice.fieldEvidenceSpend')
  expect(s.treacheries.cover!.tokens).toBe(0)
  expect(s.assets.notes!.uses).toBe(0)
  expect(s.locations.A!.clues).toBe(0)
  expect(me(s).clues).toBe(4)
})
it('Notes cannot use more success points or evidence than that physical asset provides', () => {
  let s = notes(notes(game(), 'other'))
  s = {
    ...s,
    investigators: s.investigators.map((i) => ({ ...i, skills: { ...i.skills, intellect: 2 } })),
    assets: {
      ...s.assets,
      notes: { ...s.assets.notes!, uses: 6 },
      other: { ...s.assets.other!, uses: 8 },
    },
    locations: { ...s.locations, A: { ...s.locations.A!, clues: 9 } },
  }
  s = act(s, 'notes')
  s = resolveTest(s)
  s = choose(s, 'choice.fieldEvidenceSpend')
  s = choose(s, 'choice.fieldEvidenceSpend')
  expect(s.assets.notes!.uses).toBe(4)
  expect(s.assets.other!.uses).toBe(8)
  expect(options(s).some((c) => c.label === 'choice.fieldEvidenceSpend')).toBe(false)
})

it.each([true, false])(
  'Notes and Press Pass share one placement window in either reaction order (%s)',
  (notesFirst) => {
    let s = evidence(withAsset(notes(), '09055', { id: 'pass' }), 1)
    expect(options(s).some((c) => c.label === 'ability.fieldEvidence')).toBe(true)
    const press = options(s).find(
      (c) => c.label !== 'ability.fieldEvidence' && c.label !== 'choice.skip',
    )!
    expect(press).toBeDefined()
    const actions = me(s).actionsRemaining
    s = choose(s, notesFirst ? 'ability.fieldEvidence' : press.label)
    s = choose(s, notesFirst ? press.label : 'ability.fieldEvidence')
    expect(s.assets.notes!.uses).toBe(1)
    expect(s.assets.pass!.exhausted).toBe(true)
    expect(me(s).actionsRemaining).toBe(actions + 1)
    expect(options(s).some((c) => c.label === 'ability.fieldEvidence')).toBe(false)
  },
)
