import './dunwich-investigators'
import './original-core-investigators'
import './chaos-selection'
import './leyline-support'
import './field-support'
import './opening-archives'
import {
  upgradeDiscount,
  afterUpgrade,
  newCardSurcharge,
  newCardDiscount,
  planningCustomizationCost,
  type PlanningPeriod,
} from './campaign-planning/economy'
import './campaign-planning'
import './direct-effects'
import './round-effects'
import './skill-replacement'
import './next-test-effects'
import './attack-history'
import './protected-draw'
import './action-history'
import './reused-mechanics'
import './upgraded-variants'
import './backup-events'
import './support-skills'
import './damage-turn'
import './tools-parley'
import './charged-assets'
import './resource-reactions'
import './protection-tools'
import './test-recovery'
import './services-parley'
import './token-skills'
import './conditional-assets'
import './deck-divination'
import './secret-scrolls'
import './therapeutic-recovery'
import './improvised-survival'
import './slot-search'
import './enemy-relocation'
import './warning-shot'
import './chance-encounter'
import './temporary-skills'
import './next-turn-benefits'
import './discard-reactions'
import './fortune-dilemmas'
import './quick-shot'
import './spell-field-tools'
import './play-economy'
import './event-economy'
import './combat-support'
import './token-reveals'
import './bless-curse'
import './sealed-tokens'
import './token-triggers'
import './lasting-attachments'
import './damage-reactions'
import './encounter-draws'
import './reused-capabilities'
import { investigatorTraitsAllow, deckSlotsAllow, extraDeckAllows, isStandard } from './decks'
import './rex-murphy'
import './grouped-import'
import './immediate-action-events'
import './immediate-action-skills'
import './synergy-attacks'
import './synergy'
import './targeted-events'
import './exclusive-skills'
import './skill-utilities'
import './skill-tricks'
import './support-allies'
import './simple-assets'
import './starter-actions'
import './restricted-slots'
import './sequenced-events'
import './permanent-talents'
import './phase-bonuses'
import './movement-skills'
import './reactive-events'
import './direct-events'
import './search-assets'
import './attached-upgrades'
import './survivor-deck'
import './basic-abilities'
import './basic-events'
import './asset-utilities'
/**
 * Partida de campaña: lo que dura entre escenarios. El registro de campaña lo
 * escribe el motor durante cada escenario (notas, experiencia, trauma…); aquí
 * se guarda, se usa para preparar el siguiente escenario y se gasta la
 * experiencia en mejorar los mazos (reglamento, "Deck Customization", y guía de
 * campaña, "Earning and Spending Experience").
 */
import {
  allPlayerCardDefs,
  customizationCost,
  sheetChoices,
  customizedCard,
  retainedCustomizations,
  validCustomizations,
  type Customizations,
  createGame,
  shuffle,
  nextInt,
  seedRng,
  emptyCampaignLog,
  deckOptionAllows,
  isPermanent,
  offClassAllowed,
  playerCardBehavior,
  playerCardDef,
  treacheryBehavior,
  investigatorBehavior,
  type Boon,
  type CampaignLog,
  type CardCode,
  type Difficulty,
  type GameState,
  type InvestigatorId,
  type PlayerCardDef,
  type ScenarioOutcome,
  type ExperienceGain,
} from '@lcg/engine'
import {
  campaignDefinition,
  type CampaignScenario,
  type ScenarioContext,
} from './campaign-definition'
import {
  assertEncounterSetVariant,
  prepareEncounterVariant,
  type EncounterSetVariant,
} from './encounter-variants'
import {
  basicWeaknessPool,
  limitedOptionProblems,
  validateDeck,
  withRandomBasicWeakness,
  type DeckProblem,
} from './decks'
import {
  IN_THE_THICK_OF_IT,
  startingExperience,
  startingExperienceSpent,
  tabooSurcharge,
} from './survivor-deck/card-08125'
import {
  code,
  investigatorSetup,
  starterInvestigator,
  starterDeck,
  STARTER_DECKS,
} from './core-2026/player-cards'
// Campañas registradas.
import './brethren-of-ash/definition'
import './night-of-the-zealot/definition'
import './midwinter-gala/definition'
import './excelsior/definition'
import './carnevale/definition'
import './the-path-to-carcosa/definition'
import './call-of-the-plaguebearer/definition'
import './the-dunwich-legacy/definition'
import './fortune-and-folly/definition'
import './edge-of-the-earth/definition'
import './hemlock-vale/definition'
// Comportamiento de las cartas: hace falta para saber cuáles se pueden comprar.
import './core-2026/cards'
import './core-2026/investigators'
import './core-2026/upgrades'
import './core-2026/meat-cleaver'
import './core-2026/weaknesses'
import './dunwich-pilot'
import './dunwich-followup'
import './dunwich-support'
import './reprints-wave-1'
import './reprints-wave-2'
import './reprints-wave-3'
import './classic-foundations'
import './classic-equipment'
import './reactive-support'
import './combat-tools'
import './conditional-commit'
import './variable-icons'
import './context-skills'
import './result-skills'
import './test-modifiers'
import './distributed-results'
import './basic-action-skills'
import './ashcan-pete'
import './jenny-barnes'
import './lola-hayes'
import './andre-patel'
import './wendy-adams'
import './father-mateo'
import './marie-lambeau'
import './stella-clark'
import './stella-sideboard'
import './nathaniel-cho'
import './harvey-walters'
import './tommy-muldoon'
import './miguel-de-la-cruz'

export type DeckKey = keyof typeof STARTER_DECKS

export interface CampaignInvestigator {
  taboo?: '1.2'
  planning?: PlanningPeriod | undefined
  customizations?: Customizations
  id: InvestigatorId
  /** Mazo actual (sin los apoyos de historia, que se añaden al empezar cada escenario). */
  deck: CardCode[]
  /** Cards exiled during the last scenario (Déjà Vu discounts repurchasing up to 3). */
  exiled?: CardCode[]
  /** Déjà Vu discounts already used since the last scenario. */
  dejaVuUsed?: number
  /** Remaining same-level Myriad copies granted in this upgrade period. */
  myriadCredits?: Record<CardCode, number>
  /**
   * Deck slots opened by upgrades to Permanent versions since the last scenario. FAQ 1.18
   * only fills slots left by removed cards for free; these must be filled paying (FAQ 1.8).
   */
  owedFills?: number
}

export interface ScenarioResult {
  scenario: string
  outcome: ScenarioOutcome
  /** Deliberately skipped before investigator setup, rather than played and lost. */
  skipped?: boolean
  /** Experiencia ganada en el escenario por cada investigador. */
  xp: Record<InvestigatorId, number>
  experience?: ExperienceGain[]
  /** Final scenario score, when that scenario awards points. */
  score?: number
}

export interface Campaign {
  /** Optional Carnevale interlude, inserted before this campaign position. */
  carnevaleAt?: number
  /** Absent in legacy saves: retain the campaign's original encounter sets. */
  encounterSetVariant?: EncounterSetVariant
  boons?: Boon[]
  weaknessChoices?: Record<string, CardCode[]>
  /** Id de la definición de campaña. */
  id: string
  difficulty: Difficulty
  /** Escenario que toca jugar (índice en los escenarios de la definición). */
  scenarioIndex: number
  investigators: CampaignInvestigator[]
  log: CampaignLog
  results: ScenarioResult[]
}

/** Un investigador con su mazo: un mazo inicial de la caja o una lista propia. */
export type CampaignMember =
  | DeckKey
  | {
      investigator: CardCode
      cards: CardCode[]
      customizations?: Customizations
      /** Chosen when creating a deck with In the Thick of It; totals exactly two. */
      startingTrauma?: { physical: number; mental: number }
    }

