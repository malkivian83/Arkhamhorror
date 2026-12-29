/**
 * Mazos propios: lista de cartas de un investigador, su validación según las
 * reglas de construcción (reglamento, "Deck Customization") e importación desde
 * ArkhamDB.
 */
import {
  allPlayerCardDefs,
  customizedCard,
  sheetChoices,
  type SheetChoices,
  validCustomizations,
  type Customizations,
  deckOptionAllows,
  isPermanent,
  nextInt,
  offClassAllowed,
  playerCardDef,
  playerCardBehavior,
  seedRng,
  type CardCode,
  type DeckOption,
  type GameState,
  type ExtraDeckOption,
  type PlayerCardDef,
} from '@lcg/engine'
import { isImplemented } from './campaign'
import { playerCards, starterDeck, STARTER_DECKS } from './core-2026/player-cards'
import { onePrintingEach } from './reprints'
import { startingExperience, startingExperienceSpent } from './survivor-deck/card-08125'

export interface DeckList {
  customizations?: Customizations
  id: string
  name: string
  investigator: CardCode
  /** Todas las cartas del mazo, con las exclusivas y las debilidades. */
  cards: CardCode[]
}

const byCode = (code: CardCode): PlayerCardDef | undefined =>
  playerCards.find((c) => c.code === code) ?? playerCardDef(code)

/** Investigadores con reglas de construcción (los que se pueden elegir). */
export const investigatorCards = () =>
  allPlayerCardDefs().filter((c) => c.type === 'investigator' && c.deckOptions)

const SIGNATURES = new Set(allPlayerCardDefs().flatMap((c) => c.signatures ?? []))
const isWeakness = (code: CardCode) => !!byCode(code)?.weakness
const isBasicWeakness = (code: CardCode) => byCode(code)?.weakness === 'basicweakness'
/** ArkhamDB placeholder, replaced by an actual weakness when starting a campaign. */
export const RANDOM_BASIC_WEAKNESS = '01000'

/** Cartas que el jugador elige (ni exclusivas ni debilidades). */
export const isStandard = (code: CardCode) =>
  code !== RANDOM_BASIC_WEAKNESS &&
  !isWeakness(code) &&
  !SIGNATURES.has(code) &&
  !byCode(code)?.story &&
  // RR Bonded: bonded cards are set aside at setup and are never part of a deck.
  !byCode(code)?.bondedCard
/** Cuentan para el tamaño del mazo: las elegidas que no son permanentes. */
const countsForSize = (code: CardCode) => isStandard(code) && !isPermanent(code)

/** Lo que amplía las cartas permitidas: recompensas ganadas y cartas ya en el mazo. */
export interface PoolExtras {
  /** Cartas de recompensa ganadas en campañas. */
  rewards?: CardCode[]
  /** Cartas del mazo (las que dan opciones de construcción adicionales, como Collector). */
  deck?: CardCode[]
}

/** Opciones de construcción adicionales que dan las cartas del mazo. */
const extraOptions = (deck: CardCode[]): ExtraDeckOption[] =>
  deck.flatMap((code) => {
    const option = byCode(code)?.extraDeckOption
    return option ? [option] : []
  })

const matchesExtra = (card: PlayerCardDef, option: ExtraDeckOption) =>
  ['asset', 'event', 'skill'].includes(card.type) &&
  (!option.type || card.type === option.type) &&
  (card.xp ?? 0) <= option.maxLevel &&
  (option.traits.length === 0 || card.traits.some((t) => option.traits.includes(t)))

export const extraDeckAllows = (deck: CardCode[], card: PlayerCardDef): boolean =>
  extraOptions(deck).some((o) => matchesExtra(card, o))

/** Permitida por las opciones de clase y nivel del investigador. */
export function investigatorTraitsAllow(investigator: CardCode, card: PlayerCardDef): boolean {
  const required = playerCardBehavior(card.code)?.requiredInvestigatorTraits
  return !required || required.some((trait) => byCode(investigator)?.traits.includes(trait))
}
export function deckSlotsAllow(deck: CardCode[], card: PlayerCardDef): boolean {
  const excludes = playerCardBehavior(card.code)?.excludesDeckSlots ?? []
  return !deck.some((code) => {
    const other = byCode(code)
    return (
      playerCardBehavior(code)?.excludesDeckSlots?.some((slot) => card.slots?.includes(slot)) ||
      excludes.some((slot) => other?.slots?.includes(slot))
    )
  })
}

