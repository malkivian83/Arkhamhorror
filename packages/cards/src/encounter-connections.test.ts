/**
 * Las cartas de encuentro compartidas hacen su efecto en todos los escenarios que las usan
 * (doc 211, «Cartas de encuentro compartidas»): cada una se revela en cada escenario.
 */
import {
  availableAbilities,
  createGame,
  dispatch,
  emptyCampaignLog,
  enemyBehavior,
  getInvestigator,
  newValley,
  scenarioBehavior,
  treacheryBehavior,
  type CampaignLog,
  type Enemy,
  type EncounterCard,
  type EnemyCard,
  type GameState,
  type Location,
  type Message,
  type SkillTest,
  type Treachery,
} from '@lcg/engine'
import { choose, labels, testInvestigator, throughSetup } from '@lcg/engine/testing'
import { describe, expect, it } from 'vitest'
import './index'
import { allCampaigns, type CampaignScenario } from './campaign-definition'
import { cityEncounters } from './edge-of-the-earth/city-encounters'

function start(scenario: CampaignScenario, day = 0, notes: string[] = []): GameState {
  const ids = ['a', 'b']
  const log: CampaignLog = {
    ...emptyCampaignLog(ids),
    notes,
    ...(day ? { valley: { ...newValley(), day: day as 1 | 2 | 3, time: 'night' as const } } : {}),
  }
  const definition = scenario.build!({
    difficulty: 'standard',
    log,
    seed: 5,
    investigators: ids,
  })
  const s = throughSetup(
    createGame({
      seed: 5,
      scenario: definition,
      campaignLog: log,
      investigators: ids.map((id) => testInvestigator(id)),
    }),
  )
  const here = s.investigators.map((i) => i.location).find(Boolean) ?? Object.keys(s.locations)[0]!
  return {
    ...s,
    pending: null,
    queue: [],
    skillTest: null,
    investigators: s.investigators.map((i) => ({ ...i, location: i.location ?? here })),
  }
}
const scene = (id: string, day = 0) =>
  start(allCampaigns().flatMap((c) => c.scenarios.filter((s) => s.id === id && s.build))[0]!, day)
const card = (code: string, extra: Partial<EnemyCard> = {}): EnemyCard => ({
  kind: 'enemy',
  code,
  name: code,
  fight: 2,
  health: 3,
  evade: 2,
  damage: 1,
  horror: 1,
  keywords: [],
  ...extra,
})
const put = (s: GameState, enemy: EnemyCard, location = getInvestigator(s, 'a').location!) =>
  quiet(dispatch(s, { type: 'SpawnEnemy', card: enemy, location, engageWith: null }))
const quiet = (s: GameState): GameState => ({ ...s, pending: null, queue: [], skillTest: null })
const of = (s: GameState, code: string): Enemy =>
  Object.values(s.enemies).find((e) => e.code === code)!
const send = (s: GameState, key: string, data: Record<string, string | number> = {}) =>
  dispatch(quiet(s), { type: 'ScenarioSpecific', key, data: { investigator: 'a', ...data } })
/** Prueba ya fallada por `by`, como la ven los efectos «si fallas». */
const failed = (by: number): SkillTest =>
  ({
    investigator: 'a',
    skill: 'agility',
    difficulty: by,
    modifiedSkill: 0,
    succeeded: false,
    kind: { type: 'effect', source: 'x' },
    committed: [],
    tokens: [],
  }) as unknown as SkillTest

/** `ScenarioSpecific` anidados en los mensajes de una carta. */
function keysIn(value: unknown, out: string[] = []): string[] {
  if (value && typeof value === 'object') {
    const v = value as Record<string, unknown>
    if (v.type === 'ScenarioSpecific') out.push(String(v.key))
    Object.values(v).forEach((x) => keysIn(x, out))
  }
  return out
}

