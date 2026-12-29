import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'
import { newCampaign, startScenario } from '@lcg/cards'
import { fallbackCards } from './fallbackCards'
import { cardImages, cardThumbnail, scanLocale } from './cards'
import { chaosHelp } from './chaosHelp'
import { localeData } from './localeData'
import { campaignCover } from './campaignProgress'
import cover from '../../../../docs-proyecto/evidencias/plaguebearer-portada.json'
import media from '../../../../packages/cards/src/call-of-the-plaguebearer/media.json'

it('publica la portada original de la guía en la ruta del selector', () => {
  expect(campaignCover('call-of-the-plaguebearer')).toBe(`${cover.path}?v=2`)
  const bytes = readFileSync(fileURLToPath(new URL(`../../public${cover.path}`, import.meta.url)))
  expect(bytes.subarray(0, 2)).toEqual(Buffer.from([255, 216]))
  expect(bytes.length).toBe(cover.bytes)
  expect(createHash('sha256').update(bytes).digest('hex')).toBe(cover.sha256)
  expect([cover.width, cover.height]).toEqual([448, 560])
})

it('ofrece Trasnochadores al comenzar la campaña', () => {
  const s = startScenario(newCampaign('call-of-the-plaguebearer', ['joe'], 'standard'), 42, true)
  expect(s.scenarioId).toBe('late-risers')
  expect(s.pending?.question.story?.body).toBe('story.plaguebearer.prologue')
  for (const locale of ['en', 'es'])
    expect(localeData(locale).messages.campaign.names['call-of-the-plaguebearer']).toBeTruthy()
})
it.each(['en', 'es'])('publica cartas y fichas del caos con presentación %s', (locale) => {
  const cards = fallbackCards(locale).filter((c) => c.code.startsWith('78'))
  expect(cards).toHaveLength(98)
  expect(new Set(cards.map((c) => c.code)).size).toBe(cards.length)
  const name = cards.find((c) => c.code === '78251')?.name
  expect(name).toBe(locale === 'es' ? 'Destruyendo pruebas' : 'Jury-Rigged Incendiary')
  expect(cards.find((c) => c.code === '78017')?.text).toContain(
    locale === 'es' ? '3 recursos' : '3 Resources',
  )
  const t = (key: string) => key
  expect(
    chaosHelp({ scenarioId: 'late-risers', difficulty: 'hard' }, 'cultist', locale, t),
  ).toContain(locale === 'es' ? '−6' : '–6')
  expect(
    chaosHelp({ scenarioId: 'dead-by-dawn', difficulty: 'hard' }, 'cultist', locale, t),
  ).toContain(locale === 'es' ? '–5' : '-5')
  // Regresión: la ayuda de fichas del V no leía su carta de referencia.
  expect(
    chaosHelp({ scenarioId: 'high-noon-descent', difficulty: 'standard' }, 'tablet', locale, t),
  ).toContain(locale === 'es' ? '–2' : '–2')
  expect(
    chaosHelp({ scenarioId: 'the-afternoon-war', difficulty: 'hard' }, 'skull', locale, t),
  ).toContain(locale === 'es' ? 'máx. 6' : 'max 6')
  expect(
    chaosHelp({ scenarioId: 'death-at-sundown', difficulty: 'hard' }, 'tablet', locale, t),
  ).toContain(locale === 'es' ? 'Zarcillos' : 'Tendrils')
  expect(
    chaosHelp({ scenarioId: 'the-midnight-hour', difficulty: 'hard' }, 'tablet', locale, t),
  ).toContain(locale === 'es' ? 'Miasma' : 'Miasma')
  expect(cards.find((c) => c.code === '78065')?.name).toBe('Herbert West')
})
it('conserva huellas de las 916 caras y sirve las rutas locales', () => {
  expect(media).toHaveLength(916)
  expect(new Set(media.map((c) => `${c.language}:${c.code}`)).size).toBe(media.length)
  for (const card of media) {
    const back = card.code.endsWith('b'),
      code = back ? card.code.slice(0, -1) : card.code
    const path = `/local-assets/cards/${card.language}/${card.code}.avif`
    expect(cardImages(code, back, card.language)).toContain(`${path}?v=2`)
    const bytes = readFileSync(fileURLToPath(new URL(`../../public${path}`, import.meta.url)))
    // AVIF RGB cannot carry the CMYK printing profile from the source JPEG:
    // browsers reject that combination and GameCard falls back to English.
    for (const profileType of ['prof', 'rICC']) {
      const profile = bytes.indexOf(Buffer.from(`colr${profileType}`))
      if (profile >= 0)
        expect(bytes.subarray(profile + 24, profile + 28).toString(), path).toBe('RGB ')
    }
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(card.sha256)
    expect(card.sourceSha256).toMatch(/^[a-f0-9]{64}$/)
    if (
      /^78(0(0[2-7]|4[89]|5[0-4]|8[4-7])|11[2-8]|15[2-8]|18[2-5]|187|21[4-9]|22[01])b?$|^78186$/.test(
        card.code,
      )
    )
      expect(card.width, card.code).toBeGreaterThan(card.height)
  }
  // Lee y resume 916 imágenes reales: bajo carga supera los 5 s por defecto.
}, 20_000)