function byClass(investigator: CardCode, card: PlayerCardDef): boolean {
  const def = byCode(investigator)
  return (
    card.type !== 'investigator' &&
    isStandard(card.code) &&
    !card.reward &&
    !!def &&
    investigatorTraitsAllow(investigator, card) &&
    !card.traits.some((trait) => def.excludedDeckTraits?.includes(trait)) &&
    ((def.deckOptions ?? []).some((o) => deckOptionAllows(o, card)) || offClassAllowed(def, card))
  )
}

/**
 * Cartas que este investigador puede incluir: las de sus opciones de construcción,
 * las recompensas ganadas y las que permiten las opciones adicionales del mazo.
 */
export function cardPool(investigator: CardCode, extras: PoolExtras = {}): PlayerCardDef[] {
  const options = extraOptions(extras.deck ?? [])
  const rewards = new Set(extras.rewards ?? [])
  const all = [
    ...playerCards,
    ...allPlayerCardDefs().filter((c) => !playerCards.some((p) => p.code === c.code)),
  ]
  return onePrintingEach(
    all.filter(
      (card) =>
        isImplemented(card.code) &&
        !card.bondedCard &&
        investigatorTraitsAllow(investigator, card) &&
        deckSlotsAllow(extras.deck ?? [], card) &&
        !card.traits.some((trait) => byCode(investigator)?.excludedDeckTraits?.includes(trait)) &&
        (byClass(investigator, card) ||
          (card.reward && rewards.has(card.code)) ||
          (isStandard(card.code) && !card.reward && options.some((o) => matchesExtra(card, o)))),
    ),
  )
}

/** Cartas de mazo que pide el investigador más las que añaden sus cartas (Collector). */
export function requiredDeckSize(investigator: CardCode, deck: CardCode[] = []): number {
  const bonus = deck.reduce((n, code) => n + (byCode(code)?.deckSizeBonus ?? 0), 0)
  return (byCode(investigator)?.deckSize ?? 30) + bonus
}

/**
 * Cards that only fit options with a limit or a chosen class: "up to 10 level 0-1 events or
 * skills of one class", "no more than 5 level 0 Rogue cards". The class is the one those cards
 * share, so it needs no separate choice. `spare`: slots granted by other cards (Collector).
 */
export function limitedOptionProblems(
  investigator: CardCode,
  cards: PlayerCardDef[],
  spare = 0,
): DeckProblem[] {
  const all = byCode(investigator)?.deckOptions ?? []
  const choice = all.find((o) => o.oneTrait)
  if (!choice) return optionProblems(all, cards, spare)
  // The chosen trait is any one with which the deck is legal.
  const others = all.filter((o) => o !== choice)
  const byTrait = choice.traits!.map((trait) => {
    const options = [...others, { ...choice, traits: [trait] }]
    const outside = cards.filter(
      (c) =>
        isStandard(c.code) &&
        !c.reward &&
        deckOptionAllows(choice, c) &&
        !options.some((o) => deckOptionAllows(o, c)),
    ).length
    return [
      ...(outside > spare ? [{ key: 'deck.problem.traitChoice' as const }] : []),
      ...optionProblems(options, cards, Math.max(0, spare - outside)),
    ]
  })
  return byTrait.reduce((best, problems) => (problems.length < best.length ? problems : best))
}

/** Whether some choice of `n` classes includes a class of every one of those cards. */
function coveredBy(classes: string[], n: number, cards: PlayerCardDef[]): boolean {
  if (!cards.length) return true
  if (n < 1) return false
  const [first, ...rest] = cards
  return (first!.classes ?? [first!.class])
    .filter((c) => classes.includes(c))
    .some((chosen) =>
      coveredBy(
        classes,
        n - 1,
        rest.filter((c) => !(c.classes ?? [c.class]).includes(chosen)),
      ),
    )
}

function optionProblems(
  options: DeckOption[],
  cards: PlayerCardDef[],
  spare: number,
): DeckProblem[] {
  const free = options.filter((o) => o.limit === undefined && !o.oneClass && !o.chosenClasses)
  return options
    .filter((o) => !free.includes(o))
    .flatMap((o): DeckProblem[] => {
      const relying = cards.filter(
        (c) =>
          isStandard(c.code) &&
          !c.reward &&
          deckOptionAllows(o, c) &&
          !free.some((f) => deckOptionAllows(f, c)),
      )
      const one =
        !o.oneClass ||
        o.classes.some((cls) => relying.every((c) => (c.classes ?? [c.class]).includes(cls)))
      return [
        ...(relying.length > (o.limit ?? Infinity) + spare
          ? [{ key: 'deck.problem.optionLimit' as const, params: { n: o.limit! } }]
          : []),
        ...(one ? [] : [{ key: 'deck.problem.secondaryClass' as const }]),
        ...(o.chosenClasses && !coveredBy(o.classes, o.chosenClasses, relying)
          ? [{ key: 'deck.problem.classChoice' as const }]
          : []),
      ]
    })
}

