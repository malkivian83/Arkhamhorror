/**
 * Cartas de El destino del Valle (10651–10674) y Lugares de El Valle por su cara de Noche
 * (10705b–10712b). El abismo y las reglas del escenario están en `fate-of-the-vale.ts`.
 */
import {
  activeInvestigators,
  distancesFrom,
  getInvestigator,
  playerCardBehavior,
  playerCardDef,
  registerEnemy,
  registerInvestigator,
  registerLocation,
  registerPlayerCard,
  registerPlayerCards,
  registerTreachery,
  spendableClues,
  type AbilityOption,
  type Asset,
  type Choice,
  type Enemy,
  type EnemyCard,
  type GameState,
  type InvestigatorId,
  type LocationCard,
  type LocationId,
  type Message,
  type SkillType,
} from '@lcg/engine'
import { alliesAt, copies, effectTest, enemy, treachery } from '../scenario-helpers'
import { VALE, valeDayLocations } from './vale-locations'

export const FATE = {
  reference: '10651',
  theSilence: '10652',
  theMiasma: '10653',
  theSpiral: '10654',
  shatteredMemories: '10655',
  lostSelf: '10656',
  fateV1: '10657',
  fateV2: '10658',
  fateV3: '10659',
  fateV4: '10660',
  shatteredSelf: '10661',
  oldMemory: '10661b',
  nestFight: '10666',
  nestEvade: '10667',
  nestInvestigate: '10668',
  nestSearch: '10669',
  theAbyss: '10670',
  crystalMimic: '10671',
  sublimation: '10672',
  fragmentation: '10673',
  euphoria: '10674',
} as const

export const meta = (state: GameState, key: string) => Number(state.scenarioMeta?.[key] ?? 0)
export const setMeta = (key: string, value: number): Message => ({
  type: 'SetScenarioMeta',
  key,
  value,
})
export const specific = (
  key: string,
  data: Record<string, string | number | boolean> = {},
): Message => ({ type: 'ScenarioSpecific', key, data })
export const ask = (investigator: InvestigatorId, prompt: string, choices: Choice[]): Message => ({
  type: 'Ask',
  investigator,
  question: { kind: 'chooseOne', prompt, choices },
})
export const skip: Choice = { label: 'choice.skip', then: [] }
export const here = (state: GameState, investigator: InvestigatorId) =>
  getInvestigator(state, investigator).location
/** [per_investigator]: los que empezaron la partida. */
export const perInvestigator = (state: GameState) => state.investigators.length
export const actCode = (state: GameState) => state.acts[state.actIndex]?.code
export const groupClues = (state: GameState) =>
  activeInvestigators(state).reduce((n, i) => n + spendableClues(state, i.id), 0)
const traitOf = (e: Enemy, trait: string) => !!e.traits?.includes(trait)
export const isShattered = (e: Enemy) => traitOf(e, 'Shattered')

export const chooseLocation = (
  state: GameState,
  investigator: InvestigatorId,
  options: LocationId[],
  then: (l: LocationId) => Message[],
): Message[] =>
  options.length <= 1
    ? options.flatMap(then)
    : [
        ask(
          investigator,
          'prompt.chooseLocation',
          options.map((l) => ({
            label: 'choice.location',
            params: { location: state.locations[l]!.name },
            target: { type: 'location', id: l },
            then: then(l),
          })),
        ),
      ]
export const chooseOneEnemy = (
  investigator: InvestigatorId,
  enemies: Enemy[],
  then: (e: Enemy) => Message[],
): Message[] =>
  enemies.length <= 1
    ? enemies.flatMap(then)
    : [
        ask(
          investigator,
          'prompt.chooseEnemy',
          enemies.map((e) => ({
            // Los cuatro Emisarios comparten nombre: se distinguen por su carta.
            label: 'choice.card',
            params: { card: e.code },
            target: { type: 'enemy', id: e.id },
            then: then(e),
          })),
        ),
      ]

// ---------------------------------------------------------------------------
// Emisario cósmico
// ---------------------------------------------------------------------------

