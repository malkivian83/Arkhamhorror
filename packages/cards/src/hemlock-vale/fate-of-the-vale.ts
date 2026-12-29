/**
 * La fiesta del Valle de la Cicuta, Escenario: El destino del Valle y epílogo (guía, pp. 61–68).
 * El abismo es una lista ordenada en `scenarioMeta.abyss` (la primera carta es la superior):
 *   e:<código> carta de Encuentro · p:<investigador>:<código> carta de jugador ·
 *   r:<habitante> · l:<Cueva> · i:<investigador> su carta «verdadera».
 */
import {
  activeInvestigators,
  distancesFrom,
  getInvestigator,
  playerCardDef,
  printedCode,
  push,
  registerAct,
  registerAgenda,
  registerScenario,
  relationshipLevel,
  residentAvailable,
  seedRng,
  shuffle,
  spendableClues,
  updateInvestigator,
  type AbilityOption,
  type Choice,
  type EncounterCard,
  type Enemy,
  type EnemyCard,
  type GameState,
  type Investigator,
  type InvestigatorId,
  type LocationId,
  type Message,
  type ReactionOption,
  type ScenarioDefinition,
  type StoryEntry,
  type TokenEffect,
  type ValleyResident,
} from '@lcg/engine'
import type { ScenarioContext } from '../campaign-definition'
import { chooseSkillTest, copies, resignAbility } from '../scenario-helpers'
import { hemlockValeChaosBag } from './chaos-bag'
import { removeStoryAsset } from './dawn-second-day'
import {
  abyssLocation,
  actCode,
  ask,
  chooseLocation,
  chooseOneEnemy,
  colourSide,
  didKey,
  devour,
  emissaries,
  emissaryKey,
  EMISSARY_TOKEN,
  euphoriaChoice,
  FACTS,
  factKey,
  factsRemembered,
  FATE,
  fateDeck,
  FORMATION,
  fragmentationChoice,
  groupClues,
  here,
  isShattered,
  meta,
  mimicStat,
  mirrorNests,
  nearestEmissaryAttacks,
  NEST_AT,
  NESTS,
  NIGHT_VALE,
  payToSucceed,
  perInvestigator,
  schoolhouseHeal,
  setMeta,
  shatteredSide,
  skip,
  specific,
  sublimationChoice,
  valeNightLocations,
  type Fact,
} from './fate-cards'
import { enemySide, frenziedReveler, residentEnemy } from './feast-residents'
import { FATE_OF_THE_VALE } from './final-evening'
import { SISTER } from './lost-sister'
import {
  crystalParasite,
  crystalParasiteFight,
  daySetDeck,
  empyreanNight,
  empyreanTest,
  horrorsInTheRockDeck,
  refractionsDeck,
} from './rock-encounters'
import { HEATH } from './silent-heath'
import { HOLLOW } from './twisted-hollow'
import {
  agentsOfTheColourDeck,
  fire,
  transfigurationDeck,
  VALE_CODES,
  valeEnemyKeyword,
  valeSpecific,
} from './vale-encounters'
import { moveAnywhere, playFromHand, RESIDENTS } from './welcome'
import { CAVES, ROCK } from './written-in-rock'
import { RAIL } from './written-in-rock-act2'

export { FATE_OF_THE_VALE }

const entry = (key: string): StoryEntry => ({
  title: `story.hemlockVale.fate.${key}.title`,
  body: `story.hemlockVale.fate.${key}.body`,
})
const read = (state: GameState, key: string): Message[] =>
  state.interactive ? [{ type: 'Story', entry: entry(key) }] : []
const withMeta = (state: GameState, values: Record<string, number | string>): GameState => ({
  ...state,
  scenarioMeta: { ...state.scenarioMeta, ...values },
})
const isHard = (state: GameState) => state.difficulty === 'hard' || state.difficulty === 'expert'
const lead = (state: GameState): InvestigatorId => activeInvestigators(state)[0]?.id ?? ''
const logged = (state: GameState, note: string) => !!state.campaignLog?.notes.includes(note)
const list = (state: GameState, key: string) =>
  String(state.scenarioMeta?.[key] ?? '')
    .split(';')
    .filter(Boolean)
const ALL_RESIDENTS = Object.keys(RESIDENTS) as ValleyResident[]
const inPlay = (state: GameState, code: string) =>
  Object.values(state.assets).some((a) => a.code === code)
const crossedOut = (state: GameState, resident: ValleyResident) =>
  !residentAvailable(state.campaignLog, resident)
/** Habitantes apartados: ni tachados ni bajo control. */
const setAsideResidents = (state: GameState) =>
  ALL_RESIDENTS.filter((r) => !crossedOut(state, r) && !inPlay(state, RESIDENTS[r].code))
const isCave = (location: LocationId) => CAVES.some((c) => c.id === location)
const isNest = (location: LocationId) => (NESTS as string[]).includes(location)
export const isShatteredSelf = (i: Investigator) => i.front === FATE.shatteredSelf

// ---------------------------------------------------------------------------
// El abismo
// ---------------------------------------------------------------------------

export const abyss = (state: GameState) => list(state, 'abyss')
export const setAbyss = (state: GameState, cards: string[]) =>
  withMeta(state, { abyss: cards.join(';') })
const onTop = (state: GameState, cards: string[]) => setAbyss(state, [...cards, ...abyss(state)])
const shuffled = (state: GameState, cards: string[]): GameState => {
  const [order, rng] = shuffle(cards, state.rng)
  return setAbyss({ ...state, rng }, order)
}
/** El resto de las cartas reveladas se barajan y vuelven a la parte superior. */
const shuffledOnTop = (state: GameState, cards: string[]): GameState => {
  const [order, rng] = shuffle(cards, state.rng)
  return onTop({ ...state, rng }, order)
}

const encounterDeck = (): EncounterCard[] => [
  ...daySetDeck(3),
  ...fateDeck,
  ...agentsOfTheColourDeck,
  ...refractionsDeck,
  ...transfigurationDeck,
  ...horrorsInTheRockDeck,
]
const ENCOUNTER = new Map<string, EncounterCard>(
  [...encounterDeck(), fire, crystalParasite, frenziedReveler].map((c) => [c.code, c]),
)
const RESIDENT_ENEMIES = new Map<string, EnemyCard>([
  [frenziedReveler.code, frenziedReveler],
  ...ALL_RESIDENTS.map((r): [string, EnemyCard] => [enemySide(r), residentEnemy(r)]),
])
const isResidentEnemy = (code: string) => RESIDENT_ENEMIES.has(code)

const kindOf = (card: string) => card[0]!
/** Código de la carta para mostrarla. */
const shown = (card: string) => {
  const [kind, a = '', b = ''] = card.split(':')
  return kind === 'p'
    ? b
    : kind === 'r'
      ? RESIDENTS[a as ValleyResident].code
      : kind === 'l'
        ? printedCode(a)
        : a
}
const without = (cards: string[], card: string) => {
  const at = cards.indexOf(card)
  return at < 0 ? cards : cards.filter((_, n) => n !== at)
}

type RevealMode = 'encounter' | 'lair' | 'theta' | 'enemies' | 'draw'
const revealed = (
  mode: RevealMode,
  by: InvestigatorId,
  cards: string[],
  rest: { hit?: string; skipped?: string } = {},
): Message => specific('revealed', { mode, by, cards: cards.join(';'), ...rest })

/** Revela las `n` cartas inferiores (la primera de la lista es la más profunda). */
function revealBottom(state: GameState, mode: RevealMode, by: InvestigatorId, n: number) {
  const cards = abyss(state)
  const taken = cards.slice(Math.max(0, cards.length - n)).reverse()
  return push(
    setAbyss(state, cards.slice(0, cards.length - taken.length)),
    revealed(mode, by, taken),
  )
}

/** Robo de Encuentro: revela desde abajo hasta una carta con dorso de Encuentro. */
function encounterDraw(state: GameState, by: InvestigatorId): GameState {
  const cards = abyss(state)
  const at = cards.findLastIndex((c) => kindOf(c) === 'e')
  const taken = cards.slice(Math.max(0, at)).reverse()
  return push(
    setAbyss(state, cards.slice(0, Math.max(0, at))),
    revealed('encounter', by, taken, { hit: at < 0 ? '' : cards[at]! }),
  )
}

const draw = (by: InvestigatorId, card: string): Message => specific('drawCard', { by, card })

/** Viejos recuerdos sin usar en esta revelación; cada uno puede interceptar una carta. */
function memoryOffer(
  state: GameState,
  data: Record<string, string | number | boolean>,
  cards: string[],
): Message | null {
  const cost = perInvestigator(state)
  if (!cards.length || groupClues(state) < cost) return null
  const used = String(data.skipped ?? '').split(',')
  const memory = Object.values(state.assets).find(
    (a) => a.code === FATE.oldMemory && !used.includes(a.id),
  )
  if (!memory) return null
  return ask(memory.owner, 'prompt.hemlockVale.oldMemory', [
    {
      label: 'choice.skip',
      then: [specific('revealed', { ...data, skipped: [...used, memory.id].join(',') })],
    },
    ...[...new Set(cards)].map((card): Choice => ({
      label: 'choice.card',
      params: { card: shown(card) },
      then: [
        { type: 'SpendGroupClues', amount: cost },
        { type: 'RemoveAssetFromGame', asset: memory.id },
        ask(memory.owner, 'prompt.hemlockVale.oldMemoryCard', [
          ...activeInvestigators(state).map((i) => ({
            label: 'choice.hemlockVale.investigatorDraws',
            params: { name: i.name },
            then: [draw(i.id, card)],
          })),
          { label: 'choice.hemlockVale.removeRevealed', then: [] },
        ]),
        specific('revealed', {
          ...data,
          cards: without(cards, card).join(';'),
          ...(data.hit === card ? { hit: '' } : {}),
        }),
      ],
    })),
  ])
}

