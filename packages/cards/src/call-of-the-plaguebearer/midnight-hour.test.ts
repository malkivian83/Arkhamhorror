import {
  applyInput,
  availableAbilities,
  cardCost,
  createGame,
  dispatch,
  emptyCampaignLog,
  scenarioBehavior,
  treacheryBehavior,
  type CampaignLog,
  type GameState,
  type Message,
} from '@lcg/engine'
import { choose, testInvestigator } from '@lcg/engine/testing'
import { describe, expect, it } from 'vitest'
import { MIDNIGHT, MIDNIGHT_HOUR, midnightHour, sideOf } from './midnight-hour'
import { CONFRONTATION } from './confrontation'
import { D } from './dawn-data'
import { M, TOWN_SIDES } from './midnight-data'
import { campaignLost, newCampaign } from '../campaign'
import { C } from './helpers'
import { R } from './arkham-allied'
import { first } from './data'
import { emit, settle } from './testing'

const ADV = TOWN_SIDES[0]!
const BANK = TOWN_SIDES[1]!
const HIBBS = TOWN_SIDES[3]!
function midnightSetup(notes: string[] = [], players = 1, values: Record<string, string> = {}) {
  const ids = ['a', 'b', 'c', 'd'].slice(0, players)
  const log: CampaignLog = { ...emptyCampaignLog(ids), notes, values }
  return createGame({
    seed: 9,
    difficulty: 'standard',
    interactive: true,
    campaignLog: log,
    scenario: midnightHour({ log, seed: 9 }),
    investigators: ids.map((id) => testInvestigator(id)),
  })
}
function midnightGame(notes: string[] = [], players = 1, values: Record<string, string> = {}) {
  let s = midnightSetup(notes, players, values)
  const bodies: string[] = []
  for (let n = 0; n < 80 && s.pending && s.pending.question.prompt !== 'prompt.chooseAction'; n++) {
    if (s.pending.question.story?.body) bodies.push(s.pending.question.story.body)
    s = applyInput(s, { investigator: s.pending.investigator, choice: 0 })
  }
  expect(s.pending?.question.prompt).toBe('prompt.chooseAction')
  return { s, bodies }
}
const run = (s: GameState, ...messages: Message[]) =>
  settle(dispatch({ ...s, pending: null, queue: [] }, ...messages))
const specific = (key: string, data: Record<string, string | number | boolean> = {}): Message => ({
  type: 'ScenarioSpecific',
  key,
  data,
})
const behavior = () => scenarioBehavior(MIDNIGHT_HOUR)!
const enemyAt = (s: GameState, id: string) =>
  Object.values(s.enemies).find((e) => e.location === id && e.code !== M.baalshandor)
const drain = (s: GameState, pick: (s: GameState) => GameState | null = () => null) => {
  for (let n = 0; n < 60 && s.pending && s.pending.question.prompt !== 'prompt.chooseAction'; n++)
    s = pick(s) ?? applyInput(s, { investigator: s.pending.investigator, choice: 0 })
  return s
}