export type DeckProblem =
  | { key: 'deck.problem.optionLimit'; params: { n: number } }
  | { key: 'deck.problem.secondaryClass' }
  | { key: 'deck.problem.classChoice' }
  | { key: 'deck.problem.traitChoice' }
  | { key: 'deck.problem.customizations' }
  | { key: 'deck.problem.ancestralSkills' }
  | { key: 'deck.problem.unimplemented'; params: { card: string } }
  | { key: 'deck.problem.unknownInvestigator' }
  | { key: 'deck.problem.size'; params: { n: number; size: number } }
  | { key: 'deck.problem.notAllowed'; params: { card: string } }
  | { key: 'deck.problem.offClassLimit'; params: { n: number } }
  | { key: 'deck.problem.classMinimum'; params: { count: number; min: number } }
  | { key: 'deck.problem.tooManyCopies'; params: { card: string; n: number } }
  | { key: 'deck.problem.covenantLimit'; params: { n: number } }
  | { key: 'deck.problem.missingSignature'; params: { card: string } }
  | { key: 'deck.problem.otherSignature'; params: { card: string } }
  | { key: 'deck.problem.levelAtStart'; params: { card: string } }
  | { key: 'deck.problem.unknownCard'; params: { card: string } }
  | { key: 'deck.problem.rewardNotEarned'; params: { card: string } }

export interface DeckCheck {
  /** Errores: el mazo no se puede usar. */
  problems: DeckProblem[]
  /** Cartas pendientes: se conservan en la lista, pero bloquean el inicio. */
  unimplemented: CardCode[]
  /** Falta la debilidad básica: se añadirá una al azar al empezar la campaña. */
  needsBasicWeakness: boolean
  /** Cartas que cuentan para el tamaño. */
  size: number
}

/**
 * Comprueba un mazo con las reglas de construcción. `campaignStart`: al empezar
 * una campaña los niveles deben caber en la experiencia inicial concedida.
 * `rewards`: recompensas ganadas.
 */