function resolveRevealed(
  state: GameState,
  data: Record<string, string | number | boolean>,
): GameState {
  const by = String(data.by)
  const cards = String(data.cards ?? '')
    .split(';')
    .filter(Boolean)
  const offer = memoryOffer(state, data, cards)
  if (offer) return push(state, offer)
  switch (data.mode as RevealMode) {
    case 'encounter': {
      const hit = String(data.hit ?? '')
      const next = shuffledOnTop(state, hit ? without(cards, hit) : cards)
      return hit ? push(next, draw(by, hit)) : next
    }
    case 'lair':
      if (!cards.length) return state
      return push(
        state,
        ask(
          by,
          'prompt.hemlockVale.drawFromAbyss',
          [...new Set(cards)].map((card) => ({
            label: 'choice.card',
            params: { card: shown(card) },
            then: [
              specific('returnRevealed', { cards: without(cards, card).join(';') }),
              draw(by, card),
            ],
          })),
        ),
      )
    case 'theta': {
      const chosen = String(data.chosen ?? '')
        .split(';')
        .filter(Boolean)
      return push(
        state,
        ask(by, 'prompt.hemlockVale.drawFromAbyss', [
          ...[...new Set(cards)].map((card) => ({
            label: 'choice.card',
            params: { card: shown(card) },
            then: [
              specific('revealed', {
                ...data,
                cards: without(cards, card).join(';'),
                chosen: [...chosen, card].join(';'),
              }),
            ],
          })),
          {
            label: 'choice.done',
            then: [
              // «En cualquier orden»: se conserva el orden en que estaban.
              specific('returnRevealed', { cards: [...cards].reverse().join(';'), ordered: true }),
              ...chosen.map((card) => draw(by, card)),
            ],
          },
        ]),
      )
    }
    case 'enemies':
      return push(
        state,
        ...cards
          .filter((c) => kindOf(c) === 'e' && ENCOUNTER.get(c.slice(2))?.kind === 'enemy')
          .map((card) => draw(by, card)),
      )
    case 'draw':
      return push(state, ...cards.map((card) => draw(by, card)))
  }
}

/** La carta «verdadera»: cura todo, recupera la carta y el Yo fragmentado es ahora un Apoyo. */
function restore(state: GameState, id: InvestigatorId): GameState {
  const self = getInvestigator(state, id)
  if (self.eliminated || !isShatteredSelf(self)) return state
  const saved = JSON.parse(String(state.scenarioMeta?.[`self:${id}`])) as Partial<Investigator>
  const { front: _shattered, ...own } = self
  return push(
    {
      ...state,
      investigators: state.investigators.map((i) =>
        i.id === id ? { ...own, ...saved, damage: 0, horror: 0 } : i,
      ),
    },
    { type: 'PutAssetIntoPlay', investigator: id, code: FATE.oldMemory, noSlot: true },
    { type: 'CheckActObjective' },
  )
}

/** Oleada que gana una carta de encuentro al robarla en el Lugar de `by`. */
function drawSurge(state: GameState, by: InvestigatorId, kind: string) {
  const at = getInvestigator(state, by).location
  // Pensión (Noche): la primera carta de cada ronda robada allí gana Oleada.
  const boarding = at === NIGHT_VALE.boardingHouse && meta(state, 'boardingSurge') !== state.round
  // River Hawthorne (Enemigo): la primera Traición robada en su Lugar cada ronda, también.
  const river =
    kind === 'treachery' &&
    meta(state, 'riverSurge') !== state.round &&
    Object.values(state.enemies).some(
      (e) => e.code === enemySide('riverHawthorne') && e.location === at,
    )
  return {
    meta: {
      ...(boarding ? { boardingSurge: state.round } : {}),
      ...(river ? { riverSurge: state.round } : {}),
    },
    gains: boarding || river ? { gainsSurge: true } : {},
  }
}

function drawAbyssCard(state: GameState, by: InvestigatorId, card: string): GameState {
  const [kind, a = '', b = ''] = card.split(':')
  const drawer = getInvestigator(state, by)
  switch (kind) {
    case 'e': {
      const found = ENCOUNTER.get(a)
      if (!found) return state
      if (drawer.eliminated) return onTop(state, [card])
      const surge = drawSurge(state, by, found.kind)
      return push(withMeta(state, surge.meta), {
        type: 'ResolveEncounterCard',
        investigator: by,
        card: { ...found },
        ...surge.gains,
      })
    }
    case 'p': {
      const owner = state.investigators.find((i) => i.id === a)
      if (!owner || owner.eliminated) return state
      return push(
        updateInvestigator(state, a, (i) => ({ ...i, hand: [...i.hand, b] })),
        { type: 'ResolveDrawnRevelations', investigator: a, cards: [b] },
      )
    }
    case 'r': {
      const resident = a as ValleyResident
      if (drawer.eliminated) return onTop(state, [card])
      return push(
        state,
        { type: 'AttackWithoutLocation', card: residentEnemy(resident), investigator: by },
        ...(resident === 'gideonMizrah'
          ? [{ type: 'DiscardRandomFromHand', investigator: by, amount: 1 } as Message]
          : []),
        specific('toTop', { card }),
      )
    }
    case 'l':
      return placeCave(state, by, a, false)
    case 'i':
      return restore(state, a)
  }
  return state
}

/** Huecos junto a cada Nido (arriba, derecha, abajo, izquierda) para dibujar sus Cuevas. */
const CAVE_AT: [number, number][][] = [
  [
    [2, 0],
    [1, 0],
    [3, 0],
  ],
  [
    [4, 2],
    [4, 1],
    [4, 3],
  ],
  [
    [2, 4],
    [3, 4],
    [1, 4],
  ],
  [
    [0, 2],
    [0, 3],
    [0, 1],
  ],
]
/** Pone una Cueva junto al Nido más cercano, si es posible uno que aún no tenga ninguna. */
function placeCave(
  state: GameState,
  by: InvestigatorId,
  cave: LocationId,
  move: boolean,
): GameState {
  const nests = Object.keys(state.locations).filter(isNest)
  if (!state.setAsideLocations[cave] || !nests.length) return state
  const free = nests.filter((n) => !state.locations[n]!.connections.some(isCave))
  const candidates = free.length ? free : nests
  const at = here(state, by)
  const distances = at === null ? new Map<string, number>() : distancesFrom(state, at)
  const distance = (l: LocationId) => distances.get(l) ?? Infinity
  const best = Math.min(...candidates.map(distance))
  return push(
    state,
    ...chooseLocation(
      state,
      getInvestigator(state, by).eliminated ? lead(state) : by,
      candidates.filter((l) => distance(l) === best),
      (nest) => [
        specific('putCave', { cave, nest }),
        ...(move
          ? [{ type: 'MoveTo', investigator: by, location: cave, encounterEffect: true } as Message]
          : []),
      ],
    ),
  )
}
function putCave(state: GameState, cave: LocationId, nest: LocationId): GameState {
  const side = NEST_AT.findIndex(
    ([x, y]) =>
      state.locations[nest]?.position?.[0] === x && state.locations[nest]?.position?.[1] === y,
  )
  const taken = Object.values(state.locations).map((l) => l.position?.join(','))
  const position = CAVE_AT[side]?.find((p) => !taken.includes(p.join(',')))
  return push(
    state,
    { type: 'PutLocationIntoPlay', location: cave, ...(position ? { position } : {}) },
    { type: 'ConnectLocations', a: cave, b: nest },
  )
}

/** Busca una carta de la partida en todas las zonas, en juego y fuera de él, y la saca. */
function takeFromAnywhere(
  state: GameState,
  code: string,
  resident?: ValleyResident,
): { state: GameState; owner?: InvestigatorId } {
  const inAbyss = abyss(state).find(
    (c) => (resident && c === `r:${resident}`) || (c.startsWith('p:') && c.endsWith(`:${code}`)),
  )
  if (inAbyss) {
    const owner = inAbyss.startsWith('p:') ? inAbyss.split(':')[1] : undefined
    return {
      state: setAbyss(state, without(abyss(state), inAbyss)),
      ...(owner ? { owner } : {}),
    }
  }
  const zone = (['deck', 'hand', 'discard'] as const)
    .flatMap((z) => state.investigators.map((i) => ({ z, i })))
    .find(({ z, i }) => i[z].includes(code))
  if (!zone) return { state }
  return {
    state: updateInvestigator(state, zone.i.id, (i) => ({
      ...i,
      [zone.z]: without(i[zone.z], code),
    })),
    owner: zone.i.id,
  }
}
/** «Ponlo en juego bajo el control de cualquier investigador.» */
function putUnderControl(state: GameState, code: string): GameState {
  if (inPlay(state, code)) return state
  const resident = ALL_RESIDENTS.find((r) => RESIDENTS[r].code === code)
  const taken = takeFromAnywhere(state, code, resident)
  const put = (to: InvestigatorId): Message => ({
    type: 'PutAssetIntoPlay',
    investigator: to,
    code,
    noSlot: true,
    ...(taken.owner && taken.owner !== to ? { originalOwner: taken.owner } : {}),
  })
  const all = activeInvestigators(state)
  return push(
    taken.state,
    ...(all.length <= 1
      ? all.map((i) => put(i.id))
      : [
          ask(
            lead(state),
            'prompt.hemlockVale.takeControl',
            all.map((i) => ({
              label: 'choice.hemlockVale.controlOf',
              params: { card: code, name: i.name },
              then: [put(i.id)],
            })),
          ),
        ]),
  )
}

