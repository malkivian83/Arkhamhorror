<script setup lang="ts">
import { campaignCover, campaignNoteText, campaignNoteValue } from '../game/campaignProgress'
import ValleyResidents from '../components/ValleyResidents.vue'
import {
  activeMembers,
  campaignDefinition,
  campaignLost,
  campaignScenarios,
  canPlayNext,
  canAddCarnevale,
  currentScenario,
  deckIssues,
  disappearance,
  disappearanceResult,
  expeditionAttack,
  expeditionAttackResult,
  restfulNight,
  type AttackDecision,
  type DisappearanceDecision,
  brandedSpell,
  deckSize,
  deckSizeOf,
  onePrintingEach,
  pendingTransfers,
  purchaseOptions,
  removableCards,
  replaceableMembers,
  replacementOptions,
  starterInvestigator,
  type CampaignMember,
  type PurchaseOption,
} from '@lcg/cards'
import { computed, ref } from 'vue'
import { allPlayerCardDefs, sheetChoices, tekeliliCopies } from '@lcg/engine'
import CustomizationSheet from '../components/CustomizationSheet.vue'
import CampaignUpgradeShop from '../components/CampaignUpgradeShop.vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import ChaosTokenView from '../components/ChaosTokenView.vue'
import DisclosureIcon from '../components/DisclosureIcon.vue'
import GameCard from '../components/GameCard.vue'
import ExpeditionCheckpoint from '../components/ExpeditionCheckpoint.vue'
import RestfulNight from '../components/RestfulNight.vue'
import SaveGame from '../components/SaveGame.vue'
import SitePage from '../components/SitePage.vue'
import SiteAction from '../components/SiteAction.vue'
import { cardName, classColor } from '../game/cards'
import { localName } from '../game/localized'
import { useDecksStore } from '../stores/decks'
import { useGameStore } from '../stores/game'

/**
 * Registro de campaña entre escenarios (guía de campaña, página 15): notas,
 * experiencia, trauma, apoyos de historia y bolsa del caos; y la compra de
 * cartas con experiencia.
 */
const { t } = useI18n()
const router = useRouter()
const game = useGameStore()
const decks = useDecksStore()

const campaign = computed(() => game.campaign)
const definition = computed(() => (campaign.value ? campaignDefinition(campaign.value.id) : null))
const deckChangesAllowed = computed(
  () =>
    !campaign.value ||
    campaignScenarios(campaign.value)[campaign.value.scenarioIndex - 1]?.allowDeckChangesAfter !==
      false,
)
/** Números romanos de los escenarios. */
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']
const next = computed(() => (campaign.value ? currentScenario(campaign.value) : null))
const disappearanceCheckpoint = computed(() => campaign.value && disappearance(campaign.value))
const checkpoint = computed(() =>
  campaign.value ? disappearanceCheckpoint.value || expeditionAttack(campaign.value) : null,
)
function decideCheckpoint(decision: AttackDecision | DisappearanceDecision) {
  if (decision === 'fight' || decision === 'flee') game.chooseExpeditionAttack(decision)
  else game.chooseDisappearance(decision)
}
const checkpointStory = computed(() => {
  if (!campaign.value) return null
  return (
    checkpoint.value?.story ??
    expeditionAttackResult(campaign.value) ??
    disappearanceResult(campaign.value)
  )
})
const resultByScenario = computed(() =>
  Object.fromEntries((campaign.value?.results ?? []).map((result) => [result.scenario, result])),
)
const interlude = computed(() => (campaign.value ? restfulNight(campaign.value) : null))
const interludeWeaknesses = computed(() =>
  Object.fromEntries(
    Object.entries(campaign.value?.log.investigators ?? {}).map(([id, record]) => [
      id,
      record.storyAssets.filter((code) => Object.hasOwn(tekeliliCopies, code)),
    ]),
  ),
)
const playable = computed(() => !!campaign.value && canPlayNext(campaign.value))
/** Mazos que no pueden empezar el siguiente escenario, con el motivo. */
const issues = computed(() => (campaign.value ? deckIssues(campaign.value) : []))
/** Errores de campaña: claves de texto con sus datos o mensajes ya escritos. */
const errorText = computed(() =>
  !game.error
    ? ''
    : /^(customization|deck\.problem)\./.test(game.error)
      ? t(game.error, game.errorParams)
      : game.error,
)
/** Nadie puede seguir ni ser sustituido: la campaña se ha perdido. */
const lost = computed(() => !!campaign.value && campaignLost(campaign.value))
const nobodyActive = computed(() => !!campaign.value && !activeMembers(campaign.value).length)