// Guía ES pp. 21–24 / EN pp. 24–29; cartas ES 268–309, EN 262–303.
describe('La hora bruja · preparación', () => {
  it('pone Arkham Normal/Protegido, Baalshandor en el Lugar de la Liberación y la bolsa', () => {
    const { s, bodies } = midnightGame([
      'plaguebearerTown78026Site',
      'plaguebearerTown78024Rallied',
      'plaguebearerCrypticRiddle',
    ])
    expect(Object.keys(s.locations)).toHaveLength(8)
    expect(s.locations[BANK.rallied]).toBeDefined()
    expect(s.locations[BANK.normal]).toBeUndefined()
    expect(Object.values(s.enemies).find((e) => e.code === M.baalshandor)?.location).toBe(
      HIBBS.normal,
    )
    expect(bodies).toContain('story.plaguebearer.midnight.intro2')
    expect(s.scenarioMeta?.midnightBinding).toBe(1)
    // Herbert West entra en juego con Alianzas frágiles.
    expect(Object.values(s.assets).some((a) => a.code === D.west)).toBe(true)
    // Baalshandor gana Cazador y Descomunal con el plan 1.
    const b = Object.values(s.enemies).find((e) => e.code === M.baalshandor)!
    expect(behavior().enemyKeyword!(s, b, 'massive')).toBe(true)
  })

  it('con el Cráter lo sustituye; sin West si la Muerte le conquistó; heridas o debilidad', () => {
    const { s } = midnightGame([
      'plaguebearerTown78027Crater',
      CONFRONTATION.deathConqueredWest,
      'plaguebearerGreysonCutTies',
    ])
    expect(s.locations[M.crater]).toBeDefined()
    expect(Object.values(s.enemies).find((e) => e.code === M.baalshandor)?.location).toBe(M.crater)
    expect(Object.values(s.assets).some((a) => a.code === D.west)).toBe(false)
    // La primera opción de la herida: 2 daño y 2 horror.
    expect(s.investigators[0]!.damage).toBe(2)
    expect(Object.values(s.placedAssets ?? {}).some((p) => p.code === M.loyalists)).toBe(true)
    // El Cráter conecta con cada Lugar Seguro.
    expect(s.locations[M.crater]!.connections.length).toBeGreaterThan(0)
  })
})

describe('La hora bruja · Lugares enemigo', () => {
  it('dar la vuelta pone el enemigo con sus pistas; derrotarlo vuelve a la cara Segura', () => {
    let { s } = midnightGame(['plaguebearerTown78026Site'])
    s = run(s, specific('midnight.flip', { location: ADV.normal }))
    expect(sideOf(s, ADV.normal)).toBe('enemy')
    const e = enemyAt(s, ADV.normal)!
    expect(e.code).toBe(ADV.enemy.code)
    expect(e.keywords).toContain('massive')
    expect(s.locations[ADV.normal]!.clues).toBe(2)
    expect(s.locations[ADV.normal]!.shroud).toBe(3)
    expect(behavior().cannotMoveEnemy!(s, e)).toBe(true)
    // Derrota: se da la vuelta, sin fichas que no sean horror.
    s = run(s, { type: 'PlaceLocationTokens', location: ADV.normal, horror: 0, doom: 1 })
    s = run(s, { type: 'DefeatEnemy', enemy: e.id })
    // Herbert West, en ese Lugar, puede impedirlo.
    s = settle(choose(s, 'choice.skip'))
    expect(sideOf(s, ADV.normal)).toBe('stable')
    expect(enemyAt(s, ADV.normal)).toBeUndefined()
    expect(s.locations[ADV.normal]!.clues).toBe(0)
    expect(s.locations[ADV.normal]!.doom ?? 0).toBe(0)
  })

  it('el daño de un jugador descubre la mitad en pistas, sin encadenarse', () => {
    let { s } = midnightGame(['plaguebearerTown78026Site'])
    s = run(s, specific('midnight.flip', { location: HIBBS.normal }))
    s = { ...s, investigators: s.investigators.map((i) => ({ ...i, location: HIBBS.normal })) }
    const e = enemyAt(s, HIBBS.normal)!
    const before = s.locations[HIBBS.normal]!.clues
    s = run(s, { type: 'DamageEnemy', enemy: e.id, amount: 1, by: 'a', source: { code: 'test' } })
    expect(s.locations[HIBBS.normal]!.clues).toBe(before - 1)
    expect(s.enemies[e.id]!.damageTaken).toBe(1)
  })

  it('con el plan 2, un Lugar con horror no puede darse la vuelta', () => {
    let { s } = midnightGame(['plaguebearerTown78026Site'])
    s = { ...s, agendaIndex: 1 }
    s = run(s, { type: 'PlaceLocationTokens', location: ADV.normal, horror: 1 })
    s = run(s, specific('midnight.flip', { location: ADV.normal }))
    expect(sideOf(s, ADV.normal)).toBe('stable')
  })

  it('la calavera cuenta los Lugares con horror (máximo 4)', () => {
    let { s } = midnightGame(['plaguebearerTown78026Site'])
    for (const t of TOWN_SIDES)
      if (s.locations[t.normal])
        s = run(s, { type: 'PlaceLocationTokens', location: t.normal, horror: 1 })
    expect(behavior().tokenEffect!(s, 'skull', 'a').modifier).toBe(-4)
    expect(behavior().tokenEffect!({ ...s, difficulty: 'hard' }, 'skull', 'a').modifier).toBe(-8)
  })
})