// ---------------------------------------------------------------------------
// Preparación (pp. 62–63)
// ---------------------------------------------------------------------------

/** Cada investigador empieza en un Nido distinto de su elección. */
function chooseStart(state: GameState): GameState {
  const next = activeInvestigators(state).find((i) => i.location === null)
  if (!next) return state
  const taken = activeInvestigators(state).map((i) => i.location)
  const options = Object.keys(state.locations).filter((l) => !taken.includes(l))
  return push(
    state,
    ask(
      next.id,
      'prompt.chooseStartingLocation',
      options.map((l) => ({
        label: 'choice.hemlockVale.nestOf',
        params: {
          card: emissaries(state).find((e) => e.location === l)?.code ?? printedCode(l),
        },
        target: { type: 'location', id: l },
        then: [{ type: 'MoveTo', investigator: next.id, location: l }],
      })),
    ),
    specific('chooseStart'),
  )
}

/** Sustituye la carta de Investigador por un Yo fragmentado, con su mismo nombre y mazo. */
export function shatter(state: GameState): GameState {
  const saved: Record<string, string> = {}
  const investigators = state.investigators.map((i) => {
    if (i.eliminated || isShatteredSelf(i)) return i
    const { health, sanity, elderSignModifier, front } = i
    saved[`self:${i.id}`] = JSON.stringify({
      health,
      sanity,
      elderSignModifier,
      ...(front ? { front } : {}),
    })
    return { ...i, front: FATE.shatteredSelf, health: 7, sanity: 7, elderSignModifier: 2 }
  })
  return withMeta({ ...state, investigators }, saved)
}

/** Crea El abismo tras las manos iniciales. */
export function createAbyss(state: GameState): GameState {
  const top = state.investigators.flatMap((i) => i.deck.slice(0, 5).map((c) => `p:${i.id}:${c}`))
  const [cards, rng] = shuffle(
    [...state.encounterDeck.map((c) => `e:${c.code}`), ...top],
    state.rng,
  )
  const half = Math.ceil(cards.length / 2)
  const [upper, rng2] = shuffle(
    [...cards.slice(0, half), ...state.investigators.map((i) => `i:${i.id}`)],
    rng,
  )
  return setAbyss(
    {
      ...state,
      rng: rng2,
      encounterDeck: [],
      investigators: state.investigators.map((i) => ({ ...i, deck: i.deck.slice(5) })),
    },
    [...upper, ...cards.slice(half)],
  )
}

const actDefinition = (code: string, name: string, clues = 0) => ({
  code,
  name,
  clueThreshold: clues,
  cluesPerInvestigator: clues > 0,
  advanceTiming: clues > 0 ? ('anytime' as const) : ('objective' as const),
})

export function fateOfTheVale(context: ScenarioContext): ScenarioDefinition {
  const [nests] = shuffle([...NESTS], seedRng(context.seed))
  return {
    id: FATE_OF_THE_VALE,
    intro: entry('intro'),
    setupInstructions: entry('setup'),
    locations: mirrorNests(nests),
    setAsideLocations: [...CAVES, abyssLocation, ...valeNightLocations],
    startingLocation: null,
    agendas: [
      { code: FATE.theSilence, name: 'The Silence', doomThreshold: 6 },
      { code: FATE.theMiasma, name: 'The Miasma', doomThreshold: 5 },
      { code: FATE.theSpiral, name: 'The Spiral', doomThreshold: 4 },
    ],
    acts: [
      actDefinition(FATE.shatteredMemories, 'Shattered Memories'),
      actDefinition(FATE.lostSelf, 'Lost Self'),
      actDefinition(FATE.fateV1, 'Fate of the Vale (v.I)'),
      actDefinition(FATE.fateV2, 'Fate of the Vale (v.II)', 3),
      actDefinition(FATE.fateV3, 'Fate of the Vale (v.III)'),
      actDefinition(FATE.fateV4, 'Fate of the Vale (v.IV)'),
    ],
    encounterDeck: encounterDeck(),
    setAside: [...copies(fire, 5), ...copies(crystalParasite, 2)],
    chaosBag: hemlockValeChaosBag(context),
    tokenValues: {},
    setup: [
      { type: 'SetValleyTime', day: 3, time: 'night' },
      ...FORMATION.map((key, n): Message => ({
        type: 'SpawnEnemy',
        card: colourSide[key],
        location: nests[n]!,
        engageWith: null,
      })),
      specific('shatter'),
      specific('createAbyss'),
      specific('chooseStart'),
    ],
  }
}

// ---------------------------------------------------------------------------
// Planes
// ---------------------------------------------------------------------------

const dissolve = (
  state: GameState,
  name: string,
  skills: ['willpower', 'intellect'] | ['combat', 'agility'],
  kind: 'horror' | 'damage',
): Message[] =>
  activeInvestigators(state).map((i) =>
    chooseSkillTest(i.id, name, [...skills], 4, {
      onFailEach: [specific('dissolve', { investigator: i.id, kind })],
    }),
  )
registerAgenda({
  code: FATE.theSilence,
  onAdvance: (state) => dissolve(state, 'The Silence', ['willpower', 'intellect'], 'horror'),
})
registerAgenda({
  code: FATE.theMiasma,
  onAdvance: (state) => dissolve(state, 'The Miasma', ['combat', 'agility'], 'damage'),
})
registerAgenda({ code: FATE.theSpiral, onAdvance: (state) => resolutionMessages(state, 0) })

// ---------------------------------------------------------------------------
// Actos
// ---------------------------------------------------------------------------

registerAct({
  code: FATE.shatteredMemories,
  objectiveMet: (state) =>
    state.scenarioMeta?.abyss !== undefined &&
    activeInvestigators(state).length > 0 &&
    !activeInvestigators(state).some(isShatteredSelf),
  onAdvance: () => [specific('exNihilo')],
})
registerAct({
  code: FATE.lostSelf,
  forced: (state, trigger) =>
    trigger.type === 'roundEnds' &&
    Object.values(state.locations).filter((l) => isCave(l.id) && l.revealed && l.clues === 0)
      .length >= 3
      ? [specific('lostSelf')]
      : [],
})
registerAct({
  code: FATE.fateV1,
  forced: (state, trigger) => {
    if (trigger.type !== 'roundEnds') return []
    const all = activeInvestigators(state)
    const cost = 2 * perInvestigator(state)
    return all.length && all.every((i) => i.location === FATE.theAbyss) && groupClues(state) >= cost
      ? [
          ask(lead(state), 'prompt.hemlockVale.adNihilum', [
            {
              label: 'choice.hemlockVale.spendToAdvance',
              params: { n: cost },
              then: [{ type: 'SpendGroupClues', amount: cost }, specific('adNihilum')],
            },
            skip,
          ]),
        ]
      : []
  },
})

const beneathKey = (location: LocationId) => `beneath:${location}`
export const beneath = (state: GameState, location: LocationId) => list(state, beneathKey(location))
const residentsLeft = (state: GameState) =>
  Object.keys(state.locations).some((l) => beneath(state, l).length > 0) ||
  Object.values(state.enemies).some((e) => isResidentEnemy(e.code))

