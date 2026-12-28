/**
 * Conjuntos Día de la fiesta (10686–10692) y Habitantes por su lado de Enemigo
 * (10693b–10701b), comunes a los preludios del último día.
 */
import {
  activeInvestigators,
  getInvestigator,
  registerEnemy,
  registerLocation,
  type AbilityOption,
  type Choice,
  type Enemy,
  type EnemyCard,
  type GameState,
  type InvestigatorId,
  type LocationCard,
  type Message,
  type SkillType,
  type ValleyResident,
} from '@lcg/engine'
import { effectTest, enemy } from '../scenario-helpers'
import { VALE, valeDayLocations } from './vale-locations'
import { codexAbility, RESIDENTS } from './welcome'

export const FEAST = {
  allIsFullOfLove: '10686',
  dawnOfTheFinalDay: '10687',
  aroundTheTable: '10688',
  lambsToTheSlaughter: '10689',
  crossroadsMorning: '10690a',
  crossroadsEvening: '10690b',
  oldMillMorning: '10691a',
  oldMillEvening: '10691b',
  frenziedReveler: '10692',
  bertieMusgrave: '10701b',
} as const

export const enemySide = (resident: ValleyResident) => `${RESIDENTS[resident].code}b`

const ask = (investigator: InvestigatorId, prompt: string, choices: Choice[]): Message => ({
  type: 'Ask',
  investigator,
  question: { kind: 'chooseOne', prompt, choices },
})

// ---------------------------------------------------------------------------
// Lugares: el cruce y el molino del Día de la fiesta sustituyen a los de El Valle
// ---------------------------------------------------------------------------

export const feastLocations = (evening: boolean): LocationCard[] =>
  valeDayLocations.map((l) =>
    l.id === VALE.theCrossroads
      ? { ...l, id: evening ? FEAST.crossroadsEvening : FEAST.crossroadsMorning, shroud: 3 }
      : l.id === VALE.theOldMill
        ? {
            ...l,
            id: evening ? FEAST.oldMillEvening : FEAST.oldMillMorning,
            shroud: 4,
            // 1 pista de mañana; 1 por investigador de tarde.
            cluesPerInvestigator: evening,
          }
        : l,
  )

registerLocation({
  code: FEAST.crossroadsMorning,
  abilities: (state, self, investigator) => [
    ...codexAbility(state, investigator, self.id, 10),
    ...(state.activeTurn === investigator && activeInvestigators(state).length <= 2
      ? [
          {
            key: `${self.id}:move`,
            label: 'ability.hemlockVale.crossroadsMove',
            actions: 0,
            provokes: false,
            actionKind: 'move' as const,
            limit: { per: 'round' as const, group: true },
            target: { type: 'location' as const, id: self.id },
            then: [{ type: 'ChooseMove', investigator, mandatory: true } as Message],
          },
        ]
      : []),
  ],
})

registerLocation({
  code: FEAST.oldMillMorning,
  abilities: (_state, self, investigator) =>
    self.clues > 0
      ? [
          {
            key: `${self.id}:discover`,
            label: 'ability.hemlockVale.oldMillDiscover',
            actions: 2,
            provokes: true,
            target: { type: 'location', id: self.id },
            then: [{ type: 'DiscoverClues', investigator, amount: 1, location: self.id }],
          },
        ]
      : [],
})

const residentsAt = (state: GameState, location: string) =>
  Object.values(state.enemies).filter(
    (e) => e.location === location && e.traits?.includes('Resident'),
  )

export const chooseEnemy = (
  investigator: InvestigatorId,
  enemies: Enemy[],
  then: (e: Enemy) => Message[],
): Message[] =>
  enemies.length
    ? [
        ask(
          investigator,
          'prompt.chooseEnemy',
          enemies.map((e) => ({
            label: 'choice.enemy',
            params: { enemy: e.name },
            target: { type: 'enemy', id: e.id },
            then: then(e),
          })),
        ),
      ]
    : []