export type EmissaryKey = 'abyss' | 'miasma' | 'brilliance' | 'phantasm'
/** En formación, en el sentido de las agujas del reloj desde arriba (p. 63). */
export const FORMATION: EmissaryKey[] = ['abyss', 'miasma', 'brilliance', 'phantasm']
const EMISSARY_CODE: Record<EmissaryKey, string> = {
  abyss: '10662',
  phantasm: '10663',
  miasma: '10664',
  brilliance: '10665',
}

const emissary = (
  key: EmissaryKey,
  side: 'a' | 'b',
  stats: [fight: number, evade: number, damage: number, horror: number],
  keywords: EnemyCard['keywords'],
  rest: Partial<EnemyCard> = {},
): EnemyCard =>
  enemy({
    code: `${EMISSARY_CODE[key]}${side}`,
    name: 'Cosmic Emissary',
    traits: ['Emissary', side === 'a' ? 'Colour' : 'Shattered', 'Elite'],
    fight: stats[0],
    evade: stats[1],
    damage: stats[2],
    horror: stats[3],
    health: side === 'a' ? 0 : 10,
    keywords,
    noOpportunityAttacks: side === 'a',
    ...rest,
  })

export const colourSide: Record<EmissaryKey, EnemyCard> = {
  abyss: emissary('abyss', 'a', [4, 4, 0, 2], ['massive']),
  phantasm: emissary('phantasm', 'a', [2, 4, 1, 1], ['massive', 'retaliate']),
  miasma: emissary('miasma', 'a', [4, 2, 2, 0], ['massive', 'alert']),
  brilliance: emissary('brilliance', 'a', [3, 3, 1, 1], ['massive']),
}
const prey = (skill: SkillType): Partial<EnemyCard> => ({
  prey: { type: 'highestSkill', skill },
  victory: 1,
})
export const shatteredSide: Record<EmissaryKey, EnemyCard> = {
  abyss: emissary('abyss', 'b', [4, 4, 1, 1], ['massive'], { victory: 5 }),
  phantasm: emissary(
    'phantasm',
    'b',
    [2, 4, 0, 3],
    ['aloof', 'hunter', 'retaliate'],
    prey('combat'),
  ),
  miasma: emissary('miasma', 'b', [4, 2, 3, 0], ['aloof', 'hunter', 'alert'], prey('agility')),
  brilliance: emissary(
    'brilliance',
    'b',
    [3, 3, 2, 2],
    ['aloof', 'elusive', 'hunter'],
    prey('willpower'),
  ),
}
export const emissaryKey = (e: Enemy): EmissaryKey | undefined =>
  FORMATION.find((key) => e.code.startsWith(EMISSARY_CODE[key]))
export const emissaries = (state: GameState) =>
  Object.values(state.enemies).filter((e) => traitOf(e, 'Emissary'))

/** Símbolo cuya ficha despierta a cada Emisario por su lado Destrozado. */
export const EMISSARY_TOKEN: Record<string, string> = {
  elderThing: shatteredSide.phantasm.code,
  cultist: shatteredSide.miasma.code,
  tablet: shatteredSide.brilliance.code,
}

for (const key of FORMATION)
  registerEnemy({
    code: colourSide[key].code,
    // Sin salud: no recibe daño. Combatirlo o evitarlo con éxito le impide atacar esta ronda.
    damageTaken: (state, self) => {
      const test = state.skillTest
      return {
        amount: 0,
        ...(test?.kind.type === 'fight' && test.kind.enemy === self.id
          ? { then: [{ type: 'EnemySkipsAttacks', enemy: self.id }] }
          : {}),
      }
    },
    insteadOfExhausting: (_state, self) => [{ type: 'EnemySkipsAttacks', enemy: self.id }],
  })
registerEnemy({
  code: shatteredSide.abyss.code,
  healthModifier: (state) => 2 * perInvestigator(state),
  // Al ser derrotado: cada investigador, [willpower] (100) o es devorado.
  forced: (state, trigger, self) =>
    trigger.type === 'enemyDefeated' && trigger.enemy.id === self.id
      ? activeInvestigators(state).map((i) =>
          effectTest(i.id, 'Cosmic Emissary', 'willpower', 100, { onFail: devour(i.id) }),
        )
      : [],
})
for (const key of ['phantasm', 'miasma', 'brilliance'] as const)
  registerEnemy({ code: shatteredSide[key].code })