export function validateDeck(
  deck: DeckList,
  campaignStart = true,
  rewards: CardCode[] = [],
  taboo?: '1.2',
): DeckCheck {
  const investigator = byCode(deck.investigator)
  if (!investigator?.deckOptions || !isImplemented(investigator.code)) {
    return {
      problems: [{ key: 'deck.problem.unknownInvestigator' }],
      unimplemented: [],
      needsBasicWeakness: false,
      size: 0,
    }
  }
  const problems: DeckProblem[] = []
  if (!validCustomizations(deck.cards, deck.customizations))
    problems.push({ key: 'deck.problem.customizations' })
  const cardFor = (code: string) => {
    const card = byCode(code)
    return card ? customizedCard(card, deck.customizations) : undefined
  }
  const overStartingBudget =
    campaignStart &&
    startingExperienceSpent(deck.cards, deck.customizations, taboo) > startingExperience(deck.cards)
  const name = (code: CardCode) => byCode(code)?.name ?? code
  const own = new Set(investigator.signatures ?? [])
  // Opciones adicionales (Collector): cuántas cartas fuera de clase puede llevar.
  let extraSlots = extraOptions(deck.cards).reduce((n, o) => n + o.count, 0)
  const offClass = investigator.offClassLevelZeroLimit
  if (offClass !== undefined) {
    const count = deck.cards.filter((code) => {
      const c = cardFor(code)
      return (
        c &&
        isStandard(code) &&
        !c.reward &&
        !investigator.deckOptions!.some((o) => deckOptionAllows(o, c))
      )
    }).length
    const extra = Math.min(
      extraSlots,
      deck.cards.filter((c) => {
        const card = cardFor(c)
        return (
          card &&
          !investigator.deckOptions!.some((o) => deckOptionAllows(o, card)) &&
          extraOptions(deck.cards).some((o) => matchesExtra(card, o))
        )
      }).length,
    )
    if (count > offClass + extra)
      problems.push({ key: 'deck.problem.offClassLimit', params: { n: offClass } })
  }
  const known = deck.cards.flatMap((code) => cardFor(code) ?? [])
  problems.push(
    ...limitedOptionProblems(
      deck.investigator,
      known,
      Math.min(
        extraSlots,
        known.filter((c) => extraOptions(deck.cards).some((o) => matchesExtra(c, o))).length,
      ),
    ),
  )
  const extraFor = (card: PlayerCardDef) => {
    const options = extraOptions(deck.cards)
    const copies = deck.cards.filter((c) => c === card.code).length
    if (!options.some((o) => matchesExtra(card, o)) || copies > extraSlots) return false
    extraSlots -= copies
    return true
  }

  for (const code of new Set(deck.cards)) {
    if (code === RANDOM_BASIC_WEAKNESS) continue
    const card = cardFor(code)
    if (!card) {
      problems.push({ key: 'deck.problem.unknownCard', params: { card: code } })
      continue
    }
    if (!isImplemented(code)) {
      problems.push({ key: 'deck.problem.unimplemented', params: { card: card.name } })
    }
    if (card.bondedCard) {
      problems.push({ key: 'deck.problem.notAllowed', params: { card: card.name } })
    } else if (SIGNATURES.has(code) && !own.has(code)) {
      problems.push({ key: 'deck.problem.otherSignature', params: { card: card.name } })
    } else if (
      campaignStart &&
      !card.reward &&
      !own.has(code) &&
      (card.story || (card.weakness && card.weakness !== 'basicweakness'))
    ) {
      // RR p. 21: story assets and campaign weaknesses enter a deck only when the campaign
      // says so; a new deck list (or an import) cannot bring them.
      problems.push({ key: 'deck.problem.notAllowed', params: { card: card.name } })
    } else if (
      !investigatorTraitsAllow(deck.investigator, card) ||
      !deckSlotsAllow(deck.cards, card) ||
      card.traits.some((trait) => investigator.excludedDeckTraits?.includes(trait))
    ) {
      problems.push({ key: 'deck.problem.notAllowed', params: { card: card.name } })
    } else if (card.reward) {
      if (!rewards.includes(code)) {
        problems.push({ key: 'deck.problem.rewardNotEarned', params: { card: card.name } })
      }
    } else if (isStandard(code) && !byClass(deck.investigator, card) && !extraFor(card)) {
      problems.push({ key: 'deck.problem.notAllowed', params: { card: card.name } })
    } else if (overStartingBudget && isStandard(code) && (card.xp ?? 0) > 0) {
      problems.push({ key: 'deck.problem.levelAtStart', params: { card: card.name } })
    }
  }

  // Máximo 2 copias por título (o el límite de la carta); cuentan juntas las
  // versiones de distinto nivel.
  const perTitle = new Map<string, { n: number; limit: number }>()
  for (const code of deck.cards.filter(isStandard)) {
    const title =
      name(code) +
      (playerCardBehavior(code)?.deckLimitBySubtitle ? ' · ' + byCode(code)?.subname : '')
    const limit = deck.cards.includes('08046') ? 1 : (cardFor(code)?.deckLimit ?? 2)
    const seen = perTitle.get(title)
    perTitle.set(title, { n: (seen?.n ?? 0) + 1, limit: Math.min(seen?.limit ?? limit, limit) })
  }
  for (const [title, { n, limit }] of perTitle) {
    if (n > limit) problems.push({ key: 'deck.problem.tooManyCopies', params: { card: title, n } })
  }

  // "Limit 1 [[Covenant]] per deck" (Sacred, Blasphemous, False, Paradoxical, Ancient Covenant).
  const covenants = deck.cards.filter(
    (code) => isStandard(code) && byCode(code)?.traits.includes('Covenant'),
  ).length
  if (covenants > 1) problems.push({ key: 'deck.problem.covenantLimit', params: { n: covenants } })

  // Lola Hayes: al menos `min` cartas de cada una de `count` clases distintas.
  const minimum = investigator.classMinimum
  if (minimum) {
    const reached = minimum.classes.filter(
      (cls) =>
        deck.cards.filter((code) => {
          const c = byCode(code)
          return !!c && isStandard(code) && (c.classes ?? [c.class]).includes(cls)
        }).length >= minimum.min,
    )
    if (reached.length < minimum.count)
      problems.push({
        key: 'deck.problem.classMinimum',
        params: { count: minimum.count, min: minimum.min },
      })
  }

  for (const signature of own) {
    const required = (investigator.signatures ?? []).filter((c) => c === signature).length
    if (deck.cards.filter((c) => c === signature).length < required) {
      problems.push({ key: 'deck.problem.missingSignature', params: { card: name(signature) } })
    } else {
      const copies = deck.cards.filter((c) => c === signature).length
      if (copies > (byCode(signature)?.deckLimit ?? 1))
        problems.push({
          key: 'deck.problem.tooManyCopies',
          params: { card: name(signature), n: copies },
        })
    }
  }

  // FAQ: On the Mend is set aside at setup and cannot satisfy Ancestral Knowledge.
  if (
    deck.cards.includes('07303') &&
    deck.cards.filter(
      (code) => byCode(code)?.type === 'skill' && !byCode(code)?.bondedCard && code !== '09006',
    ).length < 10
  )
    problems.push({ key: 'deck.problem.ancestralSkills' })

  const size = deck.cards.filter(countsForSize).length
  const required = requiredDeckSize(deck.investigator, deck.cards)
  if (size !== required) {
    problems.push({ key: 'deck.problem.size', params: { n: size, size: required } })
  }

  return {
    problems,
    unimplemented: [...new Set(deck.cards)].filter((c) => byCode(c) && !isImplemented(c)),
    needsBasicWeakness: !deck.cards.some(isBasicWeakness),
    size,
  }
}