registerAct({
  code: FATE.fateV2,
  abilities: (state, _self, investigator) => {
    const at = here(state, investigator)
    const cards = getInvestigator(state, investigator).hand
    const hand = cards.length
    // Las debilidades de la mano no pueden pagar el descarte.
    const payable = cards.some((c) => !playerCardDef(c)?.weakness)
    if (at === null || !payable || !beneath(state, at).length) return []
    return [
      {
        key: 'fate:rescue',
        label: 'ability.hemlockVale.rescueResident',
        params: { n: beneath(state, at).length },
        actions: 1,
        provokes: false,
        parley: true,
        costs: [{ type: 'DiscardDownTo', investigator, size: hand - 1 }],
        then: [
          ask(
            investigator,
            'prompt.chooseSkill',
            (['willpower', 'intellect'] as const).map((skill) => ({
              label: `choice.test.${skill}`,
              params: { difficulty: 3 },
              then: [
                {
                  type: 'BeginSkillTest',
                  investigator,
                  skill,
                  difficulty: 3,
                  tags: ['parley'],
                  kind: {
                    type: 'effect',
                    source: 'Fate of the Vale',
                    onSuccess: [specific('rescue', { investigator, location: at })],
                    onFail: [],
                    onFailEach: [],
                  },
                },
              ],
            })),
          ),
        ],
      },
    ]
  },
  onAdvance: (state) => resolutionMessages(state, 3),
})
registerAct({
  code: FATE.fateV3,
  abilities: (state, _self, investigator) => {
    const at = here(state, investigator)
    if (at === null) return []
    const each = perInvestigator(state)
    const most = Math.floor(spendableClues(state, investigator) / each)
    const kindling = state.locations[at]?.resources ?? 0
    const shroud = state.locations[at]?.shroud ?? 0
    return [
      ...Array.from({ length: most }, (_, n): AbilityOption => ({
        key: `fate:kindle:${n + 1}`,
        label: 'ability.hemlockVale.placeKindling',
        params: { clues: (n + 1) * each, n: n + 1 },
        actions: 1,
        provokes: true,
        costs: [{ type: 'SpendClues', investigator, amount: (n + 1) * each }],
        then: [specific('kindleExtra', { investigator, amount: n + 1, location: at })],
      })),
      ...(kindling >= shroud && state.setAside.some((c) => c.code === VALE_CODES.fire)
        ? [
            {
              key: `fate:burn:${at}`,
              label: 'ability.hemlockVale.drawFireHere',
              actions: 1,
              provokes: true,
              limit: { per: 'game' as const, group: true },
              then: [specific('burn', { investigator, location: at })],
            },
          ]
        : []),
    ]
  },
  forced: (state, trigger) =>
    trigger.type === 'roundEnds' && firesInPlay(state) >= 5
      ? [specific('resolution', { r: 4 })]
      : [],
})
const firesInPlay = (state: GameState) =>
  Object.values(state.treacheries).filter((t) => t.code === VALE_CODES.fire).length
registerAct({
  code: FATE.fateV4,
  abilities: (state, _self, investigator) =>
    factsRemembered(state) >= 5 ? [resignAbility(investigator, 'fate:flee')] : [],
})

/** Reverso del acto 1, Ex nihilo. */
function exNihilo(state: GameState): GameState {
  const locations = Object.fromEntries(
    Object.values(state.locations).map((l) => [
      l.id,
      l.revealed
        ? {
            ...l,
            clues: Math.max(
              l.clues,
              l.clueValue * (l.cluesPerInvestigator ? perInvestigator(state) : 1),
            ),
          }
        : l,
    ]),
  )
  return push(
    { ...state, locations },
    ...(crossedOut(state, 'motherRachel')
      ? []
      : [{ type: 'CrossOutResident', resident: 'motherRachel' } as Message]),
    specific('fillAbyss'),
    ...activeInvestigators(state).map((i) => specific('chooseResident', { investigator: i.id })),
    specific('newAct'),
  )
}

const FATE_CHOICES: { key: string; act: string; available: (state: GameState) => boolean }[] = [
  {
    key: 'letsEndThis',
    act: FATE.fateV1,
    available: (state) =>
      (logged(state, 'hemlockValeDrMarquezHasAHunch') &&
        logged(state, 'hemlockValeDrMarquezHasAPlan')) ||
      logged(state, 'hemlockValeGideonFinishedTheTale'),
  },
  {
    key: 'saveTheVale',
    act: FATE.fateV2,
    available: (state) =>
      logged(state, 'hemlockValeTheHemlocksMadeATruce') ||
      logged(state, 'hemlockValePetersFamilyReunited'),
  },
  {
    key: 'burnItAll',
    act: FATE.fateV3,
    available: (state) => logged(state, 'hemlockValeTheValeIsFullOfFireworks'),
  },
  { key: 'escape', act: FATE.fateV4, available: () => true },
]

const place = (state: GameState, enemy: Enemy, location: LocationId): Message[] =>
  state.locations[location] ? [specific('relocate', { enemy: enemy.id, location })] : []
/** Los Emisarios muestran su lado Destrozado, rota la formación. */
const breakFormation = (state: GameState): Message[] =>
  emissaries(state).flatMap((e): Message[] => {
    const key = emissaryKey(e)
    return key ? [{ type: 'FlipEnemy', enemy: e.id, card: shatteredSide[key] }] : []
  })

/** Interludio del escenario: El destino del Valle (p. 64). */
function startFate(state: GameState, act: string): GameState {
  const set: Message[] = [
    { type: 'SetAct', index: state.acts.findIndex((a) => a.code === act) },
    specific('newAct'),
  ]
  if (act === FATE.fateV1)
    return push(
      state,
      ...read(state, 'fate1'),
      specific('underControl', { code: HEATH.drRosaMarquez }),
      { type: 'PutLocationIntoPlay', location: FATE.theAbyss },
      ...Object.keys(state.locations)
        .filter(isNest)
        .map((nest): Message => ({ type: 'ConnectLocations', a: FATE.theAbyss, b: nest })),
      ...breakFormation(state),
      specific('abyssEmissary', { location: FATE.theAbyss }),
      ...set,
    )
  const rescue = act === FATE.fateV2
  const under = (note: string, codes: string[]): Message[] =>
    rescue && logged(state, note) ? codes.map((code) => specific('underControl', { code })) : []
  return push(
    state,
    ...read(state, rescue ? 'fate2' : act === FATE.fateV3 ? 'fate3' : 'fate4'),
    ...(rescue ? [] : read(state, 'fate5')),
    ...valeNightLocations.flatMap((l): Message[] => [
      { type: 'PutLocationIntoPlay', location: l.id },
      { type: 'RevealLocation', location: l.id },
    ]),
    ...activeInvestigators(state).map((i): Message => ({
      type: 'MoveTo',
      investigator: i.id,
      location: NIGHT_VALE.theCrossroads,
      unpreventable: true,
      encounterEffect: true,
    })),
    ...breakFormation(state),
    ...under('hemlockValePetersFamilyReunited', [SISTER.helenPeters, RESIDENTS.theoPeters.code]),
    ...under('hemlockValeTheHemlocksMadeATruce', [
      RESIDENTS.riverHawthorne.code,
      RESIDENTS.williamHemlock.code,
    ]),
    ...(rescue
      ? []
      : logged(state, 'hemlockValeBertiePerished')
        ? []
        : [
            {
              type: 'PlaceAsset',
              code: HOLLOW.bertieMusgrave,
              name: 'Bertie Musgrave',
              placement: { type: 'location', location: NIGHT_VALE.boardingHouse },
            } as Message,
          ]),
    specific('scatterResidents', { beneath: rescue }),
    specific('scatterEmissaries'),
    ...Object.keys(state.locations).map((location): Message => ({
      type: 'RemoveLocation',
      location,
      discardContents: true,
    })),
    ...set,
  )
}

/** Baraja los Habitantes apartados y 2 Festejantes y los reparte por el Valle. */
function scatterResidents(state: GameState, under: boolean): GameState {
  const [cards, rng] = shuffle(
    [frenziedReveler.code, frenziedReveler.code, ...setAsideResidents(state).map(enemySide)],
    state.rng,
  )
  const [places, rng2] = shuffle(
    Object.values(NIGHT_VALE).filter((l) => l !== NIGHT_VALE.theCrossroads),
    rng,
  )
  const next = { ...state, rng: rng2 }
  if (under) {
    const piles: Record<string, string[]> = {}
    cards.forEach((code, n) => (piles[places[n % places.length]!] ??= []).push(code))
    return withMeta(
      next,
      Object.fromEntries(
        Object.entries(piles).map(([l, codes]) => [beneathKey(l), codes.join(';')]),
      ),
    )
  }
  if (cards.length >= places.length)
    return push(
      next,
      ...places.map((location, n): Message => ({
        type: 'SpawnEnemy',
        card: RESIDENT_ENEMIES.get(cards[n]!)!,
        location,
        engageWith: null,
      })),
    )
  return push(next, ...cards.map((code) => specific('placeResident', { code })))
}

/** «La pensión, El salón comunitario y La Casa Atwood»; El abismo, en El cruce de caminos. */
function scatterEmissaries(state: GameState): GameState {
  const others = emissaries(state).filter((e) => emissaryKey(e) !== 'abyss')
  const [places, rng] = shuffle<string>(
    [NIGHT_VALE.boardingHouse, NIGHT_VALE.theCommons, NIGHT_VALE.theAtwoodHouse],
    state.rng,
  )
  return push(
    { ...state, rng },
    ...others.flatMap((e, n) => place(state, e, places[n]!)),
    specific('abyssEmissary', { location: NIGHT_VALE.theCrossroads }),
  )
}

const spawnResident = (
  code: string,
  location: LocationId,
  by: InvestigatorId | null,
  tired = false,
) =>
  ({
    type: 'SpawnEnemy',
    card: RESIDENT_ENEMIES.get(code)!,
    location,
    engageWith: tired || RESIDENT_ENEMIES.get(code)!.keywords.includes('aloof') ? null : by,
    ...(tired ? { entersExhausted: true } : {}),
  }) as Message