/** Investigadores muertos o locos cuyo jugador puede elegir otro (reglamento). */
const leavers = computed(() =>
  campaign.value && replacementOptions(campaign.value).length
    ? replaceableMembers(campaign.value)
    : [],
)
/** Investigadores aún sin usar: su mazo inicial o un mazo propio válido. */
const replacements = computed(() =>
  (campaign.value ? replacementOptions(campaign.value) : []).flatMap((key) => {
    const { id } = starterInvestigator(key)
    return [
      { value: `starter:${key}`, label: t('campaign.replace.starter', { name: name(id) }) },
      ...decks.decks
        .filter(
          (d) =>
            d.investigator === id && !d.cards.includes('08125') && !decks.check(d).problems.length,
        )
        .map((d) => ({ value: `deck:${d.id}`, label: `${name(id)} · ${d.name}` })),
    ]
  }),
)
const replacementTaboo = ref<Record<string, boolean>>({})
const replacing = ref<Record<string, string>>({})

function replace(leaving: string) {
  const [kind, key] = (replacing.value[leaving] ?? '').split(':') as [string, string]
  const deck = decks.decks.find((d) => kind === 'deck' && d.id === key)
  const member: CampaignMember | undefined =
    kind === 'starter'
      ? (key as CampaignMember)
      : deck && {
          investigator: deck.investigator,
          cards: deck.cards,
          ...(deck.customizations ? { customizations: deck.customizations } : {}),
        }
  if (member) game.replaceMember(leaving, member, replacementTaboo.value[leaving])
}

/** Cartas cuyo portador dejó la campaña y esperan a que el grupo elija otro. */
const transfers = computed(() => (campaign.value ? pendingTransfers(campaign.value) : []))
const heirs = ref<Record<string, string>>({})

const scenarioName = (id: string) => t(`campaign.scenario.${id}`)
const name = (code: string) => localName(cardName(code))

/** Investigador cuya tienda de cartas está abierta. */
const shopping = ref<string | null>(null)

/** Una impresión por carta; primero las que ya funcionan, después por nivel y nombre. */
const options = computed(() =>
  onePrintingEach(
    campaign.value && shopping.value ? purchaseOptions(campaign.value, shopping.value) : [],
    // One entry per lower version replaced: each upgrade has its own cost (doc 100, C2).
    (o) => (o.exchange ? 'exchange' : o.replaces ? `upgrade:${o.replaces}` : 'new'),
  ).sort(
    (a, b) =>
      Number(b.implemented) - Number(a.implemented) ||
      a.level - b.level ||
      a.name.localeCompare(b.name),
  ),
)
const removable = computed(() =>
  campaign.value && shopping.value ? removableCards(campaign.value, shopping.value) : [],
)
/** Cartas personalizables que el investigador ya tiene o que puede comprar ahora. */
const customizableFor = (deck: string[]) =>
  allPlayerCardDefs()
    .filter((c) => c.customizable)
    .map((c) => c.code)
    .filter((code) => deck.includes(code) || options.value.some((o) => o.code === code))