/** «Es devorado»: muere y queda eliminado. */
export const devour = (investigator: InvestigatorId): Message[] => [
  { type: 'KillInvestigators', investigator },
  { type: 'DefeatInvestigator', investigator },
]

/** El Emisario más cercano te ataca, aunque no esté en tu Lugar. */
export function nearestEmissaryAttacks(state: GameState, investigator: InvestigatorId): Message[] {
  const at = here(state, investigator)
  const distances = at === null ? new Map<string, number>() : distancesFrom(state, at)
  const all = emissaries(state)
  const distance = (e: Enemy) => distances.get(e.location) ?? Infinity
  const best = Math.min(...all.map(distance))
  return chooseOneEnemy(
    investigator,
    all.filter((e) => distance(e) === best),
    (e) => [{ type: 'EnemyAttack', enemy: e.id, investigator, exhaustAfter: false }],
  )
}

// ---------------------------------------------------------------------------
// Conjunto El destino del Valle
// ---------------------------------------------------------------------------

export const crystalMimic: EnemyCard = enemy({
  code: FATE.crystalMimic,
  name: 'Crystal Mimic',
  traits: ['Humanoid', 'Colour'],
  fight: 6,
  health: 5,
  evade: 6,
  damage: 1,
  horror: 1,
  keywords: ['elusive', 'hunter'],
})
registerEnemy({
  code: FATE.crystalMimic,
  forced: (_state, trigger, self) =>
    trigger.type === 'afterEnemyAttack' && trigger.enemy === self.id
      ? [{ type: 'DiscardRandomFromHand', investigator: trigger.investigator, amount: 1 }]
      : [],
})
/** X del Mímico: las cartas en la mano de quien lo combate o evita; si no, 6 (impreso). */
export function mimicStat(state: GameState, e: Enemy, investigator?: InvestigatorId): number {
  if (e.code !== FATE.crystalMimic) return 0
  const test = state.skillTest
  const by =
    test && (test.kind.type === 'fight' || test.kind.type === 'evade') && test.kind.enemy === e.id
      ? test.investigator
      : investigator
  return by ? getInvestigator(state, by).hand.length - 6 : 0
}

const t = (code: string, name: string, trait: string) =>
  treachery({ code, name, traits: [trait], keywords: [] })
export const fateDeck = [
  ...copies(crystalMimic, 2),
  ...copies(t(FATE.sublimation, 'Sublimation', 'Power'), 2),
  ...copies(t(FATE.fragmentation, 'Fragmentation', 'Power'), 2),
  ...copies(t(FATE.euphoria, 'Euphoria', 'Terror'), 2),
]

/** Apoyos que pueden acabar en El abismo (los Permanentes no abandonan el juego). */
const movableAssets = (state: GameState, investigator: InvestigatorId): Asset[] =>
  Object.values(state.assets).filter(
    (a) => a.owner === investigator && !playerCardBehavior(a.code)?.permanent,
  )
const costOf = (a: Asset) => {
  const cost = playerCardDef(a.code)?.cost
  return typeof cost === 'number' ? cost : null
}
const assetChoice = (a: Asset): Choice => ({
  label: 'choice.hemlockVale.assetToAbyss',
  params: { card: a.code },
  target: { type: 'asset', id: a.id },
  then: [specific('assetToAbyss', { asset: a.id })],
})
const attackChoice = (investigator: InvestigatorId): Choice => ({
  label: 'choice.hemlockVale.nearestEmissary',
  then: [specific('nearestEmissary', { investigator })],
})

registerTreachery({
  code: FATE.sublimation,
  revelation: (_state, investigator) => [
    effectTest(investigator, 'Sublimation', 'willpower', 4, {
      onFail: [setMeta('sublimation', 0)],
      onFailEach: [specific('sublimation', { investigator })],
    }),
  ],
})
/** `points`: puntos por los que se ha fallado, contados uno a uno. */
export const sublimationChoice = (
  state: GameState,
  investigator: InvestigatorId,
  points: number,
): Message => {
  const hand = getInvestigator(state, investigator).hand.length
  return ask(investigator, 'prompt.chooseEffect', [
    ...(hand > 0
      ? [
          {
            label: 'choice.hemlockVale.handToAbyss',
            params: { n: Math.min(points, hand) },
            then: [specific('handToAbyss', { investigator, left: Math.min(points, hand) })],
          },
        ]
      : []),
    attackChoice(investigator),
  ])
}

