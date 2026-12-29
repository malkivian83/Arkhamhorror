/**
 * La fiesta del Valle de la Cicuta, Preludio: La última tarde (guía, pp. 55–60).
 * Preludio jugable: los habitantes entran por su lado de Apoyo o de Enemigo según su nivel
 * de relación. «En torno a la mesa» es a la vez plan y acto; si los investigadores creyeron,
 * lo sustituye «Corderos al matadero».
 */
import {
  activeInvestigators,
  getInvestigator,
  push,
  registerAct,
  registerAgenda,
  registerScenario,
  residentAvailable,
  residentHasNote,
  type CampaignLog,
  type Choice,
  type Enemy,
  type GameState,
  type InvestigatorId,
  type Message,
  type ScenarioDefinition,
  type SkillType,
  type StoryEntry,
  type ValleyResident,
} from '@lcg/engine'
import type { ScenarioContext } from '../campaign-definition'
import { effectTest } from '../scenario-helpers'
import { hemlockValeChaosBag } from './chaos-bag'
import { place } from './dawn-second-day'
import { takeControl } from './dawn-final-day'
import {
  bertieEnemy,
  chooseEnemy,
  enemySide,
  FEAST,
  feastLocations,
  frenziedReveler,
  residentEnemy,
} from './feast-residents'
import { preludeTokenEffect } from './prelude-tokens'
import { HEATH } from './silent-heath'
import { VALE } from './vale-locations'
import {
  codexKey,
  codexResolved,
  moveAnywhere,
  playFromHand,
  registerCodexGate,
  RESIDENTS,
} from './welcome'

export const FINAL_EVENING = 'hemlock-vale-final-evening'
export const FATE_OF_THE_VALE = 'hemlock-vale-fate-of-the-vale'

export const BELIEVED = 'hemlockValeInvestigatorsBelieved'
export const LIED = 'hemlockValeInvestigatorsLied'
export const INTERRUPTED = 'hemlockValeInvestigatorsInterruptedTheFeast'

const entry = (key: string): StoryEntry => ({
  title: `story.hemlockVale.finalEvening.${key}.title`,
  body: `story.hemlockVale.finalEvening.${key}.body`,
})
const story = (key: string, choices?: Choice[]): Message => ({
  type: 'Story',
  entry: entry(key),
  ...(choices ? { choices } : {}),
})
const setMeta = (key: string, value: number | string): Message => ({
  type: 'SetScenarioMeta',
  key,
  value,
})
const specific = (key: string, data: Record<string, string | number> = {}): Message => ({
  type: 'ScenarioSpecific',
  key,
  data,
})
const ask = (investigator: InvestigatorId, prompt: string, choices: Choice[]): Message => ({
  type: 'Ask',
  investigator,
  question: { kind: 'chooseOne', prompt, choices },
})
const xp = (amount = 1): Message => ({ type: 'EarnExperience', amount })
const raise = (resident: ValleyResident, amount = 1): Message => ({
  type: 'ChangeRelationship',
  resident,
  amount,
})
const forget = (resident: ValleyResident): Message => ({
  type: 'ChangeRelationship',
  resident,
  reset: true,
})
const record = (n: string): Message => ({ type: 'RecordNote', note: n })
const logged = (state: GameState, n: string) => !!state.campaignLog?.notes.includes(n)
const has = (state: GameState, resident: ValleyResident, n: string) =>
  residentHasNote(state.campaignLog, resident, n)
const lambsInPlay = (state: GameState) =>
  state.agendas[state.agendaIndex]?.code === FEAST.lambsToTheSlaughter

// ---------------------------------------------------------------------------
// Habitantes: dar la vuelta, entrar en juego y poner aparte
// ---------------------------------------------------------------------------

const ALL_RESIDENTS = Object.keys(RESIDENTS) as ValleyResident[]
const controlled = (state: GameState, resident: ValleyResident) =>
  Object.values(state.assets).find((a) => a.code === RESIDENTS[resident].code)