function buy(
  o: PurchaseOption,
  remove?: string,
  healTrauma?: 'physical' | 'mental',
  extras?: { analysis?: boolean; brand?: string },
) {
  if (!shopping.value) return
  game.buy(shopping.value, o.code, {
    upgrade: !!(o.replaces || o.exchange),
    ...(o.replaces ? { replaces: o.replaces } : {}),
    ...(healTrauma ? { healTrauma } : {}),
    ...extras,
    ...(remove ? { remove } : {}),
  })
}

function playNext() {
  game.playNext()
  if (game.state) void router.push('/game')
}

function abandon() {
  if (!window.confirm(t('campaign.confirmAbandon'))) return
  game.abandonCampaign()
  void router.push('/')
}
</script>

<template>
  <SitePage
    v-if="campaign"
    :title="t('campaign.title', { name: definition ? t(definition.name) : '' })"
    :subtitle="
      [
        t(`difficulty.${campaign.difficulty}`),
        ...(campaign.encounterSetVariant === 'chapter-two'
          ? [t('encounterVariants.chapter-two')]
          : []),
      ].join(' · ')
    "
    :art="campaignCover(campaign.id)"
    :eyebrow="t('setup.caseFile')"
    icon="campaign"
  >
    <details v-if="campaign.boons?.length" class="page active-boons">
      <summary>
        <img
          class="boons-icon"
          src="/local-assets/home/icon-boons.webp"
          alt=""
          width="28"
          height="28"
        /><span>{{ t('boons.title') }}</span
        ><span class="boons-count">{{
          t('setup.boonsCount', { n: campaign.boons.length }, campaign.boons.length)
        }}</span
        ><DisclosureIcon />
      </summary>
      <ul class="boons-list">
        <li v-for="boon in campaign.boons" :key="boon">
          <strong>{{ t('boons.' + boon + '.name') }}</strong
          ><span>{{ t('boons.' + boon + '.description') }}</span>
        </li>
      </ul>
    </details>

    <div class="grid">
      <section class="page" :aria-label="t('campaign.scenarios')">
        <h2>{{ t('campaign.scenarios') }}</h2>
        <ol class="scenarios">
          <li
            v-for="({ id }, n) in campaignScenarios(campaign)"
            :key="id"
            :class="{ done: n < campaign.scenarioIndex, current: id === next }"
          >
            <span class="numeral">{{ ROMAN[n] }}</span>
            <span class="title">{{ scenarioName(id) }}</span>
            <span v-if="resultByScenario[id]" class="outcome">
              {{
                resultByScenario[id]!.skipped
                  ? t('table.scenarioSkipped')
                  : resultByScenario[id]!.outcome.type === 'resolution'
                    ? t('table.resolutionN', { n: resultByScenario[id]!.outcome.resolution })
                    : t('table.noResolution')
              }}
            </span>
            <span v-if="resultByScenario[id]?.score !== undefined" class="outcome">
              {{ t('story.midwinterGala.score.total', { n: resultByScenario[id]!.score }) }}
            </span>
            <details v-if="resultByScenario[id]?.experience?.length" class="xp-details">
              <summary>{{ t('campaign.xpBreakdown') }}</summary>
              <p v-for="(gain, k) in resultByScenario[id]!.experience" :key="k">
                {{
                  t('log.experience', {
                    name: name(gain.investigator),
                    bonus: gain.bonus,
                    victory: gain.victory,
                    amount: gain.amount,
                  })
                }}
              </p>
            </details>
          </li>
        </ol>

        <h2>{{ t('campaign.notes') }}</h2>
        <ul v-if="campaign.log.notes.length" class="notes">
          <li
            v-for="note in campaign.log.notes"
            :key="note"
            :class="{ crossed: campaign.log.crossedOut.includes(note) }"
          >
            {{ campaignNoteText(note) }}
            <template v-if="campaign.log.values[note]"
              >: {{ campaignNoteValue(note, campaign.log.values[note]) }}</template
            >
          </li>
        </ul>
        <p v-else class="empty">{{ t('campaign.noNotes') }}</p>

        <template v-if="campaign.log.valley">
          <h2>{{ t('table.hemlockVale.residents') }}</h2>
          <ValleyResidents :log="campaign.log" />
        </template>

        <h2>{{ t('table.chaosBag') }}</h2>
        <p v-if="!campaign.log.chaosTokens.length" class="empty">
          {{ t('campaign.bagUnchanged') }}
        </p>
        <div v-else class="tokens">
          <ChaosTokenView
            v-for="(token, i) in campaign.log.chaosTokens"
            :key="i"
            :token="token"
            :size="30"
          />
        </div>
      </section>

      <section class="investigators" :aria-label="t('campaign.investigators')">
        <article
          v-for="i in campaign.investigators"
          :key="i.id"
          class="investigator"
          :class="{
            out:
              campaign.log.investigators[i.id]?.killed || campaign.log.investigators[i.id]?.insane,
          }"
          :style="{ '--class': classColor(i.id) }"
        >
          <GameCard :code="i.id" :name="name(i.id)" :width="150" landscape />
          <div class="record">
            <h3>{{ name(i.id) }}</h3>
            <details v-if="i.taboo">
              <summary>{{ t('setup.taboo') }}</summary>
              {{ t('setup.tabooRules') }}
            </details>
            <dl>
              <dt>{{ t('campaign.xp') }}</dt>
              <dd class="xp">{{ campaign.log.investigators[i.id]?.xp ?? 0 }}</dd>
              <dt>{{ t('campaign.trauma') }}</dt>
              <dd>
                {{ t('campaign.physical') }}
                {{ campaign.log.investigators[i.id]?.physicalTrauma ?? 0 }} ·
                {{ t('campaign.mental') }}
                {{ campaign.log.investigators[i.id]?.mentalTrauma ?? 0 }}
              </dd>
              <dt>{{ t('campaign.deck') }}</dt>
              <dd>
                {{
                  t('campaign.deckSize', {
                    n: deckSize(i.deck),
                    size: deckSizeOf(i.id, i.deck),
                  })
                }}
              </dd>
              <template v-if="brandedSpell(campaign.log, i.id)">
                <dt>{{ t('campaign.brand.title') }}</dt>
                <dd>{{ localName(brandedSpell(campaign.log, i.id)!) }}</dd>
              </template>
              <template v-if="campaign.log.investigators[i.id]?.storyAssets.length">
                <dt>{{ t('campaign.storyAssets') }}</dt>
                <dd>
                  {{ campaign.log.investigators[i.id]!.storyAssets.map(name).join(', ') }}
                </dd>
              </template>
            </dl>
            <p v-if="campaign.log.investigators[i.id]?.killed" class="fate">
              {{ t('campaign.killed') }}
            </p>
            <p v-else-if="campaign.log.investigators[i.id]?.insane" class="fate">
              {{ t('campaign.insane') }}
            </p>
            <p
              v-else-if="
                !deckChangesAllowed && !purchaseOptions(campaign, i.id).some((o) => o.exchange)
              "
              class="fate"
            >
              {{ t('story.fof.noDeckChanges') }}
            </p>
            <button
              v-else
              type="button"
              :aria-expanded="shopping === i.id"
              :disabled="!!game.state"
              @click="shopping = shopping === i.id ? null : i.id"
            >
              {{ shopping === i.id ? t('campaign.closeShop') : t('campaign.upgradeDeck') }}
            </button>
          </div>

          <div v-if="shopping === i.id" class="shop">
            <CampaignUpgradeShop
              :key="i.id"
              :options="
                options.filter((o) => !sheetChoices(o.code)?.base || i.deck.includes(o.code))
              "
              :removable="removable"
              :deck="i.deck"
              :xp="campaign.log.investigators[i.id]?.xp ?? 0"
              :disabled="!!game.state"
              @buy="buy"
            />
            <details
              v-if="customizableFor(i.deck).length"
              class="customizable"
              :open="customizableFor(i.deck).some((code) => i.deck.includes(code))"
            >
              <summary>
                <DisclosureIcon />
                {{ t('campaign.customizable', { n: customizableFor(i.deck).length }) }}
              </summary>
              <CustomizationSheet
                v-for="code in customizableFor(i.deck)"
                :key="code"
                :code="code"
                :sheet="i.customizations?.[code]"
                :base-price="options.find((o) => o.code === code && !o.replaces)?.cost"
                :deck="i.deck"
                :planning="i.planning"
                :copies="i.deck.filter((c) => c === code).length"
                :xp="campaign.log.investigators[i.id]?.xp ?? 0"
                :removable="removable"
                :full="deckSize(i.deck) >= deckSizeOf(i.id, i.deck)"
                :disabled="!!game.state || !deckChangesAllowed"
                @save="(sheet, options) => game.customizeCard(i.id, code, sheet, options)"
              />
            </details>
            <p v-if="game.error" class="error">
              {{ errorText }}
            </p>
          </div>
        </article>
      </section>
    </div>

    <section
      v-for="p in transfers"
      :key="p.card"
      class="page transfer"
      :aria-label="t('campaign.transfer.title')"
    >
      <h2>{{ t('campaign.transfer.title') }}</h2>
      <p>{{ t('campaign.transfer.prompt', { card: name(p.card), from: name(p.from) }) }}</p>
      <select v-model="heirs[p.card]" :aria-label="t('campaign.transfer.choose')">
        <option :value="undefined" disabled>{{ t('campaign.transfer.choose') }}</option>
        <option v-for="id in p.candidates" :key="id" :value="id">{{ name(id) }}</option>
      </select>
      <button
        type="button"
        :disabled="!heirs[p.card] || !!game.state"
        @click="game.chooseHeir(p.card, heirs[p.card]!)"
      >
        {{ t('campaign.transfer.assign') }}
      </button>
      <p v-if="game.error" class="error">{{ errorText }}</p>
    </section>

    <section
      v-for="id in leavers"
      :key="id"
      class="page transfer"
      :aria-label="t('campaign.replace.title')"
    >
      <h2>{{ t('campaign.replace.title') }}</h2>
      <p>{{ t('campaign.replace.prompt', { name: name(id) }) }}</p>
      <select v-model="replacing[id]" :aria-label="t('campaign.replace.choose')">
        <option :value="undefined" disabled>{{ t('campaign.replace.choose') }}</option>
        <option v-for="o in replacements" :key="o.value" :value="o.value">{{ o.label }}</option>
      </select>
      <label><input v-model="replacementTaboo[id]" type="checkbox" /> {{ t('setup.taboo') }}</label>
      <p v-if="replacementTaboo[id]">{{ t('setup.tabooRules') }}</p>
      <button type="button" :disabled="!replacing[id] || !!game.state" @click="replace(id)">
        {{ t('campaign.replace.confirm') }}
      </button>
      <p v-if="game.error" class="error">{{ errorText }}</p>
    </section>

    <!-- Antes de Noche reposada se muestra la huida del ataque, como en las salas. -->
    <ExpeditionCheckpoint
      v-if="!game.state && checkpointStory"
      class="page transfer"
      :story="checkpointStory"
      :missing="disappearanceCheckpoint ? disappearanceCheckpoint.missing : undefined"
      :choices="checkpoint ? checkpoint.choices : undefined"
      @decide="decideCheckpoint"
    />

    <RestfulNight
      v-if="!game.state && interlude"
      class="page transfer"
      :interlude="interlude"
      :owned-weaknesses="interludeWeaknesses"
      @visit="game.visitRestfulNight"
      @finish="game.closeRestfulNight"
    />

    <footer class="actions">
      <SiteAction v-if="game.state" icon="→" @click="router.push('/game')">
        {{ t('campaign.resumeScenario') }}
      </SiteAction>
      <p v-else-if="lost" class="finished">{{ t('campaign.lost') }}</p>
      <template v-else-if="next && !checkpoint && !interlude">
        <SiteAction icon="→" :disabled="!playable" @click="playNext">
          {{ t('campaign.play', { scenario: scenarioName(next) }) }}
        </SiteAction>
        <span v-if="nobodyActive" class="soon">{{ t('campaign.replace.blocked') }}</span>
        <span v-else-if="transfers.length" class="soon">{{ t('campaign.transfer.blocked') }}</span>
        <span v-else-if="issues.length" class="soon" role="status">
          <template v-for="(issue, n) in issues" :key="n"
            >{{ name(issue.investigator) }}:
            {{ t(issue.problem.key, 'params' in issue.problem ? issue.problem.params : {}) }}
          </template>
        </span>
        <span v-else-if="!playable" class="soon">{{ t('campaign.comingSoon') }}</span>
      </template>
      <p v-else-if="!checkpoint && !interlude" class="finished">{{ t('campaign.finished') }}</p>
      <SiteAction
        v-if="campaign && canAddCarnevale(campaign)"
        icon="+"
        @click="game.insertCarnevale()"
      >
        {{ t('campaign.addCarnevale') }}
      </SiteAction>
      <SiteAction icon="×" variant="danger" class="abandon" @click="abandon">{{
        t('campaign.abandon')
      }}</SiteAction>
    </footer>
    <div class="campaign-tools"><SaveGame /></div>
  </SitePage>

  <SitePage v-else :title="t('campaign.new')" icon="campaign">
    <div class="empty-campaign">
      <img src="/local-assets/home/icon-campaign.webp" alt="" width="64" height="64" />
      <p>{{ t('campaign.none') }}</p>
      <SiteAction icon="+" to="/">
        {{ t('table.newGame') }}
      </SiteAction>
    </div>
  </SitePage>