registerLocation({
  code: FEAST.crossroadsEvening,
  // La cara de Tarde no remite al códice 10: esa entrada de la guía no la lee ninguna carta.
  abilities: (state, self, investigator) => {
    const enemies = residentsAt(state, self.id)
    return [
      {
        key: `${self.id}:parley`,
        label: 'ability.hemlockVale.exhortLocals',
        actions: 1,
        provokes: false,
        parley: true,
        target: { type: 'location', id: self.id },
        then: [
          {
            ...effectTest(investigator, 'The Crossroads', 'willpower', 3, {
              onSuccess:
                getInvestigator(state, investigator).damage > 0
                  ? chooseEnemy(investigator, enemies, (e) => [
                      {
                        type: 'MoveDamage',
                        from: { type: 'investigator', id: investigator },
                        to: { type: 'enemy', id: e.id },
                        kind: 'damage',
                        by: investigator,
                      },
                    ])
                  : [],
            }),
            tags: ['parley'],
          } as Message,
        ],
      },
    ]
  },
})

registerLocation({
  code: FEAST.oldMillEvening,
  abilities: (state, self, investigator) => codexAbility(state, investigator, self.id, 12),
})

// ---------------------------------------------------------------------------
// Festejante enajenado
// ---------------------------------------------------------------------------

export const frenziedReveler: EnemyCard = enemy({
  code: FEAST.frenziedReveler,
  name: 'Frenzied Reveler',
  traits: ['Humanoid', 'Resident'],
  fight: 2,
  health: 2,
  evade: 2,
  damage: 1,
  horror: 0,
  keywords: [],
})

const parley = (
  self: Enemy,
  code: string,
  investigator: InvestigatorId,
  option: Pick<AbilityOption, 'then'> & Partial<AbilityOption>,
): AbilityOption => ({
  key: `${self.id}:parley`,
  label: 'ability.hemlockVale.parley',
  params: { card: code },
  actions: 1,
  provokes: false,
  parley: true,
  target: { type: 'enemy', id: self.id },
  ...option,
})

const parleyTest = (
  self: Enemy,
  investigator: InvestigatorId,
  skill: SkillType,
  difficulty: number,
): Message =>
  ({
    ...effectTest(investigator, self.name, skill, difficulty, {
      onSuccess: [{ type: 'RemoveEnemyFromGame', enemy: self.id }],
    }),
    tags: ['parley'],
  }) as Message

registerEnemy({
  code: FEAST.frenziedReveler,
  // Al ser derrotado: 1 perdición en el plan, que puede hacerlo avanzar.
  forced: (_state, trigger, self) =>
    trigger.type === 'enemyDefeated' && trigger.enemy.id === self.id
      ? [{ type: 'PlaceDoom', amount: 1 }, { type: 'CheckAgenda' }]
      : [],
  abilities: (_state, self, investigator) => [
    parley(self, self.code, investigator, {
      then: [parleyTest(self, investigator, 'agility', 4)],
    }),
  ],
})

// ---------------------------------------------------------------------------
// Habitantes, lado de Enemigo
// ---------------------------------------------------------------------------

type Stats = Pick<EnemyCard, 'fight' | 'health' | 'evade' | 'damage' | 'horror' | 'keywords'>
const stats = (
  fight: number,
  health: number,
  evade: number,
  damage: number,
  horror: number,
  keywords: EnemyCard['keywords'],
): Stats => ({ fight, health, evade, damage, horror, keywords })

const STATS: Record<ValleyResident, Stats> = {
  motherRachel: stats(4, 2, 2, 1, 2, ['aloof', 'retaliate']),
  leahAtwood: stats(4, 4, 2, 1, 0, ['retaliate']),
  simeonAtwood: stats(1, 2, 4, 1, 0, ['elusive', 'hunter']),
  williamHemlock: stats(1, 3, 2, 0, 1, ['elusive']),
  riverHawthorne: stats(1, 3, 4, 0, 1, ['aloof', 'hunter']),
  gideonMizrah: stats(2, 3, 1, 1, 0, ['retaliate']),
  judithPark: stats(5, 3, 2, 1, 0, ['hunter', 'retaliate']),
  theoPeters: stats(3, 3, 3, 1, 0, ['elusive', 'alert']),
}

export const residentEnemy = (resident: ValleyResident): EnemyCard =>
  enemy({
    code: enemySide(resident),
    name: RESIDENTS[resident].name,
    traits: ['Humanoid', 'Resident', 'Elite'],
    ...STATS[resident],
    victory: resident === 'motherRachel' ? 1 : 0,
  })

export const bertieEnemy: EnemyCard = enemy({
  code: FEAST.bertieMusgrave,
  name: 'Bertie Musgrave',
  traits: ['Humanoid', 'Miskatonic'],
  ...stats(3, 3, 3, 1, 0, ['aloof']),
  victory: 0,
})

