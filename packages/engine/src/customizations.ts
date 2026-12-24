import { allPlayerCardDefs, deckOptionAllows, playerCardDef } from './content'
import type {
  Asset,
  CardCode,
  CustomizationEffect,
  GameState,
  InvestigatorId,
  LabelParams,
  PlayerCardDef,
  SkillTest,
  SlotType,
} from './types'

import traits from './encounter-traits.json'
export const encounterTraits: readonly string[] = traits
// Zero-cost entries preserve the chosen traits alongside permanent XP boxes.
export function recordedTraits(sheet: Record<string, number> = {}) {
  return Object.keys(sheet)
    .filter((k) => k.startsWith('trait:'))
    .map((k) => k.slice(6))
}

/** What a card records on its sheet besides the checkboxes, as zero-cost entries. */
export interface SheetChoices {
  kind: 'trait' | 'asset' | 'skill' | 'slot'
  prefix: string
  /** Recorded when the card is purchased. */
  base: number
  /** Recorded in addition when each of these options is completed. */
  extra: Record<string, number>
  values: () => readonly string[]
}

const cached = <T>(compute: (defs: PlayerCardDef[]) => T): (() => T) => {
  let size = -1
  let value: T
  return () => {
    const defs = allPlayerCardDefs()
    if (defs.length !== size) {
      size = defs.length
      value = compute(defs)
    }
    return value
  }
}
const playerTraits = cached((defs) =>
  [
    ...new Set(
      defs
        .filter((d) => ['asset', 'event', 'skill'].includes(d.type) && !d.weakness)
        .flatMap((d) => d.traits),
    ),
  ].sort(),
)
const tomesAndSpells = cached((defs) =>
  [
    ...new Set(
      defs
        .filter(
          (d) =>
            d.type === 'asset' &&
            !d.weakness &&
            d.traits.some((trait) => trait === 'Tome' || trait === 'Spell'),
        )
        .map((d) => d.name),
    ),
  ].sort(),
)
const SHEET_CHOICES: Record<CardCode, SheetChoices> = {
  '09042': {
    kind: 'asset',
    prefix: 'card:',
    base: 1,
    extra: { endlessInkwell: 2 },
    values: tomesAndSpells,
  },
  '09060': {
    kind: 'trait',
    prefix: 'trait:',
    base: 1,
    extra: { versatile: 1 },
    values: playerTraits,
  },
  '09079': {
    kind: 'skill',
    prefix: 'skill:',
    base: 1,
    extra: { eldritchInkTwo: 1, eldritchInkThree: 1 },
    values: () => ['willpower', 'intellect', 'combat', 'agility'],
  },
  '09080': {
    kind: 'slot',
    prefix: 'slot:',
    base: 0,
    extra: { dominance: 1 },
    values: () => ['ally', 'arcane'],
  },
  '09101': {
    kind: 'trait',
    prefix: 'trait:',
    base: 2,
    extra: { specialistOne: 1, specialistTwo: 1 },
    values: () => encounterTraits,
  },
}
export const sheetChoices = (code: CardCode): SheetChoices | undefined =>
  Object.hasOwn(SHEET_CHOICES, code) ? SHEET_CHOICES[code] : undefined
/** An option grants its effect only once all its checkboxes are marked. */
export const completedOption = (
  code: CardCode,
  sheet: Record<string, number> | undefined,
  option: string,
): boolean => {
  const boxes = playerCardDef(code)?.customizable?.[option]
  return boxes !== undefined && sheet?.[option] === boxes
}
export const recordedChoices = (code: CardCode, sheet: Record<string, number> = {}): string[] => {
  const prefix = sheetChoices(code)?.prefix
  return prefix === undefined
    ? []
    : Object.keys(sheet)
        .filter((k) => k.startsWith(prefix))
        .map((k) => k.slice(prefix.length))
}
export function requiredChoices(code: CardCode, sheet: Record<string, number> = {}): number {
  const rule = sheetChoices(code)
  return rule
    ? Object.entries(rule.extra).reduce(
        (n, [option, amount]) => n + (completedOption(code, sheet, option) ? amount : 0),
        rule.base,
      )
    : 0
}
/** Label of a value that can be recorded. */
export const choiceLabel = (
  rule: SheetChoices,
  value: string,
): { label: string; params?: LabelParams } =>
  rule.kind === 'asset'
    ? { label: 'choice.card', params: { card: value } }
    : rule.kind === 'trait'
      ? { label: 'recordedTrait.' + value, params: { trait: value } }
      : { label: rule.kind + '.' + value }

/** Sheet of the copy that investigator uses; a borrowed card keeps the one of its owner. */
export const cardSheet = (
  state: GameState,
  id: InvestigatorId,
  code: CardCode,
): Record<string, number> | undefined =>
  playerCardDef(code)?.customizable
    ? (state.investigators.find((i) => i.id === id)?.customizations?.[code] ??
      state.investigators.find((i) => i.customizations?.[code])?.customizations?.[code])
    : undefined