registerTreachery({
  code: FATE.fragmentation,
  revelation: (_state, investigator) => [
    effectTest(investigator, 'Fragmentation', 'agility', 4, {
      onFail: [specific('fragmentation', { investigator })],
    }),
  ],
})
export const fragmentationChoice = (state: GameState, investigator: InvestigatorId): Message => {
  const priced = movableAssets(state, investigator).filter((a) => costOf(a) !== null)
  const highest = Math.max(...priced.map((a) => costOf(a)!))
  return ask(investigator, 'prompt.chooseEffect', [
    ...priced.filter((a) => costOf(a) === highest).map(assetChoice),
    attackChoice(investigator),
  ])
}

registerTreachery({
  code: FATE.euphoria,
  revelation: (_state, investigator) => [
    effectTest(investigator, 'Euphoria', 'intellect', 4, {
      onSuccess: [specific('euphoria', { investigator })],
      onFail: [
        { type: 'TakeDamage', investigator, damage: 0, horror: 2 },
        specific('euphoria', { investigator, failed: true }),
      ],
    }),
  ],
})
export function euphoriaChoice(
  state: GameState,
  investigator: InvestigatorId,
  failed: boolean,
): Message[] {
  const assets = movableAssets(state, investigator)
    .filter((a) => !playerCardDef(a.code)?.story)
    .map(assetChoice)
  const choices: Choice[] = failed
    ? assets
    : [
        {
          label: 'choice.hemlockVale.takeHorror',
          params: { n: 2 },
          then: [{ type: 'TakeDamage', investigator, damage: 0, horror: 2 }],
        },
        ...assets,
      ]
  return choices.length ? [ask(investigator, 'prompt.chooseEffect', choices)] : []
}

// ---------------------------------------------------------------------------
// Yo fragmentado / Viejo recuerdo
// ---------------------------------------------------------------------------

registerPlayerCards([
  {
    code: FATE.oldMemory,
    name: 'Old Memory',
    story: true,
    type: 'asset',
    class: 'neutral',
    traits: ['Condition', 'Innate'],
  },
])
// Su [reaction] la ofrece el escenario al revelar o robar cartas de El abismo.
registerPlayerCard({ code: FATE.oldMemory })

registerInvestigator({
  code: FATE.shatteredSelf,
  // Tras comprometer una carta en tu prueba: duplica sus iconos (una vez por prueba).
  reactions: (state, trigger, self) => {
    if (trigger.type !== 'afterCommit' || trigger.by !== self.id || trigger.tester !== self.id)
      return []
    const test = state.skillTest
    if (!test || test.usedAbilities?.includes('shattered:double')) return []
    const index = test.committed.findLastIndex((c) => c.by === self.id)
    const card = test.committed[index]
    return card
      ? [
          {
            key: `${self.id}:shattered`,
            investigator: self.id,
            label: 'ability.hemlockVale.doubleIcons',
            params: { card: card.code },
            then: [specific('doubleIcons', { index })],
          },
        ]
      : []
  },
  elderSign: (_state, self) => ({
    modifier: 2,
    immediate: [
      ask(self.id, 'prompt.chooseEffect', [
        {
          label: 'choice.drawCards',
          params: { n: 1 },
          then: [{ type: 'DrawCards', investigator: self.id, amount: 1 }],
        },
        skip,
      ]),
    ],
  }),
})

// ---------------------------------------------------------------------------
// Nidos de espejos y El abismo
// ---------------------------------------------------------------------------

export const NESTS = [FATE.nestFight, FATE.nestEvade, FATE.nestInvestigate, FATE.nestSearch]
/** Arriba, derecha, abajo e izquierda: el mismo orden que la formación del Emisario. */
export const NEST_AT: [number, number][] = [
  [2, 1],
  [3, 2],
  [2, 3],
  [1, 2],
]
export const mirrorNests = (order: string[]): LocationCard[] =>
  order.map((id, n) => ({
    id,
    name: 'Mirror Nest',
    shroud: 3,
    clueValue: 2,
    cluesPerInvestigator: true,
    connections: [order[(n + 1) % 4]!, order[(n + 3) % 4]!],
    position: NEST_AT[n]!,
  }))
