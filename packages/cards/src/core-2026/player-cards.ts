import spiritualHealing from '../data/spiritual-healing.json'
import tarotReading from '../data/tarot-reading.json'
import customSheets from '../data/custom-sheets.json'
import campaignIdentity from '../data/campaign-identity.json'
import phaseControl from '../data/phase-control.json'
import attackSupport from '../data/attack-support.json'
import borrowedPlays from '../data/borrowed-plays.json'
import enemyControl from '../data/enemy-control.json'
import protectiveEffects from '../data/protective-effects.json'
import bondedWeaknesses from '../data/bonded-weaknesses.json'
import eventReplays from '../data/event-replays.json'
import revealEffects from '../data/reveal-effects.json'
import encounterTraits from '../data/encounter-traits.json'
import testOutcomes from '../data/test-outcomes.json'
import moneyTalks from '../data/money-talks.json'
import oathsAttachments from '../data/oaths-attachments.json'
import astralMirror from '../data/astral-mirror.json'
import victoryTurn from '../data/victory-turn.json'
import dreamDilemmas from '../data/dream-dilemmas.json'
import ysBlood from '../data/ys-blood.json'
import watchStars from '../data/watch-stars.json'
import bookOfWar from '../data/book-of-war.json'
import pocketRefine from '../data/pocket-refine.json'
import signsInfluence from '../data/signs-influence.json'
import sprintLifeline from '../data/sprint-lifeline.json'
import memoryFortune from '../data/memory-fortune.json'
import butterflyEffect from '../data/butterfly-effect.json'
registerPlayerCards(spiritualHealing as PlayerCardDef[])
registerPlayerCards(tarotReading as PlayerCardDef[])
registerPlayerCards(customSheets as PlayerCardDef[])
registerPlayerCards(campaignIdentity as PlayerCardDef[])
registerPlayerCards(phaseControl as PlayerCardDef[])
registerPlayerCards(attackSupport as PlayerCardDef[])
registerPlayerCards(borrowedPlays as PlayerCardDef[])
registerPlayerCards(enemyControl as PlayerCardDef[])
registerPlayerCards(protectiveEffects as PlayerCardDef[])
registerPlayerCards(bondedWeaknesses as PlayerCardDef[])
registerPlayerCards(eventReplays as PlayerCardDef[])
registerPlayerCards(revealEffects as PlayerCardDef[])
registerPlayerCards(encounterTraits as PlayerCardDef[])
registerPlayerCards(testOutcomes as PlayerCardDef[])
registerPlayerCards(moneyTalks as PlayerCardDef[])
registerPlayerCards(oathsAttachments as PlayerCardDef[])
registerPlayerCards(astralMirror as PlayerCardDef[])
registerPlayerCards(victoryTurn as PlayerCardDef[])
registerPlayerCards(dreamDilemmas as PlayerCardDef[])
registerPlayerCards(ysBlood as PlayerCardDef[])
registerPlayerCards(watchStars as PlayerCardDef[])
registerPlayerCards(bookOfWar as PlayerCardDef[])
registerPlayerCards(pocketRefine as PlayerCardDef[])
registerPlayerCards(signsInfluence as PlayerCardDef[])
registerPlayerCards(sprintLifeline as PlayerCardDef[])
registerPlayerCards(memoryFortune as PlayerCardDef[])
registerPlayerCards(butterflyEffect as PlayerCardDef[])
import lastResort from '../data/last-resort.json'
registerPlayerCards(lastResort as PlayerCardDef[])
import fieldResearchCards from '../data/field-research.json'
import assetRescueCards from '../data/asset-rescue.json'
import tommyOriginalCards from '../data/tommy-original.json'
import tommyOriginalPublished from '../tommy-original/decklist-50689.json'
import amandaCards from '../data/amanda-sharpe.json'
import amandaPublished from '../amanda-sharpe/decklist-51874.json'
import danielaMontereyCards from '../data/daniela-monterey.json'
import danielaPublished from '../daniela-monterey/decklist-34729.json'
import montereyPublished from '../daniela-monterey/decklist-35838.json'
import silasWinifredCards from '../data/silas-winifred.json'
import silasOfficial from '../silas-winifred/decklist-51877.json'
import winifredOfficial from '../silas-winifred/decklist-31399.json'
import trishDexterCards from '../data/trish-dexter.json'
import basicWeaknessCards from '../data/basic-weaknesses.json'
import aminaPatriceCards from '../data/amina-charlie-george-patrice.json'
import wilsonKymaniCards from '../data/wilson-marion-kohaku-kymani.json'
import tonyBobCards from '../data/tony-alessandra-bob-carson.json'
import maryLuciusCards from '../data/mary-lucius-mcglen-darrell.json'
import maryOfficial from '../mary-lucius-mcglen-darrell/decklist-51873.json'
import trishOriginal from '../trish-dexter/decklist-51875.json'
import dexterOriginal from '../trish-dexter/decklist-51876.json'
import finnCalvinCards from '../data/finn-calvin.json'
import finnOfficial from '../finn-calvin/decklist-38677.json'
import calvinOfficial from '../finn-calvin/decklist-38679.json'
import yorickCards from '../data/william-yorick.json'
import ritaCards from '../data/rita-young.json'
import yorickOfficial from '../william-yorick/decklist-4816.json'
import ritaOfficial from '../rita-young/decklist-11961.json'
import sefinaCards from '../data/sefina-rousseau.json'
import sefinaOfficial from '../sefina-rousseau/decklist-6645.json'
import minhCards from '../data/minh-thi-phan.json'
import minhOfficial from '../minh-thi-phan/decklist-6644.json'
import forgottenInvestigators from '../data/forgotten-age-investigators.json'
import leoOfficial from '../forgotten-age-investigators/decklist-38675.json'
import ursulaOfficial from '../forgotten-age-investigators/decklist-38676.json'
import carcosaInvestigators from '../data/carcosa-investigators.json'
import markOfficial from '../carcosa-investigators/decklist-6642.json'
import akachiOfficial from '../carcosa-investigators/decklist-4814.json'
import dunwichInvestigators from '../data/dunwich-investigators.json'
import zoeyOfficial from '../dunwich-investigators/decklist-11965.json'
import jimOfficial from '../dunwich-investigators/decklist-11969.json'
import agnesOfficial from '../original-core-investigators/decklist-38699.json'
import skidsOfficial from '../original-core-investigators/decklist-38700.json'
import rolandOfficial from '../original-core-investigators/decklist-38701.json'
import daisyOfficial from '../original-core-investigators/decklist-38702.json'
import originalCore from '../data/original-core-investigators.json'
/**
 * Cartas de jugador de la caja básica de 2026: datos (generados con
 * scripts/import-core-2026.mjs, sin texto), investigadores, mazos iniciales y
 * el comportamiento de las cartas ya implementadas.
 */
