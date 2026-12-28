import {
  createGame,
  dispatch,
  emptyCampaignLog,
  newValley,
  scenarioBehavior,
  type EnemyCard,
  type GameState,
  type Message,
} from '@lcg/engine'
import { choose, testInvestigator, throughSetup } from '@lcg/engine/testing'
import { describe, expect, it } from 'vitest'
import {
  barriersBetween,
  capra,
  captives,
  enemyDeck,
  enemyDiscard,
  equine,
  FACED_ALONE,
  hasToken,
  LONGEST_NIGHT,
  longestNight,
  lupine,
  molting,
  NIGHT,
  outerField,
  slithering,
} from './longest-night'
import { HEATH } from './silent-heath'
import { fire } from './vale-encounters'
import { RESIDENTS } from './welcome'

const players = ['a', 'b']
const logWith = (dances: ('judithPark' | 'theoPeters')[] = [], notes: string[] = []) => {
  const valley = { ...newValley(), day: 2 as const, time: 'night' as const }
  for (const r of dances)
    valley.residents = {
      ...valley.residents,
      [r]: { ...valley.residents[r], notes: [`${r}SharedADance`] },
    }
  return { ...emptyCampaignLog(players), notes, valley }
}
const setup = (log = logWith()) =>
  throughSetup(
    createGame({
      seed: 4,
      scenario: longestNight({ difficulty: 'standard', seed: 4, investigators: players, log }),
      investigators: players.map((id) => testInvestigator(id)),
      campaignLog: log,
    }),
  )
const quiet = (state: GameState): GameState => ({ ...state, pending: null, queue: [] })
const run = (state: GameState): GameState => {
  let next = state
  for (let n = 0; next.pending && n < 60; n++)
    next = choose(next, next.pending.question.choices[0]!.label)
  return next
}
/** Mesa preparada: resuelve las preguntas de la preparación y deja solo la mesa. */
const start = (log = logWith()) => {
  let next = setup(log)
  while (next.pending && !next.activeTurn)
    next = choose(next, next.pending.question.choices[0]!.label)
  return quiet(next)
}
/** Sin defensas ni enemigos, con los investigadores en `location`. */
const cleared = (state: GameState, location: string = outerField(state, 'south')!): GameState => ({
  ...state,
  enemies: {},
  treacheries: {},
  investigators: state.investigators.map((i) => ({ ...i, location })),
  scenarioMeta: Object.fromEntries(
    Object.entries(state.scenarioMeta ?? {}).filter(([k]) => !/^(barrier|decoy|trap):/.test(k)),
  ),
})
const send = (state: GameState, message: Message) => run(dispatch(state, message))
const key = (state: GameState, k: string, data: Record<string, string | number> = {}) =>
  send(state, { type: 'ScenarioSpecific', key: k, data })
const spawn = (state: GameState, card: EnemyCard, location: string) =>
  send(state, { type: 'SpawnEnemy', card, location, engageWith: null })
const only = (state: GameState) => Object.values(state.enemies)[0]!
const farmNextTo = (state: GameState, position: [number, number]) =>
  Object.values(state.locations).find(
    (l) => l.position?.[0] === position[0] && l.position[1] === position[1],
  )!.id
const barrier = (state: GameState, a: string, b: string) =>
  key(state, 'barrier', { a, b, amount: 1 })

