// RR "Cannot", FAQ 1.6 (costes adicionales de investigar) y Grimorio 1.2 p. 42 (Daniela).
import {
  allPlayerCardDefs,
  availableActions,
  availableAbilities,
  playableCards,
  playerCardBehavior,
  type GameState,
  type Message,
  type Treachery,
} from '@lcg/engine'
import { choose, ghoul, labels, spawnAt } from '@lcg/engine/testing'
import { describe, expect, it } from 'vitest'
import {
  finish,
  game,
  me,
  patch,
  playCard,
  run,
  table,
  use,
  withAsset,
} from './dunwich-pilot/testing'

const here = (s: GameState) => me(s).location!
const turn = (changes = {}): GameState => ({
  ...table({ actionsRemaining: 3, ...changes }),
  phase: 'investigation',
  activeTurn: 'a',
})
const at = (s: GameState, changes: Partial<GameState['locations'][string]>): GameState => ({
  ...s,
  locations: { ...s.locations, [here(s)]: { ...s.locations[here(s)]!, ...changes } },
})
const locked = (s: GameState): GameState => {
  const door: Treachery = {
    kind: 'treachery',
    code: '01174',
    id: 'door',
    name: 'Locked Door',
    keywords: [],
    placement: { type: 'location', location: here(s) },
  }
  return { ...s, treacheries: { door } }
}
/** Capacidades de investigar tu Lugar que ofrece un apoyo, con su coste en acciones. */
const investigations = (s: GameState, code: string) =>
  availableAbilities(s, 'a')
    .filter(
      (o) =>
        o.key.startsWith(code + ':') &&
        o.actions > 0 &&
        o.then.some(
          (m) =>
            m.type === 'BeginSkillTest' &&
            m.kind.type === 'investigate' &&
            m.kind.location === here(s),
        ),
    )
    .map((o) => o.actions)
const assets = allPlayerCardDefs()
  .filter((d) => d.type === 'asset' && playerCardBehavior(d.code)?.abilities)
  .map((d) => d.code)
const base = at(turn(), { revealed: true, clues: 2 })
const investigators = assets.filter((code) => {
  try {
    return investigations(withAsset(base, code), code).length > 0
  } catch {
    return false
  }
})

describe('Investigar con cartas', () => {
  it('hay apoyos suficientes para que las comprobaciones signifiquen algo', () => {
    expect(investigators.length).toBeGreaterThan(35)
  })
  it('una acción adicional del Lugar se cobra una sola vez con cada apoyo', () => {
    const wrong = investigators.filter((code) => {
      const normal = investigations(withAsset(base, code), code)
      const extra = investigations(withAsset(at(base, { investigateExtraActions: 1 }), code), code)
      return JSON.stringify(extra) !== JSON.stringify(normal.map((n) => n + 1).filter((n) => n < 4))
    })
    expect(wrong).toEqual([])
  })
  it('In the Know paga el coste del Lugar que investiga, no el del propio', () => {
    const s = withAsset(at(base, { investigateExtraActions: 1 }), '03027')
    const other = Object.keys(s.locations).find((id) => id !== here(s))!
    const costs = (g: GameState) =>
      availableAbilities(g, 'a')
        .filter((o) => o.key === '03027:investigate:' + other)
        .map((o) => o.actions)
    const seen = {
      ...s,
      locations: { ...s.locations, [other]: { ...s.locations[other]!, revealed: true } },
    }
    expect(costs(seen)).toEqual([1])
  })
  it('con Puerta cerrada con llave no se puede investigar de ninguna forma', () => {
    const door = locked(base)
    expect(availableActions(door, 'a').some((a) => a.kind === 'investigate')).toBe(false)
    expect(investigators.filter((c) => investigations(withAsset(door, c), c).length)).toEqual([])
    const events = allPlayerCardDefs().filter(
      (d) =>
        d.type === 'event' &&
        playerCardBehavior(d.code)?.investigateAction &&
        // Sprint puede investigar un Lugar conectado.
        d.code !== '10047',
    )
    const playable = (s: GameState) =>
      events
        .filter((d) => {
          const g = patch({ hand: [d.code], resources: 20 })(s)
          return playableCards(g, 'a', !!d.fast).includes(d.code)
        })
        .map((d) => d.code)
    expect(playable(base).length).toBeGreaterThan(15)
    expect(playable(door)).toEqual([])
    // Ni por un efecto que ya hubiera empezado.
    const test: Message = {
      type: 'BeginSkillTest',
      investigator: 'a',
      skill: 'intellect',
      difficulty: 0,
      kind: { type: 'investigate', location: here(door) },
    }
    expect(run(door, test).skillTest).toBeNull()
    expect(run(base, test).skillTest).not.toBeNull()
  })
  it('Hyperphysical Shotcaster (telescanner) tampoco', () => {
    const cast = withAsset(base, '09119', {
      form: 'telescanner',
      uses: 4,
      customization: { telescanner: 2 },
    })
    const offered = (s: GameState) =>
      availableAbilities(s, 'a').some((o) => o.key === '09119:manifest')
    expect(offered(cast)).toBe(true)
    expect(offered(locked(cast))).toBe(false)
  })
})

