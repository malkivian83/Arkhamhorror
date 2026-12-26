import {
  applyInput,
  createGame,
  dispatch,
  emptyCampaignLog,
  newValley,
  scenarioBehavior,
  type CampaignLog,
  type GameState,
  type Message,
  type ValleyResident,
} from '@lcg/engine'
import { testInvestigator, throughSetup } from '@lcg/engine/testing'
import { describe, expect, it } from 'vitest'
import { newCampaign, startScenario } from '../campaign'
import { DAWN_FINAL_DAY, dawnFinalDay } from './dawn-final-day'
import { enemySide, FEAST } from './feast-residents'
import {
  BELIEVED,
  FATE_OF_THE_VALE,
  FINAL_EVENING,
  finalEvening,
  INTERRUPTED,
  LIED,
} from './final-evening'
import { HEATH } from './silent-heath'
import { VALE } from './vale-locations'
import { RESIDENTS } from './welcome'

const players = ['a', 'b']
type Residents = Partial<Record<ValleyResident, { level?: number; notes?: string[]; out?: true }>>
function log(
  residents: Residents = {},
  notes: string[] = [],
  areas: string[] = ['northPointMine'],
) {
  const valley = newValley()
  for (const [r, v] of Object.entries(residents) as [ValleyResident, Residents[ValleyResident]][])
    valley.residents[r] = {
      level: v?.level ?? 0,
      notes: v?.notes ?? [],
      ...(v?.out ? { crossedOut: true } : {}),
    }
  return {
    ...emptyCampaignLog(players),
    notes,
    valley: { ...valley, areasSurveyed: areas },
  } as CampaignLog
}
const setup = (build: typeof finalEvening, record: CampaignLog, interactive = false) =>
  throughSetup(
    createGame({
      seed: 3,
      interactive,
      scenario: build({ difficulty: 'standard', seed: 3, investigators: players, log: record }),
      investigators: players.map((id) => testInvestigator(id)),
      campaignLog: record,
    }),
  )
/** Resuelve lo pendiente con la primera opción, o la primera de `prefer` que aparezca. */
function settle(state: GameState, prefer: string[] = [], limit = 80): GameState {
  let next = state
  for (let n = 0; next.pending && !next.activeTurn && n < limit; n++) next = answer(next, prefer)
  return next
}
const answer = (state: GameState, prefer: string[]) => {
  const { choices } = state.pending!.question
  const wanted = choices.find((c) => prefer.includes(c.label)) ?? choices[0]!
  return dispatch({ ...state, pending: null }, ...wanted.then)
}
const quiet = (state: GameState): GameState => ({ ...state, pending: null, queue: [] })
function send(state: GameState, message: Message | Message[], prefer: string[] = []): GameState {
  let next = dispatch(quiet(state), ...[message].flat())
  for (let n = 0; next.pending && n < 60; n++) next = answer(next, prefer)
  return next
}
const codex = (state: GameState, n: number, prefer: string[] = []) =>
  send(state, { type: 'ScenarioSpecific', key: 'codex', data: { n, investigator: 'a' } }, prefer)
const at = (state: GameState, location: string): GameState => ({
  ...state,
  investigators: state.investigators.map((i) => ({ ...i, location, resources: 9 })),
})
const resident = (state: GameState, r: ValleyResident) => state.campaignLog!.valley!.residents[r]
const placedAt = (state: GameState, r: ValleyResident) => {
  const p = Object.values(state.placedAssets ?? {}).find((a) => a.code === RESIDENTS[r].code)
  return p?.placement.type === 'location' ? p.placement.location : null
}
const enemyOf = (state: GameState, code: string) =>
  Object.values(state.enemies).find((e) => e.code === code)
const success: Pick<GameState, 'chaosBag'> = { chaosBag: ['elderSign'] }