import {
  enemiesAt,
  fightEnemies,
  enemyHasKeyword,
  engagedEnemies,
  getInvestigator,
  getLocation,
  shroudOf,
  registerPlayerCard,
  registerPlayerCards,
  playerCardDef,
  type AbilityOption,
  type Asset,
  type GameState,
  type InvestigatorId,
  type CardCode,
  type InvestigatorSetup,
  type Message,
  type PlayerCardDef,
  type SkillType,
} from '@lcg/engine'
import data from '../data/core-2026.json'
import pete from '../data/ashcan-pete.json'
import jenny from '../data/jenny-barnes.json'
import rex from '../data/rex-murphy.json'
import rexDecklist from '../rex-murphy/decklist-21596.json'
import lola from '../data/lola-hayes.json'
import andre from '../data/andre-patel.json'
import wendy from '../data/wendy-adams.json'
import mateo from '../data/father-mateo.json'
import marie from '../data/marie-lambeau.json'
import stella from '../data/stella-clark.json'
import nathaniel from '../data/nathaniel-cho.json'
import harvey from '../data/harvey-walters.json'
import tommy from '../data/tommy-muldoon.json'
import carolyn from '../data/carolyn-fern.json'
import miguel from '../data/miguel-de-la-cruz.json'
import marie2025 from '../data/marie-lambeau-2025.json'
import jennyDecklist from '../jenny-barnes/decklist-1179.json'

/**
 * Reverso de cada investigador (datos públicos de ArkhamDB): tamaño del mazo,
 * opciones de construcción y cartas exclusivas (las dos que lo siguen en la caja).
 */
const DECKBUILDING: Record<number, Pick<PlayerCardDef, 'deckSize' | 'deckOptions'>> = {
  1: { deckSize: 30, deckOptions: [option(['guardian', 'neutral'], 5), option(['survivor'], 2)] },
  4: { deckSize: 30, deckOptions: [option(['seeker', 'neutral'], 5), option(['guardian'], 2)] },
  7: { deckSize: 30, deckOptions: [option(['rogue', 'neutral'], 5), option(['seeker'], 2)] },
  10: { deckSize: 30, deckOptions: [option(['mystic', 'neutral'], 5), option(['rogue'], 2)] },
  13: { deckSize: 30, deckOptions: [option(['survivor', 'neutral'], 5), option(['mystic'], 2)] },
}
function option(classes: string[], maxLevel: number) {
  return { classes, maxLevel }
}
function boxCode(position: number) {
  return `12${String(position).padStart(3, '0')}`
}

export const playerCards: PlayerCardDef[] = (data as PlayerCardDef[]).map((card) => {
  const position = Number(card.code.slice(2))
  const rules = DECKBUILDING[position]
  return rules
    ? { ...card, ...rules, signatures: [boxCode(position + 1), boxCode(position + 2)] }
    : card
})
registerPlayerCards([
  ...(fieldResearchCards as PlayerCardDef[]),
  ...(assetRescueCards as PlayerCardDef[]),
  ...(tommyOriginalCards as PlayerCardDef[]),
  ...(amandaCards as PlayerCardDef[]),
  ...(danielaMontereyCards as PlayerCardDef[]),
  ...(silasWinifredCards as PlayerCardDef[]),
  ...(trishDexterCards as PlayerCardDef[]),
  ...(maryLuciusCards as PlayerCardDef[]),
  ...(aminaPatriceCards as PlayerCardDef[]),
  ...(wilsonKymaniCards as PlayerCardDef[]),
  ...(tonyBobCards as PlayerCardDef[]),
  ...(basicWeaknessCards as PlayerCardDef[]),
  ...(finnCalvinCards as PlayerCardDef[]),
  ...(yorickCards as PlayerCardDef[]),
  ...(ritaCards as PlayerCardDef[]),
  ...(sefinaCards as PlayerCardDef[]),
  ...(minhCards as PlayerCardDef[]),
  ...(dunwichInvestigators as PlayerCardDef[]),
  ...(carcosaInvestigators as PlayerCardDef[]),
  ...(forgottenInvestigators as PlayerCardDef[]),
  ...(originalCore as PlayerCardDef[]),
  ...playerCards,
  ...(pete as PlayerCardDef[]),
  ...(jenny as PlayerCardDef[]),
  ...(rex as PlayerCardDef[]),
  ...(lola as PlayerCardDef[]),
  ...(andre as PlayerCardDef[]),
  ...(wendy as PlayerCardDef[]),
  ...(mateo as PlayerCardDef[]),
  ...(marie as PlayerCardDef[]),
  ...(stella as PlayerCardDef[]),
  ...(nathaniel as PlayerCardDef[]),
  ...(harvey as PlayerCardDef[]),
  ...(tommy as PlayerCardDef[]),
  ...(carolyn as PlayerCardDef[]),
  ...(miguel as PlayerCardDef[]),
  ...(marie2025 as PlayerCardDef[]),
])

/** Código de carta a partir del número de colección de la caja (p. ej. 20 → "12020"). */
export const code = (position: number) => `12${String(position).padStart(3, '0')}`

export const def = (position: number): PlayerCardDef => {
  const found = playerCards.find((c) => c.code === code(position))
  if (!found) throw new Error(`Carta desconocida: ${position}`)
  return found
}

// ---------------------------------------------------------------------------
// Mazos iniciales (reglamento, páginas 25–29)
// ---------------------------------------------------------------------------

type DeckList = {
  investigator: number
  investigatorCode?: string
  cardCodes?: string[]
  cards: [position: number, copies?: number][]
  weaknesses: number[]
}