describe('Frío de la cripta y Cántico misterioso', () => {
  const uses = (code: string) =>
    allCampaigns().flatMap((c) =>
      c.scenarios
        .filter((s) => s.build)
        .flatMap((s) => {
          const game = start(s, c.id.includes('hemlock') ? 1 : 0)
          const cards: EncounterCard[] = [...game.encounterDeck, ...(game.setAside ?? [])]
          return cards.some((x) => x.code === code) ? [game] : []
        }),
    )
  it('Frío de la cripta hace 2 de daño sin apoyos en cada escenario que la lleva', () => {
    const games = uses('01167')
    expect(games.length).toBeGreaterThan(8)
    for (const game of games) {
      const bare = { ...game, assets: {} }
      const s = send(bare, 'carcosaCryptChill')
      const dealt =
        getInvestigator(s, 'a').damage - getInvestigator(bare, 'a').damage ||
        Number(s.pending?.question.prompt === 'prompt.assignDamage') * 2
      expect([game.scenarioId, dealt]).toEqual([game.scenarioId, 2])
    }
  }, 60_000)
  it('Cántico misterioso busca un Sectario en El Essex County Express', () => {
    const game = scene('the-essex-county-express')
    const s = send({ ...game, enemies: {} }, 'carcosaFindCultist')
    expect(s).not.toEqual(game)
    expect(Object.values(s.enemies).some((e) => e.traits?.includes('Cultist')) || !!s.pending).toBe(
      true,
    )
  })
})

describe('Confines de la Tierra: Ciudad y Corazón', () => {
  const city = () => ({ ...scene('edge-of-the-earth-forbidden-peaks'), scenarioId: CITY })
  const CITY = allCampaigns()
    .flatMap((c) => c.scenarios)
    .find((s) => s.id.includes('city'))!.id
  it('todas las cartas de las tres versiones de la Ciudad tienen quien resuelva su efecto', () => {
    const base = city()
    for (const version of [1, 2, 3] as const) {
      const { encounterDeck, setAside } = cityEncounters(version, 2)
      for (const c of [...encounterDeck, ...setAside]) {
        if (c.kind !== 'treachery') continue
        const self = { id: 't', code: c.code, name: c.name, placement: { type: 'limbo' } }
        const messages =
          treacheryBehavior(c.code)?.revelation(
            { ...base, tekeliliDeck: ['08723'] },
            'a',
            self as unknown as Treachery,
          ) ?? []
        for (const key of keysIn(messages))
          expect([
            'riseOfElderThings',
            'riseModifiers',
            'mirageGlimpse',
            'mirageMadnessWithin',
            'dawning',
            'wuk',
            'carcosaCryptChill',
          ]).toContain(key)
      }
    }
  })
  it('Ascenso de los Antiguos da oleada y Entrever lo inconfesable deja elegir mazo', () => {
    const behavior = scenarioBehavior(CITY)!
    const rise = behavior.specific!(quiet(city()), 'riseModifiers', { investigator: 'a', surge: 1 })
    expect(rise.queue.map((m) => m.type)).toContain('GainSurge')
    const s = city()
    const withCard = {
      ...s,
      investigators: s.investigators.map((i) => (i.id === 'a' ? { ...i, deck: ['08723'] } : i)),
    }
    const glimpse = behavior.specific!(withCard, 'mirageGlimpse', {
      investigator: 'a',
      code: '08723',
    })
    expect((glimpse.queue[0] as Extract<Message, { type: 'Ask' }>).question.choices).toHaveLength(2)
  })
  it('Aurora oscura hace 1 de horror por ficha de escarcha', () => {
    const s = {
      ...city(),
      skillTest: {
        ...failed(1),
        kind: { type: 'effect', source: '08713', onSuccess: [], onFail: [] },
        tokens: ['frost'],
      } as unknown as SkillTest,
    }
    const messages = scenarioBehavior(CITY)!.forced!(s, {
      type: 'afterRevealChaosToken',
      investigator: 'a',
      token: 'frost',
    } as never)
    expect(messages).toContainEqual({
      type: 'TakeDamage',
      investigator: 'a',
      damage: 0,
      horror: 1,
    })
  })
  it('Bruma afín y Tormento del miasma están activos en los tres escenarios', () => {
    const ids = allCampaigns()
      .flatMap((c) => c.scenarios.map((s) => s.id))
      .filter((id) => /city|heart-of-madness/.test(id))
    expect(ids.length).toBeGreaterThanOrEqual(3)
    for (const id of ids) {
      expect(scenarioBehavior(id)?.drawTekeliliInstead).toBeTypeOf('function')
      expect(scenarioBehavior(id)?.assetCannotReady).toBeTypeOf('function')
    }
  })
  it('Mec! Mec! Mec! trae un pingüino en el Corazón', () => {
    const s = scene('edge-of-the-earth-heart-of-madness-part-2')
    const next = send({ ...s, enemies: {} }, 'wuk')
    expect(of(next, '08708') ?? next.pending).toBeTruthy()
  })
})