// Guía, pp. 46–48.
describe('La noche más larga: preparación', () => {
  it('coloca la granja, el mazo de Enemigos, las defensas y las pistas', () => {
    const game = start()
    expect(game.scenarioId).toBe(LONGEST_NIGHT)
    expect(Object.keys(game.locations)).toHaveLength(10)
    expect(captives(game)?.placement).toEqual({ type: 'location', location: NIGHT.theFarmhouse })
    expect(enemyDeck(game).length + enemyDiscard(game).length).toBeGreaterThanOrEqual(12)
    expect(game.campaignLog?.notes).toContain(FACED_ALONE)
    expect(Object.values(game.assets).map((a) => a.code)).toContain(HEATH.drRosaMarquez)
    // La granja se conecta con las cuatro granjas adyacentes.
    expect(game.locations[NIGHT.theFarmhouse]?.connections).toHaveLength(4)
  })

  it('quienes compartieron un baile se reparten entre los investigadores', () => {
    const game = start(logWith(['judithPark', 'theoPeters']))
    expect(game.campaignLog?.notes).not.toContain(FACED_ALONE)
    const owners = (id: string) => Object.values(game.assets).filter((a) => a.owner === id).length
    expect([owners('a'), owners('b')].sort()).toEqual([1, 2])
    expect(game.campaignLog?.chaosTokens).toEqual(['tablet', 'cultist'])
  })

  it('el oso herido entra agotado y con 2 daños por investigador', () => {
    const wounded = setup(logWith([], ['hemlockValeTheBearWasWounded']))
    let next = wounded
    while (next.pending && !Object.keys(next.enemies).length)
      next = choose(next, next.pending.question.choices[0]!.label)
    expect(only(next)).toMatchObject({ code: NIGHT.ursineHybrid, exhausted: true, damageTaken: 4 })
  })
})

describe('Barreras, señuelos y trampas', () => {
  it('una barrera cancela el movimiento Errante y se retira', () => {
    const game = cleared(start())
    const west = outerField(game, 'west')!
    const farm = farmNextTo(game, [2, 3])
    const blocked = spawn(barrier(game, west, farm), lupine('a'), west)
    const first = send(blocked, { type: 'MoveHuntingEnemy', enemy: only(blocked).id })
    expect(only(first).location).toBe(west)
    expect(barriersBetween(first, west, farm)).toBe(0)
    const second = send(first, { type: 'MoveHuntingEnemy', enemy: only(first).id })
    expect(only(second).location).toBe(farm)
  })

  it('el Híbrido mudado ignora las barreras y no las retira', () => {
    const game = cleared(start())
    const west = outerField(game, 'west')!
    const farm = farmNextTo(game, [2, 3])
    const blocked = spawn(barrier(game, west, farm), molting('c'), west)
    const next = send(blocked, { type: 'MoveHuntingEnemy', enemy: only(blocked).id })
    expect(only(next).location).toBe(farm)
    expect(barriersBetween(next, west, farm)).toBe(1)
  })

  it('un señuelo daña, agota y no deja prepararse; una trampa inflige 2 daños', () => {
    const game = cleared(start())
    const east = outerField(game, 'east')!
    const lured = spawn(
      { ...game, scenarioMeta: { ...game.scenarioMeta, [`decoy:${east}`]: 1 } },
      lupine('b'),
      east,
    )
    expect(only(lured)).toMatchObject({ damageTaken: 1, exhausted: true, stayExhausted: true })
    expect(hasToken(lured, 'decoy', east)).toBe(false)
    const both = {
      ...game,
      scenarioMeta: { ...game.scenarioMeta, [`decoy:${east}`]: 1, [`trap:${east}`]: 1 },
    }
    // Capra ignora señuelos; el equino, trampas (y reduce a 1 el daño).
    expect(only(spawn(both, capra, east))).toMatchObject({ damageTaken: 2, exhausted: false })
    expect(only(spawn(both, equine('b'), east))).toMatchObject({ damageTaken: 1, exhausted: true })
    const ignored = spawn(both, slithering, east)
    expect(only(ignored).damageTaken).toBe(0)
    expect(hasToken(ignored, 'trap', east)).toBe(true)
  })

  it('el señuelo desengancha a quien entra con el investigador', () => {
    const game = cleared(start())
    const [east, farm] = [outerField(game, 'east')!, farmNextTo(game, [5, 3])]
    const here = {
      ...game,
      investigators: game.investigators.map((i) => ({
        ...i,
        location: i.id === 'a' ? east : i.location,
      })),
    }
    const engaged = spawn(here, lupine('b'), east)
    expect(only(engaged).engagedWith).toBe('a')
    const set = { ...engaged, scenarioMeta: { ...engaged.scenarioMeta, [`decoy:${farm}`]: 1 } }
    const moved = send(set, { type: 'MoveTo', investigator: 'a', location: farm })
    expect(only(moved)).toMatchObject({ location: farm, engagedWith: null, exhausted: true })
  })
})