export const STARTER_DECKS: Record<string, DeckList> = {
  'tommy-original': {
    investigator: 1,
    investigatorCode: tommyOriginalPublished.investigator_code,
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...Object.entries(tommyOriginalPublished.slots)
        .filter(([c]) => c !== '01000')
        .flatMap(([c, n]) => Array.from({ length: n }, () => c)),
      '12104',
    ],
  },
  amanda: {
    investigator: 1,
    investigatorCode: amandaPublished.investigator_code,
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...Object.entries(amandaPublished.slots)
        .filter(([c]) => c !== '01000')
        .flatMap(([c, n]) => Array.from({ length: n }, () => c)),
      '12104',
    ],
  },
  'daniela-original': {
    investigator: 1,
    investigatorCode: danielaPublished.investigator_code,
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...Object.entries(danielaPublished.slots)
        .filter(([c]) => c !== '01000')
        .flatMap(([c, n]) => Array.from({ length: n }, () => c)),
      '12104',
    ],
  },
  monterey: {
    investigator: 1,
    investigatorCode: montereyPublished.investigator_code,
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...Object.entries(montereyPublished.slots)
        .filter(([c]) => c !== '01000')
        .flatMap(([c, n]) => Array.from({ length: n }, () => c)),
      '12104',
    ],
  },
  silas: {
    investigator: 1,
    investigatorCode: silasOfficial.investigator_code,
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...Object.entries(silasOfficial.slots)
        .filter(([c]) => c !== '01000')
        .flatMap(([c, n]) => Array.from({ length: n }, () => c)),
      '12104',
    ],
  },
  winifred: {
    investigator: 1,
    investigatorCode: winifredOfficial.investigator_code,
    cards: [],
    weaknesses: [],
    cardCodes: Object.entries(winifredOfficial.slots).flatMap(([c, n]) =>
      Array.from({ length: n }, () => c),
    ),
  },
  mary: {
    investigator: 1,
    investigatorCode: maryOfficial.investigator_code,
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...Object.entries(maryOfficial.slots)
        .filter(([c]) => c !== '01000')
        .flatMap(([c, n]) => Array.from({ length: n }, () => c)),
      '12104',
    ],
  },
  // Own lists (no official starter): evade for clues, firearms, and evidence gathering.
  lucius: {
    investigator: 1,
    investigatorCode: '11004',
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...['11005', '11006', '12104', '01033', '11033'],
      ...[
        '01030',
        '01032',
        '01037',
        '01039',
        '11040',
        '11034',
        '11036',
        '01050',
        '01046',
        '01087',
        '01088',
        '01092',
        '01090',
        '01093',
      ].flatMap((c) => [c, c]),
    ],
  },
  wilson: {
    investigator: 1,
    investigatorCode: '10001',
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...['10002', '10003', '12104'],
      ...[
        '03036',
        '11021',
        '08094',
        '07108',
        '01087',
        '03037',
        '12088',
        '60559',
        '09120',
        '02184',
        '10028',
        '12025',
        '12093',
        '12089',
        '01018',
      ].flatMap((c) => [c, c]),
    ],
  },
  marion: {
    investigator: 1,
    investigatorCode: '11001',
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...['11002', '11002', '11003', '12104'],
      ...[
        '12020',
        '01018',
        '12025',
        '12022',
        '01022',
        '01023',
        '01024',
        '02105',
        '60115',
        '60111',
        '60117',
        '12089',
        '60114',
        '04033',
        '09100',
      ].flatMap((c) => [c, c]),
    ],
  },
  kohaku: {
    investigator: 1,
    investigatorCode: '10012',
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...['10013', '10014', '12104'],
      ...[
        '07030',
        '07037',
        '07034',
        '07031',
        '07032',
        '01060',
        '01063',
        '04029',
        '01059',
        '02028',
        '12089',
        '12090',
        '07019',
        '07023',
        '12065',
      ].flatMap((c) => [c, c]),
    ],
  },
  kymani: {
    investigator: 1,
    investigatorCode: '09008',
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...['09009', '09010', '12104'],
      ...[
        '60305',
        '12049',
        '01052',
        '01051',
        '01050',
        '01053',
        '12091',
        '05030',
        '12089',
        '01048',
        '03028',
        '04232',
        '60316',
        '01087',
        '12052',
      ].flatMap((c) => [c, c]),
    ],
  },
  amina: {
    investigator: 1,
    investigatorCode: '09011',
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...['09012', '09013', '09014', '12104'],
      ...[
        '01060',
        '02028',
        '04029',
        '01061',
        '02029',
        '01059',
        '01063',
        '12065',
        '12090',
        '12094',
        '12089',
        '60411',
        '09085',
        '05158',
        '12064',
      ].flatMap((c) => [c, c]),
    ],
  },
  charlie: {
    investigator: 1,
    investigatorCode: '09018',
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...['09019', '09020', '12104'],
      ...[
        '01018',
        '01021',
        '01032',
        '01033',
        '12032',
        '60258',
        '02149',
        '08083',
        '04018',
        '03158',
        '12089',
        '12094',
        '12093',
        '12038',
        '12025',
      ].flatMap((c) => [c, c]),
    ],
  },
  george: {
    investigator: 1,
    investigatorCode: '11017',
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...['11018', '11018', '11018', '11019', '01086', '12104'],
      ...[
        '12034',
        '12038',
        '12039',
        '01031',
        '01036',
        '12078',
        '12079',
        '12080',
        '12081',
        '01080',
        '01081',
        '04200',
        '04111',
        '06034',
        '12089',
        '12094',
        '12093',
      ].flatMap((c) => [c, c]),
    ],
  },
  patrice: {
    investigator: 1,
    investigatorCode: '06005',
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...['06016', '06017', '12104'],
      ...[
        '12078',
        '12079',
        '12080',
        '12081',
        '01080',
        '01081',
        '04200',
        '04111',
        '06034',
        '06165',
        '01074',
        '01078',
        '01076',
        '04036',
        '01060',
        '04029',
        '01063',
        '12065',
        '12089',
        '12094',
        '12090',
      ].flatMap((c) => [c, c]),
    ],
  },
  tony: {
    investigator: 1,
    investigatorCode: '06003',
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...['06010', '06011', '06011', '06012', '12104'],
      ...[
        '01047',
        '04268',
        '01048',
        '01049',
        '01053',
        '01050',
        '03029',
        '02188',
        '01022',
        '02017',
        '12025',
        '01088',
        '01091',
        '01093',
        '01087',
      ].flatMap((c) => [c, c]),
    ],
  },
  alessandra: {
    investigator: 1,
    investigatorCode: '10009',
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...['10010', '10010', '10010', '10011', '12104'],
      ...[
        '04105',
        '09028',
        '60358',
        '60359',
        '10074',
        '10071',
        '10066',
        '60265',
        '10064',
        '01048',
        '01088',
        '01093',
        '12093',
        '01053',
        '01050',
      ].flatMap((c) => [c, c]),
    ],
  },
  bob: {
    investigator: 1,
    investigatorCode: '08016',
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...['08017', '08018', '12104'],
      ...[
        '12073',
        '01074',
        '03036',
        '01072',
        '03114',
        '02032',
        '12078',
        '01080',
        '01081',
        '01076',
        '04037',
        '01088',
        '01093',
        '01073',
        '01087',
      ].flatMap((c) => [c, c]),
    ],
  },
  carson: {
    investigator: 1,
    investigatorCode: '09001',
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...['09002', '09002', '09003', '12104'],
      ...[
        '01018',
        '01019',
        '01021',
        '02018',
        '02105',
        '01017',
        '02260',
        '03228',
        '09031',
        '60118',
        '60110',
        '01088',
        '01093',
        '01022',
        '01080',
      ].flatMap((c) => [c, c]),
    ],
  },
  mcglen: {
    investigator: 1,
    investigatorCode: '11011',
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...['11012', '11013', '12104'],
      ...[
        '11050',
        '01047',
        '01016',
        '11051',
        '11057',
        '01046',
        '01048',
        '01049',
        '01050',
        '11055',
        '01053',
        '01087',
        '01088',
        '01091',
        '01093',
      ].flatMap((c) => [c, c]),
    ],
  },
  darrell: {
    investigator: 1,
    investigatorCode: '09015',
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...['09016', '09017', '12104'],
      ...[
        '01076',
        '01079',
        '01080',
        '01072',
        '01075',
        '09106',
        '09105',
        '09043',
        '09045',
        '01030',
        '01039',
        '01037',
        '01088',
        '01093',
        '01090',
      ].flatMap((c) => [c, c]),
    ],
  },
  'trish-original': {
    investigator: 1,
    investigatorCode: trishOriginal.investigator_code,
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...Object.entries(trishOriginal.slots)
        .filter(([c]) => c !== '01000')
        .flatMap(([c, n]) => Array.from({ length: n }, () => c)),
      '12104',
    ],
  },
  'dexter-original': {
    investigator: 1,
    investigatorCode: dexterOriginal.investigator_code,
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...Object.entries(dexterOriginal.slots)
        .filter(([c]) => c !== '01000')
        .flatMap(([c, n]) => Array.from({ length: n }, () => c)),
      '12104',
    ],
  },
  finn: {
    investigator: 1,
    investigatorCode: finnOfficial.investigator_code,
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...Object.entries(finnOfficial.slots)
        .filter(([c]) => c !== '01000')
        .flatMap(([c, n]) => Array.from({ length: n }, () => c)),
      '12104',
    ],
  },
  calvin: {
    investigator: 1,
    investigatorCode: calvinOfficial.investigator_code,
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...Object.entries(calvinOfficial.slots)
        .filter(([c]) => c !== '01000')
        .flatMap(([c, n]) => Array.from({ length: n }, () => c)),
      '12104',
    ],
  },
  yorick: {
    investigator: 1,
    investigatorCode: yorickOfficial.investigator_code,
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...Object.entries(yorickOfficial.slots)
        .filter(([code]) => code !== '01000')
        .flatMap(([code, copies]) => Array.from({ length: copies }, () => code)),
      '12104',
    ],
  },
  rita: {
    investigator: 1,
    investigatorCode: ritaOfficial.investigator_code,
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...Object.entries(ritaOfficial.slots)
        .filter(([code]) => code !== '01000')
        .flatMap(([code, copies]) => Array.from({ length: copies }, () => code)),
      '12104',
    ],
  },

  sefina: {
    investigator: 1,
    investigatorCode: sefinaOfficial.investigator_code,
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...Object.entries(sefinaOfficial.slots)
        .filter(([code]) => code !== '01000')
        .flatMap(([code, copies]) => Array.from({ length: copies }, () => code)),
      '12104',
    ],
  },
  minh: {
    investigator: 1,
    investigatorCode: minhOfficial.investigator_code,
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...Object.entries(minhOfficial.slots)
        .filter(([code]) => code !== '01000')
        .flatMap(([code, copies]) => Array.from({ length: copies }, () => code)),
      '12104',
    ],
  },
  leo: {
    investigator: 1,
    investigatorCode: leoOfficial.investigator_code,
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...Object.entries(leoOfficial.slots)
        .filter(([code]) => code !== '01000')
        .flatMap(([code, copies]) => Array.from({ length: copies }, () => code)),
      '12104',
    ],
  },
  ursula: {
    investigator: 1,
    investigatorCode: ursulaOfficial.investigator_code,
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...Object.entries(ursulaOfficial.slots)
        .filter(([code]) => code !== '01000')
        .flatMap(([code, copies]) => Array.from({ length: copies }, () => code)),
      '12104',
    ],
  },
  mark: {
    investigator: 1,
    investigatorCode: markOfficial.investigator_code,
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...Object.entries(markOfficial.slots)
        .filter(([code]) => code !== '01000')
        .flatMap(([code, copies]) => Array.from({ length: copies }, () => code)),
      '12104',
    ],
  },
  akachi: {
    investigator: 1,
    investigatorCode: akachiOfficial.investigator_code,
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...Object.entries(akachiOfficial.slots)
        .filter(([code]) => code !== '01000')
        .flatMap(([code, copies]) => Array.from({ length: copies }, () => code)),
      '12104',
    ],
  },
  zoey: {
    investigator: 1,
    investigatorCode: zoeyOfficial.investigator_code,
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...Object.entries(zoeyOfficial.slots)
        .filter(([code]) => code !== '01000')
        .flatMap(([code, copies]) => Array.from({ length: copies }, () => code)),
      '12104',
    ],
  },
  jim: {
    investigator: 1,
    investigatorCode: jimOfficial.investigator_code,
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...Object.entries(jimOfficial.slots)
        .filter(([code]) => code !== '01000')
        .flatMap(([code, copies]) => Array.from({ length: copies }, () => code)),
      '12104',
    ],
  },

  agnes: {
    investigator: 1,
    investigatorCode: agnesOfficial.investigator_code,
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...Object.entries(agnesOfficial.slots)
        .filter(([code]) => code !== '01000')
        .flatMap(([code, copies]) => Array.from({ length: copies }, () => code)),
      '12104',
    ],
  },
  skids: {
    investigator: 1,
    investigatorCode: skidsOfficial.investigator_code,
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...Object.entries(skidsOfficial.slots)
        .filter(([code]) => code !== '01000')
        .flatMap(([code, copies]) => Array.from({ length: copies }, () => code)),
      '12104',
    ],
  },
  roland: {
    investigator: 1,
    investigatorCode: rolandOfficial.investigator_code,
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...Object.entries(rolandOfficial.slots)
        .filter(([code]) => code !== '01000')
        .flatMap(([code, copies]) => Array.from({ length: copies }, () => code)),
      '12104',
    ],
  },
  daisy: {
    investigator: 1,
    investigatorCode: daisyOfficial.investigator_code,
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...Object.entries(daisyOfficial.slots)
        .filter(([code]) => code !== '01000')
        .flatMap(([code, copies]) => Array.from({ length: copies }, () => code)),
      '12104',
    ],
  },

  // Official investigator starter decks: signatures, their basic weakness and
  // two copies of each of the fifteen level 0 cards in the pack.
  nathaniel: {
    investigator: 1,
    investigatorCode: '60101',
    cards: [],
    weaknesses: [],
    cardCodes: [
      '60102',
      '60103',
      '60104',
      ...Array.from({ length: 15 }, (_, n) => String(60105 + n)).flatMap((c) => [c, c]),
    ],
  },
  harvey: {
    investigator: 4,
    investigatorCode: '60201',
    cards: [],
    weaknesses: [],
    cardCodes: [
      '60202',
      '60203',
      '60204',
      ...Array.from({ length: 15 }, (_, n) => String(60205 + n)).flatMap((c) => [c, c]),
    ],
  },
  tommy: {
    investigator: 1,
    investigatorCode: '60151',
    cards: [],
    weaknesses: [],
    cardCodes: [
      '60152',
      '60153',
      '60154',
      ...Array.from({ length: 15 }, (_, n) => String(60155 + n)).flatMap((c) => [c, c]),
    ],
  },
  carolyn: {
    investigator: 4,
    investigatorCode: '60251',
    cards: [],
    weaknesses: [],
    cardCodes: [
      '60252',
      '60253',
      '60254',
      ...Array.from({ length: 15 }, (_, n) => String(60255 + n)).flatMap((c) => [c, c]),
    ],
  },
  // Miguel de la Cruz: his official starter deck, signatures and basic weakness, Blood Drinker.
  miguel: {
    investigator: 13,
    investigatorCode: '60551',
    cards: [],
    weaknesses: [],
    cardCodes: [
      '60552',
      '60553',
      '60554',
      ...Array.from({ length: 15 }, (_, n) => String(60555 + n)).flatMap((c) => [c, c]),
    ],
  },
  // Marie Lambeau (60451): her official Investigator Starter Deck, distinct from 05006.
  marie2025: {
    investigator: 10,
    investigatorCode: '60451',
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...['60452', '60453', '60454'],
      ...Array.from({ length: 15 }, (_, n) => String(60455 + n)).flatMap((c) => [c, c]),
    ],
  },
  // ArkhamDB decklist 1179 with its exact codes; 01000 becomes a real basic weakness.
  rex: {
    investigator: 2,
    investigatorCode: '02002',
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...Object.entries(rexDecklist.slots)
        .filter(([code]) => code !== '01000')
        .flatMap(([code, copies]) => Array.from({ length: copies }, () => code)),
      '12104',
    ],
  },
  jenny: {
    investigator: 3,
    investigatorCode: '02003',
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...Object.entries(jennyDecklist.slots)
        .filter(([code]) => code !== '01000')
        .flatMap(([code, copies]) => Array.from({ length: copies }, () => code)),
      '12104',
    ],
  },
  // Lola Hayes: 8 cartas de Guardián, Buscador y Superviviente de la caja de 2026 (al menos 7
  // de tres clases) y 11 neutrales, con sus 2 Improvisaciones y 2 Crisis de identidad.
  lola: {
    investigator: 6,
    investigatorCode: '03006',
    cards: [],
    weaknesses: [],
    cardCodes: [
      '03018',
      '03018',
      '03019',
      '03019',
      '12104',
      ...['12016', '12019', '12020', '12021', '12022', '12023', '12024', '12025'],
      ...['12031', '12032', '12033', '12034', '12036', '12037', '12038', '12039'],
      ...['12073', '12074', '12075', '12076', '12077', '12078', '12079', '12080'],
      ...['12086', '12088', '12089', '12090', '12094'].flatMap((c) => [c, c]),
      '12087',
    ],
  },
  // André Patel: his official Investigator Starter Deck (two copies of each level 0 card of
  // his pack) with his four signatures and its basic weakness, Unaware.
  andre: {
    investigator: 7,
    investigatorCode: '60351',
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...['60352', '60353', '60354', '60355', '60356'],
      ...Array.from({ length: 15 }, (_, n) => String(60357 + n)).flatMap((c) => [c, c]),
    ],
  },
  // Stella Clark: her official Investigator Starter Deck (two copies of each level 0 card of
  // her pack) with her signatures and its basic weakness, Atychiphobia.
  stella: {
    investigator: 13,
    investigatorCode: '60501',
    cards: [],
    weaknesses: [],
    cardCodes: [
      ...['60502', '60502', '60502', '60503', '60504'],
      ...Array.from({ length: 15 }, (_, n) => String(60505 + n)).flatMap((c) => [c, c]),
    ],
  },
  // Wendy Adams: Survivor cards of the original Core Set, many events for her Amulet, two
  // level 0 Rogue cards and Neutral skills.
  wendy: {
    investigator: 13,
    investigatorCode: '01005',
    cards: [],
    weaknesses: [],
    cardCodes: [
      '01014',
      '01015',
      '12100',
      ...['01072', '01074', '01075', '01076', '01077', '01078', '01079'].flatMap((c) => [c, c]),
      ...['01080', '01081', '01050', '01088', '01089', '01092', '01093'].flatMap((c) => [c, c]),
      '01044',
      '03114',
    ],
  },
  // Father Mateo: Mystic spells and charms (Lucky Charm is Blessed), events to protect the
  // group and Neutral skills and tools.
  mateo: {
    investigator: 10,
    investigatorCode: '04004',
    cards: [],
    weaknesses: [],
    cardCodes: [
      '04013',
      '04014',
      '12101',
      ...['01060', '01062', '12061', '02029', '04029', '01065', '01064'].flatMap((c) => [c, c]),
      ...['01066', '01067', '01089', '01093', '01088', '01087'].flatMap((c) => [c, c]),
      ...['01059', '02030', '06163', '01086'],
    ],
  },
  // Marie Lambeau: Spells (Moonlight Ritual removes her doom), Mystic support, two level 0
  // Survivor cards (Lucky!) and Neutral skills.
  marie: {
    investigator: 10,
    investigatorCode: '05006',
    cards: [],
    weaknesses: [],
    cardCodes: [
      '05018',
      '05019',
      '12097',
      ...['01060', '04029', '02028', '01065', '01066', '02267', '01062'].flatMap((c) => [c, c]),
      ...['01064', '01080', '01089', '01093', '01088', '01067'].flatMap((c) => [c, c]),
      ...['02030', '06163', '01059', '02029'],
    ],
  },
  pete: {
    investigator: 5,
    investigatorCode: '02005',
    cards: [],
    weaknesses: [],
    cardCodes: [
      '02014',
      '02015',
      '12102',
      ...[
        '01072',
        '03114',
        '01075',
        '02032',
        '02033',
        '03039',
        '04112',
        '04201',
        '02155',
        '01087',
        '12089',
        '12090',
        '12091',
        '12092',
        '12094',
      ].flatMap((c) => [c, c]),
    ],
  },
  daniela: {
    investigator: 1,
    cards: [
      [2],
      [16],
      [17],
      [18],
      [19],
      [20],
      [21],
      [72],
      [73],
      [74],
      [75],
      [76],
      [77],
      [86, 2],
      [88, 2],
      [22],
      [23],
      [24],
      [78],
      [79],
      [89, 2],
      [25],
      [80],
      [81],
      [92, 2],
      [94, 2],
    ],
    weaknesses: [3, 104],
  },
  joe: {
    investigator: 4,
    cards: [
      [30],
      [31],
      [32],
      [33],
      [34],
      [35],
      [16],
      [17],
      [18],
      [19],
      [20],
      [21],
      [87, 2],
      [88, 2],
      [5],
      [36],
      [37],
      [38],
      [22],
      [23],
      [24],
      [89, 2],
      [39],
      [25],
      [93, 2],
      [92, 2],
    ],
    weaknesses: [6, 100],
  },
  trish: {
    investigator: 7,
    cards: [
      [8],
      [44],
      [45],
      [46],
      [47],
      [48],
      [49],
      [30],
      [31],
      [32],
      [33],
      [34],
      [35],
      [86, 2],
      [88, 2],
      [50],
      [51],
      [52],
      [36],
      [37],
      [38],
      [89, 2],
      [53],
      [39],
      [91, 2],
      [93, 2],
    ],
    weaknesses: [9, 103],
  },
  dexter: {
    investigator: 10,
    cards: [
      [58],
      [59],
      [60],
      [61],
      [62],
      [63],
      [44],
      [45],
      [46],
      [47],
      [48],
      [49],
      [86, 2],
      [88, 2],
      [11],
      [64],
      [65],
      [66],
      [50],
      [51],
      [52],
      [89, 2],
      [67],
      [53],
      [90, 2],
      [91, 2],
    ],
    weaknesses: [12, 101],
  },
  isabelle: {
    investigator: 13,
    cards: [
      [14],
      [72],
      [73],
      [74],
      [75],
      [76],
      [77],
      [58],
      [59],
      [60],
      [61],
      [62],
      [63],
      [86, 2],
      [88, 2],
      [78],
      [79],
      [64],
      [65],
      [66],
      [89, 2],
      [80],
      [81],
      [67],
      [94, 2],
      [90, 2],
    ],
    weaknesses: [15, 102],
  },
}