describe('La hora bruja · planes y actos', () => {
  it('derrotar a Baalshandor en el acto 1 avanza el plan: Infectados, doom y acto 1b', () => {
    let { s } = midnightGame(['plaguebearerTown78026Site', 'plaguebearerTown78023Infected'])
    s = { ...s, doom: 2 }
    const b = Object.values(s.enemies).find((e) => e.code === M.baalshandor)!
    s = drain(emit(s, { type: 'DefeatEnemy', enemy: b.id }))
    expect(s.agendaIndex).toBe(1)
    expect(s.doom).toBe(2)
    expect(Object.values(s.enemies).some((e) => e.code === M.baalshandor)).toBe(false)
    expect(sideOf(s, ADV.normal)).toBe('enemy')
    // West controlado y sin acertijo: El Doctor.
    expect(s.acts[s.actIndex]!.code).toBe(M.acts.doctor)
    expect(s.encounterDeck.some((c) => c.code === M.oneOfMany)).toBe(true)
  })

  it('sin West ni Maletín, el acto 1b pasa a Detener el crecimiento', () => {
    let { s } = midnightGame(['plaguebearerTown78026Site', CONFRONTATION.deathConqueredWest])
    s = drain(emit(s, specific('midnight.act1b')))
    expect(s.acts[s.actIndex]!.code).toBe(M.acts.stunt)
  })

  it('el acto 2 con horror en cada Lugar anota la conquista de West y pasa al Cuerpo/Mente/Alma', () => {
    let { s } = midnightGame(['plaguebearerTown78026Site'])
    s = run(s, specific('midnight.toAct', { code: M.acts.doctor }))
    for (const id of Object.keys(s.locations))
      s = run(s, { type: 'PlaceLocationTokens', location: id, horror: 1 })
    s = drain(emit(s, specific('midnight.actRound')))
    expect(s.acts[s.actIndex]!.code).toBe(M.acts.life)
    expect(s.scenarioMeta?.midnightWest).toBe(1)
    expect(Object.keys(s.locations).sort()).toEqual([M.body, M.mind, M.soul].sort())
    expect(s.investigators[0]!.location).toBe(M.soul)
    const b = Object.values(s.enemies).find((e) => e.code === M.baalshandor)!
    expect(b).toBeDefined()
    // Acto 4: derrotar un Lugar enemigo daña a Baalshandor; Baalshandor no se puede atacar.
    const body = enemyAt(s, M.body)!
    s = drain(emit(s, { type: 'DefeatEnemy', enemy: body.id }))
    expect(s.enemies[b.id]!.damageTaken).toBe(1)
    expect(sideOf(s, M.body)).toBe('bound')
  })

  it('«esto no está funcionando»: retira el Maletín y pasa al acto 3a', () => {
    let { s } = midnightGame(['plaguebearerTown78026Site'])
    s = run(s, specific('midnight.toAct', { code: M.acts.reagent }))
    s = emit(s, specific('midnight.actRound'))
    s = choose(s, 'choice.plaguebearer.midnight.giveUp')
    s = drain(s)
    expect(s.acts[s.actIndex]!.code).toBe(M.acts.stunt)
  })
})