const placed = (state: GameState, resident: ValleyResident) =>
  Object.values(state.placedAssets ?? {}).find((a) => a.code === RESIDENTS[resident].code)

const spawnResident = (resident: ValleyResident, location: string, damage = 0): Message => ({
  type: 'SpawnEnemy',
  card: residentEnemy(resident),
  location,
  engageWith: null,
  ...(damage ? { initialDamage: damage } : {}),
})

/** Da la vuelta a un Habitante en juego (controlado o no) a su lado de Enemigo. */
function flip(state: GameState, resident: ValleyResident, damage = 0): Message[] {
  const asset = controlled(state, resident)
  if (asset) {
    const at = getInvestigator(state, asset.owner).location
    return at === null
      ? []
      : [{ type: 'RemoveAssetFromGame', asset: asset.id }, spawnResident(resident, at, damage)]
  }
  const there = placed(state, resident)
  return there?.placement.type === 'location'
    ? [
        { type: 'RemovePlacedAsset', placed: there.id },
        spawnResident(resident, there.placement.location, damage),
      ]
    : []
}

/** Habitantes puestos aparte: ni tachados, ni en juego, ni en la zona de victoria. */
const setAsideResidents = (state: GameState): ValleyResident[] =>
  ALL_RESIDENTS.filter(
    (r) =>
      residentAvailable(state.campaignLog, r) &&
      !controlled(state, r) &&
      !placed(state, r) &&
      !Object.values(state.enemies).some((e) => e.code === enemySide(r)) &&
      !state.victoryDisplay.includes(enemySide(r)),
  )

/** Lugar vacío: sin investigadores, Enemigos ni Habitantes. */
const emptyLocations = (state: GameState) =>
  Object.values(state.locations).filter(
    (l) =>
      !activeInvestigators(state).some((i) => i.location === l.id) &&
      !Object.values(state.enemies).some((e) => e.location === l.id) &&
      !Object.values(state.placedAssets ?? {}).some(
        (a) => a.placement.type === 'location' && a.placement.location === l.id,
      ),
  )

/** «Pon en juego cada una, de una en una, en un Lugar vacío, por su lado de Enemigo.» */
function spawnSetAside(state: GameState): Message[] {
  const [next] = setAsideResidents(state)
  const spots = emptyLocations(state)
  const lead = activeInvestigators(state)[0]
  if (!next || !spots.length || !lead) return []
  return [
    ask(
      lead.id,
      'prompt.hemlockVale.residentLocation',
      spots.map((l) => ({
        label: 'choice.hemlockVale.residentAt',
        params: { card: RESIDENTS[next].code, location: l.name },
        target: { type: 'location', id: l.id },
        then: [spawnResident(next, l.id), specific('spawnSetAside')],
      })),
    ),
  ]
}

// ---------------------------------------------------------------------------
// Introducción (p. 55)
// ---------------------------------------------------------------------------

const believe: Message[] = [
  story('intro3'),
  { type: 'AddChaosTokens', tokens: ['cultist'] },
  record(BELIEVED),
]
const lie: Message[] = [
  story('intro4'),
  { type: 'AddChaosTokens', tokens: ['cultist', 'elderThing'] },
  record(LIED),
]
const interrupt: Message[] = [
  story('intro5'),
  { type: 'AddChaosTokens', tokens: ['tablet', 'elderThing'] },
  record(INTERRUPTED),
]

function introMessages(state: GameState): Message[] {
  if (!logged(state, 'hemlockValeDrMarquezHasAPlan')) return [story('intro1'), ...interrupt]
  const trusted = (state.campaignLog?.valley?.residents.motherRachel.level ?? 0) >= 3
  return [
    story('intro1'),
    story('intro2', [
      ...(trusted
        ? [
            { label: 'choice.hemlockVale.nothingWrong', then: believe },
            { label: 'choice.hemlockVale.nothingWrongLie', then: lie },
          ]
        : []),
      { label: 'choice.hemlockVale.sentencedToDeath', then: interrupt },
    ]),
  ]
}

