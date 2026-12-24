// RR Customizable: an option grants its effect only once all its checkboxes are marked.
import {
  allPlayerCardDefs,
  cardSheet,
  completedOption,
  getInvestigator,
  playerCardDef,
  type Asset,
  type Choice,
  type GameState,
  type InvestigatorId,
} from '@lcg/engine'

export type Data = Record<string, string | number | boolean>
/** Completed option of an asset or attachment in play. */
export const has = (self: Pick<Asset, 'code' | 'customization'>, option: string): boolean =>
  completedOption(self.code, self.customization, option)
/** Completed option of the copies that investigator owns. */
export const owns = (s: GameState, by: InvestigatorId, code: string, option: string): boolean =>
  completedOption(code, cardSheet(s, by, code), option)
export const skip: Choice = { label: 'choice.skip', then: [] }
export const hereOf = (s: GameState, by: InvestigatorId) => getInvestigator(s, by).location
export const elite = (e: { traits?: string[] }) => (e.traits ?? []).includes('Elite')
export const list = (value: unknown): string[] =>
  value ? (JSON.parse(String(value)) as string[]) : []
/** Charges and secrets are recorded in singular or plural depending on the card. */
export const usesOf = (code: string) => (playerCardDef(code)?.uses?.type ?? '').replace(/s$/, '')
export const arcaneUses = (code: string) => ['charge', 'secret'].includes(usesOf(code))
/** Whether that source of damage is a treachery. */
export const fromTreachery = (s: GameState, source: string | undefined): boolean =>
  !!source &&
  ([...Object.values(s.treacheries), ...s.encounterDeck, ...s.encounterDiscard].some(
    (t) => t.kind === 'treachery' && (t.name === source || t.code === source),
  ) ||
    allPlayerCardDefs().some(
      (d) => d.type === 'treachery' && (d.name === source || d.code === source),
    ))