export function newCampaign(
  campaignId: string,
  members: CampaignMember[],
  difficulty: Difficulty,
  seed = 1,
  boons: Boon[] = [],
  rewards: CardCode[] = [],
  openingScenario?: string,
  encounterSetVariant?: EncounterSetVariant,
  taboo12: readonly string[] = [],
): Campaign {
  assertEncounterSetVariant(campaignId, encounterSetVariant)
  const definition = campaignDefinition(campaignId)
  if (openingScenario && !definition.openingScenarios?.includes(openingScenario))
    throw new Error('Escenario inicial no permitido')
  if (campaignDefinition(campaignId).standalone)
    boons = boons.filter((b) => b !== 'ancients' && b !== 'persephone')
  if (members.length < 1 || members.length > 4)
    throw new Error('La campaña necesita de 1 a 4 investigadores')
  const weaknessChoices: Record<string, CardCode[]> = {}
  // One pool for the whole group: two investigators never get the same weakness (C7).
  const taken: CardCode[] = []
  const bearer = (investigator: CardCode) => ({
    investigator,
    players: members.length,
    campaign: !definition.standalone,
  })
  const investigators: CampaignInvestigator[] = members.map((member, n) => {
    if (typeof member !== 'string') {
      // Un mazo propio sin debilidad básica recibe una al azar (reglamento).
      const deck = withRandomBasicWeakness(
        member.cards,
        seed + n,
        taken,
        bearer(member.investigator),
      )
      taken.push(...deck.filter((c) => playerCardDef(c)?.weakness === 'basicweakness'))
      return {
        id: member.investigator,
        deck,
        ...(member.customizations
          ? {
              customizations: Object.fromEntries(
                Object.entries(member.customizations).map(([c, s]) => [c, { ...s }]),
              ),
            }
          : {}),
      }
    }
    const list = STARTER_DECKS[member]
    if (!list) throw new Error(`Mazo desconocido: ${member}`)
    return { id: list.investigatorCode ?? code(list.investigator), deck: starterDeck(member) }
  })
  for (const i of investigators) if (taboo12.includes(i.id)) i.taboo = '1.2'
  if (boons.includes('morrigan')) {
    for (const [n, i] of investigators.entries()) {
      const member = members[n]!
      if (
        typeof member !== 'string' &&
        member.cards.some((c) => playerCardDef(c)?.weakness === 'basicweakness')
      )
        continue
      i.deck = i.deck.filter((c) => playerCardDef(c)?.weakness !== 'basicweakness')
      const [pool] = shuffle(basicWeaknessPool(bearer(i.id)), seedRng(seed + n))
      weaknessChoices[i.id] = pool.slice(0, 3)
    }
  }
  // RR "Choose Investigators": each investigator in the group has a different title, so two
  // versions of the same investigator (Marie Lambeau 05006 and 60451) cannot play together.
  if (new Set(investigators.map((i) => investigatorTitle(i.id))).size !== investigators.length)
    throw new Error('Un investigador no puede repetirse')
  if (
    investigators.some((i) => !playerCardDef(i.id) || i.deck.some((code) => !playerCardDef(code)))
  )
    throw new Error('Contenido de mazo desconocido')
  for (const investigator of investigators) assertDeck(investigator, true, rewards)
  // It is unique: a second copy could never enter play.
  if (investigators.filter((i) => i.deck.includes(GREAT_WORK)).length > 1)
    throw new Error('deck.problem.greatWorkGroup')
  const log = emptyCampaignLog(investigators.map((i) => i.id))
  if (openingScenario) log.values.openingScenario = openingScenario
  for (const [n, investigator] of investigators.entries()) {
    const record = log.investigators[investigator.id]!
    record.mentalTrauma += investigator.deck.filter((c) => c === '04109').length
    if (investigator.deck.includes('11095') && definition.standalone)
      throw new Error('deck.problem.campaignOnly')
    record.xp +=
      startingExperience(investigator.deck) -
      startingExperienceSpent(investigator.deck, investigator.customizations, investigator.taboo)
    if (investigator.taboo && record.xp < 0) throw new Error('setup.tabooBudget')
    if (!investigator.deck.includes(IN_THE_THICK_OF_IT)) continue
    const source = members[n]!
    const trauma = typeof source === 'string' ? undefined : source.startingTrauma
    if (
      !trauma ||
      !Number.isInteger(trauma.physical) ||
      !Number.isInteger(trauma.mental) ||
      trauma.physical < 0 ||
      trauma.mental < 0 ||
      trauma.physical + trauma.mental !== 2
    )
      throw new Error('In the Thick of It requires a choice of two physical and/or mental trauma')
    record.physicalTrauma += trauma.physical
    record.mentalTrauma += trauma.mental
  }
  // Father Mateo: bonus experience when the campaign begins.
  for (const investigator of investigators)
    log.investigators[investigator.id]!.xp +=
      (playerCardDef(investigator.id)?.bonusExperience ?? 0) +
      investigator.deck.reduce((n, c) => n + (playerCardDef(c)?.bearerExperience ?? 0), 0)
  if (rewards.length) log.rewards = [...new Set(rewards)]
  if (boons.includes('ancients') && !campaignDefinition(campaignId).standalone) {
    for (const record of Object.values(log.investigators)) record.xp += 5
  }
  return {
    ...(boons.length ? { boons: [...new Set(boons)] } : {}),
    ...(Object.keys(weaknessChoices).length ? { weaknessChoices } : {}),
    id: campaignId,
    ...(encounterSetVariant === 'chapter-two' ? { encounterSetVariant } : {}),
    difficulty,
    scenarioIndex: 0,
    investigators,
    log,
    results: [],
  }
}

/** Orden de escenarios de esta partida, conservando la elección del prólogo. */
export function campaignScenarios(campaign: Campaign): CampaignScenario[] {
  const definition = campaignDefinition(campaign.id)
  const first = campaign.log.values.openingScenario
  const insertSide = (scenarios: CampaignScenario[]) => {
    const result = [...scenarios]
    if (campaign.carnevaleAt !== undefined)
      result.splice(
        campaign.carnevaleAt,
        0,
        campaignDefinition('carnevale-of-horrors').scenarios[0]!,
      )
    return result
  }
  if (definition.route) return insertSide(definition.route(campaign.log))
  if (!first || !definition.openingScenarios?.includes(first))
    return insertSide(definition.scenarios)
  const opening = definition.scenarios.filter((s) => definition.openingScenarios!.includes(s.id))
  return insertSide([
    ...opening.filter((s) => s.id === first),
    ...opening.filter((s) => s.id !== first),
    ...definition.scenarios.filter((s) => !definition.openingScenarios!.includes(s.id)),
  ])
}

export function canAddCarnevale(campaign: Campaign): boolean {
  return (
    !campaignDefinition(campaign.id).standalone &&
    campaign.carnevaleAt === undefined &&
    campaign.scenarioIndex > 0 &&
    canPlayNext(campaign) &&
    scenarioEntry(campaign)?.allowSideStoryBefore !== false &&
    campaignScenarios(campaign)[campaign.scenarioIndex - 1]?.allowDeckChangesAfter !== false &&
    activeMembers(campaign).every((i) => (campaign.log.investigators[i.id]?.xp ?? 0) >= 3)
  )
}

export function addCarnevale(campaign: Campaign): Campaign {
  if (!canAddCarnevale(campaign))
    throw new Error('Carnevale no disponible como historia secundaria')
  const investigators = { ...campaign.log.investigators }
  for (const i of activeMembers(campaign))
    investigators[i.id] = { ...investigators[i.id]!, xp: investigators[i.id]!.xp - 3 }
  return {
    ...campaign,
    carnevaleAt: campaign.scenarioIndex,
    log: { ...campaign.log, investigators },
  }
}

function scenarioEntry(campaign: Campaign): CampaignScenario | null {
  return campaignScenarios(campaign)[campaign.scenarioIndex] ?? null
}

/** Id del escenario que toca jugar, o null si la campaña ha terminado. */
export function currentScenario(campaign: Campaign): string | null {
  return scenarioEntry(campaign)?.id ?? null
}

/** Investigadores que siguen en la campaña (ni muertos ni enloquecidos). */
/** Printed title of an investigator; different versions of one investigator share it. */
export function investigatorTitle(code: CardCode): string {
  return playerCardDef(code)?.name ?? code
}

export function sameInvestigatorTitle(a: CardCode, b: CardCode): boolean {
  return investigatorTitle(a) === investigatorTitle(b)
}

export function activeMembers(campaign: Campaign): CampaignInvestigator[] {
  return campaign.investigators.filter((i) => {
    const record = campaign.log.investigators[i.id]
    return !record?.killed && !record?.insane
  })
}

/**
 * La campaña sigue y su siguiente escenario está disponible. Entre escenarios se puede
 * comprar y reparar el mazo aunque todavía no sea válido (`canPlayNext` lo exige).
 */