/** Lugar de cada habitante y nivel máximo con el que entra por su lado de Enemigo. */
const PLACES: [ValleyResident, string, number][] = [
  ['leahAtwood', VALE.hemlockChapel, 2],
  ['simeonAtwood', VALE.valeSchoolhouse, 3],
  ['gideonMizrah', VALE.theCommons, 3],
  ['judithPark', FEAST.oldMillEvening, 2],
  ['theoPeters', VALE.tadsGeneralStore, 2],
]

/** Retira a la Dra. Marquez de mazos, manos y descartes. */
function withoutMarquez(state: GameState): GameState {
  const drop = (cards: string[]) => cards.filter((c) => c !== HEATH.drRosaMarquez)
  return {
    ...state,
    investigators: state.investigators.map((i) => ({
      ...i,
      deck: drop(i.deck),
      hand: drop(i.hand),
      discard: drop(i.discard),
    })),
  }
}

function setupMessages(state: GameState): Message[] {
  const available = (r: ValleyResident) => residentAvailable(state.campaignLog, r)
  const levelOf = (r: ValleyResident) => state.campaignLog?.valley?.residents[r].level ?? 0
  const interrupted = logged(state, INTERRUPTED)
  const start = interrupted ? VALE.boardingHouse : FEAST.crossroadsEvening
  return [
    ...activeInvestigators(state).map((i): Message => ({
      type: 'MoveTo',
      investigator: i.id,
      location: start,
    })),
    { type: 'SpawnEnemy', card: frenziedReveler, location: VALE.theCommons, engageWith: null },
    ...(state.investigators.length >= 3
      ? [
          {
            type: 'SpawnEnemy',
            card: { ...frenziedReveler },
            location: VALE.hemlockChapel,
            engageWith: null,
          } as Message,
        ]
      : []),
    ...(available('motherRachel') ? place(state, 'motherRachel', FEAST.crossroadsEvening) : []),
    ...(logged(state, 'hemlockValeBertieHadAnEpiphany')
      ? [
          {
            type: 'SpawnEnemy',
            card: bertieEnemy,
            location: FEAST.crossroadsEvening,
            engageWith: null,
          } as Message,
        ]
      : []),
    ...(interrupted
      ? [
          ask(
            activeInvestigators(state)[0]!.id,
            'prompt.hemlockVale.takeMarquez',
            activeInvestigators(state).map((i) => ({
              label: 'choice.investigator',
              params: { name: i.name },
              then: [
                {
                  type: 'PutAssetIntoPlay',
                  investigator: i.id,
                  code: HEATH.drRosaMarquez,
                  noSlot: true,
                } as Message,
              ],
            })),
          ),
        ]
      : []),
    ...PLACES.filter(([r]) => available(r)).flatMap(([r, location, max]) =>
      levelOf(r) <= max ? [spawnResident(r, location)] : place(state, r, location),
    ),
  ]
}

// ---------------------------------------------------------------------------
// Códice (pp. 56–59)
// ---------------------------------------------------------------------------

/** «Realiza una prueba de cualquier habilidad (2)»: si tiene éxito, evita al Enemigo. */
const evadeByTest = (investigator: InvestigatorId, enemies: Enemy[]): Message[] =>
  chooseEnemy(investigator, enemies, (e) => [
    ask(
      investigator,
      'prompt.chooseSkill',
      (['willpower', 'intellect', 'combat', 'agility'] as SkillType[]).map((skill) => ({
        label: `choice.test.${skill}`,
        params: { difficulty: 2 },
        then: [
          effectTest(investigator, e.name, skill, 2, {
            onSuccess: [{ type: 'EvadeEnemy', enemy: e.id, by: investigator }],
          }),
        ],
      })),
    ),
  ])

const drawOrGain = (investigator: InvestigatorId, n: number): Message =>
  ask(investigator, 'prompt.hemlockVale.drawOrGain', [
    {
      label: 'choice.drawCards',
      params: { n },
      then: [{ type: 'DrawCards', investigator, amount: n }],
    },
    {
      label: n === 1 ? 'choice.gainResource' : 'choice.hemlockVale.gainResources',
      params: { n },
      then: [{ type: 'GainResources', investigator, amount: n }],
    },
  ])