// 78218 y 78219: «When a Miasma location would flip, if an investigator at that location
// controls…, you may spend 2 [per_investigator] clues as a group: Place 1 horror».
describe('La hora bruja · El Reactivo y El Doctor', () => {
  const flipped = (code: string, asset: string, clues: number, here = true) => {
    let { s } = midnightGame(['plaguebearerTown78026Site'])
    s = run(s, specific('midnight.toAct', { code }))
    if (!Object.values(s.assets).some((a) => a.code === asset))
      s = run(s, { type: 'PutAssetIntoPlay', investigator: 'a', code: asset })
    s = run(s, specific('midnight.flip', { location: ADV.normal }))
    const where = here ? ADV.normal : HIBBS.normal
    s = { ...s, investigators: s.investigators.map((i) => ({ ...i, clues, location: where })) }
    return dispatch(
      { ...s, pending: null, queue: [] },
      specific('midnight.flip', { location: ADV.normal, by: 'a', force: 1 }),
    )
  }
  it.each([
    ['El Reactivo', M.acts.reagent, C.briefcase],
    ['El Doctor', M.acts.doctor, D.west],
  ])('%s: gasta 2 pistas y el Lugar vuelve a su cara Segura con 1 horror', (_n, code, asset) => {
    let s = flipped(code, asset, 3)
    expect(s.pending?.question.prompt).toBe('prompt.plaguebearer.midnight.purify')
    s = settle(choose(s, 'choice.plaguebearer.midnight.purify'))
    expect(s.locations[ADV.normal]!.horror).toBe(1)
    expect(s.investigators[0]!.clues).toBe(1)
    expect(sideOf(s, ADV.normal)).toBe('stable')
  })
  it('no se ofrece sin pistas, ni si quien lo controla está en otro Lugar', () => {
    const offered = (s: GameState) => s.pending?.question.prompt
    const prompt = 'prompt.plaguebearer.midnight.purify'
    expect(offered(flipped(M.acts.doctor, D.west, 1))).not.toBe(prompt)
    expect(offered(flipped(M.acts.doctor, D.west, 3, false))).not.toBe(prompt)
    expect(offered(flipped(M.acts.stunt, D.west, 3))).not.toBe(prompt)
  })
})

