<script setup lang="ts">
import type { CampaignLog } from '@lcg/engine'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { valleyResidents } from '../game/campaignProgress'

/** Registro de campaña del Valle de la Cicuta: nivel de relación de cada habitante. */
const props = defineProps<{ log: CampaignLog | undefined }>()
const { t } = useI18n()
const residents = computed(() => valleyResidents(props.log))
</script>

<template>
  <ul v-if="residents.length" class="residents">
    <li v-for="r in residents" :key="r.id">
      <s v-if="r.crossedOut">{{ r.name }}</s>
      <template v-else>{{ r.name }}</template>
      —
      {{
        r.crossedOut
          ? t('table.hemlockVale.crossedOut')
          : t('table.hemlockVale.level', { n: r.level })
      }}
    </li>
  </ul>
</template>