/** Investigador listo para `createGame` con su mazo inicial y sus debilidades. */
export function starterInvestigator(key: keyof typeof STARTER_DECKS): InvestigatorSetup {
  const list = STARTER_DECKS[key]
  if (!list) throw new Error(`Mazo desconocido: ${key}`)
  return investigatorSetup(list.investigatorCode ?? code(list.investigator), starterDeck(key))
}

/** Lista de cartas del mazo inicial (con sus debilidades). */
export function starterDeck(key: keyof typeof STARTER_DECKS): CardCode[] {
  const list = STARTER_DECKS[key]
  if (!list) throw new Error(`Mazo desconocido: ${key}`)
  if (list.cardCodes) return [...list.cardCodes]
  return [
    ...list.cards.flatMap(([position, copies = 1]) =>
      Array.from({ length: copies }, () => code(position)),
    ),
    ...list.weaknesses.map(code),
  ]
}

/** Investigador listo para empezar un escenario con este mazo. */
export function investigatorSetup(investigatorCode: CardCode, deck: CardCode[]): InvestigatorSetup {
  const investigator = playerCardDef(investigatorCode) as
    (PlayerCardDef & { skills: Record<SkillType, number>; elderSignModifier?: number }) | undefined
  if (!investigator) throw new Error(`Investigador desconocido: ${investigatorCode}`)
  return {
    id: investigator.code,
    name: investigator.name,
    skills: { ...investigator.skills },
    health: investigator.health ?? 0,
    sanity: investigator.sanity ?? 0,
    elderSignModifier: investigator.elderSignModifier ?? 0,
    deck: [...deck],
  }
}