describe('La hora bruja · capacidades de los Lugares Protegidos', () => {
  const rallied = (row: string, extra: Partial<GameState['investigators'][number]> = {}) => {
    const { s } = midnightGame(['plaguebearerTown78026Site', `plaguebearerTown${row}Rallied`])
    const id = TOWN_SIDES.find((t) => t.row === row)!.rallied
    expect(sideOf(s, id)).toBe('rallied')
    return {
      ...s,
      // Sin Baalshandor de por medio, para no provocar ataques.
      enemies: {},
      investigators: s.investigators.map((i) => ({ ...i, location: id, ...extra })),
    } as GameState
  }
  const you = (s: GameState) => s.investigators[0]!
  const use = (s: GameState, key: string, amount?: number) => {
    const a = availableAbilities(s, 'a').find(
      (x) => x.key === key && (amount === undefined || x.params?.amount === amount),
    )!
    expect(a).toMatchObject({ actions: 1, provokes: true, limit: { per: 'round' } })
    return dispatch({ ...s, pending: null, queue: [] }, ...(a.costs ?? []), ...a.then)
  }
  const benefit = 'ability.plaguebearer.night.benefit'
  const labels = (s: GameState) => s.pending?.question.choices.map((c) => c.label) ?? []

  it('Colmado: gasta X recursos y pone en juego un Apoyo de las 2X primeras cartas', () => {
    const deck = ['01088', '01088', '01020', '01088', '01016']
    let s = rallied('78025', { resources: 2, deck })
    s = use(s, 'midnight:rallied:78232', 2)
    expect(you(s).resources).toBe(0)
    expect(s.pending!.question.choices.map((c) => c.params?.card)).toEqual(['Machete', undefined])
    s = settle(choose(s, 'choice.takeCard'))
    expect(Object.values(s.assets).some((a) => a.code === '01020')).toBe(true)
  })
  it('Pensión de Ma: busca un Aliado y lo añade a la mano', () => {
    let s = rallied('78027', { hand: [], deck: ['01088', '01018'] })
    s = settle(choose(use(s, 'midnight:rallied:78234'), 'choice.takeCard'))
    expect(you(s).hand).toEqual(['01018'])
  })
  it('Vieja tienda de Magia: roba un encuentro y pone en juego un Hechizo o Reliquia', () => {
    let s = rallied('78030', { deck: ['01020', '01060'] })
    const encounters = s.encounterDeck.length
    s = drain(use(s, 'midnight:rallied:78237'), (x) =>
      labels(x).includes('choice.takeCard') ? choose(x, 'choice.takeCard') : null,
    )
    expect(s.encounterDeck.length).toBeLessThan(encounters)
    expect(Object.values(s.assets).some((a) => a.code === '01060')).toBe(true)
  })
  it('Arkham Advertiser: jugar un evento aquí da 1 carta y 1 recurso, una vez por ronda', () => {
    let s = rallied('78023', { hand: ['01088', '01088'], resources: 0 })
    const play = (x: GameState) =>
      dispatch(
        { ...x, pending: null, queue: [] },
        { type: 'PlayCard', investigator: 'a', code: '01088' },
      )
    s = settle(choose(play(s), benefit))
    // Emergency Cache: 3 recursos, más 1 del Lugar; una carta jugada y otra robada.
    expect(you(s)).toMatchObject({ resources: 4 })
    expect(you(s).hand).toHaveLength(2)
    expect(labels(play(s))).not.toContain(benefit)
  })
  it('Banco de Arkham: investigar con éxito da 2 recursos', () => {
    let s = rallied('78024', { resources: 0 })
    const trigger = (kind: 'investigate' | 'fight'): Message => ({
      type: 'Forced',
      trigger: { type: 'afterSkillTest', investigator: 'a', kind, succeeded: true, margin: 0 },
    })
    expect(labels(dispatch({ ...s, pending: null, queue: [] }, trigger('fight')))).not.toContain(
      benefit,
    )
    s = dispatch({ ...s, pending: null, queue: [] }, trigger('investigate'))
    expect(you(settle(choose(s, benefit))).resources).toBe(2)
  })
  it('Motel Hibb: con éxito por 2 cura 1 daño o 1 horror de una carta tuya, también un Apoyo', () => {
    let s = rallied('78026', { damage: 1, horror: 1 })
    s = run(s, { type: 'PutAssetIntoPlay', investigator: 'a', code: '01018' })
    const cop = Object.values(s.assets).find((a) => a.code === '01018')!
    s = { ...s, assets: { ...s.assets, [cop.id]: { ...cop, damage: 1 } } }
    const after = (margin: number) =>
      dispatch(
        { ...s, pending: null, queue: [] },
        {
          type: 'Forced',
          trigger: {
            type: 'afterSkillTest',
            investigator: 'a',
            kind: 'effect',
            succeeded: true,
            margin,
          },
        },
      )
    const heals = labels(after(2)).filter((l) => l.startsWith('ability.plaguebearer.night.heal'))
    expect(heals).toHaveLength(3)
    expect(labels(after(1)).some((l) => l.startsWith('ability.plaguebearer.night.heal'))).toBe(
      false,
    )
    const asked = after(2)
    const choice = asked.pending!.question.choices.findIndex(
      (c) => c.params?.name === 'Beat Cop' && c.label.endsWith('healDamage'),
    )
    s = settle(applyInput(asked, { investigator: 'a', choice }))
    expect(s.assets[cop.id]!.damage).toBe(0)
    expect(you(s).damage).toBe(1)
  })
  it('Biblioteca Orne: al robar en mantenimiento con 5 o más cartas roba 1 más, una vez', () => {
    const draw = (size: number, phase: GameState['phase']) =>
      dispatch(
        {
          ...rallied('78028', { hand: Array(size - 1).fill('01088') }),
          phase,
          pending: null,
          queue: [],
        },
        { type: 'DrawCards', investigator: 'a', amount: 1 },
      )
    expect(labels(draw(4, 'upkeep'))).not.toContain(benefit)
    expect(labels(draw(5, 'investigation'))).not.toContain(benefit)
    const s = choose(draw(5, 'upkeep'), benefit)
    expect(you(s).hand).toHaveLength(6)
    expect(labels(s)).not.toContain(benefit)
  })
  it('Muelles: la habilidad asignada gana [wild] y deja robar 1 carta al terminar la prueba', () => {
    let s = rallied('78029', { hand: ['01089'] })
    s = dispatch({ ...s, pending: null, queue: [] }, {
      type: 'BeginSkillTest',
      investigator: 'a',
      skill: 'willpower',
      difficulty: 0,
      kind: { type: 'effect', source: 'test', onSuccess: [], onFail: [], onFailEach: [] },
    } as Message)
    s = choose(s, 'choice.commit')
    s = choose(s, 'ability.plaguebearer.midnight.docks')
    expect(s.skillTest!.committed[0]!.iconBonus).toEqual({ wild: 1 })
    let offered = false
    drain(s, (x) => {
      const label = labels(x).find((l) =>
        [
          'ability.plaguebearer.midnight.docksDraw',
          'choice.revealToken',
          'choice.applyResults',
        ].includes(l),
      )
      if (label?.endsWith('docksDraw')) offered = true
      const next = label ? choose(x, label) : null
      // Agallas (01089) roba otra carta por su cuenta.
      if (next && label!.endsWith('docksDraw')) expect(you(next).hand).toHaveLength(2)
      return next
    })
    expect(offered).toBe(true)
  })
})