const residentEnemies = (state: GameState, matches: (e: Enemy) => boolean) =>
  Object.values(state.enemies).filter((e) => e.traits?.includes('Resident') && matches(e))

/** Un Cicuta se queda con el otro como Enemigo en La Casa Atwood (códices 4 y 5). */
const sideWith = (
  state: GameState,
  n: number,
  winner: ValleyResident,
  loser: ValleyResident,
  investigator: InvestigatorId,
): Message[] => [
  setMeta(codexKey(n), 1),
  story(`codex${n}`),
  raise(winner),
  xp(2),
  ...takeControl(state, winner, investigator),
  forget(loser),
  ...(setAsideResidents(state).includes(loser) ? [spawnResident(loser, VALE.theAtwoodHouse)] : []),
]

function eveningCodex(state: GameState, n: number, investigator: InvestigatorId): Message[] {
  const done = setMeta(codexKey(n), 1)
  const here = getInvestigator(state, investigator).location
  const control = (r: ValleyResident) => takeControl(state, r, investigator)
  switch (n) {
    case 1:
      return logged(state, BELIEVED)
        ? [done, story('rachelBelieved'), specific('lambs')]
        : logged(state, LIED)
          ? [done, story('rachelLied'), ...flip(state, 'motherRachel', 2)]
          : [done, story('rachel'), ...flip(state, 'motherRachel')]
    case 2:
      return has(state, 'leahAtwood', 'leahSawSomethingInTheMine')
        ? [
            done,
            story('leah1', [
              {
                label: 'choice.hemlockVale.askAboutTheMine',
                then: [story('leah2'), forget('leahAtwood')],
              },
              {
                label: 'choice.hemlockVale.sayNothing',
                then: [story('leah3'), raise('leahAtwood'), xp(), ...control('leahAtwood')],
              },
            ]),
          ]
        : [done, story('leah'), raise('leahAtwood'), xp()]
    case 3:
      return logged(state, 'hemlockValeTheValeIsFullOfFireworks')
        ? [
            done,
            story('simeonFireworks'),
            raise('simeonAtwood', 2),
            xp(2),
            ...control('simeonAtwood'),
          ]
        : [done, story('simeon'), raise('simeonAtwood'), xp()]
    case 4:
      return sideWith(state, 4, 'williamHemlock', 'riverHawthorne', investigator)
    case 5:
      return sideWith(state, 5, 'riverHawthorne', 'williamHemlock', investigator)
    case 6:
      return has(state, 'gideonMizrah', 'gideonToldTheTaleOfTheAnnabelleLee') &&
        has(state, 'gideonMizrah', 'gideonFoundHisTreasure')
        ? [
            done,
            story('gideonTreasure'),
            record('hemlockValeGideonFinishedTheTale'),
            raise('gideonMizrah'),
            xp(2),
            ...control('gideonMizrah'),
          ]
        : [done, story('gideon'), raise('gideonMizrah'), xp()]
    case 7:
      return has(state, 'judithPark', 'investigatorsBackedUpJudith')
        ? [
            done,
            story('judithBacked'),
            ...playFromHand(state, investigator, ['Weapon'], false),
            raise('judithPark'),
            xp(2),
            ...control('judithPark'),
          ]
        : [done, story('judith'), raise('judithPark'), xp()]
    case 8: {
      const doubts = has(state, 'theoPeters', 'theoHasSecondThoughts')
      const both = doubts && has(state, 'theoPeters', 'theoReconciledWithHelen')
      return [
        done,
        story(both ? 'theoBoth' : doubts ? 'theoDoubts' : 'theo'),
        ...(both ? [raise('theoPeters'), xp(2)] : doubts ? [raise('theoPeters'), xp()] : []),
        ...control('theoPeters'),
      ]
    }
    case 9:
      return [done, story('boardingHouse'), drawOrGain(investigator, 3)]
    case 11:
      return [done, story('chapel'), drawOrGain(investigator, 1)]
    case 12: {
      const near = new Set([here, ...(state.locations[here ?? '']?.connections ?? [])])
      return [
        done,
        story('oldMill'),
        ...evadeByTest(
          investigator,
          residentEnemies(state, (e) => near.has(e.location)),
        ),
      ]
    }
    case 13: {
      if (state.scenarioMeta?.arguing) {
        const cousins = (['williamHemlock', 'riverHawthorne'] as ValleyResident[]).filter((r) =>
          setAsideResidents(state).includes(r),
        )
        return [
          done,
          story('atwoodTruce'),
          record('hemlockValeTheHemlocksMadeATruce'),
          raise('williamHemlock'),
          raise('riverHawthorne'),
          xp(2),
          ...(cousins.length
            ? [
                ask(
                  investigator,
                  'prompt.hemlockVale.takeCousin',
                  cousins.map((r) => ({
                    label: 'choice.card',
                    params: { card: RESIDENTS[r].code },
                    // «No puedes activar su códice durante este preludio» (fe de erratas).
                    then: [
                      setMeta(codexKey(RESIDENTS[r].codex), 1),
                      {
                        type: 'PutAssetIntoPlay',
                        investigator,
                        code: RESIDENTS[r].code,
                        noSlot: true,
                      } as Message,
                    ],
                  })),
                ),
              ]
            : []),
        ]
      }
      const claims = has(state, 'riverHawthorne', 'riverIsReclaimingTheirLegacy')
      const resolved = has(state, 'williamHemlock', 'williamIsResolved')
      const side = (r: ValleyResident, label: string): Choice => ({
        label,
        then: [done, ...place(state, r, VALE.theAtwoodHouse)],
      })
      return [
        story('atwoodHouse', [
          ...(claims && setAsideResidents(state).includes('riverHawthorne')
            ? [side('riverHawthorne', 'choice.hemlockVale.sideRiver')]
            : []),
          ...(resolved && setAsideResidents(state).includes('williamHemlock')
            ? [side('williamHemlock', 'choice.hemlockVale.sideWilliam')]
            : []),
          {
            label: 'choice.hemlockVale.letThemFight',
            then: claims || resolved ? [setMeta('arguing', 1)] : [done],
          },
        ]),
      ]
    }
    case 14:
      return [done, story('tads'), { type: 'GainResources', investigator, amount: 3 }]
    case 15:
      return [
        done,
        story('schoolhouse'),
        ...evadeByTest(
          investigator,
          residentEnemies(state, (e) => e.location === here),
        ),
      ]
    case 16:
      return [done, story('commons'), specific('commonsMove', { investigator })]
  }
  return []
}