export function campaignCanContinue(campaign: Campaign): boolean {
  return (
    !!scenarioEntry(campaign)?.build &&
    !campaign.log.notes.includes(CAMPAIGN_LOST) &&
    activeMembers(campaign).length > 0 &&
    !replaceableMembers(campaign).length &&
    !pendingTransfers(campaign).length
  )
}

/** El escenario que toca ya se puede jugar: la campaña sigue y los mazos son válidos. */
export function canPlayNext(campaign: Campaign): boolean {
  return campaignCanContinue(campaign) && !deckIssues(campaign).length
}

/**
 * Las recompensas de mazos ya creados siguen siendo válidas; los guardados antiguos
 * no anotaban en el registro las ganadas en campañas anteriores.
 */
function memberRewards(campaign: Campaign, member: CampaignInvestigator): CardCode[] {
  return [...(campaign.log.rewards ?? []), ...member.deck.filter((c) => playerCardDef(c)?.reward)]
}

/**
 * Motivos por los que un mazo activo no puede empezar el siguiente escenario, con las
 * mismas reglas que `startScenario`, para avisar antes de intentarlo.
 */
export function deckIssues(
  campaign: Campaign,
): { investigator: InvestigatorId; problem: DeckProblem }[] {
  return activeMembers(campaign).flatMap((member) =>
    memberDeckProblems(member, false, memberRewards(campaign, member)).map((problem) => ({
      investigator: member.id,
      problem,
    })),
  )
}

/** Prepara el escenario que toca con el estado de la campaña (trauma, bolsa del caos). */
export function startScenario(campaign: Campaign, seed: number, interactive = true): GameState {
  const entry = scenarioEntry(campaign)
  if (!entry?.build) throw new Error(`Escenario no disponible: ${entry?.id ?? '—'}`)
  const definition = campaignDefinition(campaign.id)
  const members = activeMembers(campaign)
  if (!members.length) throw new Error('No quedan investigadores que puedan continuar')
  if (campaign.log.notes.includes(CAMPAIGN_LOST)) throw new Error('La campaña ha terminado')
  if (replaceableMembers(campaign).length) throw new Error('Falta elegir un investigador sustituto')
  if (pendingTransfers(campaign).length) throw new Error('Falta elegir el nuevo portador')
  for (const investigator of members)
    assertDeck(investigator, false, memberRewards(campaign, investigator))
  const context: ScenarioContext = {
    ...(campaign.encounterSetVariant === 'chapter-two'
      ? { encounterSetVariant: campaign.encounterSetVariant }
      : {}),
    difficulty: campaign.difficulty,
    log: campaign.log,
    seed,
    investigators: members.map((i) => i.id),
  }
  const carry = campaign.log.valley?.carry
  const scenario = prepareEncounterVariant(
    entry.build(context),
    campaign.id,
    campaign.encounterSetVariant,
  )
  const game = createGame({
    seed,
    difficulty: campaign.difficulty,
    interactive,
    boons: campaign.boons ?? [],
    weaknessChoices: Object.fromEntries(
      Object.entries(campaign.weaknessChoices ?? {}).filter(
        ([id]) => !campaign.log.values['boonWeakness:' + id],
      ),
    ),
    campaignLog: {
      ...campaign.log,
      // Lo arrastrado del preludio se aplica una sola vez, al preparar este escenario.
      ...(campaign.log.valley?.carry || campaign.log.valley?.leadDoom
        ? {
            valley: (({ carry: _carry, leadDoom: _doom, ...valley }) => valley)(
              campaign.log.valley,
            ),
          }
        : {}),
      values: Object.fromEntries(
        Object.entries(campaign.log.values).filter(
          ([key]) => !/^(peltShipment|ravenQuill):/.test(key),
        ),
      ),
    },
    scenario: {
      ...scenario,
      ...(campaign.scenarioIndex === 0 && definition.prologue
        ? { prologue: definition.prologue }
        : {}),
      // Reglamento: en campaña, la bolsa del caos sigue como acabó el escenario anterior.
      chaosBag: [
        ...(entry.id === 'carnevale-of-horrors' && !definition.standalone
          ? (definition.sideStoryChaosBag?.(context) ?? definition.chaosBags[campaign.difficulty])
          : scenario.chaosBag),
        ...campaign.log.chaosTokens,
      ],
    },
    investigators: members.map((i) => {
      const record = campaign.log.investigators[i.id]
      // Los apoyos de historia y debilidades ganados van en el mazo (salvo los que el
      // escenario pone en juego).
      const earned = (record?.storyAssets ?? []).filter(
        (code) => !entry.storyAssetsInPlay?.includes(code),
      )
      return {
        ...investigatorSetup(i.id, [
          ...i.deck.filter((code) => !campaign.log.removedCards?.includes(code)),
          ...earned.filter((code) => !campaign.log.removedCards?.includes(code)),
          ...(campaign.log.values['boonWeakness:' + i.id]
            ? [campaign.log.values['boonWeakness:' + i.id]!]
            : []),
        ]),
        physicalTrauma: record?.physicalTrauma ?? 0,
        ...(carry?.[i.id] ? { carried: carry[i.id] } : {}),
        ...(campaign.log.valley?.leadDoom === i.id ? { startingDoom: 1 } : {}),
        ...(i.customizations ? { customizations: i.customizations } : {}),
        ...(i.taboo ? { taboo: i.taboo } : {}),
        mentalTrauma: record?.mentalTrauma ?? 0,
      }
    }),
  })
  // The prologue can pause before setup messages run; save the choice from the first frame.
  return campaign.encounterSetVariant === 'chapter-two'
    ? { ...game, scenarioMeta: { ...game.scenarioMeta, chapterTwoEncounters: 1 } }
    : game
}

/** Clave del registro que guarda un traspaso pendiente de elegir heredero. */
const TRANSFER = 'transfer:'

const leftCampaign = (log: CampaignLog, id: string) =>
  !!log.investigators[id]?.killed || !!log.investigators[id]?.insane

/**
 * Guía de El camino a Carcosa: si el portador de una carta que se transfiere abandona la
 * campaña, se elige a otro investigador que siga en ella. Con un solo candidato pasa
 * directamente; con varios queda pendiente hasta `chooseTransferHeir`.
 */
function transferFromLeavers(campaign: Campaign, log: CampaignLog): CampaignLog {
  const codes = campaignDefinition(campaign.id).transferOnLeave ?? []
  const heirs = campaign.investigators.filter((i) => !leftCampaign(log, i.id))
  if (!codes.length || !heirs.length) return log
  let investigators = log.investigators
  let values = log.values
  for (const code of codes)
    for (const member of campaign.investigators) {
      const record = investigators[member.id]
      if (!record || !leftCampaign(log, member.id) || !record.storyAssets.includes(code)) continue
      const index = record.storyAssets.indexOf(code)
      investigators = {
        ...investigators,
        [member.id]: { ...record, storyAssets: record.storyAssets.filter((_, n) => n !== index) },
      }
      if (heirs.length === 1) {
        const heir = investigators[heirs[0]!.id]!
        investigators = {
          ...investigators,
          [heirs[0]!.id]: { ...heir, storyAssets: [...heir.storyAssets, code] },
        }
      } else values = { ...values, [TRANSFER + code]: member.id }
    }
  return { ...log, investigators, values }
}

/** Cartas que esperan a que el grupo elija su nuevo portador, con los candidatos. */
export function pendingTransfers(
  campaign: Campaign,
): { card: CardCode; from: InvestigatorId; candidates: InvestigatorId[] }[] {
  const candidates = activeMembers(campaign).map((i) => i.id)
  return Object.entries(campaign.log.values)
    .filter(([key]) => key.startsWith(TRANSFER))
    .map(([key, from]) => ({ card: key.slice(TRANSFER.length), from, candidates }))
}

/** Asigna la carta pendiente al investigador elegido. */
export function chooseTransferHeir(
  campaign: Campaign,
  card: CardCode,
  heir: InvestigatorId,
): Campaign {
  const pending = pendingTransfers(campaign).find((p) => p.card === card)
  if (!pending) throw new Error(`No hay traspaso pendiente de ${card}`)
  if (!pending.candidates.includes(heir)) throw new Error(`${heir} no puede recibir ${card}`)
  const record = campaign.log.investigators[heir]!
  const values = { ...campaign.log.values }
  delete values[TRANSFER + card]
  return {
    ...campaign,
    log: {
      ...campaign.log,
      values,
      investigators: {
        ...campaign.log.investigators,
        [heir]: { ...record, storyAssets: [...record.storyAssets, card] },
      },
    },
  }
}

