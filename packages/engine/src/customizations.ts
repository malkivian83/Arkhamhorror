import { deckOptionAllows, playerCardDef } from './content'
import type { CardCode, GameState, SkillTest, PlayerCardDef } from './types'

import traits from './encounter-traits.json'
export const encounterTraits: readonly string[] = traits
// Zero-cost entries preserve the chosen traits alongside permanent XP boxes.
export function recordedTraits(sheet: Record<string, number> = {}) {
  return Object.keys(sheet)
    .filter((k) => k.startsWith('trait:'))
    .map((k) => k.slice(6))
}
export function requiredTraits(sheet: Record<string, number>) {
  return 2 + Number(sheet.specialistOne === 1) + Number(sheet.specialistTwo === 2)
}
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
    ? { ...card, xp: Math.ceil(customizationCost(sheets[card.code]) / 2) }
    : card
}

export function validCustomizations(cards: CardCode[], sheets: Customizations = {}): boolean {
  if (!sheets || typeof sheets !== 'object' || Array.isArray(sheets)) return false
  if (cards.includes('09101') && !Object.hasOwn(sheets, '09101')) return false
  return Object.entries(sheets).every(([code, sheet]) => {
    const options = playerCardDef(code)?.customizable
    return (
      cards.includes(code) &&
      !!options &&
      typeof sheet === 'object' &&
      sheet !== null &&
      !Array.isArray(sheet) &&
      (code !== '09101' || recordedTraits(sheet).length === requiredTraits(sheet)) &&
      Object.entries(sheet).every(([key, n]) =>
        code === '09101' && key.startsWith('trait:')
          ? n === 0 && encounterTraits.includes(key.slice(6))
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