/** Códice Ω: al derrotar a Bertie. */
const bertiePerishes = (state: GameState, investigator: InvestigatorId): Message[] => {
  const hand = getInvestigator(state, investigator).hand.length
  return [
    story('codexOmega'),
    { type: 'DiscardDownTo', investigator, size: Math.max(0, hand - 3) },
    record('hemlockValeBertiePerished'),
  ]
}

registerCodexGate(FINAL_EVENING, (state) => !lambsInPlay(state))

// ---------------------------------------------------------------------------
// Plan y acto
// ---------------------------------------------------------------------------

registerAgenda({
  code: FEAST.aroundTheTable,
  // Reverso «El sueño»: cada investigador es derrotado y sufre 1 trauma, físico o mental.
  onAdvance: (state) =>
    activeInvestigators(state).flatMap((i): Message[] => [
      ask(i.id, 'prompt.hemlockVale.chooseTrauma', [
        {
          label: 'choice.physicalTrauma',
          then: [{ type: 'SufferTrauma', physical: 1, investigator: i.id }],
        },
        {
          label: 'choice.mentalTrauma',
          then: [{ type: 'SufferTrauma', mental: 1, investigator: i.id }],
        },
      ]),
      { type: 'DefeatInvestigator', investigator: i.id },
    ]),
})
registerAgenda({
  code: FEAST.lambsToTheSlaughter,
  // Reverso «De vuelta al rebaño»: cada investigador se retira.
  onAdvance: (state) =>
    activeInvestigators(state).map((i): Message => ({ type: 'Resign', investigator: i.id })),
})
registerAct({ code: FEAST.aroundTheTable })
registerAct({ code: FEAST.lambsToTheSlaughter })