/** Acto v.II: roba la carta Habitante que está bajo tu Lugar. */
function rescue(state: GameState, investigator: InvestigatorId, location: LocationId): GameState {
  const [code, ...rest] = beneath(state, location)
  if (!code) return state
  const cost = perInvestigator(state)
  const next = withMeta(state, { [beneathKey(location)]: rest.join(';') })
  return push(
    next,
    ...(spendableClues(state, investigator) >= cost
      ? [
          ask(investigator, 'prompt.hemlockVale.enterExhausted', [
            {
              label: 'choice.hemlockVale.spendForExhausted',
              params: { n: cost, card: code },
              then: [
                { type: 'SpendClues', investigator, amount: cost },
                spawnResident(code, location, investigator, true),
              ],
            },
            {
              label: 'choice.hemlockVale.enterReady',
              params: { card: code },
              then: [spawnResident(code, location, investigator)],
            },
          ]),
        ]
      : [spawnResident(code, location, investigator)]),
  )
}

/** Yesca adicional: 5 recursos o un Apoyo Objeto que controles. */
function kindleExtra(
  state: GameState,
  investigator: InvestigatorId,
  amount: number,
  location: LocationId,
): GameState {
  const one = [specific('kindle', { location, amount: amount + 1, investigator })]
  const items = Object.values(state.assets).filter(
    (a) => a.owner === investigator && playerCardDef(a.code)?.traits.includes('Item'),
  )
  const choices: Choice[] = [
    ...(getInvestigator(state, investigator).resources >= 5
      ? [
          {
            label: 'choice.hemlockVale.kindleResources',
            then: [{ type: 'SpendResources', investigator, amount: 5 } as Message, ...one],
          },
        ]
      : []),
    ...items.map((a): Choice => ({
      label: 'choice.hemlockVale.kindleItem',
      params: { card: a.code },
      target: { type: 'asset', id: a.id },
      then: [{ type: 'DiscardAsset', asset: a.id }, ...one],
    })),
  ]
  const plain = specific('kindle', { location, amount, investigator })
  return push(
    state,
    choices.length
      ? ask(investigator, 'prompt.hemlockVale.kindleExtra', [
          { label: 'choice.skip', then: [plain] },
          ...choices,
        ])
      : plain,
  )
}
function kindle(state: GameState, location: LocationId, amount: number): GameState {
  const at = state.locations[location]
  if (!at) return state
  // Almacén de Tad: 1 yesca adicional, una vez por ronda en grupo (siempre conviene).
  const tads =
    location === NIGHT_VALE.tadsGeneralStore && meta(state, 'tadsKindling') !== state.round
  const total = amount + (tads ? 1 : 0)
  return withMeta(
    {
      ...state,
      locations: {
        ...state.locations,
        [location]: { ...at, resources: (at.resources ?? 0) + total },
      },
    },
    tads ? { tadsKindling: state.round } : {},
  )
}

// ---------------------------------------------------------------------------
// Códice (pp. 65–66)
// ---------------------------------------------------------------------------

const RESIDENT_BY_CODEX = new Map(ALL_RESIDENTS.map((r) => [RESIDENTS[r].codex, r]))
const investigatorChoice = (state: GameState, choices: (i: InvestigatorId) => Choice[]) =>
  activeInvestigators(state).map((i) => ask(i.id, 'prompt.chooseEffect', choices(i.id)))
const drawUpTo = (investigator: InvestigatorId, n: number): Choice => ({
  label: 'choice.drawCards',
  params: { n },
  then: [{ type: 'DrawCards', investigator, amount: n }],
})
const eachClue = (state: GameState): Message[] =>
  activeInvestigators(state).map((i) => ({ type: 'GainClues', investigator: i.id, amount: 1 }))
const evade = (e: Enemy, by: InvestigatorId): Message => ({ type: 'EvadeEnemy', enemy: e.id, by })

/** Cartas de jugador que cumplen `fits`, por zona, para robarlas o jugarlas. */
function searchable(
  state: GameState,
  investigator: InvestigatorId,
  fits: (code: string) => boolean,
  zones: ('hand' | 'deck' | 'discard' | 'abyss')[],
) {
  const self = getInvestigator(state, investigator)
  return zones.flatMap((zone) => {
    const cards =
      zone === 'abyss'
        ? abyss(state).flatMap((c) =>
            c.startsWith(`p:${investigator}:`) ? [c.split(':')[2]!] : [],
          )
        : self[zone]
    return [...new Set(cards)].filter(fits).map((code) => ({ zone, code }))
  })
}

function codexEffects(state: GameState, n: number, by: InvestigatorId): Message[] {
  const two = actCode(state) === FATE.lostSelf
  const act = actCode(state)
  const draws = () =>
    chooseLocation(
      state,
      by,
      Object.keys(state.locations).filter((l) => beneath(state, l).length),
      (location) => [specific('codexResident', { location })],
    )
  switch (n) {
    case 2: {
      if (!two)
        return investigatorChoice(state, (i) => [
          drawUpTo(i, 2),
          {
            label: 'choice.healHorror',
            then: [{ type: 'Heal', investigator: i, damage: 0, horror: 1 }],
          },
          skip,
        ])
      const items = searchable(
        state,
        by,
        (c) => playerCardDef(c)?.type === 'asset' && !!playerCardDef(c)?.traits.includes('Item'),
        ['deck', 'discard', 'abyss'],
      )
      return items.length
        ? [
            ask(by, 'prompt.chooseCard', [
              ...items.map(({ zone, code }) => ({
                label: 'choice.card',
                params: { card: code },
                then: [specific('fetch', { investigator: by, zone, code })],
              })),
              { label: 'choice.skip', then: [{ type: 'ShuffleDeck', investigator: by }] },
            ]),
          ]
        : []
    }
    case 3:
      if (two) return emissaries(state).map((e) => evade(e, by))
      return act === FATE.fateV3
        ? chooseLocation(state, by, Object.keys(state.locations), (location) => [
            specific('kindle', { location, amount: 3, investigator: by }),
          ])
        : investigatorChoice(state, (i) => [
            drawUpTo(i, 1),
            {
              label: 'choice.gainResources',
              params: { n: 2 },
              then: [{ type: 'GainResources', investigator: i, amount: 2 }],
            },
            skip,
          ])
    case 4:
      if (two) return eachClue(state)
      return act === FATE.fateV2
        ? draws()
        : investigatorChoice(state, (i) => [drawUpTo(i, 2), drawUpTo(i, 1), skip])
    case 5:
      if (two) return playFromHand(state, by, ['Item'], false)
      return act === FATE.fateV2
        ? draws()
        : [{ type: 'GainResources', investigator: by, amount: 4 }]
    case 6:
      if (two)
        return activeInvestigators(state).map((i) => ({
          type: 'NextTurnBenefits',
          investigator: i.id,
          actions: 1,
          code: RESIDENTS.gideonMizrah.code,
        }))
      return act === FATE.fateV1
        ? chooseOneEnemy(
            by,
            emissaries(state).filter((e) => e.location === here(state, by)),
            (e) => [evade(e, by)],
          )
        : [{ type: 'RemoveDoom', target: { type: 'agenda' }, amount: 1 }]
    case 7: {
      if (two) return chooseOneEnemy(by, Object.values(state.enemies), (e) => [evade(e, by)])
      const weapons = searchable(state, by, (c) => !!playerCardDef(c)?.traits.includes('Weapon'), [
        'hand',
        'deck',
        'discard',
      ])
      return weapons.length
        ? [
            ask(by, 'prompt.hemlockVale.playFree', [
              ...weapons.map(({ zone, code }) => ({
                label: 'choice.card',
                params: { card: code },
                then: [
                  specific('toHand', { investigator: by, zone, code }),
                  {
                    type: 'PlayCard',
                    investigator: by,
                    code,
                    byEffect: true,
                    noCost: true,
                    asFast: true,
                  } as Message,
                ],
              })),
              { label: 'choice.skip', then: [{ type: 'ShuffleDeck', investigator: by }] },
            ]),
          ]
        : []
    }
    case 8: {
      if (!two) return [{ type: 'DisengageAll', investigator: by }, moveAnywhere(state, by)]
      const caves = abyss(state).filter((c) => kindOf(c) === 'l')
      return caves.length
        ? [
            ask(by, 'prompt.chooseLocation', [
              ...caves.map((c) => ({
                label: 'choice.card',
                params: { card: shown(c) },
                then: [specific('findCave', { investigator: by, cave: c.slice(2) })],
              })),
              skip,
            ]),
          ]
        : []
    }
  }
  return []
}

/** Texto de la entrada según el acto en juego. */
function codexText(state: GameState, n: number): string {
  const act = actCode(state)
  if (act === FATE.lostSelf) return `codex${n}act2`
  if (n === 3 && act === FATE.fateV3) return 'codex3burn'
  if ((n === 4 || n === 5) && act === FATE.fateV2) return `codex${n}rescue`
  if (n === 6 && act === FATE.fateV1) return 'codex6end'
  return `codex${n}`
}

function fateCodex(state: GameState, n: number, by: InvestigatorId): Message[] {
  if (!RESIDENT_BY_CODEX.has(n) || meta(state, `codex:${n}`)) return []
  return [
    setMeta(`codex:${n}`, 1),
    ...read(state, codexText(state, n)),
    // Los efectos se calculan después de leer, con la mesa ya actualizada.
    specific('codexEffects', { n, investigator: by }),
  ]
}