describe('Atacar con cartas', () => {
  const bag = (s: GameState): GameState => ({ ...s, chaosBag: [0] })
  const foes = (n: number, health = 1) => {
    let s = bag(turn({ combat: 9, agility: 9 }))
    for (let i = 0; i < n; i++) s = run(s, spawnAt(here(s), { ...ghoul, health, fight: 1 }))
    return { ...s, pending: null, queue: [] }
  }
  it('la reacción de Daniela Reyes gasta la munición del arma', () => {
    const id = '12001'
    let s: GameState = { ...game([id]), pending: null, queue: [], chaosBag: [0], activeTurn: id }
    s = withAsset(run(s, spawnAt(here(s), { ...ghoul, health: 9, fight: 1 })), '01016', {
      owner: id,
    })
    const uses = s.assets['01016']!.uses
    expect(uses).toBeGreaterThan(0)
    const hit = run(s, {
      type: 'EnemyAttack',
      enemy: Object.keys(s.enemies)[0]!,
      investigator: id,
      exhaustAfter: false,
    })
    const shot = labels(hit).find((l) => !['ability.danielaFight', 'choice.skip'].includes(l))!
    const after = finish(choose(hit, shot))
    expect(after.assets['01016']!.uses).toBe(uses - 1)
  })
  it("el segundo disparo de Isabelle's Twin .45s puede ir a otro enemigo", () => {
    const s = withAsset(foes(2), '12014')
    let g = use(s, 'fight')
    for (let n = 0; n < 10 && !labels(g).includes('ability.twinSecond'); n++)
      g = choose(g, labels(g)[0]!)
    // El primero ha caído y queda el otro.
    expect(Object.keys(g.enemies)).toHaveLength(1)
    g = finish(choose(g, 'ability.twinSecond'))
    expect(Object.keys(g.enemies)).toHaveLength(0)
    expect(g.assets['12014']).toMatchObject({ uses: s.assets['12014']!.uses - 2, exhausted: true })
  })
  it.each(['10074', '10081'])('Mujer fatal (%s) atribuye la derrota a quien la juega', (code) => {
    // Evidence! (01022): reacción a derrotar a un enemigo.
    const s = patch({ hand: [code, '01022'], resources: 10 })(at(foes(1, 2), { clues: 2 }))
    let g = playCard(s, code)
    for (let n = 0; n < 25 && g.pending && Object.keys(g.enemies).length; n++) {
      const c = g.pending.question.choices
      const pick =
        c.find((x) => x.params?.skill === 'combat' || x.label.includes('combat')) ?? c[0]!
      g = choose(g, pick.label, pick.params)
    }
    expect(Object.keys(g.enemies)).toHaveLength(0)
    expect(JSON.stringify(g.pending)).toContain('01022')
  })
  it('Mirada hipnótica también', () => {
    const s = patch({ hand: ['02153', '01022'], resources: 10 })({
      ...at(foes(1, 1), { clues: 2 }),
      chaosBag: ['skull'],
    })
    let g = run(s, {
      type: 'EnemyAttack',
      enemy: Object.keys(s.enemies)[0]!,
      investigator: 'a',
      exhaustAfter: false,
    })
    const gaze = g.pending!.question.choices.find((c) => c.label !== 'choice.skip')!
    g = choose(g, gaze.label, gaze.params)
    expect(Object.keys(g.enemies)).toHaveLength(0)
    expect(JSON.stringify(g.pending)).toContain('01022')
  })
})