const residentsInVictory = (state: GameState) =>
  state.victoryDisplay.filter(
    (c) => c === FEAST.frenziedReveler || ALL_RESIDENTS.some((r) => c === enemySide(r)),
  ).length

// ---------------------------------------------------------------------------
// Resoluciones (p. 60)
// ---------------------------------------------------------------------------

const end = (resolution: number): Message => ({
  type: 'EndScenario',
  outcome: { type: 'resolution', resolution },
  told: true,
})

export function finalEveningResolution(state: GameState, r: 0 | 1 | 3): Message[] {
  const believed = logged(state, BELIEVED)
  if (r === 3 || (r === 0 && believed))
    return [
      ...(r === 0 ? [story('noResolution'), story('resolution2')] : []),
      story('resolution3', [
        {
          label: 'choice.hemlockVale.replayPrelude',
          then: [specific('replay'), end(3)],
        },
        {
          label: 'choice.hemlockVale.loseCampaign',
          then: [{ type: 'KillInvestigators' }, record('campaignLost'), end(3)],
        },
      ]),
    ]
  return [
    ...(r === 0 ? [story('noResolution')] : [story('resolution1')]),
    story('resolution4'),
    { type: 'EarnExperience', amount: 0, victory: true },
    { type: 'ChooseValleyRoute', scenario: FATE_OF_THE_VALE },
    end(r === 0 ? 4 : r),
  ]
}

/** Repetir el preludio: el registro vuelve a como estaba al empezarlo. */
function replay(state: GameState): GameState {
  const saved = state.scenarioMeta?.snapshot
  if (typeof saved !== 'string') return state
  return push(
    { ...state, campaignLog: JSON.parse(saved) as CampaignLog, experience: [] },
    { type: 'ChooseValleyRoute', scenario: FINAL_EVENING },
  )
}