</template>

<style scoped>
.transfer {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  margin-top: 28px;
}
.transfer h2,
.transfer p {
  flex-basis: 100%;
  margin: 0;
}
.grid {
  display: grid;
  grid-template-columns: minmax(260px, 340px) minmax(0, 1fr);
  gap: 28px;
  align-items: start;
}
.page {
  padding: 22px;
  color: var(--ink);
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 10px;
}
.page h2 {
  margin: 28px 0 14px;
  font-size: 0.95rem;
  color: var(--ink);
}
.page h2:first-child {
  margin-top: 0;
}
.scenarios,
.notes {
  margin: 0;
  padding: 0;
  list-style: none;
  font-family: var(--type);
  font-size: 0.85rem;
  line-height: 24px;
}
.scenarios li {
  display: flex;
  gap: 8px 12px;
  align-items: center;
  flex-wrap: wrap;
  color: var(--muted);
  border-left: 1px solid var(--border);
  padding: 12px;
  margin-left: 14px;
}
.scenarios li.current {
  margin-left: 0;
  padding-left: 12px;
  border: 1px solid #947361;
  border-radius: 7px;
  background: var(--site-panel-hover);
  color: var(--ink);
}
.scenarios li.done .numeral {
  color: var(--eldritch);
  border-color: #527563;
}
.scenarios li.done,
.scenarios li.current {
  opacity: 1;
}
.scenarios li.current .title {
  font-weight: 700;
}
.numeral {
  font-family: var(--display);
  min-width: 2em;
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border: 1px solid var(--border);
  border-radius: 50%;
  color: var(--accent);
  font-size: 0.75rem;
}
.scenarios .title {
  flex: 1;
  min-width: 100px;
  overflow-wrap: anywhere;
}
.xp-details {
  flex-basis: 100%;
}
.outcome {
  margin-left: auto;
  font-family: var(--fell);
  font-style: italic;
  color: var(--accent);
}
.notes li::before {
  content: '— ';
  color: var(--muted);
}
.notes li.crossed {
  text-decoration: line-through;
  color: var(--muted);
}
.empty {
  margin: 0;
  font-family: var(--fell);
  font-style: italic;
  color: var(--muted);
}
.tokens {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}
.investigators {
  display: grid;
  gap: 20px;
}
.investigator {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 20px;
  padding: 22px;
  background: var(--panel);
  border: 1px solid var(--line);
  border-top: 3px solid var(--class);
  border-radius: 10px;
}
.investigator.out {
  filter: grayscale(0.8);
  opacity: 0.7;
}
.record h3 {
  margin: 0 0 6px;
  color: var(--brass);
}
.record dl {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 8px 12px;
  margin: 14px 0 18px;
  font-size: 0.875rem;
  font-family: var(--fell);
  color: var(--ink);
}
.record dt {
  color: var(--muted);
}
.record dd {
  margin: 0;
}
.xp {
  font-family: var(--display);
  font-size: 1.1rem;
  color: var(--brass);
}
.fate {
  margin: 0;
  font-family: var(--display);
  color: var(--site-error-ink);
}
.shop {
  grid-column: 1 / -1;
  padding: 16px;
  background: var(--site-bg);
  border: 1px solid var(--border);
  border-radius: 7px;
}
.customizable {
  margin-top: 20px;
  padding: 0 16px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--site-panel-sunken);
}
.customizable summary {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 48px;
  list-style: none;
  cursor: pointer;
  font-weight: 700;
}
.customizable summary::-webkit-details-marker {
  display: none;
}
.customizable summary .disclosure-icon {
  width: 16px;
  color: var(--accent);
}
.soon {
  font-family: var(--fell);
  font-style: italic;
  color: var(--muted);
}
.error {
  color: #ff8a80;
}
.actions {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  margin-top: 22px;
  padding: 22px;
  background: var(--site-panel-sunken);
  border: 1px solid var(--border);
  border-radius: 10px;
}
.campaign-tools {
  margin-top: 24px;
}
.active-boons {
  padding: 0 20px;
  margin-bottom: 24px;
  background: var(--site-panel-sunken);
}
.active-boons summary {
  display: flex;
  align-items: center;
  gap: 14px;
  padding-block: 14px;
  list-style: none;
  cursor: pointer;
}
.active-boons summary::-webkit-details-marker {
  display: none;
}
.boons-icon {
  width: 28px;
  height: 28px;
  object-fit: contain;
}
.active-boons summary .disclosure-icon {
  color: var(--accent);
}
.boons-count {
  color: var(--accent);
  margin-left: auto;
  font-size: 0.8125rem;
}
.boons-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  list-style: none;
  padding: 0 0 20px;
  margin: 0;
}
.boons-list li {
  display: grid;
  gap: 6px;
  padding: 14px;
  border: 1px solid var(--border);
  border-radius: 7px;
  background: var(--panel);
  font-size: 0.875rem;
}
.boons-list li > span {
  color: var(--muted);
}
.actions .primary {
  font-size: 1.05rem;
  padding: 10px 24px;
}
.abandon {
  margin-left: auto;
}
.finished {
  font-family: var(--display);
  color: var(--brass);
}
.empty-campaign {
  display: grid;
  justify-items: center;
  gap: 16px;
  padding: 40px 24px;
  text-align: center;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 10px;
  min-height: 280px;
  align-content: center;
}
.empty-campaign p {
  margin: 0;
  color: var(--muted);
}
.empty-campaign img {
  object-fit: contain;
}
.record,
.investigator {
  min-width: 0;
}
.record dd {
  overflow-wrap: anywhere;
}
@media (max-width: 1050px) {
  .investigator {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 800px) {
  .grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 24px;
  }
}
@media (max-width: 600px) {
  .page,
  .investigator,
  .actions {
    padding: 18px;
  }
  .actions > button {
    width: 100%;
  }
  .boons-list {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