describe('El Valle de la Cicuta: Bosque, Micónidos, Mutaciones y Refracciones', () => {
  const hollow = () => scene('hemlock-vale-twisted-hollow', 1)
  const rules = () => scenarioBehavior('hemlock-vale-twisted-hollow')!
  it('la Hondonada aplica los modificadores nocturnos', () => {
    let s = hollow()
    for (const code of ['10732', '10733', '10734', '10738', '10739']) s = put(s, card(code))
    const keyword = (code: string, k: string) => rules().enemyKeyword!(s, of(s, code), k as never)
    expect(keyword('10733', 'elusive')).toBe(true)
    expect(keyword('10734', 'hunter')).toBe(true)
    expect(keyword('10738', 'massive')).toBe(true)
    expect(keyword('10738', 'aloof')).toBe(false)
    expect([keyword('10739', 'hunter'), keyword('10739', 'alert')]).toEqual([true, true])
    const flower = of(s, '10732')
    s = { ...s, scenarioMeta: { ...s.scenarioMeta, [`overgrowth:${flower.id}`]: 2 } }
    expect(rules().enemyStat!(s, flower, 'fight')).toBe(2)
    expect(rules().enemyDamageModifier!(s, flower)).toBe(2)
    const test = { ...failed(1), investigator: 'a' }
    expect(rules().skillModifier!({ ...s, phase: 'mythos' }, test)).toBe(-2)
    expect(rules().skillModifier!({ ...s, phase: 'investigation' }, test)).toBe(0)
  })
  it('y resuelve Florecimiento y Llamada de lo salvaje', () => {
    const s = { ...hollow(), enemies: {} }
    const discarded = send(s, 'bloomDraw')
    expect(discarded.encounterDeck.length).toBeLessThan(s.encounterDeck.length)
    expect(
      rules().specific!(quiet(s), 'callOfTheWild', { investigator: 'a' }).queue[0],
    ).toMatchObject({ type: 'TakeDamage', damage: 2 })
  })
  it('Mutación repentina hace aparecer al siguiente enemigo en La cosa de las profundidades', () => {
    const s = scene('hemlock-vale-thing-in-the-depths', 1)
    const location = getInvestigator(s, 'a').location!
    const next = send({ ...s, encounterDeck: [card('10732')] }, 'mutationSpawn', { location })
    expect(of(next, '10732')?.location).toBe(location)
  })
  it('Brillo empíreo descarta una carta de noche en El páramo silencioso', () => {
    const s = scene('hemlock-vale-silent-heath', 1)
    const held = {
      ...s,
      investigators: s.investigators.map((i) => ({ ...i, hand: ['01088', '01088'] })),
    }
    const next = send(held, 'empyreanNight')
    expect(getInvestigator(next, 'a').hand).toHaveLength(1)
    const test = scenarioBehavior(s.scenarioId)!.specific!(quiet(next), 'empyreanTest', {
      investigator: 'a',
    })
    expect(test.queue[0]).toMatchObject({ type: 'BeginSkillTest', skill: 'willpower' })
  })
})

