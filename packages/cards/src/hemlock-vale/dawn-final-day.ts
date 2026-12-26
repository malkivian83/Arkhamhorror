/**
 * La fiesta del Valle de la Cicuta, Preludio: Alba del último día (guía, pp. 51–54).
 * Preludio jugable del Día 3: fatiga (2 fichas), códices 1, 2, 4–11 y 13–16, fuegos
 * artificiales de Simeon, plan Todo está repleto de amor y acto Alba del último día.
 */
import {
  activeInvestigators,
  getInvestigator,
  playerCardDef,
  push,
  registerAct,
  registerAgenda,
  registerScenario,
  residentAvailable,
  residentHasNote,
  residentMarks,
  type Choice,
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
import { place, removeStoryAsset, unexplored } from './dawn-second-day'
import { FEAST, feastLocations } from './feast-residents'
import { miasmaticShadow, valeEnemyKeyword, valeSpecific } from './vale-encounters'
import { VALE } from './vale-locations'
import { codexKey, codexResolved, keepAsset, RESIDENTS, startingValues } from './welcome'
import { preludeTokenEffect } from './prelude-tokens'

export const DAWN_FINAL_DAY = 'hemlock-vale-dawn-final-day'

const entry = (key: string): StoryEntry => ({
  title: `story.hemlockVale.dawnFinalDay.${key}.title`,
  body: `story.hemlockVale.dawnFinalDay.${key}.body`,
})
const story = (key: string): Message => ({ type: 'Story', entry: entry(key) })
const setMeta = (key: string, value: number): Message => ({ type: 'SetScenarioMeta', key, value })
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
const note = (resident: ValleyResident, n: string): Message => ({
  type: 'RecordResidentNote',
  resident,
  note: n,
})
const record = (n: string): Message => ({ type: 'RecordNote', note: n })
const skip: Choice = { label: 'choice.skip', then: [] }
const has = (state: GameState, resident: ValleyResident, n: string) =>
  residentHasNote(state.campaignLog, resident, n)
const supported = (state: GameState, resident: ValleyResident) =>
  has(state, resident, `${resident}SupportedTheInvestigators`)
const logged = (state: GameState, n: string) => !!state.campaignLog?.notes.includes(n)
const level = (state: GameState, resident: ValleyResident) =>
  state.campaignLog?.valley?.residents[resident].level ?? 0

export const planUnderway = (state: GameState) => has(state, 'simeonAtwood', 'thePlanIsUnderway')

const cardOrResource = (investigator: InvestigatorId): Message =>
  ask(investigator, 'prompt.hemlockVale.drawOrGain', [
    {
      label: 'choice.drawCards',
      params: { n: 1 },
      then: [{ type: 'DrawCards', investigator, amount: 1 }],
    },
    { label: 'choice.gainResource', then: [{ type: 'GainResources', investigator, amount: 1 }] },
    skip,
  ])

/** Esconder fuegos artificiales: con éxito, 1 marca y el códice queda resuelto. */
function hideFireworks(
  n: number,
  investigator: InvestigatorId,
  skills: SkillType[],
  difficulty: number,
): Message {
  const test = (skill: SkillType) =>
    effectTest(investigator, 'Simeon Atwood', skill, difficulty, {
      onSuccess: [
        setMeta(codexKey(n), 1),
        {
          type: 'RecordResidentNote',
          resident: 'simeonAtwood',
          note: 'thePlanIsUnderway',
          marks: 1,
        },
      ],
    })
  return skills.length === 1
    ? test(skills[0]!)
    : ask(
        investigator,
        'prompt.chooseSkill',
        skills.map((skill) => ({
          label: `choice.test.${skill}`,
          params: { difficulty },
          then: [test(skill)],
        })),
      )
}

/** Pensión: opciones que aún traen a alguien; el grupo puede gastar acciones para más. */
function boardingChoices(state: GameState, investigator: InvestigatorId): Choice[] {
  const option = (resident: ValleyResident, location: string): Choice[] => {
    const messages = place(state, resident, location)
    return messages.length
      ? [
          {
            label: 'choice.hemlockVale.findResident',
            params: { card: RESIDENTS[resident].code },
            then: [
              ...messages,
              { type: 'ScenarioSpecific', key: 'boardingMore', data: { investigator } },
            ],
          },
        ]
      : []
  }
  return [
    ...option('williamHemlock', FEAST.oldMillMorning),
    ...option('theoPeters', VALE.tadsGeneralStore),
    ...option('riverHawthorne', VALE.boardingHouse),
  ]
}

function boardingMore(state: GameState, investigator: InvestigatorId): Message[] {
  const options = boardingChoices(state, investigator)
  const payers = activeInvestigators(state).filter(
    (i) => i.location === VALE.boardingHouse && i.actionsRemaining > 0,
  )
  if (!options.length || !payers.length) return []
  return [
    ask(investigator, 'prompt.hemlockVale.boardingMore', [
      ...payers.map((i): Choice => ({
        label: 'choice.hemlockVale.spendActionOf',
        params: { name: i.name },
        then: [
          { type: 'LoseActions', investigator: i.id, amount: 1 },
          ask(investigator, 'prompt.hemlockVale.boardingHouse', options),
        ],
      })),
      skip,
    ]),
  ]
}

/** Efectos de las entradas del códice (pp. 51–54). */
function finalDawnCodex(state: GameState, n: number, investigator: InvestigatorId): Message[] {
  const done = setMeta(codexKey(n), 1)
  switch (n) {
    case 1:
      // Sin haber explorado los Campos del sur, no se llega a la matrona.
      if (!state.campaignLog?.valley?.areasSurveyed.includes('southernFields'))
        return [done, story('rachel1')]
      return [
        done,
        story('rachel1'),
        {
          type: 'Story',
          entry: entry('rachel2'),
          choices: [
            {
              label: 'choice.hemlockVale.thanksForPrayers',
              then: [
                story('rachel3'),
                record('hemlockValeInvestigatorsFoundTheirPlace'),
                raise('motherRachel'),
                xp(),
              ],
            },
            {
              label: 'choice.hemlockVale.iSeeYou',
              then: [story('rachel4'), raise('motherRachel', -1), xp()],
            },
          ],
        },
      ]
    case 2: {
      const crossed = !residentAvailable(state.campaignLog, 'simeonAtwood')
      return crossed
        ? [done, story('leahAlone'), raise('leahAtwood'), xp()]
        : [done, story('leah'), raise('leahAtwood', 2), xp(2)]
    }
    case 4:
      return [
        done,
        story('william1'),
        ...(supported(state, 'williamHemlock')
          ? [
              story('william2'),
              ...(has(state, 'williamHemlock', 'williamTookHeart')
                ? [note('williamHemlock', 'williamIsResolved')]
                : []),
            ]
          : [story('william3')]),
        raise('williamHemlock'),
        xp(),
      ]
    case 5:
      return supported(state, 'riverHawthorne') &&
        has(state, 'riverHawthorne', 'theSchemeIsInMotion')
        ? [
            done,
            story('river'),
            note('riverHawthorne', 'riverIsReclaimingTheirLegacy'),
            raise('riverHawthorne'),
            xp(),
          ]
        : [done, story('riverSauce'), { type: 'GainResources', investigator, amount: 3 }]
    case 6:
      return supported(state, 'gideonMizrah')
        ? [done, story('gideon'), raise('gideonMizrah'), xp()]
        : [done, story('gideonAsleep')]
    case 7: {
      const trusts =
        supported(state, 'judithPark') ||
        logged(state, 'hemlockValeThingInTheDepthsWasDefeated') ||
        level(state, 'judithPark') >= 4
      return [
        done,
        story('judith1'),
        {
          type: 'SpawnSetAsideEnemy',
          code: miasmaticShadow.code,
          location: FEAST.crossroadsMorning,
        },
        ...(trusts
          ? [
              story('judith2'),
              specific('control', { resident: 'judithPark', investigator }),
              note('judithPark', 'investigatorsBackedUpJudith'),
            ]
          : [
              story('judith3'),
              { type: 'DiscardRandomFromHand', investigator, amount: 1 } as Message,
            ]),
        raise('judithPark'),
        xp(),
      ]
    }
    case 8:
      return supported(state, 'theoPeters')
        ? [
            done,
            story('theo'),
            note('theoPeters', 'theoHasSecondThoughts'),
            raise('theoPeters'),
            xp(),
          ]
        : [done, story('theoPackage'), setMeta('package', 1)]
    case 9: {
      // «Un investigador puede volver a activar este códice.»
      const options = boardingChoices(state, investigator)
      return [
        story('boardingHouse'),
        ...(options.length ? [ask(investigator, 'prompt.hemlockVale.boardingHouse', options)] : []),
      ]
    }
    case 10:
      return planUnderway(state)
        ? [story('crossroadsPlan'), hideFireworks(10, investigator, ['willpower', 'combat'], 3)]
        : [done, story('crossroads'), cardOrResource(investigator)]
    case 11: {
      const gideon = place(state, 'gideonMizrah', VALE.hemlockChapel)
      return planUnderway(state)
        ? [story('chapelPlan'), ...gideon, hideFireworks(11, investigator, ['agility'], 2)]
        : [done, story('chapel'), ...gideon]
    }
    case 13:
      return [done, story('atwoodHouse'), ...place(state, 'leahAtwood', VALE.theAtwoodHouse)]
    case 14: {
      if (planUnderway(state))
        return [story('tadsPlan'), hideFireworks(14, investigator, ['intellect', 'agility'], 3)]
      return [
        setMeta(codexKey(14, investigator), 1),
        story('tads'),
        ...(getInvestigator(state, investigator).resources >= 5
          ? [
              ask(investigator, 'prompt.hemlockVale.tadsItem', [
                {
                  label: 'choice.hemlockVale.tadsItemFive',
                  then: [
                    { type: 'SpendResources', investigator, amount: 5 },
                    {
                      type: 'SearchDeck',
                      investigator,
                      traits: ['Item'],
                      to: 'play',
                      discount: 99,
                      optional: true,
                    } as Message,
                  ],
                },
                skip,
              ]),
            ]
          : []),
      ]
    }
    case 15:
      return planUnderway(state)
        ? [story('schoolhousePlan'), hideFireworks(15, investigator, ['combat', 'agility'], 3)]
        : [done, story('schoolhouse'), cardOrResource(investigator)]
    case 16:
      return [
        done,
        ...(state.scenarioMeta?.package
          ? [setMeta('package', 0), story('commonsPackage'), raise('theoPeters'), xp()]
          : []),
        story('commons'),
        ...gift(state, investigator),
      ]
  }
  return []
}

/** Códice 16: retirar un Apoyo de historia Objeto para subir a un habitante de nivel 0–2. */
function gift(state: GameState, investigator: InvestigatorId): Message[] {
  const residents = (Object.keys(RESIDENTS) as ValleyResident[]).filter(
    (r) => level(state, r) <= 2 && residentAvailable(state.campaignLog, r),
  )
  const items = (state.campaignLog?.investigators[investigator]?.storyAssets ?? []).filter((c) =>
    playerCardDef(c)?.traits?.includes('Item'),
  )
  if (!items.length || !residents.length) return []
  return [
    ask(investigator, 'prompt.hemlockVale.sendGift', [
      ...items.map((code): Choice => ({
        label: 'choice.card',
        params: { card: code },
        then: [
          specific('removeStoryAsset', { investigator, code }),
          ask(
            investigator,
            'prompt.hemlockVale.chooseResident',
            residents.map((r) => ({
              label: 'choice.card',
              params: { card: RESIDENTS[r].code },
              then: [raise(r), xp()],
            })),
          ),
        ],
      })),
      skip,
    ]),
  ]
}

const specific = (key: string, data: Record<string, string | number> = {}): Message => ({
  type: 'ScenarioSpecific',
  key,
  data,
})

/** R1, R2 o sin resolución (p. 54): preparativos y último estudio. */
export function finalDawnResolution(state: GameState, r: 0 | 1 | 2): Message[] {
  const lead = state.investigators[0]!
  const marks = residentMarks(state.campaignLog, 'simeonAtwood', 'thePlanIsUnderway')
  const preparations = activeInvestigators(state).flatMap((i): Message[] => {
    const start = startingValues(state, i.id)
    return [
      { type: 'DiscardDownTo', investigator: i.id, size: start.hand },
      specific('keepAsset', { investigator: i.id, resources: start.resources }),
    ]
  })
  return [
    ...(r === 0
      ? [story('noResolution'), { type: 'RecordPreludeDoom', investigator: lead.id } as Message]
      : []),
    ...(r === 1 ? [story('resolution1'), record('hemlockValeDrMarquezHasAHunch')] : []),
    story('resolution2'),
    ...(marks >= state.investigators.length ? [record('hemlockValeTheValeIsFullOfFireworks')] : []),
    ...preparations,
    {
      type: 'Story',
      entry: entry('survey'),
      choices: unexplored(state).map((scenario): Choice => ({
        label: `choice.hemlockVale.route.${scenario}`,
        then: [{ type: 'ChooseValleyRoute', scenario }],
      })),
    },
    { type: 'EndScenario', outcome: { type: 'resolution', resolution: r || 2 }, told: true },
  ]
}

registerAgenda({
  code: FEAST.allIsFullOfLove,
  forced: (state, trigger) =>
    // Cuando robes una Debilidad: cancela su revelación y descártala.
    trigger.type === 'whenPlayerCardDrawn' &&
    state.scenarioId === DAWN_FINAL_DAY &&
    playerCardDef(trigger.card)?.weakness
      ? [{ type: 'DiscardFromHand', investigator: trigger.investigator, card: trigger.card }]
      : [],
  // Reverso «La decisión de Bertie»: R2 si tuvo una revelación, R1 si no.
  onAdvance: (state) =>
    logged(state, 'hemlockValeBertieHadAnEpiphany')
      ? [story('bertieJoins'), ...finalDawnResolution(state, 2)]
      : [story('bertieChoice'), ...finalDawnResolution(state, 1)],
})
registerAct({ code: FEAST.dawnOfTheFinalDay })

registerScenario({
  id: DAWN_FINAL_DAY,
  enemyKeyword: (state, e, keyword) => valeEnemyKeyword(state, e, keyword),
  tokenEffect: preludeTokenEffect,
  onAllInvestigatorsEliminated: (state) => finalDawnResolution(state, 0),
  specific: (state, key, data) => {
    const investigator = String(data.investigator ?? '')
    switch (key) {
      case 'intro':
        return push(
          state,
          story(logged(state, 'hemlockValeDrMarquezHasAPlan') ? 'intro1' : 'intro2'),
          story('intro3'),
          { type: 'ValleyFatigue' },
        )
      case 'codex': {
        const n = Number(data.n)
        if (codexResolved(state, n) || (n === 14 && codexResolved(state, 14, investigator)))
          return state
        return push(state, ...finalDawnCodex(state, n, investigator))
      }
      case 'boardingMore':
        return push(state, ...boardingMore(state, investigator))
      case 'keepAsset':
        return push(state, keepAsset(state, investigator, Number(data.resources)))
      case 'removeStoryAsset':
        return removeStoryAsset(state, investigator, String(data.code))
      case 'control':
        return push(
          state,
          ...takeControl(state, String(data.resident) as ValleyResident, investigator),
        )
    }
    return valeSpecific(state, key, data) ?? state
  },
})

/** «Toma el control de…»: solo si el habitante está en juego sin controlar. */
export function takeControl(
  state: GameState,
  resident: ValleyResident,
  investigator: InvestigatorId,
): Message[] {
  const code = RESIDENTS[resident].code
  const placed = Object.values(state.placedAssets ?? {}).find((a) => a.code === code)
  return placed ? [{ type: 'TakeControlOfPlaced', placed: placed.id, investigator }] : []
}

export function dawnFinalDay(context: ScenarioContext): ScenarioDefinition {
  const resident = (r: ValleyResident): Message[] =>
    residentAvailable(context.log, r)
      ? [
          {
            type: 'PlaceAsset',
            code: RESIDENTS[r].code,
            name: RESIDENTS[r].name,
            placement: { type: 'location', location: FEAST.crossroadsMorning },
          },
        ]
      : []
  return {
    id: DAWN_FINAL_DAY,
    setupInstructions: entry('setup'),
    locations: feastLocations(false),
    startingLocation: VALE.boardingHouse,
    agendas: [{ code: FEAST.allIsFullOfLove, name: 'All is Full of Love', doomThreshold: 6 }],
    acts: [
      {
        code: FEAST.dawnOfTheFinalDay,
        name: 'Dawn of the Final Day',
        clueThreshold: 0,
        cluesPerInvestigator: false,
        advanceTiming: 'objective',
      },
    ],
    encounterDeck: [],
    noEncounterDeck: true,
    setAside: [{ ...miasmaticShadow }, { ...miasmaticShadow }],
    chaosBag: hemlockValeChaosBag(context),
    tokenValues: {},
    setup: [
      { type: 'SetValleyTime', day: 3, time: 'day' },
      specific('intro'),
      ...resident('motherRachel'),
      ...resident('judithPark'),
      { type: 'PlaceDoom', amount: context.investigators.length },
    ],
  }
}