export const abyssLocation: LocationCard = {
  id: FATE.theAbyss,
  name: 'The Abyss',
  shroud: 5,
  clueValue: 2,
  cluesPerInvestigator: true,
  connections: [],
  position: [2, 2],
}

/** Qué hay que haber superado esta ronda para no pagar al terminar el turno. */
const NEST_TEST: Record<string, string | null> = {
  [FATE.nestFight]: 'fight',
  [FATE.nestEvade]: 'evade',
  [FATE.nestInvestigate]: 'investigate',
  [FATE.nestSearch]: null,
}
export const didKey = (kind: string, investigator: InvestigatorId) => `did:${kind}:${investigator}`
for (const [code, kind] of Object.entries(NEST_TEST))
  registerLocation({
    code,
    forced: (state, trigger, self) => {
      if (trigger.type !== 'turnEnds' || here(state, trigger.investigator) !== self.id) return []
      const investigator = trigger.investigator
      const discard: Message = { type: 'DiscardRandomFromHand', investigator, amount: 1 }
      if (kind === null) return [discard]
      if (meta(state, didKey(kind, investigator)) === state.round) return []
      const { clues, hand } = getInvestigator(state, investigator)
      const choices: Choice[] = [
        ...(clues > 0
          ? [
              {
                label: 'choice.placeClue',
                then: [{ type: 'PlaceCluesOnLocation', investigator, amount: 1 } as Message],
              },
            ]
          : []),
        ...(hand.length ? [{ label: 'choice.hemlockVale.discardRandom', then: [discard] }] : []),
      ]
      return choices.length ? [ask(investigator, 'prompt.chooseEffect', choices)] : []
    },
    ...(kind === null
      ? {
          abilities: (state, self) => {
            const cost = 7 * perInvestigator(state)
            return groupClues(state) >= cost && state.scenarioMeta?.abyss
              ? [
                  {
                    key: `${self.id}:search:${state.actIndex}`,
                    label: 'ability.hemlockVale.searchAbyss',
                    params: { n: cost },
                    actions: 1,
                    provokes: true,
                    limit: { per: 'game', group: true },
                    target: { type: 'location', id: self.id },
                    costs: [{ type: 'SpendGroupClues', amount: cost }],
                    then: [specific('searchAbyss', { investigator: state.activeTurn ?? '' })],
                  } satisfies AbilityOption,
                ]
              : []
          },
        }
      : {}),
  })

// ---------------------------------------------------------------------------
// Lugares de El Valle, cara de Noche
// ---------------------------------------------------------------------------

/** Código de la cara de Noche de un Lugar de El Valle. */
export const night = (dayCode: string) => dayCode.replace(/a$/, 'b')
export const NIGHT_VALE = {
  boardingHouse: night(VALE.boardingHouse),
  theCrossroads: night(VALE.theCrossroads),
  hemlockChapel: night(VALE.hemlockChapel),
  theOldMill: night(VALE.theOldMill),
  theAtwoodHouse: night(VALE.theAtwoodHouse),
  tadsGeneralStore: night(VALE.tadsGeneralStore),
  valeSchoolhouse: night(VALE.valeSchoolhouse),
  theCommons: night(VALE.theCommons),
} as const
const NIGHT_STATS: Record<string, [shroud: number, clues: number]> = {
  [NIGHT_VALE.boardingHouse]: [3, 1],
  [NIGHT_VALE.theCrossroads]: [2, 2],
  [NIGHT_VALE.hemlockChapel]: [4, 1],
  [NIGHT_VALE.theOldMill]: [4, 1],
  [NIGHT_VALE.theAtwoodHouse]: [3, 1],
  [NIGHT_VALE.tadsGeneralStore]: [4, 0],
  [NIGHT_VALE.valeSchoolhouse]: [4, 0],
  [NIGHT_VALE.theCommons]: [2, 1],
}
export const valeNightLocations: LocationCard[] = valeDayLocations.map((l) => {
  const id = night(l.id)
  const [shroud, clueValue] = NIGHT_STATS[id]!
  return { ...l, id, shroud, clueValue, cluesPerInvestigator: true }
})

