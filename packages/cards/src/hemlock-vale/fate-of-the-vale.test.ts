import {
  actBehavior,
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
import { crystalMimic, FATE, FACTS, factKey, NESTS, NIGHT_VALE, shatteredSide } from './fate-cards'
import {
  abyss,
  beneath,
  FATE_OF_THE_VALE,
  fateOfTheVale,
  isShatteredSelf,
  resolutionMessages,
  setAbyss,
} from './fate-of-the-vale'
import { enemySide } from './feast-residents'
import { HEATH } from './silent-heath'
import { HOLLOW } from './twisted-hollow'
import { VALE_CODES } from './vale-encounters'
import { RESIDENTS } from './welcome'
import { CAVES } from './written-in-rock'
import { RAIL } from './written-in-rock-act2'

type Residents = Partial<Record<ValleyResident, { level?: number; out?: true }>>
const record = (notes: string[] = [], residents: Residents = {}): CampaignLog => {
  const valley = newValley()
  for (const [r, v] of Object.entries(residents) as [
    ValleyResident,
    { level?: number; out?: true },
  ][])
    valley.residents[r] = { level: v.level ?? 0, notes: [], ...(v.out ? { crossedOut: true } : {}) }
  return { ...emptyCampaignLog(['a', 'b']), notes, valley } as CampaignLog
}
const card = 'Hand filler'
const start = (log = record(), difficulty: 'standard' | 'hard' = 'standard') =>
  quiet(
    throughSetup(
      createGame({
        seed: 5,
        difficulty,
        interactive: false,
        scenario: fateOfTheVale({ difficulty, seed: 5, investigators: ['a', 'b'], log }),
        investigators: ['a', 'b'].map((id) => testInvestigator(id)),
        campaignLog: log,
      }),
    ),
  )
const quiet = (state: GameState): GameState => ({ ...state, pending: null, queue: [] })
/** Resuelve las preguntas con la primera opción cuya etiqueta o carta esté en \`prefer\`. */
function send(state: GameState, message: Message | Message[], prefer: string[] = []): GameState {
  let next = dispatch(quiet(state), ...[message].flat())
  for (let n = 0; next.pending && !next.outcome && n < 60; n++) {
    const { choices } = next.pending.question
    const wanted =
      choices.find((c) => prefer.includes(c.label) || prefer.includes(String(c.params?.card))) ??
      choices[0]!
    next = dispatch({ ...next, pending: null }, ...wanted.then)
  }
  return next
}
const key = (
  state: GameState,
  name: string,
  data: Record<string, string | number | boolean> = {},
  prefer: string[] = [],
) =>
  send(state, { type: 'ScenarioSpecific', key: name, data: { investigator: 'a', ...data } }, prefer)
const put = (state: GameState, location: string): GameState => ({
  ...state,
  investigators: state.investigators.map((i) => ({ ...i, location })),
})
const patch = (
  state: GameState,
  change: Partial<GameState['investigators'][number]>,
): GameState => ({
  ...state,
  investigators: state.investigators.map((i) => ({ ...i, ...change })),
})
const enemyOf = (state: GameState, code: string) =>
  Object.values(state.enemies).find((e) => e.code === code)
const act = (state: GameState) => state.acts[state.actIndex]!.code
const reach = (state: GameState, code: string, prefer: string[] = []) =>
  key(state, 'startFate', { act: code }, prefer)
const outcome = (state: GameState) =>
  state.outcome?.type === 'resolution' ? state.outcome.resolution : undefined
const specific = scenarioBehavior(FATE_OF_THE_VALE)!

// Guía, pp. 62–63.
describe('El destino del Valle: preparación', () => {
  it('fragmenta a los investigadores y esconde sus cartas en la mitad superior de El abismo', () => {
    const game = start()
    expect(game.campaignLog?.valley).toMatchObject({ day: 3, time: 'night' })
    expect(game.investigators.every(isShatteredSelf)).toBe(true)
    expect(game.investigators[0]).toMatchObject({ health: 7, sanity: 7 })
    const cards = abyss(game)
    expect(cards.filter((c) => c.startsWith('p:a:'))).toHaveLength(5)
    const places = ['i:a', 'i:b'].map((c) => cards.indexOf(c))
    for (const at of places) {
      expect(at).toBeGreaterThanOrEqual(0)
      expect(at).toBeLessThan(cards.length / 2 + 2)
    }
    expect(game.encounterDeck).toHaveLength(0)
  })

  it('un Emisario en cada Nido, conectados en anillo, y cada investigador en uno distinto', () => {
    const game = start()
    expect(Object.keys(game.locations).sort()).toEqual([...NESTS].sort())
    for (const nest of NESTS) {
      expect(game.locations[nest]!.connections).toHaveLength(2)
      expect(Object.values(game.enemies).filter((e) => e.location === nest)).toHaveLength(1)
    }
    expect(game.investigators[0]!.location).not.toBe(game.investigators[1]!.location)
  })

  it('las habilidades del Yo fragmentado son las cartas de la mano, hasta 5', () => {
    const game = start()
    const hand = (n: number) => patch(game, { hand: Array.from({ length: n }, () => card) })
    const value = (n: number) =>
      specific.skillBase!(hand(n), { investigator: 'a', skill: 'combat' } as never)
    expect([value(0), value(3), value(8)]).toEqual([0, 3, 5])
    expect(specific.handSizeModifier!(game, 'a')).toBe(-3)
  })
})

describe('El abismo', () => {
  const stacked = (cards: string[]) => setAbyss(start(), cards)

  it('un robo de Encuentro revela desde abajo hasta una carta de Encuentro', () => {
    const game = stacked([
      'i:a',
      `e:${VALE_CODES.fire}`,
      `e:${FATE.crystalMimic}`,
      'p:a:x',
      'p:b:y',
    ])
    const next = key(game, 'encounterDraw')
    expect(enemyOf(next, FATE.crystalMimic)).toBeDefined()
    // Las demás reveladas vuelven arriba.
    expect(abyss(next)).toHaveLength(4)
    expect(abyss(next).slice(2)).toEqual(['i:a', `e:${VALE_CODES.fire}`])
  })

  it('las cartas de Encuentro descartadas van a la parte superior', () => {
    const game = stacked(['i:a'])
    const next = send(game, [
      { type: 'SpawnEnemy', card: crystalMimic, location: NESTS[0]!, engageWith: null },
    ])
    const enemy = enemyOf(next, FATE.crystalMimic)!
    const defeated = send(next, { type: 'DefeatEnemy', enemy: enemy.id, by: 'a' })
    expect(abyss(defeated)).toEqual([`e:${FATE.crystalMimic}`, 'i:a'])
  })

  it('tu carta verdadera lo cura todo, te devuelve tu perfil y pone en juego Viejo recuerdo', () => {
    const game = patch(stacked(['i:b']), { damage: 3, horror: 2 })
    const next = key(game, 'drawCard', { by: 'a', card: 'i:a' })
    const a = next.investigators[0]!
    expect(isShatteredSelf(a)).toBe(false)
    expect(a).toMatchObject({ damage: 0, horror: 0, health: testInvestigator('a').health })
    expect(Object.values(next.assets).map((x) => x.code)).toContain(FATE.oldMemory)
    expect(act(next)).toBe(FATE.shatteredMemories)
  })

  it('Viejo recuerdo entrega una carta revelada a cualquier investigador', () => {
    let game = key(stacked(['i:b']), 'drawCard', { by: 'a', card: 'i:a' })
    game = patch(setAbyss(game, ['p:a:x', 'e:' + FATE.euphoria]), { clues: 2 })
    const next = key(game, 'revealAbyss', { n: 1 }, [
      FATE.euphoria,
      'choice.hemlockVale.removeRevealed',
    ])
    expect(abyss(next)).toEqual(['p:a:x'])
    expect(next.investigators.reduce((n, i) => n + i.clues, 0)).toBe(2)
    expect(Object.values(next.assets).some((x) => x.code === FATE.oldMemory)).toBe(false)
  })

  it('un habitante tachado te ataca y vuelve arriba; una Cueva entra junto a un Nido', () => {
    const game = stacked(['i:b'])
    const hit = key(game, 'drawCard', { by: 'a', card: 'r:gideonMizrah' })
    const { damage, horror } = hit.investigators[0]!
    expect(damage + horror).toBeGreaterThan(0)
    expect(abyss(hit)[0]).toBe('r:gideonMizrah')
    const cave = CAVES[0]!.id
    const dug = key(game, 'drawCard', { by: 'a', card: `l:${cave}` })
    expect(dug.locations[cave]).toMatchObject({ revealed: false })
    expect(dug.locations[cave]!.connections).toHaveLength(1)
  })
})

describe('El Emisario cósmico', () => {
  const nestEnemy = (game: GameState) =>
    Object.values(game.enemies).find((e) => e.location === game.investigators[0]!.location)!

  it('por su lado Color, evitarlo no lo agota pero no ataca esta ronda', () => {
    const game = start()
    const emissary = nestEnemy(game)
    const next = send(game, { type: 'EvadeEnemy', enemy: emissary.id, by: 'a' })
    expect(next.enemies[emissary.id]).toMatchObject({
      exhausted: false,
      noAttackRound: game.round,
    })
  })

  it('su símbolo, con un Destrozado en tu Lugar, te hace fallar o te ataca', () => {
    const game = reach(start(), FATE.fateV4)
    const e = enemyOf(game, shatteredSide.miasma.code)!
    const effect = specific.tokenEffect!(put(game, e.location), 'cultist', 'a')
    expect(effect.immediate).toContainEqual(
      expect.objectContaining({ key: 'emissaryToken', data: { enemy: e.id, investigator: 'a' } }),
    )
    const far = specific.tokenEffect!(put(game, NIGHT_VALE.hemlockChapel), 'cultist', 'a')
    expect(far.immediate).toEqual([])
  })

  it('los símbolos de la referencia cambian con la dificultad', () => {
    const value = (game: GameState, token: string) =>
      specific.tokenEffect!(game, token as never, 'a').modifier
    expect(['skull', 'cultist', 'tablet', 'elderThing'].map((x) => value(start(), x))).toEqual([
      -2, -4, -5, -2,
    ])
    const hard = start(record(), 'hard')
    expect(['skull', 'cultist', 'tablet', 'elderThing'].map((x) => value(hard, x))).toEqual([
      -4, -6, -8, -5,
    ])
  })
})

describe('Actos 1 y 2', () => {
  it('Ex nihilo tacha a Rachel, mezcla Cuevas y tachados y ofrece un habitante', () => {
    const game = start(record([], { judithPark: { level: 4 }, leahAtwood: { out: true } }))
    let next = key(game, 'drawCard', { by: 'a', card: 'i:a' })
    next = key(next, 'drawCard', { by: 'b', card: 'i:b' }, [RESIDENTS.judithPark.code])
    expect(act(next)).toBe(FATE.lostSelf)
    expect(next.campaignLog?.valley?.residents.motherRachel.crossedOut).toBe(true)
    const cards = abyss(next)
    expect(cards).toEqual(expect.arrayContaining(['r:motherRachel', 'r:leahAtwood']))
    expect(cards.filter((c) => c.startsWith('l:'))).toHaveLength(6)
    expect(Object.values(next.assets).map((a) => a.code)).toContain(RESIDENTS.judithPark.code)
  })

  it('al terminar la ronda con 3 Cuevas agotadas solo ofrece los destinos del registro', () => {
    const labels = (notes: string[]) => {
      const game = start(record(notes))
      const next = dispatch(quiet(game), { type: 'ScenarioSpecific', key: 'lostSelf', data: {} })
      return next.pending!.question.choices.map((c) => c.label.split('.').at(-1))
    }
    // Con una sola opción, se resuelve sola: escapar.
    const alone = key(start(record(['hemlockValeDrMarquezHasAHunch'])), 'lostSelf')
    expect(act(alone)).toBe(FATE.fateV4)
    expect(
      labels([
        'hemlockValeDrMarquezHasAHunch',
        'hemlockValeDrMarquezHasAPlan',
        'hemlockValePetersFamilyReunited',
        'hemlockValeTheValeIsFullOfFireworks',
      ]),
    ).toEqual(['letsEndThis', 'saveTheVale', 'burnItAll', 'escape'])
  })
})

describe('Destinos del Valle', () => {
  const nestsGone = (game: GameState) => NESTS.every((n) => !game.locations[n])

  it('v.I: abre El abismo; entrar con cartas dentro te devora', () => {
    const game = reach(start(), FATE.fateV1)
    expect(act(game)).toBe(FATE.fateV1)
    expect(game.locations[FATE.theAbyss]!.connections).toHaveLength(4)
    expect(enemyOf(game, shatteredSide.abyss.code)!.location).toBe(FATE.theAbyss)
    expect(Object.values(game.assets).map((a) => a.code)).toContain(HEATH.drRosaMarquez)
    const move: Message = { type: 'MoveTo', investigator: 'a', location: FATE.theAbyss }
    expect(send(game, move).campaignLog?.investigators.a?.killed).toBe(true)
    expect(send(setAbyss(game, []), move).investigators[0]!.eliminated).toBe(false)
  })

  it('v.I: Ad nihilum lleva a la R1, o a la R2 con el Fragmento prismático', () => {
    const game = put(setAbyss(reach(start(), FATE.fateV1), []), FATE.theAbyss)
    const one = key(game, 'adNihilum')
    expect(outcome(one)).toBe(1)
    expect(one.campaignLog?.notes).toEqual(
      expect.arrayContaining(['hemlockValeMarquezSacrificedHerself', 'campaignWon']),
    )
    const shard = send(game, {
      type: 'PutAssetIntoPlay',
      investigator: 'a',
      code: RAIL.prismaticShard,
    })
    const two = key(shard, 'adNihilum', {}, ['choice.hemlockVale.doItOurselves'])
    expect(outcome(two)).toBe(2)
    expect(two.campaignLog?.investigators.a?.killed).toBe(true)
    expect(two.campaignLog?.notes).toContain('campaignWon')
  })

  it('v.II: reparte habitantes bajo el Valle; rescatarlos y vencerlos permite la R3', () => {
    let game = reach(start(record(['hemlockValeTheHemlocksMadeATruce'])), FATE.fateV2)
    expect(nestsGone(game)).toBe(true)
    expect(Object.keys(game.locations)).toHaveLength(8)
    expect(game.investigators.every((i) => i.location === NIGHT_VALE.theCrossroads)).toBe(true)
    expect(Object.values(game.assets).map((a) => a.code)).toEqual(
      expect.arrayContaining([RESIDENTS.williamHemlock.code, RESIDENTS.riverHawthorne.code]),
    )
    const hidden = () => Object.keys(game.locations).flatMap((l) => beneath(game, l))
    // 8 habitantes menos los dos primos, más 2 Festejantes.
    expect(hidden()).toHaveLength(8)
    expect(specific.actAdvanceAllowed!(game)).toBe(false)
    const spot = Object.keys(game.locations).find((l) => beneath(game, l).length)!
    const [code] = beneath(game, spot)
    game = key(put(game, spot), 'rescue', { location: spot })
    expect(enemyOf(game, code!)!.location).toBe(spot)
    const cleared = {
      ...game,
      enemies: {},
      scenarioMeta: Object.fromEntries(
        Object.entries(game.scenarioMeta!).filter(([k]) => !k.startsWith('beneath:')),
      ),
      victoryDisplay: [enemySide('leahAtwood')],
    }
    expect(specific.actAdvanceAllowed!(cleared)).toBe(true)
    const won = send(cleared, resolutionMessages(cleared, 3))
    expect(outcome(won)).toBe(3)
    expect(won.campaignLog?.valley?.residents.leahAtwood.crossedOut).toBe(true)
    expect(won.campaignLog?.valley?.residents.judithPark.crossedOut).toBeFalsy()
  })

  it('v.III: la yesca prende ¡Fuego! y con 5 en juego arde el Valle (R4)', () => {
    let game = reach(start(), FATE.fateV3)
    const tads = NIGHT_VALE.tadsGeneralStore
    game = key(game, 'kindle', { location: tads, amount: 2 })
    expect(game.locations[tads]!.resources).toBe(3)
    game = key(game, 'kindle', { location: tads, amount: 1 })
    expect(game.locations[tads]!.resources).toBe(4)
    const fires = () => Object.values(game.treacheries).filter((x) => x.code === VALE_CODES.fire)
    const spots = Object.values(NIGHT_VALE).slice(0, 5)
    for (const location of spots) game = key(put(game, location), 'burn', { location })
    expect(fires()).toHaveLength(5)
    const over = key(game, 'resolution', { r: 4 })
    expect(over.campaignLog?.notes).toContain('hemlockValeTheValeBurned')
    expect(outcome(over)).toBe(4)
  })

  it('v.IV: con 5 hechos se puede huir; quien huye conserva a sus habitantes (R5)', () => {
    let game = reach(start(), FATE.fateV4)
    expect(
      Object.values(game.placedAssets ?? {}).some((a) => a.code === HOLLOW.bertieMusgrave),
    ).toBe(true)
    game = key(put(game, NIGHT_VALE.boardingHouse), 'codexOmega')
    expect(game.scenarioMeta?.[factKey('bertieIsFleeing')]).toBe(1)
    for (const fact of FACTS.slice(0, 5)) game = key(game, 'remember', { fact })
    game = send(game, {
      type: 'PutAssetIntoPlay',
      investigator: 'a',
      code: RESIDENTS.theoPeters.code,
      noSlot: true,
    })
    const gone = send(game, [
      { type: 'Resign', investigator: 'a' },
      { type: 'Resign', investigator: 'b' },
    ])
    expect(outcome(gone)).toBe(5)
    const { residents } = gone.campaignLog!.valley!
    expect(residents.theoPeters.crossedOut).toBeFalsy()
    expect(residents.judithPark.crossedOut).toBe(true)
    expect(gone.campaignLog?.investigators.a).toMatchObject({
      physicalTrauma: 3,
      mentalTrauma: 3,
    })
  })

  it('sin resolución todos se vuelven la verdadera fiesta y se pierde la campaña', () => {
    const game = start()
    const next = send(game, resolutionMessages(game, 0))
    expect(outcome(next)).toBe(0)
    expect(next.campaignLog?.notes).toEqual(
      expect.arrayContaining(['hemlockValeInvestigatorsBecameTheTrueFeast', 'campaignLost']),
    )
    expect(next.campaignLog?.investigators.b?.killed).toBe(true)
  })

  it('el epílogo depende del final y de los amigos que quedan', () => {
    const log = record(['hemlockValeTheHemlocksMadeATruce'], { theoPeters: { level: 5 } })
    const stories = (r: number) => {
      const game = { ...start(log), interactive: true }
      const seen: string[] = []
      const next = dispatch(quiet(game), {
        type: 'ScenarioSpecific',
        key: 'epilogue',
        data: { r },
      })
      let state = next
      for (let n = 0; state.pending && n < 10; n++) {
        const q = state.pending.question as { story?: { body: string }; prompt?: string }
        seen.push(JSON.stringify(q).match(/fate\.(epilogue\w+)\.body/)?.[1] ?? '?')
        state = dispatch({ ...state, pending: null }, ...state.pending.question.choices[0]!.then)
      }
      return seen
    }
    expect(stories(3)).toEqual(['epilogueAtwoods', 'epilogueHemlocks', 'epilogueTheo', 'epilogue3'])
    expect(stories(1).at(-1)).toBe('epilogue1')
  })
})

describe('Condiciones de los actos en la mesa', () => {
  const roundEnds: Message = { type: 'Forced', trigger: { type: 'roundEnds' } }
  const abilities = (state: GameState) =>
    actBehavior(act(state))!.abilities!(state, state.acts[state.actIndex] as never, 'a').map(
      (x) => x.key,
    )

  it('acto 2: tres Cuevas reveladas y sin pistas al terminar la ronda deciden el destino', () => {
    let game = start()
    for (const id of ['a', 'b']) game = key(game, 'drawCard', { by: id, card: `i:${id}` })
    expect(act(game)).toBe(FATE.lostSelf)
    for (const cave of CAVES.slice(0, 3))
      game = key(game, 'drawCard', { by: 'a', card: `l:${cave.id}` })
    expect(act(send(game, roundEnds))).toBe(FATE.lostSelf)
    const locations = Object.fromEntries(
      Object.entries(game.locations).map(([id, l]) => [
        id,
        CAVES.some((c) => c.id === id) ? { ...l, revealed: true, clues: 0 } : l,
      ]),
    )
    expect(act(send({ ...game, locations }, roundEnds))).toBe(FATE.fateV4)
  })

  it('v.I: todos en El abismo pueden gastar 2 pistas por investigador', () => {
    const game = patch(put(setAbyss(reach(start(), FATE.fateV1), []), FATE.theAbyss), { clues: 2 })
    expect(outcome(send(game, roundEnds))).toBe(1)
    expect(send(patch(game, { clues: 1 }), roundEnds).outcome).toBeNull()
  })

  it('v.III: cinco ¡Fuego! en juego al terminar la ronda', () => {
    let game = reach(start(), FATE.fateV3)
    const spots = Object.values(NIGHT_VALE)
    for (const location of spots.slice(0, 4)) game = key(put(game, location), 'burn', { location })
    expect(send(game, roundEnds).outcome).toBeNull()
    game = key(put(game, spots[4]!), 'burn', { location: spots[4]! })
    expect(outcome(send(game, roundEnds))).toBe(4)
  })

  it('ofrece rescatar, colocar yesca, prender fuego y huir solo cuando se puede', () => {
    const save = patch(reach(start(), FATE.fateV2), { hand: [card] })
    const spot = Object.keys(save.locations).find((l) => beneath(save, l).length)!
    expect(abilities(put(save, spot))).toEqual(['fate:rescue'])
    expect(abilities(put(save, NIGHT_VALE.theCrossroads))).toEqual([])
    const tads = NIGHT_VALE.tadsGeneralStore
    const burn = patch(put(reach(start(), FATE.fateV3), tads), { clues: 4 })
    expect(abilities(burn)).toEqual(['fate:kindle:1', 'fate:kindle:2'])
    expect(abilities(key(burn, 'kindle', { location: tads, amount: 3 }))).toContain(
      `fate:burn:${tads}`,
    )
    let flee = reach(start(), FATE.fateV4)
    for (const fact of FACTS.slice(0, 4)) flee = key(flee, 'remember', { fact })
    expect(abilities(flee)).toEqual([])
    expect(abilities(key(flee, 'remember', { fact: FACTS[4]! }))).toEqual(['fate:flee'])
  })
})

describe('Lugares de Noche y códice', () => {
  it('cada códice se resuelve una vez por acto', () => {
    const game = patch(reach(start(), FATE.fateV4), { resources: 0 })
    const once = key(game, 'codex', { n: 5 })
    expect(once.investigators[0]!.resources).toBe(4)
    expect(key(once, 'codex', { n: 5 }).investigators[0]!.resources).toBe(4)
    expect(key(key(once, 'newAct'), 'codex', { n: 5 }).investigators[0]!.resources).toBe(8)
  })

  it('el molino permite pagar 2 pistas por investigador tras fallar', () => {
    const game = patch(put(reach(start(), FATE.fateV4), NIGHT_VALE.theOldMill), {
      clues: 4,
      damage: 3,
    })
    const paid = key(game, 'payToSucceed', { heal: 'damage', fact: 'samples' })
    expect(paid.investigators[0]).toMatchObject({ clues: 0, damage: 1 })
    expect(paid.scenarioMeta?.[factKey('samples')]).toBe(1)
  })

  it('la capilla reparte pistas una sola vez al agotarse', () => {
    const game = reach(start(), FATE.fateV4)
    const chapel = NIGHT_VALE.hemlockChapel
    const clues = game.locations[chapel]!.clues
    const drained = send(put(game, chapel), {
      type: 'DiscoverClues',
      investigator: 'a',
      location: chapel,
      amount: clues,
    })
    expect(drained.locations[chapel]!.clues).toBe(1)
    expect(drained.locations[NIGHT_VALE.tadsGeneralStore]!.clues).toBe(1)
    const again = send(drained, {
      type: 'DiscoverClues',
      investigator: 'a',
      location: chapel,
      amount: 1,
    })
    expect(again.locations[chapel]!.clues).toBe(0)
  })
})

describe('El destino del Valle: ¡Fuego! robado en la Pensión', () => {
  it('v.III: gana Oleada si es la primera carta de la ronda robada allí', () => {
    const at = NIGHT_VALE.boardingHouse
    const game = put(reach(start(), FATE.fateV3), at)
    expect(key(game, 'burn', { location: at }).scenarioMeta?.boardingSurge).toBe(game.round)
  })
})