// ---------------------------------------------------------------------------
// Ayudas para escribir cartas
// ---------------------------------------------------------------------------

export const name = (position: number) => def(position).name

/** Enemigos a los que el investigador puede atacar en su localización. */
export function attackable(state: GameState, investigator: InvestigatorId) {
  const here = getInvestigator(state, investigator).location
  if (here === null) return []
  return fightEnemies(state, investigator).filter(
    (e) => e.engagedWith !== null || !enemyHasKeyword(state, e, 'aloof'),
  )
}

interface FightOptions {
  skill?: SkillType
  tags?: string[]
  /** Acciones que cuesta (por defecto 1) y sufijo de la clave si el apoyo tiene varias. */
  actions?: number
  key?: string
  /** Campos extra del ataque contra este enemigo (al derrotarlo, daño por margen…). */
  attack?: (
    asset: Asset,
    enemyId: string,
  ) => { onDefeat?: Message[]; bonusPerSuccess?: number; failDamagePerPoint?: number }
  modifier?: number | ((state: GameState, investigator: InvestigatorId) => number)
  extraDamage?: (state: GameState, investigator: InvestigatorId, enemyId: string) => number
  cost?: Message[]
  onSuccess?: (asset: Asset) => Message[]
  available?: (asset: Asset) => boolean
}

