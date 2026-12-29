import { useI18n } from 'vue-i18n'

/** Mensajes del motor y de la campaña que puede provocar quien juega, por su clave. */
const KNOWN: Record<string, string> = {
  'El escenario ha terminado': 'gameError.scenarioOver',
  'No hay ninguna pregunta pendiente': 'gameError.staleChoice',
  'No es tu decisión': 'gameError.staleChoice',
  'Opción no válida': 'gameError.staleChoice',
  'No quedan acciones': 'gameError.noActions',
  'No hay acciones suficientes para jugar la carta': 'gameError.noActions',
  'Un investigador no puede repetirse': 'gameError.repeatedInvestigator',
  'Cada jugador debe usar un investigador distinto': 'gameError.repeatedInvestigator',
  'La campaña ha terminado': 'gameError.campaignOver',
  'No quedan investigadores que puedan continuar': 'gameError.noInvestigators',
  'Falta elegir un investigador sustituto': 'gameError.replacementMissing',
  'Falta elegir el nuevo portador': 'gameError.heirMissing',
  'El escenario aún no ha terminado': 'gameError.scenarioNotOver',
  'Hay que quitar una carta para no pasar del tamaño del mazo': 'gameError.removeCard',
  'In the Thick of It requires a choice of two physical and/or mental trauma':
    'gameError.thickOfItTrauma',
}

/**
 * Texto de un error de la partida en el idioma de la interfaz: las claves se traducen
 * con sus datos, los mensajes conocidos tienen la suya y el resto usa uno general.
 */
export function useErrorText() {
  const { t, te } = useI18n()
  return (error: string | null, params: Record<string, string | number> = {}): string => {
    if (!error) return ''
    const key = KNOWN[error] ?? error
    return /^\w+(\.\w+)+$/.test(key) && te(key) ? t(key, params) : t('gameError.generic')
  }
}