/** Clave del registro que enlaza a un investigador que dejó la campaña con su sustituto. */
const REPLACED_BY = 'replacedBy:'

/** Nota del registro con la que una resolución da la campaña por perdida. */
const CAMPAIGN_LOST = 'campaignLost'

/** Investigadores muertos o enloquecidos cuyo jugador aún no ha elegido sustituto. */
export function replaceableMembers(campaign: Campaign): InvestigatorId[] {
  // Sin escenarios por jugar o con la campaña perdida no hay a quién sustituir.
  if (!scenarioEntry(campaign) || campaign.log.notes.includes(CAMPAIGN_LOST)) return []
  return campaign.investigators
    .filter((i) => leftCampaign(campaign.log, i.id) && !campaign.log.values[REPLACED_BY + i.id])
    .map((i) => i.id)
}

/** Mazos iniciales de investigadores que aún no han participado en la campaña. */
export function replacementOptions(campaign: Campaign): DeckKey[] {
  return (Object.keys(STARTER_DECKS) as DeckKey[]).filter((key) => {
    const list = STARTER_DECKS[key]!
    const id = list.investigatorCode ?? code(list.investigator)
    return !campaign.log.investigators[id] && !campaign.log.values[USURPED + id]
  })
}

/**
 * La campaña se ha perdido: lo dice una resolución, o nadie puede seguir y ningún
 * jugador puede elegir un investigador nuevo (reglamento, "Campaign Play").
 */
export function campaignLost(campaign: Campaign): boolean {
  if (campaign.log.notes.includes(CAMPAIGN_LOST)) return true
  // Una resolución final puede ganar la campaña aunque todos mueran o enloquezcan
  // (La hora bruja, R2/R4/R5; La reina de ceniza también lo anota).
  if (campaign.log.notes.includes('campaignWon')) return false
  return (
    !activeMembers(campaign).length &&
    !(replaceableMembers(campaign).length && replacementOptions(campaign).length)
  )
}

/**
 * Reglamento, "Campaign Play": el jugador cuyo investigador muere, enloquece o es
 * devorado elige otro que no se haya usado en la campaña y le crea un mazo de nivel 0.
 * Si un apoyo que se transfiere seguía en poder de quien se fue, el sustituto puede
 * recibirlo (guía de El camino a Carcosa).
 */
export function replaceInvestigator(
  campaign: Campaign,
  leaving: InvestigatorId,
  member: CampaignMember,
  seed = 1,
  taboo12 = false,
): Campaign {
  if (!replaceableMembers(campaign).includes(leaving))
    throw new Error(`${leaving} no necesita sustituto`)
  const fresh = newCampaign(
    campaign.id,
    [member],
    campaign.difficulty,
    seed,
    [],
    campaign.log.rewards ?? [],
    undefined,
    undefined,
    taboo12
      ? [typeof member === 'string' ? starterInvestigator(member).id : member.investigator]
      : [],
  )
  const joining = fresh.investigators[0]!
  if (
    campaign.log.investigators[joining.id] ||
    campaign.log.values[USURPED + joining.id] ||
    activeMembers(campaign).some((i) => i.id !== leaving && sameInvestigatorTitle(i.id, joining.id))
  )
    throw new Error('Un investigador no puede repetirse')
  if (
    joining.deck.includes(GREAT_WORK) &&
    (campaign.log.investigators[HOMUNCULUS] ||
      activeMembers(campaign).some((i) => i.deck.includes(GREAT_WORK)))
  )
    throw new Error('deck.problem.greatWorkGroup')
  const last = campaign.results.at(-1)?.scenario
  if (
    last &&
    campaign.log.investigators[leaving]?.killed &&
    campaignDefinition(campaign.id).inheritExperienceAfter?.includes(last)
  ) {
    const earned = campaign.results.reduce((n, r) => n + (r.xp[leaving] ?? 0), 0)
    fresh.log.investigators[joining.id]!.xp += Math.ceil(Math.max(0, earned) / 2)
  }
  const next: Campaign = {
    ...campaign,
    investigators: [...campaign.investigators, joining],
    log: {
      ...campaign.log,
      values: { ...campaign.log.values, [REPLACED_BY + leaving]: joining.id },
      investigators: {
        ...campaign.log.investigators,
        [joining.id]: fresh.log.investigators[joining.id]!,
      },
    },
  }
  return { ...next, log: transferFromLeavers(next, next.log) }
}

/** Log key of an investigator whose place was taken by the homunculus. */
const USURPED = 'usurped:'

/** Investigator that a player controls from now on: their own, or the one that usurped it. */
export const currentInvestigator = (campaign: Campaign, id: InvestigatorId): InvestigatorId =>
  campaign.log.values[USURPED + id] ?? id

/**
 * The Great Work: a defeated owner is replaced for the rest of the campaign. The deck stays,
 * with a random basic weakness instead of each signature card.
 */
function usurp(campaign: Campaign, game: GameState): Campaign {
  const owner = campaign.investigators.find((i) => {
    const played = game.investigators.find((x) => x.id === i.id)
    return i.deck.includes(GREAT_WORK) && played?.eliminated && !played.resigned
  })
  if (!owner) return campaign
  const old = owner.id
  let rng = game.rng
  const taken = campaign.investigators.flatMap((i) => i.deck)
  const deck = owner.deck
    .filter((c) => c !== GREAT_WORK)
    .map((c) => {
      if (!isSignature(c)) return c
      const all = basicWeaknessPool({
        investigator: HOMUNCULUS,
        players: campaign.investigators.length,
        campaign: !campaignDefinition(campaign.id).standalone,
      })
      const free = all.filter((w) => !taken.includes(w))
      const pool = free.length ? free : all
      let index: number
      ;[index, rng] = nextInt(rng, pool.length)
      taken.push(pool[index]!)
      return pool[index]!
    })
  const { [old]: record, ...others } = campaign.log.investigators
  // Everything recorded for that player follows the card in front of them.
  const renamed = (key: string) =>
    key.endsWith(':' + old) ? key.slice(0, -old.length) + HOMUNCULUS : key
  return {
    ...campaign,
    investigators: campaign.investigators.map((i) =>
      i.id === old ? { ...i, id: HOMUNCULUS, deck } : i,
    ),
    ...(campaign.weaknessChoices
      ? {
          weaknessChoices: Object.fromEntries(
            Object.entries(campaign.weaknessChoices).map(([id, c]) => [
              id === old ? HOMUNCULUS : id,
              c,
            ]),
          ),
        }
      : {}),
    log: {
      ...campaign.log,
      notes: campaign.log.notes.map(renamed),
      values: {
        ...Object.fromEntries(
          Object.entries(campaign.log.values).map(([k, v]) => [
            renamed(k),
            v === old ? HOMUNCULUS : v,
          ]),
        ),
        [USURPED + old]: HOMUNCULUS,
      },
      investigators: {
        ...others,
        // Trauma and the fate of the previous investigator do not pass to the new one.
        [HOMUNCULUS]: {
          xp: record?.xp ?? 0,
          physicalTrauma: 0,
          mentalTrauma: 0,
          storyAssets: record?.storyAssets ?? [],
        },
      },
    },
  }
}

