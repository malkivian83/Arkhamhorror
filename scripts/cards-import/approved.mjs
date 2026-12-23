/** Convert only explicitly reviewed records; importing an inventory never calls this. */
export function approvedDefinition(card, approval) {
  if (approval.code !== card.code || approval.status !== 'verified')
    throw new Error(`Card is not approved: ${card.code}`)
  const mementoSubtitles = { '08114': 'From a Former Life', '08115': 'From a Future Life' }
  const reviewedMemento =
    approval.adapter === 'reviewed-memento-v1' &&
    Object.hasOwn(mementoSubtitles, card.code) &&
    mementoSubtitles[card.code] === approval.subname &&
    card.factions.join(',') === 'rogue,survivor'
  const reviewedDualFaction =
    reviewedMemento ||
    (approval.adapter === 'reviewed-dual-faction-v1' &&
      ((['08104', '08106', '08105', '08107'].includes(card.code) &&
        card.factions.join(',') === 'seeker,survivor') ||
        (card.code === '05119' && card.factions.join(',') === 'survivor,seeker') ||
        (card.code === '05116' && card.factions.join(',') === 'seeker,mystic') ||
        (card.code === '05117' && card.factions.join(',') === 'rogue,survivor') ||
        (['08090', '08091', '08092', '08093'].includes(card.code) &&
          card.factions.join(',') === 'guardian,mystic') ||
        (['08101', '08103'].includes(card.code) && card.factions.join(',') === 'seeker,mystic') ||
        (['08108', '08110', '08109', '08111'].includes(card.code) &&
          card.factions.join(',') === 'rogue,mystic') ||
        (['08083', '08084', '08085', '08086'].includes(card.code) &&
          card.factions.join(',') === 'guardian,seeker') ||
        (['08097', '08099', '08098', '08100'].includes(card.code) &&
          card.factions.join(',') === 'seeker,rogue') ||
        (['05115', '08087', '08088', '08089'].includes(card.code) &&
          card.factions.join(',') === 'guardian,rogue') ||
        (['08094', '08096', '08095'].includes(card.code) &&
          card.factions.join(',') === 'guardian,survivor') ||
        (['08117', '08118', '08119'].includes(card.code) &&
          card.factions.join(',') === 'mystic,survivor') ||
        (card.code === '05118' && card.factions.join(',') === 'mystic,guardian') ||
        (['08112', '08113'].includes(card.code) && card.factions.join(',') === 'rogue,survivor')))
  const reviewedCustomizable =
    approval.adapter === 'reviewed-shotcaster-v1' && card.code === '09119'
  const reviewedConduits =
    approval.adapter === 'reviewed-conduits-v1' &&
    ['08033', '08041', '08042', '08043', '08044'].includes(card.code) &&
    card.deckLimit === 1 &&
    card.factions.join(',') === 'seeker' &&
    card.numbers.xp?.value === (card.code === '08033' ? 0 : 4)
  if (['08033', '08041', '08042', '08043', '08044'].includes(card.code) && !reviewedConduits)
    throw new Error(`Conduits require their reviewed deck limit and level: ${card.code}`)
  const reviewedDials =
    approval.adapter === 'reviewed-dials-v1' &&
    ['11035', '11046', '11047', '11048'].includes(card.code) &&
    card.deckLimit === 1 &&
    card.factions.join(',') === 'seeker' &&
    card.numbers.xp?.value === (card.code === '11035' ? 0 : 4)
  if (['11035', '11046', '11047', '11048'].includes(card.code) && !reviewedDials)
    throw new Error('Dial requires its reviewed model')
  const reviewedFlute =
    approval.adapter === 'reviewed-flute-v1' &&
    card.code === '07268' &&
    card.factions.join(',') === 'mystic' &&
    card.flags.exceptional &&
    card.deckLimit === 1 &&
    card.numbers.xp?.value === 4 &&
    card.numbers.cost?.kind === 'symbol' &&
    card.numbers.cost.value === 'X'
  const reviewedEye =
    approval.adapter === 'reviewed-encounter-eye-v1' &&
    card.code === '11073' &&
    card.factions.join(',') === 'mystic' &&
    card.flags.exceptional &&
    card.deckLimit === 1 &&
    card.numbers.xp?.value === 2
  const talentFactions = {
    '08120': 'guardian,mystic,survivor',
    '08121': 'guardian,seeker,mystic',
    '08122': 'guardian,rogue,survivor',
    '08123': 'seeker,rogue,survivor',
    '08124': 'seeker,rogue,mystic',
  }
  const reviewedTalent =
    approval.adapter === 'reviewed-talent-factions-v1' &&
    talentFactions[card.code] === card.factions.join(',')
  const reviewedTarot =
    approval.adapter === 'reviewed-tarot-v1' &&
    ([
      '05023',
      '05027',
      '05031',
      '05035',
      '05039',
      '54003',
      '54005',
      '05040',
      '54007',
      '54012',
    ].includes(card.code) ||
      { 54001: 'guardian:3', 54009: 'survivor:3', 54011: 'neutral:3' }[card.code] ===
        card.factions.join(',') + ':' + card.numbers.xp?.value) &&
    card.slots.unknown.join(',') === 'Tarot' &&
    card.slots.slots.length === 0
  const reviewedDiscovery =
    approval.adapter === 'reviewed-myriad-v1' &&
    card.code === '06034' &&
    card.flags.myriad &&
    card.deckLimit === 3 &&
    card.factions.join(',') === 'survivor' &&
    card.numbers.cost?.kind === 'symbol' &&
    card.numbers.cost.value === 'X'
  const reviewedChance =
    approval.adapter === 'reviewed-chance-x-v1' &&
    card.code === '03238' &&
    card.factions.join(',') === 'survivor' &&
    card.numbers.cost?.kind === 'symbol' &&
    card.numbers.cost.value === 'X'
  const reviewedAbsolution =
    approval.adapter === 'reviewed-absolution-x-v1' &&
    card.code === '10024' &&
    card.factions.join(',') === 'guardian' &&
    card.numbers.xp?.value === 0 &&
    card.numbers.cost?.kind === 'symbol' &&
    card.numbers.cost.value === 'X'
  const reviewedCostX = reviewedDiscovery || reviewedChance || reviewedAbsolution || reviewedFlute
  // Lot 144: bonded summoners and their bonded cards (RR Bonded), reviewed by code.
  const bondedSummoners = {
    10085: '10086:1,10087:1,10088:1,10089:1,10090:1',
    10098: '10086:1,10087:1,10088:1,10089:1,10090:1',
    '06030': '06031:1,06032:1,06033:1',
    10105: '10106:1,10107:1',
    10133: '10134:1',
    '05313': '05314:3',
    54002: '05314:3',
    '05316': '05317:3',
    54004: '05317:3',
    '06112': '06113:1',
    '06236': '06113:1',
    '06237': '06113:1',
    '06238': '06113:1',
    10044: '10045:1',
    10059: '10045:1',
    10060: '10045:1',
    '06021': '06022:1',
    '06276': '06277:1',
  }
  const bondedCards = [
    '10086',
    '10087',
    '10088',
    '10089',
    '10090',
    '05314',
    '05317',
    '06113',
    '10045',
    '06022',
    '06277',
    '06031',
    '06032',
    '06033',
    '10106',
    '10107',
    '10134',
  ]
  const reviewedBonded =
    approval.bondedAdapter === 'reviewed-bonded-v1' &&
    ((card.classification === 'standard-candidate' &&
      bondedSummoners[card.code] ===
        card.relations.bondedCards.map((b) => b.code + ':' + b.count).join(',')) ||
      (card.classification === 'bonded' &&
        bondedCards.includes(card.code) &&
        card.deckLimit === (card.code === '10134' ? 1 : 0) &&
        card.relations.bondedCards.length === 0))
  if (
    card.modelIssues.some(
      (issue) =>
        !((reviewedDualFaction || reviewedTalent) && issue === 'unsupported-factions') &&
        !(reviewedCustomizable && issue === 'customization') &&
        !(reviewedTarot && issue === 'unsupported-slots') &&
        !(reviewedCostX && issue === 'symbolic-number') &&
        !(reviewedBonded && issue === 'bonded'),
    ) ||
    (!reviewedDualFaction && !reviewedTalent && card.factions.length !== 1) ||
    (!reviewedTarot && card.slots.unknown.length)
  )
    throw new Error(`Unsupported card model: ${card.code}`)
  if (
    (card.classification !== 'standard-candidate' &&
      !(reviewedBonded && card.classification === 'bonded')) ||
    !['asset', 'event', 'skill'].includes(card.type)
  )
    throw new Error(`Unsupported pool eligibility: ${card.code}`)
  const reviewedSinEater =
    approval.adapter === 'reviewed-sin-eater-v1' &&
    card.code === '09094' &&
    card.flags.permanent &&
    card.flags.exceptional &&
    card.deckLimit === 1 &&
    card.factions.join(',') === 'mystic' &&
    card.numbers.xp?.value === 3
  const creationPermanent =
    card.flags.permanent &&
    approval.adapter === 'reviewed-creation-permanent-v1' &&
    ['08071', '08125'].includes(card.code) &&
    card.deckLimit === 1
  const archiveModels = {
    '03264': 'guardian:3:true',
    '07303': 'seeker:3:true',
    '09077': 'rogue:2:true',
    10079: 'rogue:3:true',
    11118: 'neutral:5:false',
  }
  const archivePermanent =
    approval.adapter === 'reviewed-opening-archives-v1' &&
    card.flags.permanent &&
    card.deckLimit === 1 &&
    archiveModels[card.code] ===
      card.factions.join(',') + ':' + card.numbers.xp?.value + ':' + !!card.flags.exceptional
  const libraryPass =
    approval.adapter === 'reviewed-library-pass-v1' &&
    card.code === '11099' &&
    card.deckLimit === 1 &&
    card.factions.join(',') === 'neutral' &&
    card.numbers.xp?.value === 1
  if (approval.adapter === 'reviewed-library-pass-v1' && !libraryPass)
    throw new Error('Invalid Library Pass model')
  const planningPermanent =
    approval.adapter === 'reviewed-planning-permanent-v1' &&
    card.flags.permanent &&
    ['02110', '03308', '04109', '06167', '08031', '08046', '08059', '11095', '10132'].includes(
      card.code,
    )
  const permanentReprint =
    card.flags.permanent &&
    approval.adapter === 'equivalent-permanent-v1' &&
    /^[0-9]{5}$/.test(approval.behaviorSource ?? '') &&
    /^[a-f0-9]{64}$/.test(approval.equivalenceSha256 ?? '')
  const talentPermanent =
    card.flags.permanent &&
    approval.adapter === 'reviewed-talent-permanent-v1' &&
    ['02185', '02187', '02189', '02191', '02193'].includes(card.code) &&
    card.deckLimit === 2
  const reviewedDefeatExile =
    approval.adapter === 'reviewed-exile-defeat-v1' && card.code === '05236'
  const reviewedProtectionExile =
    approval.adapter === 'reviewed-protection-exile-v1' &&
    ['02114', '03156', '03157', '08080'].includes(card.code)
  // Stroke of Luck: exiled as the cost of its reaction (lot 135).
  const reviewedBurnExile =
    approval.adapter === 'reviewed-burn-exile-v1' &&
    card.code === '08076' &&
    card.flags.exile &&
    card.numbers.xp?.value === 1 &&
    card.factions.join(',') === 'survivor'
  const reviewedTokenExile = approval.adapter === 'reviewed-token-exile-v1' && card.code === '02271'
  // Covenants: Permanent, deck limit 1, at most 1 Covenant per deck (lot 135).
  const reviewedCovenant =
    approval.adapter === 'reviewed-covenant-permanent-v1' &&
    ['07110', '07113', '07116', '07120', '07122'].includes(card.code) &&
    card.flags.permanent &&
    card.deckLimit === 1 &&
    card.traits.includes('Covenant')
  const reviewedBorrowedTime =
    approval.adapter === 'reviewed-borrowed-time-v1' && card.code === '04308'
  // Reviewed Exceptional assets (The Black Fan, The Red Clock): deck limit 1.
  const reviewedExceptional =
    approval.adapter === 'reviewed-exceptional-v1' &&
    ['08057', '08058', '08053', '07224', '02230', '07307', '07225', '07265', '11059'].includes(
      card.code,
    ) &&
    card.flags.exceptional &&
    card.deckLimit === 1 &&
    (!['02230', '07307', '07225', '07265', '11059'].includes(card.code) ||
      card.numbers.xp?.value ===
        { '02230': 2, '07307': 3, '07225': 2, '07265': 2, 11059: 2 }[card.code]) &&
    card.factions.join(',') === 'rogue'
  const reviewedDarkHorse =
    approval.adapter === 'reviewed-dark-horse-v1' &&
    card.code === '10127' &&
    card.flags.permanent &&
    card.deckLimit === 1 &&
    card.factions.join(',') === 'survivor' &&
    card.type === 'asset' &&
    card.numbers.xp?.kind === 'number' &&
    card.numbers.xp.value === 5
  const fieldKeywords =
    approval.adapter === 'reviewed-field-keywords-v1' &&
    card.type === 'asset' &&
    card.numbers.xp?.kind === 'number' &&
    ((['60478', '11030'].includes(card.code) &&
      card.flags.permanent &&
      !card.flags.exceptional &&
      card.deckLimit === 1 &&
      card.factions.join(',') === (card.code === '60478' ? 'mystic' : 'guardian') &&
      card.numbers.xp.value === (card.code === '60478' ? 4 : 3)) ||
      (card.code === '60474' &&
        card.flags.exceptional &&
        card.deckLimit === 1 &&
        !card.flags.permanent &&
        card.factions.join(',') === 'mystic' &&
        card.numbers.xp.value === 3))
  const economyKeywords =
    approval.adapter === 'reviewed-economy-keywords-v1' &&
    card.type === 'asset' &&
    card.flags.permanent &&
    card.deckLimit === 1 &&
    card.numbers.xp?.kind === 'number' &&
    ((card.code === '53010' &&
      card.factions.join(',') === 'survivor' &&
      card.numbers.xp.value === 3 &&
      card.flags.exceptional) ||
      (card.code === '08019' &&
        card.factions.join(',') === 'guardian' &&
        card.numbers.xp.value === 0 &&
        !card.flags.exceptional))
  const myriadFactions = {
    '06023': 'seeker',
    '06278': 'seeker',
    '06328': 'mystic',
    '06029': 'mystic',
    11039: 'seeker',
    '06241': 'mystic',
    '06242': 'mystic',
    '06243': 'mystic',
    11031: 'guardian',
    11042: 'seeker',
    '06199': 'rogue',
    '06245': 'survivor',
    '06034': 'survivor',
    '06021': 'seeker',
    '06026': 'rogue',
    '06323': 'guardian',
    11090: 'survivor',
    11096: 'neutral',
    11070: 'mystic',
    11091: 'survivor',
  }
  const reviewedMyriad =
    approval.adapter === 'reviewed-myriad-v1' &&
    Object.hasOwn(myriadFactions, card.code) &&
    card.flags.myriad &&
    card.deckLimit === (['06241', '06242', '06243'].includes(card.code) ? 1 : 3) &&
    (card.code !== '06328' ||
      (card.numbers.xp?.value === 2 && card.slots.slots.join(',') === 'arcane,arcane')) &&
    (!['06241', '06242', '06243', '11039'].includes(card.code) ||
      (card.numbers.xp?.value === (card.code === '11039' ? 0 : 2) &&
        card.slots.slots.join(',') === 'arcane' &&
        (card.code === '11039' ||
          approval.subname ===
            { '06241': 'Stamina', '06242': 'Alacrity', '06243': 'Acuity' }[card.code]))) &&
    card.factions.join(',') === myriadFactions[card.code]
  if (
    (card.flags.permanent &&
      !permanentReprint &&
      !creationPermanent &&
      !planningPermanent &&
      !archivePermanent &&
      !talentPermanent &&
      !reviewedDarkHorse &&
      !fieldKeywords &&
      !economyKeywords &&
      !reviewedCovenant &&
      !reviewedSinEater) ||
    ['exceptional', 'myriad', 'exile'].some(
      (key) =>
        card.flags[key] &&
        !(
          key === 'exile' &&
          ((reviewedDualFaction && card.code === '08113' && card.numbers.xp?.value === 3) ||
            reviewedDefeatExile ||
            reviewedProtectionExile ||
            reviewedTokenExile ||
            reviewedBurnExile)
        ) &&
        !(
          key === 'exceptional' &&
          (reviewedBorrowedTime ||
            planningPermanent ||
            archivePermanent ||
            fieldKeywords ||
            economyKeywords ||
            reviewedExceptional ||
            reviewedFlute ||
            reviewedEye ||
            reviewedSinEater)
        ) &&
        !(key === 'myriad' && reviewedMyriad),
    )
  )
    throw new Error(`Keyword requires a dedicated adapter: ${card.code}`)
  const numeric = (key) => {
    const number = card.numbers[key]
    if (!number || number.kind === 'absent') return undefined
    if (number.kind !== 'number') throw new Error(`Unsupported ${key}: ${card.code}`)
    return number.value
  }
  const reviewedSledDog =
    approval.adapter === 'reviewed-sled-dog-v1' &&
    card.code === '08127' &&
    card.deckLimit === 4 &&
    card.factions.join(',') === 'neutral' &&
    numeric('xp') === 0 &&
    card.slots.slots.join(',') === 'ally'
  if (card.code === '08127' && !reviewedSledDog)
    throw new Error('Sled Dog requires reviewed deck limit')
  const cost = reviewedCostX ? 0 : numeric('cost'),
    health = numeric('health'),
    sanity = numeric('sanity')
  return {
    code: card.code,
    name: card.name,
    ...(reviewedConduits || reviewedDials ? { deckLimit: 1 } : {}),
    // Reviewed subtitle distinguishing same-level versions absent from the frozen inventory.
    ...(approval.subname ? { subname: approval.subname } : {}),
    type: card.type,
    class: card.factions[0],
    ...(reviewedDualFaction || reviewedTalent ? { classes: card.factions } : {}),
    ...(creationPermanent ? { deckLimit: 1 } : {}),
    ...(archivePermanent || libraryPass
      ? { deckLimit: 1, ...(card.flags.exceptional ? { exceptional: true } : {}) }
      : {}),
    ...(archivePermanent && card.code === '07303' ? { deckSizeBonus: 5 } : {}),
    ...(archivePermanent && card.code === '09077' ? { deckSizeBonus: 10 } : {}),
    ...(planningPermanent
      ? { deckLimit: card.deckLimit, ...(card.flags.exceptional ? { exceptional: true } : {}) }
      : {}),
    ...(reviewedBorrowedTime ||
    reviewedExceptional ||
    reviewedSinEater ||
    reviewedFlute ||
    reviewedEye
      ? { exceptional: true, deckLimit: 1 }
      : {}),
    ...(reviewedDarkHorse || reviewedCovenant ? { deckLimit: 1 } : {}),
    ...(fieldKeywords && card.flags.permanent ? { deckLimit: 1 } : {}),
    ...(fieldKeywords && card.flags.exceptional ? { exceptional: true, deckLimit: 1 } : {}),
    ...(economyKeywords
      ? { deckLimit: 1, ...(card.flags.exceptional ? { exceptional: true } : {}) }
      : {}),
    ...(reviewedMemento ? { deckLimit: 1 } : {}),
    ...(reviewedMyriad ? { myriad: true, deckLimit: card.deckLimit } : {}),
    ...(reviewedSledDog ? { deckLimit: 4 } : {}),
    ...(planningPermanent && card.code === '06167'
      ? { deckSizeBonus: 5, extraDeckOption: { traits: [], maxLevel: 0, count: 1 } }
      : {}),
    ...(planningPermanent && card.code === '08031' ? { deckSizeBonus: 15 } : {}),
    ...(planningPermanent && card.code === '08046' ? { deckSizeBonus: -5 } : {}),
    traits: card.traits,
    ...(card.flags.is_unique ? { unique: true } : {}),
    ...(cost !== undefined ? { cost } : {}),
    ...(reviewedCostX ? { printedCostX: true } : {}),
    xp: numeric('xp') ?? 0,
    icons: Object.fromEntries(
      ['willpower', 'intellect', 'combat', 'agility', 'wild']
        .map((key) => [key, numeric(`skill_${key}`)])
        .filter(([, value]) => value !== undefined && value !== 0),
    ),
    slots: reviewedTarot ? ['tarot'] : card.slots.slots,
    ...(health !== undefined ? { health } : {}),
    ...(sanity !== undefined ? { sanity } : {}),
    ...(approval.uses ? { uses: approval.uses } : {}),
    ...(approval.fast ? { fast: true } : {}),
    ...(approval.commitLimit ? { commitLimit: approval.commitLimit } : {}),
    ...(reviewedBonded && card.classification === 'bonded' ? { bondedCard: true } : {}),
    ...(reviewedBonded && card.classification !== 'bonded'
      ? {
          bonded: card.relations.bondedCards.map((b) => ({ code: b.code, count: b.count })),
          ...(card.deckLimit === 1 ? { deckLimit: 1 } : {}),
        }
      : {}),
  }
}