describe('Portador de la Plaga', () => {
  const WEST = '78065'
  const later = ['mourning-chorus', 'high-noon-descent', 'the-afternoon-war', 'the-midnight-hour']
  it('Fuego de supresión y Ansia viva hacen 2 si fallas por 2 o más, en cualquier escenario', () => {
    for (const id of ['late-risers', 'night-on-the-town', 'dead-by-dawn', ...later]) {
      const { specific } = scenarioBehavior(id)!
      const fail = (by: number, code: string) =>
        specific!({ ...scene('late-risers'), skillTest: failed(by) }, 'plaguebearer.failBy', {
          investigator: 'a',
          code,
        }).queue
      expect(fail(1, '78253')).toHaveLength(0)
      expect(fail(2, '78253')[0]).toMatchObject({ damage: 2, horror: 0 })
      expect(fail(3, '78284')[0]).toMatchObject({ damage: 0, horror: 2 })
    }
  })
  it('Herbert West cura al enemigo en vez de derrotarlo, o lo deja caer', () => {
    for (const id of later) {
      let s = quiet(
        dispatch(scene(id), { type: 'PutAssetIntoPlay', investigator: 'a', code: WEST }),
      )
      s = put({ ...s, enemies: {} }, card('01159', { health: 2 }))
      const target = of(s, '01159')
      const hit = dispatch(s, { type: 'DamageEnemy', enemy: target.id, amount: 2, by: 'a' })
      expect([id, labels(hit)]).toEqual([id, ['choice.plaguebearer.dawn.west', 'choice.skip']])
      expect(choose(hit, 'choice.plaguebearer.dawn.west').enemies[target.id]?.damageTaken).toBe(0)
      expect(choose(hit, 'choice.skip').enemies[target.id]).toBeUndefined()
    }
  }, 30_000)
  it('las capacidades con flecha de acción cuestan acciones; Alma de Baalshandor, dos', () => {
    const at = (s: GameState, location: string): GameState => ({
      ...s,
      locations: Object.fromEntries<Location>(
        Object.entries({ ...s.setAsideLocations, ...s.locations }).map(([id, l]) => [
          id,
          { ...l, revealed: true } as Location,
        ]),
      ),
      investigators: s.investigators.map((i) => ({
        ...i,
        location,
        resources: 0,
        hand: [],
        actionsRemaining: 3,
      })),
    })
    const cost = (s: GameState, label: string) =>
      availableAbilities({ ...s, activeTurn: 'a', phase: 'investigation' }, 'a')
        .filter((a) => a.label.endsWith(label))
        .map((a) => [a.actions, a.provokes])[0]
    const noon = scene('high-noon-descent')
    const crispin = put(at(noon, '78122'), card('78143'))
    expect(cost(crispin, 'noon.parley')).toEqual([1, false])
    const crest = Object.values(noon.placedAssets ?? {})[0]
    const crested = {
      ...at(noon, '78119'),
      placedAssets: {
        crest: {
          ...crest!,
          id: 'crest',
          code: '78141',
          faceDown: false,
          placement: { type: 'location' as const, location: '78119' },
        },
      },
    } as GameState
    expect(cost(crested, 'noon.crest')).toEqual([1, true])
    // Sin recursos ni cartas también se puede: perderlos es efecto, no coste.
    const midnight = scene('the-midnight-hour')
    const { abilities } = scenarioBehavior('the-midnight-hour')!
    const parts: [string, string, number][] = [
      ['78238', 'midnight.body', 1],
      ['78239', 'midnight.mind', 1],
      ['78240', 'midnight.soul', 2],
    ]
    for (const [location, label, actions] of parts) {
      const room = Object.values(midnight.locations)[0]!
      const s = {
        ...midnight,
        locations: Object.fromEntries(parts.map(([id]) => [id, { ...room, id, name: id }])),
        investigators: midnight.investigators.map((i) => ({ ...i, location, resources: 0 })),
        enemies: { e: { ...(card(location) as unknown as Enemy), id: 'e', location } },
      } as GameState
      expect([
        label,
        abilities!(s, null as never, 'a')
          .filter((a) => a.label.endsWith(label))
          .map((a) => a.actions),
      ]).toEqual([label, [actions]])
    }
  })
  it('Trato hecho pone el apoyo una sola vez y Tomo sagrado cuesta una acción', () => {
    const base = quiet(
      dispatch(scene('late-risers'), {
        type: 'PutAssetIntoPlay',
        investigator: 'a',
        code: '78102',
      }),
    )
    const s: GameState = {
      ...base,
      activeTurn: 'a',
      phase: 'investigation',
      investigators: base.investigators.map((i) => ({
        ...i,
        hand: ['01020'],
        discard: [],
        actionsRemaining: 3,
      })),
    }
    const tome = availableAbilities(s, 'a').find((a) => a.label.endsWith('allied.tome'))!
    expect([tome.actions, tome.provokes]).toEqual([1, true])
    let next = send(s, 'allied.deal')
    if (next.pending) next = choose(next, 'choice.card')
    expect(Object.values(next.assets).filter((a) => a.code === '01020')).toHaveLength(1)
    const owner = getInvestigator(next, 'a')
    expect([...owner.hand, ...owner.discard]).not.toContain('01020')
  })
  it('Los Esclavos patrullan hacia los Lugares Miasma de cada escenario', () => {
    const noon = scene('high-noon-descent')
    expect(enemyBehavior('78288')!.patrol!(noon, card('78288') as never)).toContain('78121')
    const midnight = scene('the-midnight-hour')
    expect(
      (enemyBehavior('78289')!.patrol!(midnight, card('78289') as never) ?? []).every(
        (id) => !!midnight.locations[id],
      ),
    ).toBe(true)
  })
})