// ---------------------------------------------------------------------------
// Resoluciones (pp. 67–68) y epílogo (p. 68)
// ---------------------------------------------------------------------------

export function resolutionMessages(state: GameState, r: number): Message[] {
  const note = (n: string): Message => ({ type: 'RecordNote', note: n })
  const end: Message = {
    type: 'EndScenario',
    outcome: { type: 'resolution', resolution: r },
    told: true,
  }
  // «Si tu Yo fragmentado es derrotado durante este escenario, se vuelve loco.»
  const lost = state.investigators.filter((i) => i.eliminated && !i.resigned && isShatteredSelf(i))
  const insane = lost.map((i): Message => ({ type: 'DriveInvestigatorInsane', investigator: i.id }))
  if (r === 0)
    return [
      ...read(state, 'noResolution'),
      note('hemlockValeInvestigatorsBecameTheTrueFeast'),
      { type: 'KillInvestigators' },
      note('campaignLost'),
      end,
    ]
  const controlled = (resident: ValleyResident) =>
    inPlay(state, RESIDENTS[resident].code) || meta(state, `kept:${resident}`) > 0
  const cross =
    r === 2
      ? []
      : ALL_RESIDENTS.filter(
          (resident) =>
            !crossedOut(state, resident) &&
            (r === 3 ? state.victoryDisplay.includes(enemySide(resident)) : !controlled(resident)),
        )
  const trauma = r === 1 ? 1 : r === 5 ? 3 : 2
  const experience = r === 1 ? 5 : r === 5 ? 2 : 3
  const NOTES: Record<number, string> = {
    1: 'hemlockValeMarquezSacrificedHerself',
    2: 'hemlockValeInvestigatorsSacrificedThemselves',
    3: 'hemlockValeTheValeWasSaved',
    4: 'hemlockValeTheValeBurned',
    5: 'hemlockValeBarelySurvived',
  }
  return [
    ...read(state, `resolution${r}`),
    ...insane,
    ...cross.map((resident): Message => ({ type: 'CrossOutResident', resident })),
    note(NOTES[r]!),
    ...(r === 1
      ? state.investigators.map((i) =>
          specific('removeStoryAsset', { investigator: i.id, code: HEATH.drRosaMarquez }),
        )
      : []),
    ...(r === 2
      ? [{ type: 'KillInvestigators' } as Message]
      : ([
          { type: 'SufferTrauma', physical: trauma, mental: trauma },
          { type: 'EarnExperience', amount: experience, victory: true },
        ] as Message[])),
    note('campaignWon'),
    specific('epilogue', { r }),
    end,
  ]
}

function epilogue(state: GameState, r: number): Message[] {
  const records = Object.values(state.campaignLog?.investigators ?? {})
  const survivors = records.some((i) => !i.killed && !i.insane)
  const level = (resident: ValleyResident) => relationshipLevel(state.campaignLog, resident)
  const both = (...residents: ValleyResident[]) => !residents.some((x) => crossedOut(state, x))
  return [
    ...(survivors
      ? [
          ...(both('leahAtwood', 'simeonAtwood') ? read(state, 'epilogueAtwoods') : []),
          ...(logged(state, 'hemlockValeTheHemlocksMadeATruce') &&
          both('williamHemlock', 'riverHawthorne')
            ? read(state, 'epilogueHemlocks')
            : []),
          ...(level('judithPark') >= 5 && both('judithPark') ? read(state, 'epilogueJudith') : []),
          ...(level('theoPeters') >= 5 && both('theoPeters') ? read(state, 'epilogueTheo') : []),
        ]
      : []),
    ...read(state, `epilogue${r === 1 ? 1 : r === 2 ? 2 : 3}`),
  ]
}

// ---------------------------------------------------------------------------
// Tarjeta de referencia (10651)
// ---------------------------------------------------------------------------

function tokenEffect(state: GameState, token: string, investigator: InvestigatorId): TokenEffect {
  const hard = isHard(state)
  const kind = state.skillTest?.kind
  const target =
    kind?.type === 'fight' || kind?.type === 'evade' ? state.enemies[kind.enemy] : undefined
  const againstEmissary = !!target?.traits?.includes('Emissary')
  // Emisarios Destrozados en su Lugar: al revelar su símbolo, fallas o te atacan.
  const awake = Object.values(state.enemies).filter(
    (e) => e.code === EMISSARY_TOKEN[token] && e.location === here(state, investigator),
  )
  const forced = awake.map((e) => specific('emissaryToken', { enemy: e.id, investigator }))
  const discard: Message = { type: 'DiscardRandomFromHand', investigator, amount: 1 }
  switch (token) {
    case 'skull': {
      const colours = Object.values(state.enemies).filter((e) => e.traits?.includes('Colour'))
      return { modifier: -(hard ? colours.length : Math.min(state.actIndex, 2) + 2) }
    }
    case 'cultist':
      return hard
        ? { modifier: -6, immediate: [discard, ...forced] }
        : { modifier: -4, onFail: [discard], immediate: forced }
    case 'tablet': {
      const [base, instead] = hard ? [-8, -3] : [-5, 0]
      return {
        modifier: base,
        immediate: [
          ask(investigator, 'prompt.chooseEffect', [
            {
              label: 'choice.hemlockVale.doomForModifier',
              params: { n: instead },
              then: [
                { type: 'PlaceDoomOnInvestigator', investigator, amount: 1 },
                { type: 'BoostSkillTest', amount: instead - base },
              ],
            },
            { label: 'choice.hemlockVale.keepModifier', params: { n: base }, then: [] },
          ]),
          ...forced,
        ],
      }
    }
    case 'elderThing':
      return hard
        ? { modifier: -5, autoFail: againstEmissary, immediate: forced }
        : { modifier: -2, revealAnother: againstEmissary, immediate: forced }
  }
  return { modifier: 0 }
}

// ---------------------------------------------------------------------------
// Escenario
// ---------------------------------------------------------------------------

/** En la fase de Enemigos pierden Indiferente en El abismo y en El cruce de caminos. */
const losesAloof = (state: GameState, e: Enemy) =>
  state.phase === 'enemy' &&
  isShattered(e) &&
  (e.location === FATE.theAbyss || e.location === NIGHT_VALE.theCrossroads)

const abyssActs: (string | undefined)[] = [FATE.shatteredMemories, FATE.lostSelf, FATE.fateV1]