/** Bertie, preparado, recibe el daño que se asignaría a un Habitante de su Lugar. */
const shieldedByBertie = (state: GameState, self: Enemy, amount: number) => {
  const bertie = Object.values(state.enemies).find(
    (e) => e.code === FEAST.bertieMusgrave && e.location === self.location && !e.exhausted,
  )
  return bertie && amount > 0
    ? { amount: 0, then: [{ type: 'DamageEnemy', enemy: bertie.id, amount } as Message] }
    : { amount }
}

type Parley = (state: GameState, self: Enemy, investigator: InvestigatorId) => AbilityOption[]
const tested =
  (skill: SkillType): Parley =>
  (_state, self, investigator) => [
    parley(self, self.code, investigator, {
      then: [parleyTest(self, investigator, skill, 5)],
    }),
  ]
const aside = (self: Enemy): Message => ({ type: 'RemoveEnemyFromGame', enemy: self.id })

const PARLEY: Partial<Record<ValleyResident, Parley>> = {
  leahAtwood: tested('combat'),
  simeonAtwood: tested('agility'),
  williamHemlock: tested('intellect'),
  riverHawthorne: tested('willpower'),
  gideonMizrah: (_state, self, investigator) => [
    parley(self, self.code, investigator, { actions: 3, then: [aside(self)] }),
  ],
  judithPark: (state, self, investigator) =>
    getInvestigator(state, investigator).resources >= 5
      ? [
          parley(self, self.code, investigator, {
            costs: [{ type: 'SpendResources', investigator, amount: 5 }],
            then: [aside(self)],
          }),
        ]
      : [],
  theoPeters: (state, self, investigator) =>
    getInvestigator(state, investigator).hand.length >= 3
      ? [
          parley(self, self.code, investigator, {
            costs: [{ type: 'DiscardRandomFromHand', investigator, amount: 3 }],
            then: [aside(self)],
          }),
        ]
      : [],
}

for (const resident of Object.keys(RESIDENTS) as ValleyResident[]) {
  const abilities = PARLEY[resident]
  registerEnemy({
    code: enemySide(resident),
    damageTaken: (state, self, amount) => shieldedByBertie(state, self, amount),
    ...(abilities ? { abilities } : {}),
    ...(resident === 'motherRachel'
      ? {
          healthModifier: (state) => 2 * state.investigators.length,
          // Después de que le inflijas daño: otro Habitante de su Lugar, a tu elección, te ataca.
          forced: (state, trigger, self) =>
            trigger.type === 'afterDealDamage' && trigger.enemy === self.id
              ? chooseEnemy(
                  trigger.investigator,
                  residentsAt(state, self.location).filter((e) => e.id !== self.id),
                  (e) => [
                    {
                      type: 'EnemyAttack',
                      enemy: e.id,
                      investigator: trigger.investigator,
                      exhaustAfter: false,
                    },
                  ],
                )
              : [],
        }
      : {}),
    // Gideon: después de que te ataque, descarta 1 carta de tu mano al azar.
    ...(resident === 'gideonMizrah'
      ? {
          forced: (_state, trigger, self) =>
            trigger.type === 'afterEnemyAttack' && trigger.enemy === self.id
              ? [{ type: 'DiscardRandomFromHand', investigator: trigger.investigator, amount: 1 }]
              : [],
        }
      : {}),
  })
}

registerEnemy({
  code: FEAST.bertieMusgrave,
  // Errante (Lugar de la madre Rachel, por cualquiera de sus lados).
  patrol: (state) => {
    const asEnemy = Object.values(state.enemies).find((e) => e.code === enemySide('motherRachel'))
    if (asEnemy) return [asEnemy.location]
    const placed = Object.values(state.placedAssets ?? {}).find(
      (a) => a.code === RESIDENTS.motherRachel.code,
    )
    return placed?.placement.type === 'location' ? [placed.placement.location] : null
  },
  forced: (state, trigger, self) =>
    trigger.type === 'enemyDefeated' && trigger.enemy.id === self.id
      ? [
          {
            type: 'ScenarioSpecific',
            key: 'bertie',
            data: { investigator: trigger.by ?? activeInvestigators(state)[0]?.id ?? '' },
          },
        ]
      : [],
})