/** Cierra el escenario terminado: guarda su registro y pasa al siguiente. */
export function finishScenario(campaign: Campaign, game: GameState): Campaign {
  if (!game.outcome) throw new Error('El escenario aún no ha terminado')
  if (game.scenarioId !== currentScenario(campaign) || game.difficulty !== campaign.difficulty)
    throw new Error('El resultado no pertenece al escenario actual de esta campaña')
  const played = game.campaignLog ?? campaign.log
  const expected = new Set(activeMembers(campaign).map((i) => i.id))
  const actual = new Set(game.investigators.map((i) => i.id))
  if (
    game.investigators.length !== expected.size ||
    actual.size !== expected.size ||
    [...actual].some((id) => !expected.has(id)) ||
    Object.keys(played.investigators).length !== campaign.investigators.length ||
    campaign.investigators.some((i) => !played.investigators[i.id])
  )
    throw new Error('El resultado no pertenece al escenario actual de esta campaña')
  // La experiencia no baja de 0 (Dead Ends puede restar más de lo ganado).
  const log = transferFromLeavers(campaign, {
    ...played,
    investigators: Object.fromEntries(
      Object.entries(played.investigators).map(([id, r]) => [id, { ...r, xp: Math.max(0, r.xp) }]),
    ),
  })
  // "Volver a jugar" (Asesinato en el hotel Excelsior, R2 y R3): el mismo escenario
  // vuelve a la preparación; solo se conserva lo anotado (el trauma) y no se gana
  // experiencia ni se cuenta como resultado.
  if (game.scenarioMeta?.replay === 1) {
    // Notes written by the resolution (doc 100, E9) are dropped with everything else.
    const investigators = Object.fromEntries(
      Object.entries(campaign.log.investigators).map(([id, before]) => {
        const after = log.investigators[id]
        return [
          id,
          after
            ? {
                ...before,
                physicalTrauma: after.physicalTrauma,
                mentalTrauma: after.mentalTrauma,
                ...(after.killed ? { killed: true } : {}),
                ...(after.insane ? { insane: true } : {}),
              }
            : before,
        ]
      }),
    )
    return {
      ...campaign,
      log: {
        ...campaign.log,
        investigators,
        values: { ...campaign.log.values, [`replayed:${game.scenarioId}`]: '1' },
      },
    }
  }
  const experience = [...(game.experience ?? [])]
  if (game.scenarioMeta?.skipped !== 1)
    for (const i of campaign.investigators) {
      if (!i.deck.includes('03308')) continue
      const record = log.investigators[i.id]
      const playedBy = game.investigators.find((x) => x.id === i.id)
      if (!record || !playedBy) continue
      if (playedBy.eliminated && !playedBy.resigned) record.killed = true
      else if (!i.deck.includes('11095')) {
        record.xp += 2
        experience.push({ investigator: i.id, bonus: 2, victory: 0, amount: 2 })
      }
    }
  if (game.scenarioMeta?.skipped !== 1)
    for (const i of campaign.investigators) {
      const record = log.investigators[i.id]
      const playedBy = game.investigators.find((x) => x.id === i.id)
      if (!record || !playedBy) continue
      // "Forced - When you are defeated: You are killed."
      if (i.id === HOMUNCULUS && playedBy.eliminated && !playedBy.resigned) record.killed = true
      if (!i.deck.includes(GREAT_WORK) || i.deck.includes('11095')) continue
      record.xp += 1
      experience.push({ investigator: i.id, bonus: 1, victory: 0, amount: 1 })
    }
  const xp = Object.fromEntries(
    campaign.investigators.map((i) => [
      i.id,
      (log.investigators[i.id]?.xp ?? 0) - (campaign.log.investigators[i.id]?.xp ?? 0),
    ]),
  )
  const finished: Campaign = {
    ...campaign,
    scenarioIndex: campaign.scenarioIndex + 1,
    investigators: campaign.investigators.map(
      ({
        exiled: _last,
        dejaVuUsed: _used,
        owedFills: _owed,
        myriadCredits: _myriad,
        planning: _planning,
        ...i
      }) => {
        // RR Exile: exiled copies leave the deck; they must be purchased again (FAQ 1.18).
        const exiled = (game.exiled ?? []).filter((e) => e.investigator === i.id).map((e) => e.code)
        const deck = i.deck.filter((code) => !log.removedCards?.includes(code))
        for (const code of exiled) if (deck.includes(code)) deck.splice(deck.indexOf(code), 1)
        // Dark Pact, Doomed…: another weakness took its place for the rest of the campaign.
        for (const { investigator, from, to } of game.replacedWeaknesses ?? []) {
          if (investigator !== i.id) continue
          const record = log.investigators[i.id]
          if (deck.includes(from)) deck[deck.indexOf(from)] = to
          else if (record?.storyAssets.includes(from))
            log.investigators[i.id] = {
              ...record,
              storyAssets: record.storyAssets.map((c, n, all) =>
                n === all.indexOf(from) ? to : c,
              ),
            }
        }
        const played = game.investigators.find((player) => player.id === i.id)
        const marked = [played?.refinedCard, ...(played?.markedSheets ?? [])].filter(
          (code) => code !== undefined && !!played?.customizations?.[code],
        ) as CardCode[]
        const sheets = marked.length
          ? {
              ...i.customizations,
              ...Object.fromEntries(marked.map((code) => [code, played!.customizations![code]!])),
            }
          : i.customizations
        const quill = String(game.campaignLog?.values['ravenQuill:' + i.id] ?? '')
          .split(',')
          .filter(Boolean)
        return {
          ...i,
          deck,
          ...(deck.includes('04109') ||
          deck.includes('08059') ||
          deck.includes('02110') ||
          quill.length > 0 ||
          Number(game.campaignLog?.values['peltShipment:' + i.id] ?? 0) > 0
            ? {
                planning: {
                  arcane: deck.filter((c) => c === '04109').length,
                  rabbit: deck.includes('08059'),
                  upgrades: 0,
                  ...(quill.length ? { quill } : {}),
                  pelt: Number(game.campaignLog?.values['peltShipment:' + i.id] ?? 0),
                },
              }
            : {}),
          ...(sheets ? { customizations: retainedCustomizations(deck, sheets) } : {}),
          ...(exiled.length ? { exiled } : {}),
        }
      },
    ),
    log,
    results: [
      ...campaign.results,
      {
        scenario: game.scenarioId,
        outcome: game.outcome,
        ...(game.scenarioMeta?.skipped === 1 ? { skipped: true } : {}),
        xp,
        ...(experience.length ? { experience } : {}),
        ...(typeof game.scenarioMeta?.score === 'number' ? { score: game.scenarioMeta.score } : {}),
      },
    ],
  }
  return usurp(finished, game)
}

// ---------------------------------------------------------------------------
// Mejorar el mazo con experiencia
// ---------------------------------------------------------------------------

/** Tamaño del mazo si la carta del investigador no lo indica (sin contar debilidades). */
export const DECK_SIZE = 30

/** Tamaño del mazo de un investigador (más lo que añaden sus cartas, como Collector). */
export const deckSizeOf = (investigator: InvestigatorId, deck: CardCode[] = []) =>
  (byCode(investigator)?.deckSize ?? DECK_SIZE) +
  deck.reduce((n, code) => n + (playerCardDef(code)?.deckSizeBonus ?? 0), 0)

/** Cartas exclusivas (y debilidades exclusivas) de cualquier investigador. */
const SIGNATURES = new Set(allPlayerCardDefs().flatMap((c) => c.signatures ?? []))
const isSignature = (card: CardCode) => SIGNATURES.has(card)

const byCode = (card: CardCode): PlayerCardDef | undefined => playerCardDef(card)

/** Content with a registered implementation, including cards with printed data only. */
export function isImplemented(card: CardCode): boolean {
  return !!(playerCardBehavior(card) || treacheryBehavior(card) || investigatorBehavior(card))
}

function assertAvailable(investigator: CardCode, cards: CardCode[]): void {
  const pending = [investigator, ...cards].filter(
    (code) => !playerCardDef(code) || !isImplemented(code),
  )
  if (pending.length) throw new Error(`Cartas no disponibles: ${[...new Set(pending)].join(', ')}`)
}

function memberDeckProblems(
  member: CampaignInvestigator,
  campaignStart: boolean,
  rewards: CardCode[],
): DeckProblem[] {
  // The homunculus keeps the deck of the investigator it usurped, whatever its options.
  if (member.id === HOMUNCULUS)
    return campaignStart ? [{ key: 'deck.problem.unknownInvestigator' }] : []
  return validateDeck(
    {
      id: member.id,
      name: member.id,
      investigator: member.id,
      cards: member.deck,
      ...(member.customizations ? { customizations: member.customizations } : {}),
    },
    campaignStart,
    rewards,
  ).problems
}

function assertDeck(
  member: CampaignInvestigator,
  campaignStart: boolean,
  rewards: CardCode[],
): void {
  assertAvailable(member.id, member.deck)
  const problems = memberDeckProblems(member, campaignStart, rewards)
  if (problems.length) throw new Error(problems[0]!.key)
}