function withEffects(
  def: PlayerCardDef,
  sheet: Record<string, number> | undefined,
): { def: PlayerCardDef; effects: CustomizationEffect[] } | undefined {
  if (!def.customizationEffects || !sheet) return undefined
  const effects = Object.entries(def.customizationEffects)
    .filter(([option]) => completedOption(def.code, sheet, option))
    .map(([, effect]) => effect)
  if (!effects.length) return undefined
  const sum = (key: 'cost' | 'health' | 'sanity' | 'uses') =>
    effects.reduce((n, e) => n + (e[key] ?? 0), 0)
  let slots = effects.find((e) => e.slots)?.slots ?? def.slots
  if (slots && effects.some((e) => e.freesChosenSlot)) {
    const free = recordedChoices(def.code, sheet)[0] as SlotType | undefined
    slots = slots.filter((slot) => slot !== free)
  }
  const limit = effects.find((e) => e.deckLimit)?.deckLimit
  const result: PlayerCardDef = {
    ...def,
    traits: [...new Set([...def.traits, ...effects.flatMap((e) => e.traits ?? [])])],
    ...(sum('cost') ? { cost: Math.max(0, (def.cost ?? 0) + sum('cost')) } : {}),
    ...(sum('health') ? { health: (def.health ?? 0) + sum('health') } : {}),
    ...(sum('sanity') ? { sanity: (def.sanity ?? 0) + sum('sanity') } : {}),
    ...(def.uses && sum('uses')
      ? { uses: { ...def.uses, count: def.uses.count + sum('uses') } }
      : {}),
    ...(slots ? { slots } : {}),
    ...(limit ? { deckLimit: limit } : {}),
    ...(effects.some((e) => e.fast) ? { fast: true } : {}),
  }
  return { def: result, effects }
}
/** Card of an investigator changed by its completed options; nothing if none applies. */
export function ownedCardDef(state: GameState, id: InvestigatorId, code: CardCode) {
  const def = playerCardDef(code)
  return def?.customizationEffects ? withEffects(def, cardSheet(state, id, code)) : undefined
}
export const ownAssetDef = (
  asset: Pick<Asset, 'code' | 'customization'>,
): PlayerCardDef | undefined => {
  const def = playerCardDef(asset.code)
  return def && (withEffects(def, asset.customization)?.def ?? def)
}
export const assetDef = (
  asset: Pick<Asset, 'code' | 'customization' | 'actsAs'>,
): PlayerCardDef | undefined => (asset.actsAs ? playerCardDef(asset.actsAs) : ownAssetDef(asset))
export function testEnemy(s: GameState, t: Pick<SkillTest, 'kind' | 'source' | 'tags'>) {
  const k = t.kind
  if (k.type === 'fight' || k.type === 'evade') return s.enemies[k.enemy]
  if (k.type !== 'effect') return
  if (t.source && s.enemies[t.source]) return s.enemies[t.source]
  if (s.enemies[k.source]) return s.enemies[k.source]
  const targets = new Set(
    [...k.onSuccess, ...k.onFail].flatMap((m) =>
      'enemy' in m && typeof m.enemy === 'string' ? [m.enemy] : [],
    ),
  )
  const candidates = Object.values(s.enemies).filter((x) =>
    t.tags?.includes('parley') && targets.size
      ? targets.has(x.id)
      : x.name === k.source || x.code === k.source,
  )
  return candidates.length === 1 ? candidates[0] : undefined
}
export type Customizations = Record<CardCode, Record<string, number>>

export function customizationCost(sheet: Record<string, number> = {}): number {
  return Object.values(sheet).reduce((n, boxes) => n + boxes, 0)
}

/** RR Customizable: incomplete options count toward level, but grant no ability. */
export function customizedCard(card: PlayerCardDef, sheets: Customizations = {}): PlayerCardDef {
  return card.customizable
    ? {
        ...(withEffects(card, sheets[card.code])?.def ?? card),
        xp: Math.ceil(customizationCost(sheets[card.code]) / 2),
      }
    : card
}

export function validCustomizations(cards: CardCode[], sheets: Customizations = {}): boolean {
  if (!sheets || typeof sheets !== 'object' || Array.isArray(sheets)) return false
  if (cards.some((c) => (sheetChoices(c)?.base ?? 0) > 0 && !Object.hasOwn(sheets, c))) return false
  return Object.entries(sheets).every(([code, sheet]) => {
    const options = playerCardDef(code)?.customizable
    const rule = sheetChoices(code)
    return (
      cards.includes(code) &&
      !!options &&
      typeof sheet === 'object' &&
      sheet !== null &&
      !Array.isArray(sheet) &&
      recordedChoices(code, sheet).length === requiredChoices(code, sheet) &&
      Object.entries(sheet).every(([key, n]) =>
        rule && key.startsWith(rule.prefix)
          ? n === 0 && rule.values().includes(key.slice(rule.prefix.length))
          : Object.hasOwn(options, key) && Number.isSafeInteger(n) && n >= 0 && n <= options[key]!,
      ) &&
      customizationCost(sheet) <= 10
    )
  })
}

export function retainedCustomizations(
  cards: CardCode[],
  sheets: Customizations = {},
): Customizations {
  return Object.fromEntries(Object.entries(sheets).filter(([code]) => cards.includes(code)))
}

// Refine pays no XP but the new level must still be legal for this investigator.
export function refinableOptions(
  investigator: string,
  code: string,
  sheet: Record<string, number>,
): string[] {
  const card = playerCardDef(code)
  if (!card?.customizable || customizationCost(sheet) >= 10) return []
  const level = Math.ceil((customizationCost(sheet) + 1) / 2)
  const pool = playerCardDef(investigator)?.deckOptions
  if (pool && !pool.some((o) => deckOptionAllows(o, { ...card, xp: level }))) return []
  return Object.entries(card.customizable)
    .filter(([key, max]) => (sheet[key] ?? 0) < max)
    .map(([key]) => key)
}