/** Lo que hay que recordar para huir del Valle (acto 3a, v.IV). */
export const FACTS = [
  'gas',
  'theosTruck',
  'roadIsClear',
  'surveyNotes',
  'bertieIsFleeing',
  'samples',
] as const
export type Fact = (typeof FACTS)[number]
export const factKey = (fact: Fact) => `hemlockVale_${fact}`
export const factsRemembered = (state: GameState) =>
  FACTS.filter((fact) => meta(state, factKey(fact))).length
const remember = (fact: Fact): Message => specific('remember', { fact })

const nightAbility = (
  self: { id: LocationId },
  key: string,
  label: string,
  then: Message[],
  rest: Partial<AbilityOption> = {},
): AbilityOption => ({
  key: `${self.id}:${key}`,
  label: `ability.hemlockVale.${label}`,
  actions: 1,
  provokes: true,
  target: { type: 'location', id: self.id },
  then,
  ...rest,
})
/** Pruebas encadenadas: cada una solo si se supera la anterior. */
const chain = (
  investigator: InvestigatorId,
  name: string,
  steps: [SkillType, number][],
  then: Message[],
): Message[] =>
  steps.reduceRight<Message[]>(
    (rest, [skill, difficulty]) => [
      effectTest(investigator, name, skill, difficulty, { onSuccess: rest }),
    ],
    then,
  )

registerLocation({
  code: NIGHT_VALE.boardingHouse,
  abilities: (_state, self, investigator) => [
    nightAbility(
      self,
      'gas',
      'nightBoardingHouse',
      chain(
        investigator,
        'Boarding House',
        [
          ['willpower', 3],
          ['agility', 2],
          ['combat', 1],
        ],
        [{ type: 'DrawCards', investigator, amount: 3 }, remember('gas')],
      ),
    ),
  ],
})
registerLocation({
  code: NIGHT_VALE.theCommons,
  abilities: (_state, self, investigator) => [
    nightAbility(
      self,
      'truck',
      'nightCommons',
      chain(
        investigator,
        'The Commons',
        [
          ['intellect', 3],
          ['combat', 2],
          ['agility', 1],
        ],
        [{ type: 'GainResources', investigator, amount: 5 }, remember('theosTruck')],
      ),
    ),
  ],
})
for (const [code, name, skill, heal, fact, label] of [
  [NIGHT_VALE.theOldMill, 'The Old Mill', 'agility', 'damage', 'samples', 'nightOldMill'],
  [
    NIGHT_VALE.theAtwoodHouse,
    'The Atwood House',
    'willpower',
    'horror',
    'surveyNotes',
    'nightAtwoodHouse',
  ],
] as const)
  registerLocation({
    code,
    abilities: (_state, self, investigator) => {
      const success: Message[] = [
        {
          type: 'Heal',
          investigator,
          damage: heal === 'damage' ? 2 : 0,
          horror: heal === 'horror' ? 2 : 0,
        },
        remember(fact),
      ]
      return [
        nightAbility(self, 'test', label, [
          effectTest(investigator, name, skill, 8, {
            onSuccess: success,
            onFail: [specific('payToSucceed', { investigator, heal, fact })],
          }),
        ]),
      ]
    },
    // Casa Atwood: tras fallar una prueba mientras la investigas, 1 horror.
    ...(code === NIGHT_VALE.theAtwoodHouse
      ? {
          forced: (_state, trigger, self) =>
            trigger.type === 'afterSkillTest' &&
            trigger.kind === 'investigate' &&
            !trigger.succeeded &&
            trigger.location === self.id
              ? [{ type: 'TakeDamage', investigator: trigger.investigator, damage: 0, horror: 1 }]
              : [],
        }
      : {}),
  })