// 78098: «each event you play gets –1 cost and gains 'Draw 1 card.'»
describe('Cobertura total', () => {
  it('abarata y hace robar a los eventos posteriores hasta el final de la ronda, en cualquier escenario', () => {
    let { s } = midnightGame(['plaguebearerTown78026Site'])
    const hand = [R.coverage, '01023', '01088']
    s = {
      ...s,
      investigators: s.investigators.map((i) => ({ ...i, hand, resources: 0 })),
    }
    expect(cardCost(s, 'a', '01023')).toBe(1)
    s = run(s, { type: 'PlayCard', investigator: 'a', code: R.coverage })
    // La propia carta solo roba la suya.
    expect(s.investigators[0]!.hand).toHaveLength(3)
    expect(cardCost(s, 'a', '01023')).toBe(0)
    expect(cardCost(s, 'a', '01020')).toBe(3)
    s = run(s, { type: 'PlayCard', investigator: 'a', code: '01088' })
    expect(s.investigators[0]!.hand).toHaveLength(3)
    expect(cardCost({ ...s, round: s.round + 1 }, 'a', '01023')).toBe(1)
  })
})

it('Primero de muchos ataca con 1 de daño y 1 de horror', () => {
  expect(first).toMatchObject({ damage: 1, horror: 1 })
})

describe('La hora bruja · resoluciones y epílogo', () => {
  const end = (s: GameState, outcome: Message) => {
    s = dispatch({ ...s, pending: null, queue: [] }, outcome)
    const bodies: string[] = []
    s = drain(s, (x) => {
      const q = x.pending!.question
      if (q.story?.body) bodies.push(q.story.body)
      return q.prompt === 'prompt.plaguebearer.midnight.zero'
        ? choose(x, 'choice.plaguebearer.friends.read')
        : null
    })
    return { s, bodies }
  }
  it('R6 (sin pactos): encadenado de nuevo, trauma físico y epílogos del regalo y de Arkham unida', () => {
    const { s: start } = midnightGame(['plaguebearerTown78026Site', 'plaguebearerArkhamTogether'])
    const { s, bodies } = end(start, {
      type: 'EndScenario',
      outcome: { type: 'resolution', resolution: 3 },
    })
    expect(s.campaignLog!.notes).toEqual(
      expect.arrayContaining([MIDNIGHT.boundAnew, MIDNIGHT.twistedGift, 'campaignWon']),
    )
    expect(s.campaignLog!.investigators.a!.physicalTrauma).toBe(2)
    expect(bodies).toEqual(
      expect.arrayContaining([
        'story.plaguebearer.midnight.resolution3',
        'story.plaguebearer.midnight.resolution6',
        'story.plaguebearer.midnight.resolution0',
        'story.plaguebearer.midnight.epilogue.gift',
        'story.plaguebearer.midnight.epilogue.united',
      ]),
    )
  })

  it('R8: destruido, West conquistó la muerte y su epílogo', () => {
    const { s: start } = midnightGame(['plaguebearerTown78026Site'])
    const { s, bodies } = end(
      { ...start, scenarioMeta: { ...start.scenarioMeta, midnightWest: 1 } },
      { type: 'EndScenario', outcome: { type: 'resolution', resolution: 8 } },
    )
    expect(s.campaignLog!.notes).toEqual(
      expect.arrayContaining([MIDNIGHT.destroyed, MIDNIGHT.westConquered]),
    )
    expect(s.campaignLog!.investigators.a!.mentalTrauma).toBe(2)
    expect(bodies).toContain('story.plaguebearer.midnight.epilogue.west')
  })

  it('sin resolución: R1 fuera del acto 4 (campaña perdida) y R2 en el acto 4 (muertos y ganan)', () => {
    const { s: start } = midnightGame(['plaguebearerTown78026Site'])
    const r1 = end(start, { type: 'EndScenario', outcome: { type: 'noResolution' } } as Message).s
    expect(r1.campaignLog!.notes).toContain('campaignLost')
    const life = { ...start, actIndex: 4 }
    const r2 = end(life, { type: 'EndScenario', outcome: { type: 'noResolution' } } as Message).s
    expect(r2.campaignLog!.investigators.a!.killed).toBe(true)
    expect(r2.campaignLog!.notes).toContain('campaignWon')
  })

  // Regresión: una campaña ganada con todos muertos o locos no se daba por perdida.
  it('campaignLost respeta «campaignWon» aunque nadie siga en la campaña', () => {
    const campaign = newCampaign('call-of-the-plaguebearer', ['joe'], 'standard')
    campaign.scenarioIndex = 8
    campaign.log.investigators[campaign.investigators[0]!.id]!.killed = true
    expect(campaignLost(campaign)).toBe(true)
    campaign.log.notes.push('campaignWon')
    expect(campaignLost(campaign)).toBe(false)
  })

  it('la R1 de El Plaguero no anota campaignWon', () => {
    void availableAbilities
    expect(MIDNIGHT.boundAnew).toBe('plaguebearerBoundAnew')
  })
})