/** Cuenta para el tamaño del mazo (ni debilidades, ni exclusivas, ni permanentes). */
const countsForSize = (card: CardCode) =>
  card !== '01000' && !byCode(card)?.weakness && !isSignature(card) && !isPermanent(card)

/** Cartas del mazo que cuentan para su tamaño. */
export const deckSize = (deck: CardCode[]) => deck.filter(countsForSize).length

export interface PurchaseOption {
  chooseTrauma?: boolean
  code: CardCode
  name: string
  level: number
  /** Experiencia que cuesta. */
  cost: number
  /** Versión de menor nivel del mazo que se sustituye al mejorarla. */
  replaces?: CardCode
  /** Hace falta quitar otra carta para no pasar del tamaño del mazo. */
  needsRemoval: boolean
  implemented: boolean
  /** Shrewd Analysis: a second copy may be upgraded for free, both versions at random. */
  analysis?: boolean
  /** Spell assets one of which must be branded when buying this card (Eldritch Brand). */
  brands?: CardCode[]
  exchange?: boolean
}

function member(campaign: Campaign, investigator: InvestigatorId): CampaignInvestigator {
  const found = campaign.investigators.find((i) => i.id === investigator)
  if (!found) throw new Error(`Investigador fuera de la campaña: ${investigator}`)
  return found
}

/** Cartas que el investigador puede comprar o mejorar con su experiencia actual. */
export function purchaseOptions(
  campaign: Campaign,
  investigator: InvestigatorId,
): PurchaseOption[] {
  const blocked =
    campaignScenarios(campaign)[campaign.scenarioIndex - 1]?.allowDeckChangesAfter === false
  const { deck } = member(campaign, investigator)
  if (investigator === HOMUNCULUS) return []
  const brand = brandedSpell(campaign.log, investigator)
  const analysis = deck.includes(SHREWD_ANALYSIS)
  const brands = brandCandidates(deck)
  const xp = campaign.log.investigators[investigator]?.xp ?? 0
  const options = byCode(investigator)?.deckOptions ?? []
  const full = deckSize(deck) >= deckSizeOf(investigator, deck)
  const self = member(campaign, investigator)
  const offClassLimit = byCode(investigator)?.offClassLevelZeroLimit
  const outsideCount = deck.filter((c) => {
    const d = byCode(c)
    return d && isStandard(c) && !d.reward && !options.some((o) => deckOptionAllows(o, d))
  }).length
  const extraCapacity = deck.reduce((n, c) => n + (byCode(c)?.extraDeckOption?.count ?? 0), 0)
  // FAQ 1.18: below the deck size after cards were removed, level 0 cards cost 0 experience.
  const short = freeFillSlots(self) > 0
  const excluded = byCode(investigator)?.excludedDeckTraits ?? []
  return allPlayerCardDefs()
    .map((card) => customizedCard(card, self.customizations))
    .filter(
      (card) =>
        ['asset', 'event', 'skill'].includes(card.type) &&
        !card.weakness &&
        !card.reward &&
        !card.story &&
        // RR Bonded: bonded cards are never purchased into a deck.
        !card.bondedCard &&
        !campaign.log.removedCards?.includes(card.code) &&
        ![IN_THE_THICK_OF_IT, '08071', '08019'].includes(card.code) &&
        isImplemented(card.code) &&
        !playerCardBehavior(card.code)?.purchaseAtCreation &&
        investigatorTraitsAllow(investigator, card) &&
        deckSlotsAllow(deck, card) &&
        !isSignature(card.code) &&
        !card.traits.some((trait) => excluded.includes(trait)) &&
        (!playerCardBehavior(card.code)?.requiredResearch ||
          campaign.log.notes.includes(playerCardBehavior(card.code)!.requiredResearch!)) &&
        (options.some((o) => deckOptionAllows(o, card)) ||
          offClassAllowed(byCode(investigator)!, card) ||
          extraDeckAllows(deck, card)),
    )
    .flatMap((card): PurchaseOption[] => {
      const base = {
        code: card.code,
        name: card.name,
        level: card.xp ?? 0,
        implemented: isImplemented(card.code),
        ...(card.code === '11098' &&
        (campaign.log.investigators[investigator]?.physicalTrauma ?? 0) > 0 &&
        (campaign.log.investigators[investigator]?.mentalTrauma ?? 0) > 0
          ? { chooseTrauma: true }
          : {}),
      }
      const copies = deck.filter(
        (c) =>
          byCode(c)?.name === card.name &&
          (!playerCardBehavior(card.code)?.deckLimitBySubtitle ||
            byCode(c)?.subname === card.subname),
      )
      // Mejora: una copia de menor nivel del mismo título pasa a la nueva versión. Se
      // ofrece desde cada versión inferior distinta, porque cuesta la diferencia (p. 22).
      const lower = [
        ...new Set(
          copies.filter(
            (c) =>
              ((customizedCard(byCode(c)!, self.customizations).xp ?? 0) < base.level ||
                (card.code === '53010' && c === '04236')) &&
              !isPermanent(c),
          ),
        ),
      ]
      // RR Exceptional: twice the printed level in experience.
      const price = (code: CardCode) =>
        (customizedCard(byCode(code)!, self.customizations).xp ?? 0) *
          (byCode(code)?.exceptional ? 2 : 1) +
        tabooSurcharge(code, self.taboo)
      const upgrade: PurchaseOption[] = lower.map((replaces) => ({
        ...base,
        cost: myriadCreditSource(self, card.code)
          ? 0
          : Math.max(0, price(card.code) - price(replaces) - upgradeDiscount(self, replaces)),
        replaces,
        needsRemoval: false,
        ...(analysis && UNKNOWN_CARDS.has(replaces) && deck.filter((c) => c === replaces).length > 1
          ? { analysis: true }
          : {}),
      }))
      // Carta nueva: como máximo 2 copias por título; cuesta al menos 1 experiencia.
      const add: PurchaseOption[] =
        !playerCardBehavior(card.code)?.requiredResearch &&
        (card.code !== ELDRITCH_BRAND || brands.length > 0) &&
        copies.length <
          (card.name === brand || (deck.includes('08046') && !isPermanent(card.code))
            ? 1
            : (card.deckLimit ?? 2))
          ? [
              {
                ...base,
                ...(card.code === ELDRITCH_BRAND ? { brands } : {}),
                cost:
                  myriadCreditSource(self, card.code) ||
                  (short && base.level === 0 && !isPermanent(card.code))
                    ? 0
                    : Math.max(
                        0,
                        Math.max(
                          1,
                          price(card.code) + newCardSurcharge(self) - newCardDiscount(self),
                        ) - dejaVu(self, deck, card.code),
                      ),
                needsRemoval:
                  (full && !isPermanent(card.code)) ||
                  limitedOptionProblems(
                    investigator,
                    [...deck.flatMap((c) => byCode(c) ?? []), card],
                    extraDeckAllows(deck, card) ? extraCapacity : 0,
                  ).length > 0 ||
                  (offClassLimit !== undefined &&
                    !options.some((o) => deckOptionAllows(o, card)) &&
                    outsideCount >=
                      offClassLimit + (extraDeckAllows(deck, card) ? extraCapacity : 0)),
              },
            ]
          : []
      const exchanges: PurchaseOption[] =
        campaign.results.length > 0 &&
        deck.includes('02110') &&
        (self.planning?.swaps ?? 0) < 2 * deck.filter((c) => c === '02110').length &&
        base.level === 0 &&
        !isPermanent(card.code) &&
        copies.length <
          (card.name === brand || deck.includes('08046') ? 1 : (card.deckLimit ?? 2)) &&
        removableCards(campaign, investigator).some(
          (c) => (byCode(c)?.xp ?? 0) === 0 && c !== card.code,
        )
          ? [{ ...base, cost: 0, needsRemoval: true, exchange: true }]
          : []
      return [...(blocked ? [] : [...upgrade, ...add]), ...exchanges].filter((o) => o.cost <= xp)
    })
}