registerScenario({
  id: FATE_OF_THE_VALE,
  insteadOfEncounterDraw: (_state, investigator) => [specific('encounterDraw', { investigator })],
  discardEncounterCard: (state, card) =>
    ENCOUNTER.has(card.code) ? onTop(state, [`e:${card.code}`]) : null,
  skillBase: (state, test) => {
    const self = getInvestigator(state, test.investigator)
    return isShatteredSelf(self) && test.skill !== 'resource'
      ? Math.min(5, self.hand.length)
      : undefined
  },
  handSizeModifier: (state, investigator) =>
    isShatteredSelf(getInvestigator(state, investigator)) ? -3 : 0,
  leaveCost: (state, location) =>
    printedCode(location) === ROCK.overgrownTunnel && (state.locations[location]?.clues ?? 0) > 0
      ? 1
      : 0,
  shroudModifier: (state, location) => {
    if (printedCode(location.id) !== ROCK.mineralTunnel || !state.activeTurn) return 0
    const hand = getInvestigator(state, state.activeTurn).hand.length
    return isHard(state) ? hand : Math.min(6, hand)
  },
  enemyStat: (state, e, stat, _source, investigator) =>
    mimicStat(state, e, investigator) +
    (stat === 'fight' ? crystalParasiteFight(state, e) : 0) +
    (stat === 'fight' && e.location === NIGHT_VALE.tadsGeneralStore ? 1 : 0) +
    (stat === 'evade' && e.location === NIGHT_VALE.valeSchoolhouse ? 1 : 0),
  enemyKeyword: (state, e, keyword) =>
    keyword === 'aloof' && losesAloof(state, e) ? false : valeEnemyKeyword(state, e, keyword),
  enemyConnections: (state, location) =>
    state.locations[NIGHT_VALE.theCommons] && location !== NIGHT_VALE.theCommons
      ? [NIGHT_VALE.theCommons]
      : [],
  actAdvanceAllowed: (state) => actCode(state) === FATE.fateV2 && !residentsLeft(state),
  tokenEffect,
  // Actos 1, 2 y 3a (v.I): [rápida] Gasta 1 pista: +2 a esta prueba.
  testOptions: (state, test) =>
    abyssActs.includes(actCode(state)) && spendableClues(state, test.investigator) > 0
      ? [
          {
            key: 'fate:boost',
            investigator: test.investigator,
            label: 'ability.hemlockVale.clueForSkill',
            then: [
              { type: 'SpendClues', investigator: test.investigator, amount: 1 },
              { type: 'BoostSkillTest', amount: 2 },
            ],
          },
        ]
      : [],
  abilities: (state, _self, investigator) => {
    // Bertie, sin controlar: su capacidad [rápida] lleva al códice Ω.
    const bertie = Object.values(state.placedAssets ?? {}).find(
      (a) => a.code === HOLLOW.bertieMusgrave,
    )
    if (
      bertie?.placement.type !== 'location' ||
      bertie.placement.location !== here(state, investigator)
    )
      return []
    const harm = (damage: number, horror: number): Message => ({
      type: 'TakeDamage',
      investigator,
      damage,
      horror,
    })
    return [
      {
        key: 'fate:bertie',
        label: 'ability.hemlockVale.bertieParley',
        actions: 0,
        provokes: false,
        parley: true,
        target: { type: 'placed', id: bertie.id },
        then: [
          ask(investigator, 'prompt.chooseEffect', [
            { label: 'choice.hemlockVale.takeDamage', params: { n: 1 }, then: [harm(1, 0)] },
            { label: 'choice.hemlockVale.takeHorror', params: { n: 1 }, then: [harm(0, 1)] },
          ]),
          { type: 'DrawCards', investigator, amount: 1 },
          specific('codexOmega', { investigator }),
        ],
      },
    ]
  },
  forced: (state, trigger) => {
    if (trigger.type === 'afterSkillTest' && trigger.succeeded)
      return [setMeta(didKey(trigger.kind, trigger.investigator), state.round)]
    if (trigger.type === 'afterEvade')
      return [setMeta(didKey('evade', trigger.investigator), state.round)]
    if (trigger.type === 'enemyPhaseBegins')
      return Object.values(state.enemies)
        .filter((e) => losesAloof(state, e) && !e.exhausted && !e.engagedWith)
        .map((e): Message => ({ type: 'CheckEngagement', location: e.location, enemies: [e.id] }))
    // El abismo: al entrar, si quedan cartas en él, mueres.
    if (
      trigger.type === 'afterMove' &&
      here(state, trigger.investigator) === FATE.theAbyss &&
      abyss(state).length > 0
    )
      return devour(trigger.investigator)
    if (trigger.type === 'investigatorDefeated') return [{ type: 'CheckActObjective' }]
    return []
  },
  reactions: (state, trigger): ReactionOption[] => {
    const act = actCode(state)
    if (trigger.type === 'afterSkillTest') {
      const by = trigger.investigator
      const at = here(state, by)
      if (!trigger.succeeded || at === null) return []
      const target = trigger.enemy ? state.enemies[trigger.enemy] : undefined
      return [
        ...(abyssActs.includes(act) &&
        isNest(at) &&
        state.activeTurn === by &&
        trigger.margin > 0 &&
        abyss(state).length > 0
          ? [
              {
                key: 'fate:reveal',
                investigator: by,
                label: 'ability.hemlockVale.revealAbyss',
                params: { n: trigger.margin },
                then: [specific('revealAbyss', { investigator: by, n: trigger.margin })],
              },
            ]
          : []),
        // El cruce de caminos (v.IV): evitar allí a un Destrozado por 3 o más.
        ...(act === FATE.fateV4 &&
        trigger.kind === 'evade' &&
        trigger.margin >= 3 &&
        target &&
        isShattered(target) &&
        target.location === NIGHT_VALE.theCrossroads &&
        !meta(state, factKey('roadIsClear'))
          ? [
              {
                key: 'fate:road',
                investigator: by,
                label: 'ability.hemlockVale.roadIsClear',
                then: [specific('remember', { fact: 'roadIsClear' })],
              },
            ]
          : []),
      ]
    }
    if (trigger.type === 'afterDiscoverClues' && trigger.last && !meta(state, 'codex:theta')) {
      const by = trigger.investigator
      const marquez = Object.values(state.assets).find((a) => a.code === HEATH.drRosaMarquez)
      if (marquez?.owner !== by || trigger.location !== here(state, by)) return []
      return [
        {
          key: 'fate:theta',
          investigator: by,
          label: 'ability.hemlockVale.codexTheta',
          then: [specific('codexTheta', { investigator: by })],
        },
      ]
    }
    return []
  },
  // Al huir, los Habitantes que controlabas se van contigo (R5).
  assetLeavesPlay: (_state, asset, reason) => {
    const resident = ALL_RESIDENTS.find((r) => RESIDENTS[r].code === asset.code)
    return reason === 'resigned' && resident ? [setMeta(`kept:${resident}`, 1)] : null
  },
  onAllInvestigatorsEliminated: (state) =>
    actCode(state) === FATE.fateV4 && state.investigators.some((i) => i.resigned)
      ? resolutionMessages(state, 5)
      : resolutionMessages(state, 0),
  specific: (state, key, data) => valeSpecific(state, key, data) ?? fateSpecific(state, key, data),
})