/** Who gets a random basic weakness, for the restrictions printed on some of them. */
export interface WeaknessBearer {
  investigator: CardCode
  /** Investigators in the game. */
  players: number
  campaign: boolean
}

/** Basic weaknesses with any of those traits that this investigator can receive in this game. */
export const basicWeaknessesFor = (
  state: GameState,
  investigator: CardCode,
  traits: string[],
): CardCode[] =>
  basicWeaknessPool({
    investigator,
    players: state.investigators.length,
    campaign: !!state.campaignLog,
  })
    .filter((code) => byCode(code)?.traits.some((t) => traits.includes(t)))
    .sort()

/** "Campaign Mode only", "Multiplayer only", "[class] investigator only". */
export function weaknessFits(code: CardCode, bearer: WeaknessBearer): boolean {
  const only = byCode(code)?.weaknessOnly
  return (
    !only ||
    ((!only.campaign || bearer.campaign) &&
      (!only.multiplayer || bearer.players > 1) &&
      (!only.class || byCode(bearer.investigator)?.class === only.class))
  )
}

/**
 * RR p. 29: the random basic weaknesses come from every implemented basic weakness
 * (the core set and the expansions), not only the 2026 core box (doc 100, C7).
 */
export function basicWeaknessPool(bearer?: WeaknessBearer): CardCode[] {
  return [
    ...new Set(
      allPlayerCardDefs()
        .filter((c) => c.weakness === 'basicweakness' && isImplemented(c.code))
        .filter((c) => !bearer || weaknessFits(c.code, bearer))
        .map((c) => c.code),
    ),
  ]
}

/**
 * Añade una debilidad básica al azar si el mazo no tiene ninguna (reglamento). `taken`:
 * las que ya salieron para otros investigadores; se roban de una única reserva.
 */
export function withRandomBasicWeakness(
  cards: CardCode[],
  seed: number,
  taken: CardCode[] = [],
  bearer?: WeaknessBearer,
): CardCode[] {
  cards = cards.filter((code) => code !== RANDOM_BASIC_WEAKNESS)
  // A weakness that this bearer cannot have is replaced by another one.
  if (bearer) cards = cards.filter((c) => !isBasicWeakness(c) || weaknessFits(c, bearer))
  if (cards.some(isBasicWeakness)) return cards
  const all = basicWeaknessPool(bearer)
  const free = all.filter((code) => !taken.includes(code))
  const pool = free.length ? free : all
  const [index] = nextInt(seedRng(seed), pool.length)
  return [...cards, pool[index]!]
}

/** Mazo nuevo para un investigador: solo con sus cartas exclusivas. */
export function emptyDeck(investigator: CardCode, id: string, name: string): DeckList {
  return { id, name, investigator, cards: [...(byCode(investigator)?.signatures ?? [])] }
}

/** Mazo inicial de la caja como mazo editable. */
export function starterDeckList(key: string, id: string, name: string): DeckList {
  const list = STARTER_DECKS[key]
  if (!list) throw new Error(`Mazo desconocido: ${key}`)
  return {
    id,
    name,
    investigator: list.investigatorCode ?? `12${String(list.investigator).padStart(3, '0')}`,
    cards: starterDeck(key),
  }
}