// Guía, pp. 51–54.
describe('Alba del último día', () => {
  const start = (record = log()) => quiet(settle(setup(dawnFinalDay, record)))

  it('prepara el mapa de la mañana, la fatiga y la perdición', () => {
    const game = start()
    expect(game.scenarioId).toBe(DAWN_FINAL_DAY)
    expect(game.campaignLog?.valley).toMatchObject({ day: 3, time: 'day' })
    expect(game.campaignLog?.valley?.fatigue).toHaveLength(2)
    expect(game.doom).toBe(2)
    expect(placedAt(game, 'motherRachel')).toBe(FEAST.crossroadsMorning)
    expect(placedAt(game, 'judithPark')).toBe(FEAST.crossroadsMorning)
    // El cruce y el molino del Día de la fiesta se conectan como los de El Valle.
    expect(game.locations[FEAST.crossroadsMorning]?.connections).toHaveLength(6)
    expect(game.locations[VALE.theCrossroads]).toBeUndefined()
  })

  it('la madre Rachel solo recibe a quien exploró los Campos del sur', () => {
    expect(resident(codex(start(), 1), 'motherRachel').level).toBe(0)
    const met = codex(start(log({}, [], ['southernFields'])), 1)
    expect(resident(met, 'motherRachel').level).toBe(1)
    expect(met.campaignLog?.notes).toContain('hemlockValeInvestigatorsFoundTheirPlace')
    const cold = codex(start(log({ motherRachel: { level: 2 } }, [], ['southernFields'])), 1, [
      'choice.hemlockVale.iSeeYou',
    ])
    expect(resident(cold, 'motherRachel').level).toBe(1)
    expect(cold.campaignLog?.investigators.a?.xp).toBe(1)
  })

  it('Leah agradece que Simeon siga vivo; William y River avanzan sus planes', () => {
    expect(
      resident(codex(start(log({ simeonAtwood: { out: true } })), 2), 'leahAtwood').level,
    ).toBe(1)
    expect(resident(codex(start(), 2), 'leahAtwood').level).toBe(2)
    const both = start(
      log({
        williamHemlock: { notes: ['williamHemlockSupportedTheInvestigators', 'williamTookHeart'] },
        riverHawthorne: {
          notes: ['riverHawthorneSupportedTheInvestigators', 'theSchemeIsInMotion'],
        },
      }),
    )
    expect(resident(codex(both, 4), 'williamHemlock').notes).toContain('williamIsResolved')
    expect(resident(codex(both, 5), 'riverHawthorne').notes).toContain(
      'riverIsReclaimingTheirLegacy',
    )
    expect(codex({ ...both, campaignLog: log() }, 5).investigators[0]!.resources).toBe(
      both.investigators[0]!.resources + 3,
    )
  })

  it('Judith dispara a la sombra; si confía en ti, se une al grupo', () => {
    const trusted = codex(start(log({ judithPark: { level: 4 } })), 7)
    expect(enemyOf(trusted, '10724')?.location).toBe(FEAST.crossroadsMorning)
    expect(Object.values(trusted.assets).map((a) => a.code)).toContain(RESIDENTS.judithPark.code)
    expect(resident(trusted, 'judithPark')).toMatchObject({
      level: 5,
      notes: ['investigatorsBackedUpJudith'],
    })
    const start0 = start()
    const blind = codex(start0, 7)
    expect(placedAt(blind, 'judithPark')).toBe(FEAST.crossroadsMorning)
    expect(blind.investigators[0]!.hand).toHaveLength(start0.investigators[0]!.hand.length - 1)
  })

  it('el paquete de Theo se entrega en el salón comunitario', () => {
    const sent = codex(codex(start(), 8), 16)
    expect(resident(sent, 'theoPeters').level).toBe(1)
    const doubts = codex(
      start(log({ theoPeters: { notes: ['theoPetersSupportedTheInvestigators'] } })),
      8,
    )
    expect(resident(doubts, 'theoPeters').notes).toContain('theoHasSecondThoughts')
  })

  it('la Pensión reúne a William, Theo o River; más opciones cuestan acciones', () => {
    const game = at(start(), VALE.boardingHouse)
    const one = codex(game, 9, ['choice.skip'])
    expect(placedAt(one, 'williamHemlock')).toBe(FEAST.oldMillMorning)
    expect(placedAt(one, 'theoPeters')).toBeNull()
    const paid = {
      ...game,
      investigators: game.investigators.map((i) => ({ ...i, actionsRemaining: 2 })),
    }
    const three = codex(paid, 9)
    expect(placedAt(three, 'theoPeters')).toBe(VALE.tadsGeneralStore)
    expect(placedAt(three, 'riverHawthorne')).toBe(VALE.boardingHouse)
    expect(
      three.investigators[0]!.actionsRemaining + three.investigators[1]!.actionsRemaining,
    ).toBe(2)
  })

  it('los fuegos artificiales de Simeon llenan el Valle con 1 marca por investigador', () => {
    const plan = log({ simeonAtwood: { notes: ['thePlanIsUnderway'] } })
    let game: GameState = { ...start(plan), ...success }
    for (const n of [10, 11]) game = codex(game, n)
    expect(resident(game, 'simeonAtwood').marks).toEqual({ thePlanIsUnderway: 2 })
    expect(placedAt(game, 'gideonMizrah')).toBe(VALE.hemlockChapel)
    // Resuelto: no se puede repetir; si fracasa, sí.
    expect(codex(game, 10).campaignLog).toEqual(game.campaignLog)
    const failed = codex({ ...game, chaosBag: ['autoFail'] }, 15)
    expect(resident(codex({ ...failed, ...success }, 15), 'simeonAtwood').marks).toEqual({
      thePlanIsUnderway: 3,
    })
    const end = send(game, { type: 'AdvanceAgenda' })
    expect(end.campaignLog?.notes).toEqual(
      expect.arrayContaining([
        'hemlockValeDrMarquezHasAHunch',
        'hemlockValeTheValeIsFullOfFireworks',
      ]),
    )
    expect(end.outcome).toEqual({ type: 'resolution', resolution: 1 })
    expect(end.campaignLog?.valley?.carry?.a?.hand.length).toBeLessThanOrEqual(5)
    // La última zona no puede ser una ya explorada.
    expect(end.campaignLog?.valley?.route).toEqual(['hemlock-vale-hemlock-house'])
  })

  it('con la revelación de Bertie, R2; si todos caen, 1 perdición en el investigador jefe', () => {
    const joined = send(start(log({}, ['hemlockValeBertieHadAnEpiphany'])), {
      type: 'AdvanceAgenda',
    })
    expect(joined.outcome).toEqual({ type: 'resolution', resolution: 2 })
    expect(joined.campaignLog?.notes).not.toContain('hemlockValeDrMarquezHasAHunch')
    const lost = send(start(), [
      { type: 'DefeatInvestigator', investigator: 'a' },
      { type: 'DefeatInvestigator', investigator: 'b' },
    ])
    expect(lost.outcome).toEqual({ type: 'resolution', resolution: 2 })
    expect(lost.campaignLog?.valley?.leadDoom).toBe('a')
  })

  it('la perdición y el daño arrastrados llegan al escenario siguiente una sola vez', () => {
    const campaign = newCampaign('the-feast-of-hemlock-vale', ['joe', 'daniela'], 'standard')
    const [lead, other] = campaign.investigators.map((i) => i.id) as [string, string]
    campaign.scenarioIndex = 1
    campaign.log.valley = {
      ...newValley(),
      day: 3,
      route: ['hemlock-vale-hemlock-house'],
      leadDoom: lead,
      carry: { [other]: { hand: [], resources: 2, clues: 0, damage: 3 } },
    }
    const game = startScenario(campaign, 5)
    expect(game.investigators.find((i) => i.id === lead)?.doom).toBe(1)
    expect(game.investigators.find((i) => i.id === other)?.damage).toBe(3)
    expect(game.campaignLog?.valley?.leadDoom).toBeUndefined()
  })
})