/** Habilidad "[acción]: Luchar" de un apoyo, una opción por enemigo atacable. */
export function fightAbility(position: number, options: FightOptions = {}) {
  return (state: GameState, self: Asset, investigator: InvestigatorId): AbilityOption[] => {
    if (options.available && !options.available(self)) return []
    return attackable(state, investigator).map((enemy) => {
      const modifier =
        typeof options.modifier === 'function'
          ? options.modifier(state, investigator)
          : (options.modifier ?? 0)
      return {
        key: `${self.id}:fight${options.key ?? ''}`,
        label: (options.actions ?? 1) > 1 ? 'ability.heavyFightWith' : 'ability.fightWith',
        params: { card: name(position), enemy: enemy.name },
        target: { type: 'enemy', id: enemy.id },
        actions: options.actions ?? 1,
        provokes: false,
        then: [
          ...(options.cost ?? []).map((m) => ({ ...m, asset: self.id }) as Message),
          {
            type: 'BeginSkillTest',
            investigator,
            skill: options.skill ?? 'combat',
            difficulty: enemy.fight,
            modifier,
            source: self.id,
            ...(options.tags ? { tags: options.tags } : {}),
            kind: {
              type: 'fight',
              enemy: enemy.id,
              extraDamage: options.extraDamage?.(state, investigator, enemy.id) ?? 0,
              onSuccess: options.onSuccess?.(self) ?? [],
              ...options.attack?.(self, enemy.id),
            },
          },
        ],
      }
    })
  }
}