/** Tras fallar, se pueden gastar 2 pistas por investigador para tener éxito. */
export function payToSucceed(
  state: GameState,
  investigator: InvestigatorId,
  heal: string,
  fact: Fact,
): Message[] {
  const cost = 2 * perInvestigator(state)
  if (spendableClues(state, investigator) < cost) return []
  return [
    ask(investigator, 'prompt.chooseEffect', [
      {
        label: 'choice.hemlockVale.spendCluesToSucceed',
        params: { n: cost },
        then: [
          { type: 'SpendClues', investigator, amount: cost },
          {
            type: 'Heal',
            investigator,
            damage: heal === 'damage' ? 2 : 0,
            horror: heal === 'horror' ? 2 : 0,
          },
          remember(fact),
        ],
      },
      skip,
    ]),
  ]
}

registerLocation({
  code: NIGHT_VALE.hemlockChapel,
  forced: (state, trigger, self) =>
    trigger.type === 'afterDiscoverClues' &&
    trigger.last &&
    trigger.location === self.id &&
    !meta(state, 'chapel')
      ? [
          setMeta('chapel', 1),
          ...Object.keys(state.locations).map((location): Message => ({
            type: 'PlaceCluesOnLocationFromPool',
            location,
            amount: 1,
          })),
        ]
      : [],
  abilities: (state, self, investigator) => {
    const spells = [...new Set(getInvestigator(state, investigator).discard)].filter((c) =>
      playerCardDef(c)?.traits.includes('Spell'),
    )
    return [
      nightAbility(
        self,
        'spell',
        'nightChapel',
        [
          { type: 'Heal', investigator, damage: 0, horror: 1 },
          ...(spells.length
            ? [
                ask(
                  investigator,
                  'prompt.chooseCard',
                  spells.map((code) => ({
                    label: 'choice.card',
                    params: { card: code },
                    then: [{ type: 'DiscardToHand', investigator, code } as Message],
                  })),
                ),
              ]
            : []),
        ],
        { limit: { per: 'game' } },
      ),
    ]
  },
})
registerLocation({
  code: NIGHT_VALE.valeSchoolhouse,
  abilities: (_state, self, investigator) => [
    nightAbility(
      self,
      'heal',
      'nightSchoolhouse',
      [
        ask(
          investigator,
          'prompt.chooseSkill',
          (['willpower', 'agility'] as const).map((skill) => ({
            label: `choice.test.${skill}`,
            params: { difficulty: 3 },
            then: [
              effectTest(investigator, 'Vale Schoolhouse', skill, 3, {
                onSuccess: [specific('schoolhouseHeal', { investigator, location: self.id })],
              }),
            ],
          })),
        ),
      ],
      { limit: { per: 'round' } },
    ),
  ],
})
export function schoolhouseHeal(
  state: GameState,
  investigator: InvestigatorId,
  location: LocationId,
): Message[] {
  const choices: Choice[] = [
    ...activeInvestigators(state)
      .filter((i) => i.location === location)
      .flatMap((i): Choice[] => [
        ...(i.damage > 0
          ? [
              {
                label: 'choice.hemlockVale.healDamageOf',
                params: { name: i.name },
                then: [{ type: 'Heal', investigator: i.id, damage: 1, horror: 0 } as Message],
              },
            ]
          : []),
        ...(i.horror > 0
          ? [
              {
                label: 'choice.hemlockVale.healHorrorOf',
                params: { name: i.name },
                then: [{ type: 'Heal', investigator: i.id, damage: 0, horror: 1 } as Message],
              },
            ]
          : []),
      ]),
    ...alliesAt(state, location).flatMap((a): Choice[] =>
      (['damage', 'horror'] as const)
        .filter((kind) => a[kind] > 0)
        .map((kind) => ({
          label: `choice.hemlockVale.${kind === 'damage' ? 'healDamageOf' : 'healHorrorOf'}`,
          params: { name: playerCardDef(a.code)?.name ?? a.code },
          target: { type: 'asset', id: a.id },
          then: [
            {
              type: 'HealAsset',
              asset: a.id,
              damage: kind === 'damage' ? 1 : 0,
              horror: kind === 'horror' ? 1 : 0,
            },
          ],
        })),
    ),
  ]
  return choices.length ? [ask(investigator, 'prompt.hemlockVale.heal', choices)] : []
}
for (const code of [NIGHT_VALE.theCrossroads, NIGHT_VALE.tadsGeneralStore])
  registerLocation({ code })