describe('El mazo de Enemigos y el plan', () => {
  it('la perdición de Mitos hace robar un Enemigo a cada investigador; la de cartas va a los cautivos', () => {
    const game = { ...cleared(start()), phaseStep: 'placeDoom' as const, doom: 0 }
    const size = enemyDeck(game).length
    const drawn = send(game, { type: 'PlaceDoom', amount: 1 })
    expect(drawn.doom).toBe(1)
    expect(enemyDeck(drawn)).toHaveLength(size - 2)
    const effect = send({ ...game, phaseStep: 'takeActions' }, { type: 'PlaceDoom', amount: 1 })
    expect(effect.doom).toBe(0)
    expect(captives(effect)?.doom).toBe(1)
    expect(enemyDeck(effect)).toHaveLength(size)
  })

  it('la perdición de otras cartas resta del umbral', () => {
    const base = { ...cleared(start(logWith(['judithPark']))), doom: 10 }
    const held = key(base, 'captivesDoom', { amount: 1 })
    expect(dispatch(held, { type: 'CheckAgenda' }).pending).toBeNull()
    expect(dispatch(base, { type: 'CheckAgenda' }).pending?.question.prompt).toBe(
      'prompt.hemlockVale.finalSacrifice',
    )
  })

  it('los Enemigos derrotados van a su propio descarte y el mazo se rehace', () => {
    const game = cleared(start())
    const enemy = spawn(game, lupine('a'), outerField(game, 'north')!)
    const next = send(enemy, { type: 'DefeatEnemy', enemy: only(enemy).id })
    expect(enemyDiscard(next)).toContain('10645a')
    expect(next.encounterDiscard.some((c) => c.kind === 'enemy')).toBe(false)
    const empty = {
      ...cleared(next),
      scenarioMeta: { ...next.scenarioMeta, enemyDeck: '', enemyDiscard: '10645a' },
    }
    expect(only(key(empty, 'drawEnemy', { investigator: 'a' })).code).toBe('10645a')
  })

  it('la noche eterna y las defensas del acto', () => {
    const game = cleared(start())
    const hurt = key(game, 'damageCaptives', { amount: 9 })
    expect(captives(hurt)?.damage).toBe(9)
    expect(
      key(hurt, 'healCaptives', { amount: 2 }).placedAssets?.[captives(hurt)!.id]?.damage,
    ).toBe(7)
  })
})

describe('Los cautivos y las resoluciones', () => {
  it('un Enemigo preparado y sin enfrentar en La granja ataca a los cautivos', () => {
    const game = cleared(start())
    const there = spawn(game, lupine('a'), NIGHT.theFarmhouse)
    const next = key(there, 'captivesUnderAttack')
    // 1 daño y 1 horror, que cuenta como daño.
    expect(captives(next)?.damage).toBe(2)
    expect(only(next).exhausted).toBe(true)
  })

  it('si los cautivos son derrotados, R3: Locura básica y todos murieron', () => {
    const next = key(cleared(start()), 'damageCaptives', { amount: 10 })
    expect(next.campaignLog?.notes).toContain('hemlockValeAllCaptivesDied')
    expect(next.outcome).toEqual({ type: 'resolution', resolution: 3 })
    expect(next.campaignLog?.valley?.route?.at(-1)).toBe('hemlock-vale-dawn-final-day')
    expect(next.campaignLog?.valley?.areasSurveyed).toContain('southernFields')
  })

  it('aguantar la noche con pocos daños: R1 y 5 de experiencia sin daños', () => {
    const next = send(cleared(start()), { type: 'AdvanceAct' })
    expect(next.outcome).toEqual({ type: 'resolution', resolution: 1 })
    expect(next.campaignLog?.notes).toEqual(
      expect.arrayContaining(['hemlockValeCaptivesWereSaved', 'hemlockValeDrMarquezHasAPlan']),
    )
    expect(next.campaignLog?.investigators.a?.xp).toBe(5)
  })

  it('el sacrificio tacha al habitante', () => {
    const game = { ...cleared(start(logWith(['judithPark']))), doom: 10 }
    let next = dispatch(game, { type: 'CheckAgenda' })
    next = choose(next, 'choice.hemlockVale.sacrificeResident')
    next = run(next)
    expect(next.campaignLog?.valley?.residents.judithPark).toMatchObject({ crossedOut: true })
    expect(next.outcome).toEqual({ type: 'resolution', resolution: 1 })
  })

  it('si todos son derrotados, la campaña se pierde', () => {
    const game = cleared(start())
    const gone = {
      ...game,
      investigators: game.investigators.map((i) => ({ ...i, eliminated: true })),
    }
    const next = key(gone, 'resolution', { r: 0 })
    expect(next.campaignLog?.notes).toContain('campaignLost')
    expect(next.campaignLog?.investigators.a?.killed).toBe(true)
  })
})