interface InvestigateOptions {
  skills?: SkillType[]
  tags?: string[]
  modifier?: number
  /** Cambio del velo de tu localización solo para esta investigación (Old Compass: −1). */
  shroud?: number
  extraClues?: number
  cost?: (asset: Asset) => Message[]
  onSuccess?: Message[]
  available?: (asset: Asset) => boolean
}

/** Habilidad "[acción]: Investigar" de un apoyo. Provoca ataques de oportunidad. */
export function investigateAbility(position: number, options: InvestigateOptions = {}) {
  return (state: GameState, self: Asset, investigator: InvestigatorId): AbilityOption[] => {
    if (options.available && !options.available(self)) return []
    const here = getInvestigator(state, investigator).location
    if (here === null) return []
    return (options.skills ?? ['intellect']).map((skill) => ({
      key: `${self.id}:investigate`,
      label: 'ability.investigateWith',
      params: { card: name(position), skill },
      target: { type: 'location', id: here },
      // FAQ 1.6: el motor suma los costes adicionales de investigar el Lugar (Waterfront).
      actions: 1,
      provokes: true,
      costs: options.cost?.(self) ?? [],
      then: [
        {
          type: 'BeginSkillTest',
          investigator,
          skill,
          difficulty: Math.max(0, shroudOf(state, here) + (options.shroud ?? 0)),
          modifier: options.modifier ?? 0,
          source: self.id,
          ...(options.tags ? { tags: options.tags } : {}),
          kind: {
            type: 'investigate',
            location: here,
            extraClues: options.extraClues ?? 0,
            onSuccess: options.onSuccess ?? [],
          },
        },
      ],
    }))
  }
}

export const spendUse = (asset: Asset): Message => ({
  type: 'SpendUses',
  asset: asset.id,
  amount: 1,
})
export const hasUses = (asset: Asset) => asset.uses > 0

/** "Si tienes éxito, puedes…": pregunta opcional al investigador. */
export function mayChoose(
  investigator: InvestigatorId,
  label: string,
  params: Record<string, string | number>,
  then: Message[],
): Message {
  return {
    type: 'Ask',
    investigator,
    question: {
      kind: 'chooseOne',
      prompt: 'prompt.optional',
      choices: [
        { label, params, then },
        { label: 'choice.skip', then: [] },
      ],
    },
  }
}

// ---------------------------------------------------------------------------
// Armas
// ---------------------------------------------------------------------------

// Daniela's Wrench: [rápida] agótala: un enemigo de tu localización se enfrenta a ti
// y ataca. [acción]: Luchar +2 [combat]; +1 daño si ese enemigo te ha atacado esta ronda.
registerPlayerCard({
  code: code(2),
  abilities: (state, self, investigator) => {
    const attackedMe = (enemy: string) =>
      (state.enemyAttacks ?? []).some(
        (a) => a.enemy === enemy && a.investigator === investigator && a.round === state.round,
      )
    const fights = fightAbility(2, {
      modifier: 2,
      extraDamage: (_s, _i, enemy) => (attackedMe(enemy) ? 1 : 0),
    })(state, self, investigator)
    const here = getInvestigator(state, investigator).location
    const provoke: AbilityOption[] =
      self.exhausted || here === null
        ? []
        : enemiesAt(state, here).map((enemy) => ({
            key: `${self.id}:provoke`,
            label: 'ability.wrenchProvoke',
            params: { enemy: enemy.name },
            target: { type: 'enemy', id: enemy.id },
            actions: 0,
            provokes: false,
            then: [
              { type: 'ExhaustAsset', asset: self.id },
              { type: 'EngageEnemy', enemy: enemy.id, investigator },
              { type: 'EnemyAttack', enemy: enemy.id, investigator, exhaustAfter: false },
            ],
          }))
    return [...fights, ...provoke]
  },
})

// Isabelle's Twin .45s: gasta 1 munición: Luchar +1 [combat], +1 daño. Después,
// [reacción] gasta 1 munición y agótalas: Luchar ([agility]) +1 [agility], +1 daño.
registerPlayerCard({
  code: code(14),
  abilities: (state, self, investigator) =>
    fightAbility(14, {
      modifier: 1,
      extraDamage: () => 1,
      available: hasUses,
      cost: [spendUse(self)],
    })(state, self, investigator),
  reactions: (state, trigger, self) => {
    if (trigger.type !== 'skillTestEnded' || trigger.source !== self.id) return []
    if (trigger.kind !== 'fight' || self.exhausted || self.uses <= 0 || state.skillTest) return []
    // Es otra acción de Luchar: puede ir a cualquier enemigo, también si el primero cayó.
    return attackable(state, self.owner).map((enemy) => ({
      key: `${self.id}:second`,
      investigator: self.owner,
      label: 'ability.twinSecond',
      params: { enemy: enemy.name },
      target: { type: 'enemy', id: enemy.id },
      then: [
        spendUse(self),
        { type: 'ExhaustAsset', asset: self.id },
        {
          type: 'BeginSkillTest',
          investigator: self.owner,
          skill: 'agility',
          difficulty: enemy.fight,
          modifier: 1,
          kind: { type: 'fight', enemy: enemy.id, extraDamage: 1 },
        },
      ],
    }))
  },
})

// M1911: gasta 1 munición: Luchar +1 [combat], +1 daño.
registerPlayerCard({
  code: code(19),
  abilities: (state, self, investigator) =>
    fightAbility(19, {
      modifier: 1,
      extraDamage: () => 1,
      available: hasUses,
      cost: [spendUse(self)],
    })(state, self, investigator),
})

// Machete: Luchar +1 [combat]; +1 daño si es el único enemigo enfrentado contigo.
registerPlayerCard({
  code: code(20),
  abilities: fightAbility(20, {
    modifier: 1,
    extraDamage: (state, investigator, enemy) => {
      const engaged = engagedEnemies(state, investigator)
      return engaged.length === 1 && engaged[0]?.id === enemy ? 1 : 0
    },
  }),
})

// M1903 Hammerless: gasta 1 munición: Luchar ([agility]); +1 daño si el enemigo está agotado.
registerPlayerCard({
  code: code(45),
  abilities: (state, self, investigator) =>
    fightAbility(45, {
      skill: 'agility',
      extraDamage: (s, _i, enemy) => (s.enemies[enemy]?.exhausted ? 1 : 0),
      available: hasUses,
      cost: [spendUse(self)],
    })(state, self, investigator),
})