it('empareja las caras españolas de los lugares con su estado revelado', () => {
  for (let n = 8; n <= 15; n++) {
    const code = `78${String(n).padStart(3, '0')}`
    const original = String(n).padStart(3, '0')
    expect(media.find((c) => c.language === 'es' && c.code === code)?.source).toMatch(
      new RegExp(`${original}b\\.jpg$`),
    )
    expect(media.find((c) => c.language === 'es' && c.code === `${code}b`)?.source).toMatch(
      new RegExp(`${original}a\\.jpg$`),
    )
    expect(cardImages(code, false, 'es')[0]).toBe(`/local-assets/cards/es/${code}.avif?v=2`)
    expect(cardImages(code, true, 'es')[0]).toBe(`/local-assets/cards/es/${code}b.avif?v=2`)
  }
})

it('prioriza los originales españoles al usar el idioma activo de la mesa', () => {
  const previous = scanLocale.value
  try {
    scanLocale.value = 'es'
    expect(cardImages('78008')[0]).toBe('/local-assets/cards/es/78008.avif?v=2')
    expect(cardImages('78008', true)[0]).toBe('/local-assets/cards/es/78008b.avif?v=2')
    scanLocale.value = 'en'
    expect(cardImages('78008')[0]).toBe('/local-assets/cards/en/78008.avif?v=2')
  } finally {
    scanLocale.value = previous
  }
})

it('renueva también la miniatura española al invalidar la caché de una carta', () => {
  const original = cardImages('78002', false, 'es')[0]!
  expect(cardThumbnail(original)).toBe('/local-assets/cards/es/thumbs/78002.webp?v=2')
  expect(cardThumbnail(cardImages('78005', false, 'es')[0]!)).toBe(
    '/local-assets/cards/es/thumbs/78005.webp?v=2',
  )
})

it('muestra el apoyo del Maletín por delante y su historia por detrás en inglés', () => {
  expect(media.find((c) => c.language === 'en' && c.code === '78017')?.source).toMatch(/-2\.png$/)
  expect(media.find((c) => c.language === 'en' && c.code === '78017b')?.source).toMatch(/-1\.png$/)
})

it.each(['en', 'es'])('presenta el texto de ambas caras de la Morgue en %s', (locale) => {
  const morgue = fallbackCards(locale).find((c) => c.code === '78008')!
  expect(morgue.text).toBe('')
  expect(morgue.back_text).toBe('')
  expect(morgue.flavor).toContain(locale === 'es' ? 'formaldehído' : 'formaldehyde')
  expect(morgue.back_flavor).toContain(locale === 'es' ? 'hasta aquí' : 'here')
})