// ---------------------------------------------------------------------------
// ArkhamDB
// ---------------------------------------------------------------------------

/** Lo que devuelve la API pública de ArkhamDB para un mazo (solo lo que usamos). */
export interface ArkhamDbDeck {
  name: string
  investigator_code: string
  slots: Record<string, number>
  meta?: string
}

/** Id de un mazo de ArkhamDB a partir de su enlace (o del propio número). */
export function arkhamDbDeckId(input: string): { kind: 'decklist' | 'deck'; id: string } | null {
  const text = input.trim()
  const url = text.match(/arkhamdb\.com\/(decklist|deck)\/(?:view\/)?(\d+)/)
  if (url) return { kind: url[1] === 'decklist' ? 'decklist' : 'deck', id: url[2]! }
  return /^\d+$/.test(text) ? { kind: 'decklist', id: text } : null
}

/** Value recorded on ArkhamDB (a trait, a card code, a skill or the position of a slot). */
function importedChoice(rule: SheetChoices, code: string, value: string): string | undefined {
  const name =
    rule.kind === 'asset'
      ? (byCode(value)?.name ?? value)
      : rule.kind === 'slot'
        ? (byCode(code)?.slots?.[Number(value)] ?? value)
        : value
  return rule.values().find((v) => v.toLowerCase() === name.toLowerCase())
}

/**
 * Conserva códigos y cantidades, salvo el marcador de debilidad aleatoria.
 * `unknown` informa de las definiciones pendientes sin sustituir ediciones.
 */
export function deckFromArkhamDb(
  data: ArkhamDbDeck,
  id: string,
): { deck: DeckList; unknown: string[] } {
  if (
    !data ||
    typeof data.name !== 'string' ||
    typeof data.investigator_code !== 'string' ||
    !data.slots ||
    typeof data.slots !== 'object' ||
    Array.isArray(data.slots)
  )
    throw new Error('Invalid ArkhamDB deck')
  const unknown: string[] = []
  const cards: CardCode[] = []
  for (const [code, count] of Object.entries(data.slots)) {
    if (!Number.isSafeInteger(count) || count < 0 || count > 1000 || cards.length + count > 1000)
      throw new Error(`Invalid ArkhamDB quantity: ${code}`)
    if (code === RANDOM_BASIC_WEAKNESS) continue
    if (count > 0 && !byCode(code)) unknown.push(code)
    for (let n = 0; n < count; n++) cards.push(code)
  }
  if (!byCode(data.investigator_code)?.deckOptions) {
    unknown.unshift(data.investigator_code)
  }
  const customizations: Customizations = {}
  if (data.meta) {
    const meta = JSON.parse(data.meta) as Record<string, unknown>
    for (const [key, value] of Object.entries(meta)) {
      // ArkhamDB app.deck.js: cus_<code>, comma-separated index|checkbox-count entries.
      if (!key.startsWith('cus_') || typeof value !== 'string') continue
      const code = key.slice(4)
      if (!cards.includes(code)) continue
      const rule = sheetChoices(code)
      // Cards that record something when purchased list that choice before their options.
      const options = [
        ...(rule?.base ? [''] : []),
        ...Object.keys(byCode(code)?.customizable ?? {}),
      ]
      if (!byCode(code)?.customizable) throw new Error(`Unsupported customization: ${code}`)
      const sheet: Record<string, number> = {}
      for (const part of value.split(',').filter(Boolean)) {
        const [index, boxes] = part.split('|').slice(0, 2).map(Number)
        const option = options[index!]
        for (const value of (part.split('|')[2] ?? '').split('^').filter(Boolean)) {
          const choice = rule && importedChoice(rule, code, value)
          if (!choice) throw new Error('Invalid customization')
          sheet[rule.prefix + choice] = 0
        }
        if (option === '') continue
        if (!option || boxes === undefined || Object.hasOwn(sheet, option))
          throw new Error('Invalid customization')
        sheet[option] = boxes
      }
      if (Object.keys(sheet).length) customizations[code] = sheet
    }
  }
  if (!validCustomizations(cards, customizations)) throw new Error('Invalid customization')
  return {
    deck: {
      id,
      name: data.name,
      investigator: data.investigator_code,
      cards,
      ...(Object.keys(customizations).length ? { customizations } : {}),
    },
    unknown,
  }
}