// Cosmic Flame: Luchar ([willpower]); si aciertas, puedes gastar 1 carga para +1 daño.
// Si revelas una calavera, retira 1 carga (si no puedes, 1 daño y descártala).
registerPlayerCard({
  code: code(59),
  abilities: (state, self, investigator) =>
    attackable(state, investigator).flatMap((enemy) =>
      fightAbility(59, {
        skill: 'willpower',
        tags: ['spell'],
        onSuccess: (asset) =>
          asset.uses > 0
            ? [
                mayChoose(investigator, 'choice.spendChargeForDamage', {}, [
                  spendUse(asset),
                  { type: 'DamageEnemy', enemy: enemy.id, amount: 1, by: investigator },
                ]),
              ]
            : [],
      })(state, self, investigator).filter(
        (a) => a.target?.type === 'enemy' && a.target.id === enemy.id,
      ),
    ),
  onTokenRevealed: (_state, token, self) =>
    token !== 'skull'
      ? []
      : self.uses > 0
        ? [{ type: 'RemoveUses', asset: self.id, amount: 1 }]
        : [
            { type: 'TakeDamage', investigator: self.owner, damage: 1, horror: 0 },
            { type: 'DiscardAsset', asset: self.id },
          ],
})

// Broken Bottle: Luchar +1 [combat]. Si aciertas, puedes descartarla para +1 daño.
registerPlayerCard({
  code: code(86),
  abilities: (state, self, investigator) =>
    attackable(state, investigator).flatMap((enemy) =>
      fightAbility(86, {
        modifier: 1,
        onSuccess: (asset) => [
          mayChoose(investigator, 'choice.discardForDamage', { card: name(86) }, [
            { type: 'DiscardAsset', asset: asset.id },
            { type: 'DamageEnemy', enemy: enemy.id, amount: 1, by: investigator },
          ]),
        ],
      })(state, self, investigator).filter(
        (a) => a.target?.type === 'enemy' && a.target.id === enemy.id,
      ),
    ),
})

// ---------------------------------------------------------------------------
// Herramientas de investigación
// ---------------------------------------------------------------------------

// Fingerprint Kit: agota y gasta 1 suministro: Investigar +1 [intellect], 1 pista más.
registerPlayerCard({
  code: code(31),
  abilities: investigateAbility(31, {
    modifier: 1,
    extraClues: 1,
    available: (a) => !a.exhausted && hasUses(a),
    cost: (a) => [{ type: 'ExhaustAsset', asset: a.id }, spendUse(a)],
  }),
})

// Magnifying Glass: +1 [intellect] al investigar.
registerPlayerCard({
  code: code(34),
  skillModifier: (_state, _self, test) =>
    test.kind.type === 'investigate' && test.skill === 'intellect' ? 1 : 0,
})

// Thieves' Kit: gasta 1 suministro: Investigar con [agility] o [intellect]; si aciertas, +1 recurso.
registerPlayerCard({
  code: code(49),
  abilities: (state, self, investigator) =>
    investigateAbility(49, {
      skills: ['intellect', 'agility'],
      available: hasUses,
      cost: (a) => [spendUse(a)],
      onSuccess: [{ type: 'GainResources', investigator, amount: 1 }],
    })(state, self, investigator),
})

// Hand-Crank Flashlight: Investigar +1 [intellect]. Si tienes éxito, puedes descartarla:
// el velo de tu localización baja 1 hasta el final de la ronda.
registerPlayerCard({
  code: code(88),
  abilities: (state, self, investigator) => {
    const here = getInvestigator(state, investigator).location
    const onSuccess: Message[] =
      here === null
        ? []
        : [
            mayChoose(investigator, 'choice.discardForShroud', { card: name(88) }, [
              { type: 'DiscardAsset', asset: self.id },
              { type: 'ModifyShroud', location: here, amount: -1 },
            ]),
          ]
    return investigateAbility(88, { modifier: 1, onSuccess })(state, self, investigator)
  },
})

// ---------------------------------------------------------------------------
// Eventos
// ---------------------------------------------------------------------------

// Scene of the Crime: solo como primera acción; descubre 1 pista (2 si hay un enemigo).
// No provoca ataques de oportunidad.
registerPlayerCard({
  code: code(24),
  noAttacksOfOpportunity: true,
  // FAQ 2.18: solo como acción de tu turno (nunca rápida ni fuera de turno), y la primera.
  canPlay: (state, investigator) =>
    state.activeTurn === investigator &&
    (getInvestigator(state, investigator).actionsTaken ?? 0) === 0,
  play: (state, investigator) => {
    const here = getInvestigator(state, investigator).location
    const enemyHere = here !== null && enemiesAt(state, here).length > 0
    return [{ type: 'DiscoverClues', investigator, amount: enemyHere ? 2 : 1 }]
  },
})

// Working a Hunch: rápido, solo durante tu turno: descubre 1 pista en tu localización.
registerPlayerCard({
  code: code(38),
  canPlay: (state, investigator) => {
    const here = getInvestigator(state, investigator).location
    return here !== null && getLocation(state, here).clues > 0
  },
  play: (_state, investigator) => [{ type: 'DiscoverClues', investigator, amount: 1 }],
})

// Emergency Cache: obtienes 3 recursos.
registerPlayerCard({
  code: code(89),
  play: (_state, investigator) => [{ type: 'GainResources', investigator, amount: 3 }],
})

// ---------------------------------------------------------------------------
// Habilidades (cartas para comprometer)
// ---------------------------------------------------------------------------

const drawOnSuccess =
  () =>
  (_state: GameState, _test: unknown, succeeded: boolean, by: InvestigatorId): Message[] =>
    succeeded ? [{ type: 'DrawCards', investigator: by, amount: 1 }] : []

// Vicious Blow: si la prueba tiene éxito durante un ataque, +1 daño.
registerPlayerCard({
  code: code(25),
  committedAttackDamage: () => 1,
})

// Deduction: si la prueba tiene éxito investigando, descubre 1 pista más.
registerPlayerCard({
  code: code(39),
  afterCommittedTest: (_state, test, succeeded) =>
    succeeded && test.kind.type === 'investigate'
      ? [
          {
            type: 'DiscoverClues',
            investigator: test.investigator,
            amount: 1,
            location: test.kind.location,
          },
        ]
      : [],
})

// Guts, Manual Dexterity, Overpower, Perception: si la prueba tiene éxito, roba 1 carta.
for (const position of [90, 91, 92, 93]) {
  registerPlayerCard({ code: code(position), afterCommittedTest: drawOnSuccess() })
}

// Printed soak and skill icons are resolved by the generic engine rules.
for (const position of [21, 87, 94]) registerPlayerCard({ code: code(position) })
