import { campaignDefinition, type Campaign } from '@lcg/cards'
import type { CampaignLog, ValleyResident } from '@lcg/engine'
import { i18n } from '../i18n'
import { fallbackCards } from './fallbackCards'
import { localizedCards } from './localized'

const cardTitle = (code: string) =>
  localizedCards.value.get(code)?.name ??
  fallbackCards(i18n.global.locale).find((c) => c.code === code)?.name ??
  code

/** Texto de una nota de campaña; «nota:investigador» lleva el nombre de quien la ganó. */
export function campaignNoteText(note: string): string {
  const [key, investigator] = note.split(':')
  return investigator && key!.startsWith('hemlockVale')
    ? i18n.global.t(`story.note.${key}`, { name: cardTitle(investigator) })
    : i18n.global.t(`story.note.${note}`)
}

/** Habitantes del Valle de la Cicuta, en el orden de sus entradas del códice. */
const VALLEY_RESIDENTS: [ValleyResident, string][] = [
  ['motherRachel', '10693'],
  ['leahAtwood', '10694'],
  ['simeonAtwood', '10695'],
  ['williamHemlock', '10696'],
  ['riverHawthorne', '10697'],
  ['gideonMizrah', '10698'],
  ['judithPark', '10699'],
  ['theoPeters', '10700'],
]
export function valleyResidents(log: CampaignLog | undefined) {
  const valley = log?.valley
  return valley
    ? VALLEY_RESIDENTS.map(([id, code]) => ({
        id,
        name: cardTitle(code),
        level: valley.residents[id].level,
        crossedOut: !!valley.residents[id].crossedOut,
      }))
    : []
}

export function campaignNoteValue(note: string, value: string): string {
  if (note !== 'edgeOfTheEarthSurvivors') return value
  const catalog = fallbackCards(i18n.global.locale)
  return value
    .split(',')
    .map(
      (code) =>
        localizedCards.value.get(code)?.name ?? catalog.find((c) => c.code === code)?.name ?? code,
    )
    .join(', ')
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']

/**
 * «Escenario II: Smoke and Mirrors» para el escenario en curso de una campaña.
 * Vacío en una campaña de un solo escenario (el título ya lo dice todo) o si la
 * campaña o el escenario no existen en esta versión.
 */
export function scenarioLabel(campaign: Campaign, scenarioId: string | null): string {
  const { t, te } = i18n.global
  try {
    if (
      !scenarioId ||
      !te(`campaign.scenario.${scenarioId}`) ||
      campaignDefinition(campaign.id).scenarios.length < 2
    )
      return ''
  } catch {
    return ''
  }
  return t('library.scenario', {
    n: ROMAN[campaign.scenarioIndex] ?? campaign.scenarioIndex + 1,
    name: t(`campaign.scenario.${scenarioId}`),
  })
}

/**
 * Versión de las portadas que se publicaron después de que el navegador guardara su 404
 * (el servidor cachea un día también los errores de /local-assets).
 */
const COVER_VERSIONS: Record<string, number> = {
  'call-of-the-plaguebearer': 2,
  'the-feast-of-hemlock-vale': 2,
}

/** Portada local de una campaña. */
export const campaignCover = (id: string) =>
  `/local-assets/setup/${id}.jpg${COVER_VERSIONS[id] ? `?v=${COVER_VERSIONS[id]}` : ''}`