// Guía, pp. 55–60.
describe('La última tarde', () => {
  const start = (record: CampaignLog, prefer: string[] = []) => {
    // Sin `throughSetup`: las historias de la introducción también se deciden aquí.
    let next = createGame({
      seed: 3,
      interactive: false,
      scenario: finalEvening({
        difficulty: 'standard',
        seed: 3,
        investigators: players,
        log: record,
      }),
      investigators: players.map((id) => testInvestigator(id)),
      campaignLog: record,
    })
    for (let n = 0; next.pending && !next.activeTurn && n < 80; n++) {
      const { investigator, question } = next.pending
      const wanted = question.choices.findIndex((c) => prefer.includes(c.label))
      next = applyInput(next, { investigator, choice: Math.max(0, wanted) })
    }
    return quiet(next)
  }
  const planned = (residents: Residents = {}, notes: string[] = []) =>
    log({ motherRachel: { level: 3 }, ...residents }, ['hemlockValeDrMarquezHasAPlan', ...notes])

  it('sin plan interrumpen la fiesta: Pensión, Dra. Marquez y fichas', () => {
    const game = start(log({ leahAtwood: { level: 3 }, simeonAtwood: { level: 3 } }))
    expect(game.campaignLog?.notes).toContain(INTERRUPTED)
    expect(game.campaignLog?.chaosTokens).toEqual(['tablet', 'elderThing'])
    expect(game.investigators.every((i) => i.location === VALE.boardingHouse)).toBe(true)
    expect(Object.values(game.assets).map((a) => a.code)).toContain(HEATH.drRosaMarquez)
    // Leah (3) por su lado de Apoyo; Simeon (3 o menos) y los demás, como Enemigos.
    expect(placedAt(game, 'leahAtwood')).toBe(VALE.hemlockChapel)
    expect(enemyOf(game, enemySide('simeonAtwood'))?.location).toBe(VALE.valeSchoolhouse)
    expect(enemyOf(game, enemySide('judithPark'))?.location).toBe(FEAST.oldMillEvening)
    expect(enemyOf(game, FEAST.frenziedReveler)?.location).toBe(VALE.theCommons)
  })

  it('sin explorar las Minas, Leah queda tachada', () => {
    const game = start(log({ leahAtwood: { level: 5 } }, [], []))
    expect(resident(game, 'leahAtwood').crossedOut).toBe(true)
    expect(placedAt(game, 'leahAtwood')).toBeNull()
  })

  it('mentir: Rachel se da la vuelta con 2 daños y derrotarla es la R1', () => {
    const game = start(planned(), ['choice.hemlockVale.nothingWrongLie'])
    expect(game.campaignLog?.notes).toContain(LIED)
    const fight = codex(game, 1)
    const rachel = enemyOf(fight, enemySide('motherRachel'))!
    expect(rachel).toMatchObject({ location: FEAST.crossroadsEvening, damageTaken: 2 })
    const end = send(fight, { type: 'DamageEnemy', enemy: rachel.id, amount: 4, by: 'a' })
    expect(end.outcome).toEqual({ type: 'resolution', resolution: 1 })
    expect(end.campaignLog?.valley?.route).toEqual([FATE_OF_THE_VALE])
    // Victoria 1 de la madre Rachel.
    expect(end.campaignLog?.investigators.a?.xp).toBe(1)
  })

  it('Bertie, preparado, recibe el daño de los Habitantes de su Lugar', () => {
    const game = start(planned({}, ['hemlockValeBertieHadAnEpiphany']), [
      'choice.hemlockVale.nothingWrongLie',
    ])
    const fight = codex(game, 1)
    const rachel = enemyOf(fight, enemySide('motherRachel'))!
    const hit = send(fight, { type: 'DamageEnemy', enemy: rachel.id, amount: 3, by: 'a' })
    expect(enemyOf(hit, enemySide('motherRachel'))?.damageTaken).toBe(2)
    expect(enemyOf(hit, FEAST.bertieMusgrave)).toBeUndefined()
    expect(hit.campaignLog?.notes).toContain('hemlockValeBertiePerished')
  })

  it('creer: Corderos al matadero da la vuelta a todos y bloquea los códices', () => {
    const game = start(planned({ leahAtwood: { level: 4 } }), ['choice.hemlockVale.nothingWrong'])
    expect(game.campaignLog?.notes).toContain(BELIEVED)
    expect(Object.values(game.assets).map((a) => a.code)).not.toContain(HEATH.drRosaMarquez)
    const lambs = codex({ ...game, doom: 4 }, 1)
    expect(lambs.agendas[lambs.agendaIndex]?.code).toBe(FEAST.lambsToTheSlaughter)
    expect(lambs.doom).toBe(0)
    expect(placedAt(lambs, 'motherRachel')).toBe(FEAST.crossroadsEvening)
    // Los puestos aparte entran en Lugares vacíos.
    for (const r of ['leahAtwood', 'williamHemlock', 'riverHawthorne'] as const)
      expect(enemyOf(lambs, enemySide(r)), r).toBeDefined()
    expect(codex(lambs, 9).investigators[0]!.hand).toEqual(lambs.investigators[0]!.hand)
    // Evitarlos por 2 o más los lleva a la zona de victoria.
    const leah = enemyOf(lambs, enemySide('leahAtwood'))!
    const [reaction] = scenarioBehavior(FINAL_EVENING)!.reactions!(lambs, {
      type: 'afterSkillTest',
      investigator: 'a',
      kind: 'evade',
      succeeded: true,
      margin: 2,
      enemy: leah.id,
    } as never)
    const one = send(lambs, reaction!.then)
    expect(one.victoryDisplay).toEqual([enemySide('leahAtwood')])
    const two = { ...one, victoryDisplay: [...one.victoryDisplay, enemySide('theoPeters')] }
    const end = send(
      two,
      { type: 'EnemyToVictory', enemy: enemyOf(two, enemySide('williamHemlock'))!.id },
      ['choice.hemlockVale.loseCampaign'],
    )
    const done = send(end, { type: 'ScenarioSpecific', key: 'checkLambs' }, [
      'choice.hemlockVale.loseCampaign',
    ])
    expect(done.outcome).toEqual({ type: 'resolution', resolution: 3 })
    expect(done.campaignLog?.notes).toContain('campaignLost')
  })

  it('volver a jugar el preludio devuelve el registro a su comienzo', () => {
    const record = planned({ leahAtwood: { level: 4 } })
    const game = codex(start(record, ['choice.hemlockVale.nothingWrong']), 3)
    const end = send(
      game,
      players.map((investigator): Message => ({ type: 'Resign', investigator })),
      ['choice.hemlockVale.replayPrelude'],
    )
    expect(end.outcome).toEqual({ type: 'resolution', resolution: 3 })
    expect(end.campaignLog?.notes).not.toContain(BELIEVED)
    expect(end.campaignLog?.chaosTokens).toEqual([])
    expect(resident(end, 'simeonAtwood').level).toBe(0)
    expect(end.campaignLog?.valley?.route).toEqual([FINAL_EVENING])
  })

  it('En torno a la mesa: al avanzar, cada investigador es derrotado con 1 trauma', () => {
    const end = send(start(log()), { type: 'AdvanceAgenda' })
    expect(end.campaignLog?.investigators.a?.physicalTrauma).toBe(1)
    expect(end.outcome).toEqual({ type: 'resolution', resolution: 4 })
  })

  it('los códices premian lo hecho durante la campaña', () => {
    const game = start(
      log(
        {
          leahAtwood: { level: 3, notes: ['leahSawSomethingInTheMine'] },
          simeonAtwood: { level: 4 },
          gideonMizrah: {
            level: 4,
            notes: ['gideonToldTheTaleOfTheAnnabelleLee', 'gideonFoundHisTreasure'],
          },
          theoPeters: {
            level: 3,
            notes: ['theoHasSecondThoughts', 'theoReconciledWithHelen'],
          },
        },
        ['hemlockValeTheValeIsFullOfFireworks'],
      ),
    )
    const owned = (s: GameState) => Object.values(s.assets).map((a) => a.code)
    expect(owned(codex(game, 2, ['choice.hemlockVale.sayNothing']))).toContain('10694')
    expect(resident(codex(game, 2), 'leahAtwood').level).toBe(0)
    expect(resident(codex(game, 3), 'simeonAtwood').level).toBe(6)
    const tale = codex(game, 6)
    expect(tale.campaignLog?.notes).toContain('hemlockValeGideonFinishedTheTale')
    expect(owned(tale)).toContain('10698')
    expect(codex(game, 8).campaignLog?.investigators.a?.xp).toBe(2)
  })

  it('los Cicuta: elegir a uno enfrenta al otro; dejarlos pelear acaba en tregua', () => {
    const game = start(
      log({
        williamHemlock: { level: 3, notes: ['williamIsResolved'] },
        riverHawthorne: { level: 3, notes: ['riverIsReclaimingTheirLegacy'] },
      }),
    )
    const river = codex(codex(game, 13, ['choice.hemlockVale.sideRiver']), 5)
    expect(resident(river, 'williamHemlock').level).toBe(0)
    expect(enemyOf(river, enemySide('williamHemlock'))?.location).toBe(VALE.theAtwoodHouse)
    const truce = codex(codex(game, 13, ['choice.hemlockVale.letThemFight']), 13)
    expect(truce.campaignLog?.notes).toContain('hemlockValeTheHemlocksMadeATruce')
    expect(Object.values(truce.assets).map((a) => a.code)).toContain('10696')
    expect(codex(truce, 4)).toEqual(truce)
  })

  it('el Festejante derrotado coloca perdición y El salón comunitario mueve y da 1 acción', () => {
    const game = at(start(log()), VALE.theCommons)
    const reveler = enemyOf(game, FEAST.frenziedReveler)!
    expect(send(game, { type: 'DefeatEnemy', enemy: reveler.id, by: 'a' }).doom).toBe(game.doom + 1)
    const moved = codex(game, 16)
    expect(moved.investigators[0]!.location).not.toBe(VALE.theCommons)
    expect(moved.investigators[0]!.actionsRemaining).toBe(
      game.investigators[0]!.actionsRemaining + 1,
    )
  })
})