export function fateSpecific(
  state: GameState,
  key: string,
  data: Record<string, string | number | boolean>,
): GameState {
  const investigator = String(data.investigator ?? '')
  const location = String(data.location ?? '')
  switch (key) {
    case 'shatter':
      return shatter(state)
    case 'createAbyss':
      return createAbyss(state)
    case 'chooseStart':
      return chooseStart(state)
    case 'encounterDraw':
      return encounterDraw(state, investigator)
    case 'revealAbyss':
      return revealBottom(
        state,
        actCode(state) === FATE.fateV1 ? 'enemies' : 'lair',
        investigator,
        Number(data.n),
      )
    case 'revealed':
      return resolveRevealed(state, data)
    case 'returnRevealed': {
      const cards = String(data.cards).split(';').filter(Boolean)
      return data.ordered ? onTop(state, cards) : shuffledOnTop(state, cards)
    }
    case 'drawCard':
      return drawAbyssCard(state, String(data.by), String(data.card))
    case 'toTop':
      return onTop(state, [String(data.card)])
    case 'putCave':
      return putCave(state, String(data.cave), String(data.nest))
    case 'findCave': {
      const cave = String(data.cave)
      const found = shuffled(state, without(abyss(state), `l:${cave}`))
      return placeCave(found, investigator, cave, true)
    }
    case 'searchAbyss': {
      const cards = [...new Set(abyss(state))]
      return cards.length
        ? push(
            state,
            ask(
              investigator,
              'prompt.hemlockVale.drawFromAbyss',
              cards.map((card) => ({
                label: 'choice.card',
                params: { card: shown(card) },
                then: [specific('found', { investigator, card })],
              })),
            ),
          )
        : state
    }
    case 'found': {
      const card = String(data.card)
      return push(
        shuffled(state, without(abyss(state), card)),
        revealed('draw', investigator, [card]),
      )
    }
    case 'dissolve': {
      const self = getInvestigator(state, investigator)
      if (self.eliminated) return state
      const horror = data.kind === 'horror'
      return push(
        state,
        ask(investigator, 'prompt.chooseEffect', [
          {
            label: horror ? 'choice.hemlockVale.takeHorror' : 'choice.hemlockVale.takeDamage',
            params: { n: 1 },
            then: [
              {
                type: 'TakeDamage',
                investigator,
                damage: horror ? 0 : 1,
                horror: horror ? 1 : 0,
              },
            ],
          },
          ...(self.deck.length
            ? [
                {
                  label: 'choice.hemlockVale.topCardToAbyss',
                  then: [specific('topCardToAbyss', { investigator })],
                },
              ]
            : []),
        ]),
      )
    }
    case 'topCardToAbyss': {
      const [card, ...deck] = getInvestigator(state, investigator).deck
      return card
        ? shuffled(
            updateInvestigator(state, investigator, (i) => ({ ...i, deck })),
            [...abyss(state), `p:${investigator}:${card}`],
          )
        : state
    }
    case 'sublimation': {
      const points = meta(state, 'sublimation') + 1
      const [following] = state.queue
      const last = following?.type !== 'ScenarioSpecific' || following.key !== 'sublimation'
      const next = withMeta(state, { sublimation: points })
      return last ? push(next, sublimationChoice(next, investigator, points)) : next
    }
    case 'fragmentation':
      return push(state, fragmentationChoice(state, investigator))
    case 'euphoria':
      return push(state, ...euphoriaChoice(state, investigator, !!data.failed))
    case 'nearestEmissary':
      return push(state, ...nearestEmissaryAttacks(state, investigator))
    case 'handToAbyss': {
      const hand = [...new Set(getInvestigator(state, investigator).hand)]
      const left = Number(data.left)
      return left > 0 && hand.length
        ? push(
            state,
            ask(
              investigator,
              'prompt.hemlockVale.handToAbyss',
              hand.map((card) => ({
                label: 'choice.card',
                params: { card },
                then: [
                  specific('cardToAbyss', { investigator, card }),
                  specific('handToAbyss', { investigator, left: left - 1 }),
                ],
              })),
            ),
          )
        : state
    }
    case 'cardToAbyss': {
      const card = String(data.card)
      return onTop(
        updateInvestigator(state, investigator, (i) => ({ ...i, hand: without(i.hand, card) })),
        [`p:${investigator}:${card}`],
      )
    }
    case 'assetToAbyss': {
      const asset = state.assets[String(data.asset)]
      return asset
        ? push(
            state,
            { type: 'RemoveAssetFromGame', asset: asset.id },
            specific('assetInAbyss', {
              asset: asset.id,
              card: `p:${asset.originalOwner ?? asset.owner}:${asset.code}`,
            }),
          )
        : state
    }
    case 'assetInAbyss':
      return state.assets[String(data.asset)] ? state : onTop(state, [String(data.card)])
    case 'doubleIcons': {
      const test = state.skillTest
      if (!test) return state
      return {
        ...state,
        skillTest: {
          ...test,
          usedAbilities: [...(test.usedAbilities ?? []), 'shattered:double'],
          committed: test.committed.map((c, n) =>
            n === Number(data.index) ? { ...c, iconMultiplier: (c.iconMultiplier ?? 1) * 2 } : c,
          ),
        },
      }
    }
    case 'emissaryToken': {
      const e = state.enemies[String(data.enemy)]
      return e
        ? push(
            state,
            ask(investigator, 'prompt.chooseEffect', [
              { label: 'choice.hemlockVale.failTest', then: [{ type: 'ForceSkillTestFailure' }] },
              {
                label: 'choice.hemlockVale.enemyAttacks',
                params: { card: e.code },
                then: [{ type: 'EnemyAttack', enemy: e.id, investigator, exhaustAfter: false }],
              },
            ]),
          )
        : state
    }
    // ----- Actos e interludio -----
    case 'exNihilo':
      return exNihilo(state)
    case 'fillAbyss':
      return shuffled(state, [
        ...abyss(state),
        ...ALL_RESIDENTS.filter((r) => crossedOut(state, r)).map((r) => `r:${r}`),
        ...CAVES.map((c) => `l:${c.id}`),
      ])
    case 'chooseResident': {
      const options = setAsideResidents(state).filter(
        (r) => relationshipLevel(state.campaignLog, r) >= 4,
      )
      return options.length && !getInvestigator(state, investigator).eliminated
        ? push(
            state,
            ask(investigator, 'prompt.hemlockVale.chooseResidentAlly', [
              ...options.map((r): Choice => ({
                label: 'choice.card',
                params: { card: RESIDENTS[r].code },
                then: [
                  {
                    type: 'PutAssetIntoPlay',
                    investigator,
                    code: RESIDENTS[r].code,
                    noSlot: true,
                  },
                ],
              })),
              skip,
            ]),
          )
        : state
    }
    // Un códice marcado puede volver a activarse durante un acto distinto.
    case 'newAct':
      return withMeta(
        state,
        Object.fromEntries(['theta', 2, 3, 4, 5, 6, 7, 8].map((n) => [`codex:${n}`, 0])),
      )
    case 'lostSelf':
      return push(
        {
          ...state,
          investigators: state.investigators.map((i) => (i.eliminated ? i : { ...i, clues: 0 })),
        },
        ask(
          lead(state),
          'prompt.hemlockVale.fateOfTheVale',
          FATE_CHOICES.filter((c) => c.available(state)).map((c) => ({
            label: `choice.hemlockVale.fate.${c.key}`,
            then: [specific('startFate', { act: c.act })],
          })),
        ),
      )
    case 'startFate':
      return startFate(state, String(data.act))
    case 'underControl':
      return putUnderControl(state, String(data.code))
    case 'relocate': {
      const e = state.enemies[String(data.enemy)]
      return e
        ? {
            ...state,
            enemies: { ...state.enemies, [e.id]: { ...e, location, engagedWith: null } },
          }
        : state
    }
    case 'abyssEmissary': {
      const e = emissaries(state).find((x) => emissaryKey(x) === 'abyss')
      return e ? push(state, ...place(state, e, location)) : state
    }
    case 'scatterResidents':
      return scatterResidents(state, !!data.beneath)
    case 'scatterEmissaries':
      return scatterEmissaries(state)
    case 'placeResident': {
      const free = Object.values(NIGHT_VALE).filter(
        (l) =>
          l !== NIGHT_VALE.theCrossroads &&
          !Object.values(state.enemies).some((e) => e.location === l),
      )
      const code = String(data.code)
      return push(
        state,
        ask(
          lead(state),
          'prompt.hemlockVale.placeResident',
          free.map((l) => ({
            label: 'choice.hemlockVale.placeResidentAt',
            params: { card: code, location: state.locations[l]!.name },
            target: { type: 'location', id: l },
            then: [spawnResident(code, l, null)],
          })),
        ),
      )
    }
    case 'adNihilum': {
      const shard = inPlay(state, RAIL.prismaticShard)
      return push(
        state,
        ...(shard
          ? [
              ask(lead(state), 'prompt.hemlockVale.adNihilum', [
                {
                  label: 'choice.hemlockVale.marquezPlan',
                  then: [specific('resolution', { r: 1 })],
                },
                {
                  label: 'choice.hemlockVale.doItOurselves',
                  then: [specific('resolution', { r: 2 })],
                },
              ]),
            ]
          : [specific('resolution', { r: 1 })]),
      )
    }
    case 'rescue':
      return rescue(state, investigator, location)
    case 'kindleExtra':
      return kindleExtra(state, investigator, Number(data.amount), location)
    case 'kindle':
      return kindle(state, location, Number(data.amount))
    case 'burn': {
      const at = state.setAside.findIndex((c) => c.code === VALE_CODES.fire)
      const card = state.setAside[at]
      const spot = state.locations[location]
      // Pensión (Noche) y River: la carta robada puede ganar Oleada, venga de donde venga.
      const surge = card ? drawSurge(state, investigator, card.kind) : undefined
      return card && spot
        ? push(
            {
              ...withMeta(state, surge!.meta),
              setAside: state.setAside.filter((_, n) => n !== at),
              locations: { ...state.locations, [location]: { ...spot, resources: 0 } },
            },
            { type: 'ResolveEncounterCard', investigator, card, ...surge!.gains },
          )
        : state
    }
    case 'remember': {
      const fact = data.fact as Fact
      if (actCode(state) !== FATE.fateV4 || !FACTS.includes(fact) || meta(state, factKey(fact)))
        return state
      return push(withMeta(state, { [factKey(fact)]: 1 }), {
        type: 'Log',
        key: `log.hemlockVale.${fact}`,
      })
    }
    case 'payToSucceed':
      return push(state, ...payToSucceed(state, investigator, String(data.heal), data.fact as Fact))
    case 'schoolhouseHeal':
      return push(state, ...schoolhouseHeal(state, investigator, location))
    // ----- Códice -----
    case 'codex':
      return push(state, ...fateCodex(state, Number(data.n), investigator))
    case 'codexEffects':
      return push(state, ...codexEffects(state, Number(data.n), investigator))
    case 'codexResident': {
      const [code, ...rest] = beneath(state, location)
      return code
        ? push(
            withMeta(state, { [beneathKey(location)]: rest.join(';') }),
            spawnResident(code, location, null, true),
          )
        : state
    }
    case 'codexTheta': {
      const act = actCode(state)
      const next = push(
        withMeta(state, { 'codex:theta': 1 }),
        ...read(
          state,
          act === FATE.shatteredMemories
            ? 'codexTheta1'
            : act === FATE.fateV1
              ? 'codexThetaEnd'
              : 'codexTheta',
        ),
        ...(act === FATE.shatteredMemories
          ? [specific('thetaReveal', { investigator })]
          : eachClue(state)),
      )
      return next
    }
    case 'thetaReveal':
      return revealBottom(state, 'theta', investigator, 6)
    case 'codexOmega': {
      const placed = Object.values(state.placedAssets ?? {}).find(
        (a) => a.code === HOLLOW.bertieMusgrave,
      )
      return placed && !getInvestigator(state, investigator).eliminated
        ? push(
            state,
            ...read(state, 'codexOmega'),
            { type: 'TakeControlOfPlaced', placed: placed.id, investigator, noSlot: true },
            specific('remember', { fact: 'bertieIsFleeing' }),
          )
        : state
    }
    case 'fetch':
    case 'toHand': {
      const code = String(data.code)
      const zone = String(data.zone)
      const taken =
        zone === 'abyss'
          ? setAbyss(state, without(abyss(state), `p:${investigator}:${code}`))
          : updateInvestigator(state, investigator, (i) => ({
              ...i,
              ...(zone === 'deck' ? { deck: without(i.deck, code) } : {}),
              ...(zone === 'discard' ? { discard: without(i.discard, code) } : {}),
              ...(zone === 'hand' ? { hand: without(i.hand, code) } : {}),
            }))
      return push(
        updateInvestigator(taken, investigator, (i) => ({ ...i, hand: [...i.hand, code] })),
        { type: 'ShuffleDeck', investigator },
        ...(key === 'fetch' && zone === 'abyss' ? [specific('shuffleAbyss')] : []),
      )
    }
    case 'shuffleAbyss':
      return shuffled(state, abyss(state))
    // ----- Final -----
    case 'resolution':
      return push(state, ...resolutionMessages(state, Number(data.r)))
    case 'epilogue':
      return push(state, ...epilogue(state, Number(data.r)))
    case 'removeStoryAsset':
      return removeStoryAsset(state, investigator, String(data.code))
    // ----- Cartas de otros conjuntos -----
    case 'removeDiscarded': {
      const card = `e:${String(data.code)}`
      return setAbyss(state, without(abyss(state), card))
    }
    case 'empyreanNight':
      return push(state, ...empyreanNight(state, investigator))
    case 'empyreanTest':
      return push(state, ...empyreanTest(state, investigator))
  }
  return state
}