describe('Códice y Lugares', () => {
  it('Judith coloca una trampa y Gideon descarta el próximo Enemigo', () => {
    const game = cleared(start(logWith(['judithPark'])))
    const trap = key(game, 'codex', { n: RESIDENTS.judithPark.codex, investigator: 'a' })
    expect(Object.keys(trap.locations).filter((l) => hasToken(trap, 'trap', l))).toHaveLength(1)
    expect(trap.campaignLog?.valley?.residents.judithPark.notes).toContain(
      'judithParkSupportedTheInvestigators',
    )
    const watch = key(game, 'codex', { n: RESIDENTS.gideonMizrah.codex, investigator: 'a' })
    const [top] = enemyDeck(watch)
    const next = key(watch, 'drawEnemy', { investigator: 'a' })
    expect(Object.keys(next.enemies)).toHaveLength(0)
    expect(enemyDiscard(next)).toContain(top)
  })

  it('Ajax se coloca al revelar el Granero y se controla sin ocupar espacio', () => {
    const game = cleared(start())
    const shown = send(
      {
        ...game,
        placedAssets: { [captives(game)!.id]: captives(game)! },
        scenarioMeta: { ...game.scenarioMeta, ajax: 0 },
        locations: {
          ...game.locations,
          [NIGHT.barn]: { ...game.locations[NIGHT.barn]!, revealed: false },
        },
      },
      { type: 'MoveTo', investigator: 'a', location: NIGHT.barn },
    )
    const [take] = scenarioBehavior(LONGEST_NIGHT)!.abilities!(shown, null, 'a')
    expect(take?.label).toBe('ability.hemlockVale.takeAjax')
    const taken = take!.then.reduce(send, shown)
    expect(Object.values(taken.assets).find((a) => a.code === NIGHT.ajax)?.owner).toBe('a')
  })

  it('Corral y Cabaña de ordeñado: roba 1 ¡Fuego! y baraja otra', () => {
    const game = { ...cleared(start()), setAside: [fire, fire, fire] }
    const next = key(game, 'startFire', { investigator: 'a' })
    expect(next.setAside).toHaveLength(1)
    expect(next.encounterDeck.filter((c) => c.code === fire.code)).toHaveLength(1)
  })
})

describe('La noche más larga: fuego y retirada', () => {
  it('¡Fuego! también daña a los cautivos', () => {
    const game = cleared(start())
    const held = captives(game)!
    const at = held.placement.type === 'location' ? held.placement.location : ''
    const burning: GameState = {
      ...game,
      treacheries: {
        f: { ...fire, id: 'f', placement: { type: 'location', location: at } },
      },
    }
    const ended = run(dispatch(burning, { type: 'Forced', trigger: { type: 'roundEnds' } }))
    expect(captives(ended)!.damage).toBe(1)
  })

  it('el sacrificio causa trauma a quien se retiró, no a quien fue derrotado', () => {
    const game = cleared(start())
    const mental = (resigned: boolean) => {
      const out = {
        ...game,
        investigators: game.investigators.map((i) =>
          i.id === 'b' ? { ...i, eliminated: true, resigned } : i,
        ),
      }
      let next = dispatch({ ...out, doom: 10 }, { type: 'CheckAgenda' })
      // Sin habitantes, el sacrificio se resuelve sin preguntar.
      next = run(next)
      return Object.values(next.campaignLog!.investigators).map((i) => i.mentalTrauma)
    }
    expect(mental(true)).toEqual([1, 1])
    expect(mental(false)).toEqual([1, 0])
  })
})
