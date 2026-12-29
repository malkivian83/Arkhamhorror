import { messages } from '@lcg/i18n'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createI18n } from 'vue-i18n'
import { expect, it } from 'vitest'
import { useErrorText } from './errorText'

const show = (locale: 'es' | 'en', error: string, params = {}) =>
  renderToString(
    createSSRApp({
      setup() {
        const text = useErrorText()
        return () => h('p', text(error, params))
      },
    }).use(createI18n({ legacy: false, locale, messages })),
  )

it('traduce claves y mensajes del motor, sin enseñar nunca el texto interno', async () => {
  expect(await show('en', 'deck.problem.covenantLimit', { n: 2 })).toContain('2 Covenant cards')
  expect(await show('en', 'No quedan acciones')).toContain('Not enough actions left.')
  expect(await show('es', 'No quedan acciones')).toContain('No quedan acciones suficientes.')
  expect(await show('en', 'Lugar desconocido: l99')).toContain(messages.en.gameError.generic)
  expect(await show('en', 'deck.problem.noExiste')).toContain(messages.en.gameError.generic)
})

it('la mesa en línea explica todos los errores comunes del servidor', () => {
  for (const code of [
    'not_found',
    'invalid_campaign',
    'deck_required',
    'unauthorized',
    'account_changed',
    'rate_limit',
    'internal',
  ])
    for (const locale of ['es', 'en'] as const)
      expect(messages[locale].online.errors, `${locale} ${code}`).toHaveProperty(code)
})