registerScenario({
  id: FINAL_EVENING,
  tokenEffect: preludeTokenEffect,
  onAllInvestigatorsEliminated: (state) => finalEveningResolution(state, 0),
  forced: (state, trigger) => {
    if (
      trigger.type === 'enemyDefeated' &&
      trigger.enemy.code === enemySide('motherRachel') &&
      !lambsInPlay(state)
    )
      return finalEveningResolution(state, 1)
    if (
      lambsInPlay(state) &&
      !state.scenarioMeta?.gathered &&
      residentsInVictory(state) >= 1 + state.investigators.length
    )
      return [setMeta('gathered', 1), ...finalEveningResolution(state, 3)]
    return []
  },
  // Corderos al matadero: tras evitar a un Habitante por 2 o más, a la zona de victoria.
  reactions: (state, trigger) => {
    // Dra. Marquez: tras descubrir la última pista de tu Lugar, códice Θ.
    if (trigger.type === 'afterDiscoverClues' && trigger.last && !lambsInPlay(state)) {
      const by = trigger.investigator
      const marquez = Object.values(state.assets).find((a) => a.code === HEATH.drRosaMarquez)
      return marquez?.owner === by &&
        trigger.location === getInvestigator(state, by).location &&
        !state.scenarioMeta?.['codex:theta']
        ? [
            {
              key: 'feast:theta',
              investigator: by,
              label: 'ability.hemlockVale.codexTheta',
              then: [
                setMeta('codex:theta', 1),
                story('codexTheta'),
                ask(
                  by,
                  'prompt.hemlockVale.chooseInvestigator',
                  activeInvestigators(state).map((i) => ({
                    label: 'choice.investigator',
                    params: { name: i.name },
                    then: [{ type: 'DrawCards', investigator: i.id, amount: 5 }],
                  })),
                ),
              ],
            },
          ]
        : []
    }
    if (trigger.type !== 'afterSkillTest' || !lambsInPlay(state)) return []
    if (trigger.kind !== 'evade' || !trigger.succeeded || trigger.margin < 2) return []
    const target = state.enemies[trigger.enemy ?? '']
    return target?.traits?.includes('Resident')
      ? [
          {
            key: 'feast:lambs',
            investigator: trigger.investigator,
            label: 'ability.hemlockVale.lambsVictory',
            params: { enemy: target.name },
            target: { type: 'enemy', id: target.id },
            then: [{ type: 'EnemyToVictory', enemy: target.id }, specific('checkLambs')],
          },
        ]
      : []
  },
  specific: (state, key, data) => {
    const investigator = String(data.investigator ?? '')
    switch (key) {
      case 'snapshot':
        return {
          ...state,
          scenarioMeta: { ...state.scenarioMeta, snapshot: JSON.stringify(state.campaignLog) },
        }
      case 'intro':
        return push(state, ...introMessages(state))
      case 'leah':
        // Sin explorar las Minas de la Punta Norte, el nombre de Leah queda tachado.
        return state.campaignLog?.valley?.areasSurveyed.includes('northPointMine')
          ? state
          : push(state, { type: 'CrossOutResident', resident: 'leahAtwood' })
      case 'arrange': {
        const taken =
          logged(state, INTERRUPTED) || logged(state, BELIEVED) ? withoutMarquez(state) : state
        return push(taken, ...setupMessages(taken))
      }
      case 'codex': {
        const n = Number(data.n)
        return codexResolved(state, n) || lambsInPlay(state)
          ? state
          : push(state, ...eveningCodex(state, n, investigator))
      }
      case 'lambs':
        return push(
          { ...state, agendaIndex: 1, actIndex: 1, doom: 0 },
          ...ALL_RESIDENTS.filter((r) => r !== 'motherRachel').flatMap((r) => flip(state, r)),
          specific('spawnSetAside'),
        )
      case 'spawnSetAside':
        return push(state, ...spawnSetAside(state))
      case 'checkLambs':
        return residentsInVictory(state) >= 1 + state.investigators.length &&
          !state.scenarioMeta?.gathered
          ? push(state, setMeta('gathered', 1), ...finalEveningResolution(state, 3))
          : state
      case 'commonsMove': {
        const move = moveAnywhere(state, investigator)
        if (move.type !== 'Ask' || move.question.kind !== 'chooseOne') return state
        const choices = move.question.choices.map((c) =>
          c.then.length
            ? {
                ...c,
                then: [...c.then, { type: 'GainActions', investigator, amount: 1 } as Message],
              }
            : c,
        )
        return push(state, { ...move, question: { ...move.question, choices } })
      }
      case 'bertie':
        return push(state, ...bertiePerishes(state, investigator))
      case 'replay':
        return replay(state)
    }
    return state
  },
})

export function finalEvening(context: ScenarioContext): ScenarioDefinition {
  return {
    id: FINAL_EVENING,
    setupInstructions: entry('setup'),
    locations: feastLocations(true),
    startingLocation: null,
    agendas: [
      { code: FEAST.aroundTheTable, name: 'Around the Table', doomThreshold: 6 },
      { code: FEAST.lambsToTheSlaughter, name: 'Lambs to the Slaughter', doomThreshold: 5 },
    ],
    acts: [
      {
        code: FEAST.aroundTheTable,
        name: 'Around the Table',
        clueThreshold: 0,
        cluesPerInvestigator: false,
        advanceTiming: 'objective',
      },
      {
        code: FEAST.lambsToTheSlaughter,
        name: 'Lambs to the Slaughter',
        clueThreshold: 0,
        cluesPerInvestigator: false,
        advanceTiming: 'objective',
      },
    ],
    encounterDeck: [],
    noEncounterDeck: true,
    chaosBag: hemlockValeChaosBag(context),
    tokenValues: {},
    setup: [
      specific('snapshot'),
      { type: 'SetValleyTime', day: 3, time: 'day' },
      specific('intro'),
      specific('leah'),
      specific('arrange'),
    ],
  }
}