const SHREWD_ANALYSIS = '04106'
/** Cards with the (Unidentified) or (Untranslated) subtitle; some old data lack it. */
const UNKNOWN_CARDS = new Set([
  '02021',
  '03025',
  '04022',
  '06112',
  '07022',
  '08033',
  '10044',
  '11035',
  '60210',
  '60259',
])
const ELDRITCH_BRAND = '11080'
const GREAT_WORK = '11068a'
/** Investigator that takes the place of a defeated owner of The Great Work. */
export const HOMUNCULUS = '11068b'

/** Name of the Spell recorded as branded by that investigator. */
export const brandedSpell = (log: CampaignLog, investigator: InvestigatorId) =>
  log.values['branded:' + investigator]
const brandCandidates = (deck: CardCode[]) =>
  [...new Set(deck)].filter((c) => {
    const card = byCode(c)
    return card?.type === 'asset' && card.traits.includes('Spell') && isStandard(c)
  })

const DEJA_VU = '60531'
/** Myriad copies share their title and level, including different print codes. */
function myriadCreditSource(self: CampaignInvestigator, code: CardCode): CardCode | undefined {
  const card = byCode(code)
  if (!card?.myriad) return undefined
  return Object.keys(self.myriadCredits ?? {}).find(
    (source) =>
      (self.myriadCredits?.[source] ?? 0) > 0 &&
      byCode(source)?.myriad &&
      byCode(source)?.name === card.name &&
      (byCode(source)?.xp ?? 0) === (card.xp ?? 0),
  )
}

/** Déjà Vu: 1 less to repurchase a card exiled during the last scenario (up to 3 cards). */
function dejaVu(member: CampaignInvestigator, deck: CardCode[], code: CardCode): number {
  const exiled = member.exiled ?? []
  return deck.includes(DEJA_VU) && (member.dejaVuUsed ?? 0) < 3 && exiled.includes(code) ? 1 : 0
}

/** Huecos del mazo que se rellenan gratis: los que dejaron cartas retiradas (FAQ 1.18). */
function freeFillSlots(self: CampaignInvestigator, deck = self.deck): number {
  return deckSizeOf(self.id, deck) - deckSize(deck) - (self.owedFills ?? 0)
}

/** El mazo resultante incumple una regla de construcción que antes cumplía. */
export class DeckProblemError extends Error {
  constructor(readonly problem: DeckProblem) {
    super(problem.key)
  }
}

/**
 * Cartas que se pueden quitar del mazo para hacer sitio: las que cuentan para su
 * tamaño (las permanentes no se pueden quitar una vez añadidas, FAQ).
 */
export function removableCards(campaign: Campaign, investigator: InvestigatorId): CardCode[] {
  const { deck } = member(campaign, investigator)
  return investigator === HOMUNCULUS ? [] : [...new Set(deck.filter(countsForSize))]
}

/**
 * Compra una carta (o mejora una de menor nivel) gastando experiencia. Si el
 * mazo está completo, `remove` es la carta que sale para hacer sitio.
 */
export function purchase(
  campaign: Campaign,
  investigator: InvestigatorId,
  card: CardCode,
  options: {
    remove?: CardCode
    upgrade?: boolean
    replaces?: CardCode
    healTrauma?: 'physical' | 'mental'
    /** Shrewd Analysis: upgrade two copies, each into a version chosen at random. */
    analysis?: boolean
    /** Randomness of that choice. */
    seed?: number
    /** Spell asset to brand with Eldritch Brand. */
    brand?: CardCode
  } = {},
): Campaign {
  if (options.analysis) return analyze(campaign, investigator, card, options)
  // Sin indicar qué versión se mejora, la más barata (la de mayor nivel).
  const [option] = purchaseOptions(campaign, investigator)
    .filter(
      (o) =>
        o.code === card &&
        !!(o.replaces || o.exchange) === !!options.upgrade &&
        (!options.replaces || o.replaces === options.replaces),
    )
    .sort((a, b) => a.cost - b.cost)
  if (!option) throw new Error(`No se puede comprar ${card}`)
  if (!option.implemented) throw new Error(`${option.name} aún no está implementada`)
  const out = option.replaces ?? (option.needsRemoval ? options.remove : undefined)
  if (option.needsRemoval && (!out || !removableCards(campaign, investigator).includes(out))) {
    throw new Error('Hay que quitar una carta para no pasar del tamaño del mazo')
  }
  if (option.exchange && (!out || (byCode(out)?.xp ?? 0) !== 0 || !countsForSize(out)))
    throw new Error('deck.problem.levelZeroSwap')
  const deck = [...member(campaign, investigator).deck]
  if (out) deck.splice(deck.indexOf(out), 1)
  deck.push(card)
  // "Your deck cannot include more than 1 copy of your branded spell", whatever its level.
  const brand = options.brand ? byCode(options.brand)?.name : undefined
  if (option.brands ? !option.brands.includes(options.brand ?? '') : options.brand !== undefined)
    throw new Error('campaign.brand.choose')
  if (brand)
    for (const code of deck.filter((c) => byCode(c)?.name === brand && c !== options.brand))
      deck.splice(deck.indexOf(code), 1)
  while (options.brand && deck.filter((c) => c === options.brand).length > 1)
    deck.splice(deck.indexOf(options.brand), 1)
  const offClassLimit = byCode(investigator)?.offClassLevelZeroLimit
  if (
    offClassLimit !== undefined &&
    validateDeck(
      { id: investigator, name: investigator, investigator, cards: deck },
      false,
      campaign.log.rewards ?? [],
    ).problems.some((p) => p.key === 'deck.problem.offClassLimit')
  )
    throw new Error(`Máximo ${offClassLimit} cartas de otras clases`)
  const problems = limitedOptionProblems(
    investigator,
    deck.flatMap((c) => byCode(c) ?? []),
    deck.reduce((n, c) => n + (byCode(c)?.extraDeckOption?.count ?? 0), 0),
  )
  if (problems.length)
    throw new Error(
      problems.some((p) => p.key === 'deck.problem.classChoice')
        ? 'deck.problem.classChoice'
        : 'deck.problem.secondaryClass',
    )
  const record = campaign.log.investigators[investigator]
  if (!record) throw new Error(`Sin registro de campaña: ${investigator}`)
  const healing = card === '11098'
  const choice = options.healTrauma
  if (
    (option.chooseTrauma && !choice) ||
    (choice !== undefined &&
      (!healing ||
        !['physical', 'mental'].includes(choice) ||
        (choice === 'physical' ? record.physicalTrauma : record.mentalTrauma) <= 0))
  )
    throw new Error('campaign.healTrauma.choose')
  const physical = healing && record.physicalTrauma > 0 && choice !== 'mental'
  const mental = healing && !physical && record.mentalTrauma > 0
  const self = member(campaign, investigator)
  const customizations = self.customizations
    ? retainedCustomizations(deck, self.customizations)
    : undefined
  // RR p. 29: every card bought must respect the deckbuilding options (excluded traits,
  // class minimums…). A shorter deck is completed afterwards; earlier problems are kept.
  const rewards = memberRewards(campaign, self)
  const signature = (p: DeckProblem) => JSON.stringify(p)
  const before = new Set(memberDeckProblems(self, false, rewards).map(signature))
  const added = memberDeckProblems(
    { ...self, deck, ...(customizations ? { customizations } : {}) },
    false,
    rewards,
  ).find((p) => p.key !== 'deck.problem.size' && !before.has(signature(p)))
  if (added) throw new DeckProblemError(added)
  const freeFill =
    (customizedCard(byCode(card)!, self.customizations).xp ?? 0) === 0 &&
    !isPermanent(card) &&
    freeFillSlots(self) > 0
  // An upgrade to a Permanent opens a slot that is filled paying, not for free.
  const opened = option.replaces && countsForSize(option.replaces) && !countsForSize(card) ? 1 : 0
  const paidFill = !out && countsForSize(card) && !freeFill ? 1 : 0
  const owedFills = Math.max(
    0,
    Math.min(
      deckSizeOf(investigator, deck) - deckSize(deck),
      (self.owedFills ?? 0) + opened - paidFill,
    ),
  )
  // Déjà Vu: the discounted repurchase uses up one exiled copy.
  const discounted =
    !option.exchange && !option.replaces && !freeFill && dejaVu(self, self.deck, card) > 0
  const exiled = [...(self.exiled ?? [])]
  if (discounted) exiled.splice(exiled.indexOf(card), 1)
  const myriadSource = myriadCreditSource(self, card)
  return {
    ...campaign,
    investigators: campaign.investigators.map((i) => {
      if (i.id !== investigator) return i
      const { owedFills: _previous, ...rest } = i
      return {
        ...rest,
        deck,
        planning: option.exchange
          ? {
              ...(self.planning ?? { arcane: 0, rabbit: false, upgrades: 0 }),
              swaps: (self.planning?.swaps ?? 0) + 1,
            }
          : option.replaces
            ? afterUpgrade(self, option.replaces)
            : self.planning
              ? { ...self.planning, peltUsed: true }
              : undefined,
        ...(customizations ? { customizations } : {}),
        ...(discounted ? { exiled, dejaVuUsed: (i.dejaVuUsed ?? 0) + 1 } : {}),
        ...(byCode(card)?.myriad && !option.exchange
          ? {
              myriadCredits: {
                ...i.myriadCredits,
                [myriadSource ?? card]: myriadSource ? i.myriadCredits![myriadSource]! - 1 : 2,
              },
            }
          : {}),
        ...(owedFills ? { owedFills } : {}),
      }
    }),
    log: {
      ...campaign.log,
      ...(brand ? { values: { ...campaign.log.values, ['branded:' + investigator]: brand } } : {}),
      investigators: {
        ...campaign.log.investigators,
        [investigator]: {
          ...record,
          xp: record.xp - option.cost,
          physicalTrauma: record.physicalTrauma - Number(physical),
          mentalTrauma: record.mentalTrauma + (card === '04109' ? 1 : 0) - Number(mental),
          ...(card === '04109' &&
          record.mentalTrauma + 1 >= (byCode(investigator)?.sanity ?? Infinity)
            ? { insane: true }
            : {}),
        },
      },
    },
  }
}