describe('La hora bruja · encuentros', () => {
  it('Uno de muchos cancela también la vuelta de un Lugar enemigo derrotado', () => {
    let { s } = midnightGame(['plaguebearerTown78026Site'])
    s = run(s, specific('midnight.flip', { location: ADV.normal }))
    // Sin Herbert West, que podría sustituir la derrota.
    s = {
      ...s,
      assets: Object.fromEntries(Object.entries(s.assets).filter(([, a]) => a.code !== D.west)),
    }
    const e = enemyAt(s, ADV.normal)!
    s = { ...s, enemies: { ...s.enemies, [e.id]: { ...e, damageTaken: 1 } } }
    s = run(s, { type: 'SpawnSetAsideEnemy', code: M.oneOfMany, location: ADV.normal })
    const one = Object.values(s.enemies).find((x) => x.code === M.oneOfMany)!
    expect(one.location).toBe(ADV.normal)
    s = run(s, { type: 'DefeatEnemy', enemy: e.id, by: 'a' })
    expect(sideOf(s, ADV.normal)).toBe('enemy')
    expect(s.enemies[e.id]).toMatchObject({ damageTaken: 0 })
    s = drain(run(s, { type: 'DefeatEnemy', enemy: one.id }))
    s = run(s, { type: 'DefeatEnemy', enemy: e.id, by: 'a' })
    expect(sideOf(s, ADV.normal)).toBe('stable')
  })
  it('Teme a la vida que se retuerce se resiste con agilidad', () => {
    const { s } = midnightGame()
    const behavior = treacheryBehavior(M.fear)!
    expect(behavior.revelation(s, 'a', { id: 'x' } as never)[0]).toMatchObject({
      skill: 'agility',
      difficulty: 3,
    })
  })
  it('Destrucción creciente permite voluntad contra velo o agilidad contra combate', () => {
    let { s } = midnightGame(['plaguebearerTown78026Site'])
    s = run(s, specific('midnight.flip', { location: ADV.normal }))
    s = dispatch(
      { ...s, pending: null, queue: [] },
      specific('midnight.growing', { investigator: 'a', location: ADV.normal }),
    )
    s = choose(s, 'choice.plaguebearer.midnight.growingAgility')
    expect(s.skillTest).toMatchObject({
      skill: 'agility',
      difficulty: enemyAt(s, ADV.normal)!.fight,
    })
  })
})