/**
 * Shrewd Analysis: the upgrade is paid once and applied to two copies. Each version is chosen
 * at random among those the deck may include; both may be the same one.
 */
function analyze(
  campaign: Campaign,
  investigator: InvestigatorId,
  card: CardCode,
  options: { replaces?: CardCode; seed?: number },
): Campaign {
  const offered = (from: Campaign) =>
    purchaseOptions(from, investigator).filter(
      (o) => o.replaces && o.implemented && (!options.replaces || o.replaces === options.replaces),
    )
  const first = offered(campaign).find((o) => o.code === card && o.analysis)
  if (!first) throw new Error(`No se puede mejorar una segunda copia de ${card}`)
  const xp = campaign.log.investigators[investigator]!.xp
  let rng = seedRng(options.seed ?? xp + 31 * campaign.scenarioIndex + campaign.results.length)
  const upgradeOne = (from: Campaign, free: boolean): Campaign => {
    const record = from.log.investigators[investigator]!
    const withXp = (c: Campaign, amount: number): Campaign => ({
      ...c,
      log: {
        ...c.log,
        investigators: {
          ...c.log.investigators,
          [investigator]: { ...c.log.investigators[investigator]!, xp: amount },
        },
      },
    })
    // The second copy costs nothing, so its price never makes it ineligible.
    const funded = free ? withXp(from, Number.MAX_SAFE_INTEGER) : from
    const versions = offered(funded).filter(
      (o) => o.replaces === first.replaces && o.name === first.name && o.level === first.level,
    )
    // Drawing again after an illegal version is the same as drawing among the legal ones.
    while (versions.length) {
      let index: number
      ;[index, rng] = nextInt(rng, versions.length)
      const [version] = versions.splice(index, 1)
      let next: Campaign
      try {
        next = purchase(funded, investigator, version!.code, {
          upgrade: true,
          replaces: first.replaces!,
        })
      } catch {
        continue
      }
      return free ? withXp(next, record.xp) : next
    }
    throw new Error('campaign.analysis.none')
  }
  return upgradeOne(upgradeOne(campaign, false), true)
}

/**
 * Experience for checking boxes and adding copies of a customizable card. FAQ: spending
 * experience on the sheet adds one copy for free; any other copy costs the card's level
 * (half the checked boxes, rounded up), at least 1.
 */
export function customizationPurchaseCost(
  previous: Record<string, number>,
  sheet: Record<string, number>,
  copies: number,
): number {
  const level = Math.ceil(customizationCost(sheet) / 2)
  return (
    customizationCost(sheet) -
    customizationCost(previous) +
    Math.max(0, copies - 1) * Math.max(1, level)
  )
}

/** RR Customizable: permanent checked boxes, one XP each, shared by all owned copies.
 * One new copy may be added together with upgrades without a separate card cost.
 */
export function customize(
  campaign: Campaign,
  investigator: InvestigatorId,
  code: CardCode,
  sheet: Record<string, number>,
  options: { copies?: number; remove?: CardCode[] } = {},
): Campaign {
  if (campaignScenarios(campaign)[campaign.scenarioIndex - 1]?.allowDeckChangesAfter === false)
    throw new Error('customization.unavailable')
  const self = member(campaign, investigator)
  const record = campaign.log.investigators[investigator]
  if (investigator === HOMUNCULUS) throw new Error('customization.unavailable')
  if (!record || record.killed || record.insane || !isImplemented(code))
    throw new Error('customization.unavailable')
  const previous = self.customizations?.[code] ?? {}
  if (
    Object.entries(previous).some(
      ([key, n]) => (sheet[key] ?? 0) < n || (key.includes(':') && !Object.hasOwn(sheet, key)),
    )
  )
    throw new Error('customization.permanent')
  const copies = options.copies ?? (self.deck.includes(code) ? 0 : 1)
  if (!Number.isInteger(copies) || copies < 0 || copies > 3)
    throw new Error('customization.invalid')
  const wasOwned = self.deck.includes(code)
  // A bare sheet records traits, names or skills, but the first copy still uses the normal purchase price and free-fill rules.
  if (sheetChoices(code)?.base && !wasOwned && customizationCost(sheet) === 0) {
    if (
      copies !== 1 ||
      (options.remove?.length ?? 0) > 1 ||
      !validCustomizations([code], { [code]: sheet })
    )
      throw new Error('customization.invalid')
    const prepared = {
      ...campaign,
      investigators: campaign.investigators.map((i) =>
        i.id === investigator
          ? { ...i, customizations: { ...i.customizations, [code]: { ...sheet } } }
          : i,
      ),
    }
    const remove = options.remove?.[0]
    return purchase(prepared, investigator, code, remove ? { remove } : {})
  }
  const cost = planningCustomizationCost(
    customizationPurchaseCost(previous, sheet, copies),
    self,
    code,
    copies,
    Math.ceil(customizationCost(sheet) / 2),
  )
  if (customizationCost(sheet) <= customizationCost(previous) || cost > record.xp)
    throw new Error('customization.experience')
  const deck = [...self.deck]
  for (const out of options.remove ?? []) {
    if (!removableCards(campaign, investigator).includes(out) || !deck.includes(out))
      throw new Error('customization.invalid')
    deck.splice(deck.indexOf(out), 1)
  }
  deck.push(...Array<string>(copies).fill(code))
  const customizations = {
    ...retainedCustomizations(deck, self.customizations),
    [code]: { ...sheet },
  }
  if (!validCustomizations(deck, customizations)) throw new Error('customization.invalid')
  const checked = validateDeck(
    { id: self.id, name: self.id, investigator, cards: deck, customizations },
    false,
    campaign.log.rewards ?? [],
  )
  if (checked.problems.some((p) => p.key !== 'deck.problem.size' || p.params.n > p.params.size))
    throw new Error('customization.invalid')
  if (deckSize(deck) < deckSize(self.deck) && (options.remove?.length ?? 0) > copies)
    throw new Error('customization.invalid')
  return {
    ...campaign,
    investigators: campaign.investigators.map((i) =>
      i.id === investigator
        ? {
            ...i,
            deck,
            customizations,
            planning: wasOwned
              ? self.planning
                ? { ...afterUpgrade(self, code, true)!, ...(copies > 1 ? { peltUsed: true } : {}) }
                : undefined
              : self.planning
                ? { ...self.planning, peltUsed: true }
                : undefined,
          }
        : i,
    ),
    log: {
      ...campaign.log,
      investigators: {
        ...campaign.log.investigators,
        [investigator]: { ...record, xp: record.xp - cost },
      },
    },
  }
}
