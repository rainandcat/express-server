<script setup lang="ts">
import { computed } from 'vue'
import type { SettingRevision } from '@config-manager/contracts'
import { compareLines, type DiffLine } from '@/resource/diff'
import { utcTime } from '@/resource/time'

const props = defineProps<{
  before?: SettingRevision
  after?: SettingRevision
}>()
function contents(row: SettingRevision | undefined) {
  if (!row || row.deleted) return []
  const value =
    row.type === 'String'
      ? String(row.value)
      : JSON.stringify(row.value, null, 2)
  return value.split('\n')
}
const rows = computed(() =>
  compareLines(contents(props.before), contents(props.after))
)
const unified = computed(() =>
  rows.value.flatMap((row) =>
    row.before?.kind === 'same'
      ? [row.before]
      : [row.before, row.after].filter((line): line is DiffLine => !!line)
  )
)
const panels = computed(() => [
  { label: 'Before', side: 'before' as const, version: props.before },
  { label: 'After', side: 'after' as const, version: props.after },
])
const marks = { same: ' ', added: '+', removed: '−' }
const labels = { same: 'Unchanged', added: 'Added', removed: 'Removed' }
</script>

<template>
  <div class="diff-layout">
    <section
      v-for="panel in panels"
      :key="panel.side"
      class="panel diff-panel"
      :aria-label="panel.label"
    >
      <header class="diff-head">
        <div class="section-heading">
          <h2>{{ panel.label }}</h2>
          <span v-if="panel.version" class="version-pill"
            >V{{ panel.version.version }}</span
          >
        </div>
        <template v-if="panel.version">
          <p class="muted">
            {{ panel.version.action }} · {{ panel.version.actor || 'System' }} ·
            <time :datetime="panel.version.createdAt">{{
              utcTime(panel.version.createdAt)
            }}</time>
          </p>
          <p v-if="panel.version.deleted" class="type-pill">Deleted</p>
          <p
            v-else-if="
              panel.version.type !== 'JSON' &&
              String(panel.version.value).length < 70
            "
            class="mono break-all"
          >
            {{ panel.version.type }}: {{ panel.version.value }}
          </p>
          <span v-else class="type-pill" :data-type="panel.version.type">{{
            panel.version.type
          }}</span>
        </template>
        <p v-else class="muted">No version selected</p>
      </header>
      <div class="diff-lines" tabindex="0" :aria-label="panel.label + ' lines'">
        <div
          v-for="(row, index) in rows"
          :key="index"
          class="diff-line"
          :data-kind="row[panel.side]?.kind"
        >
          <span class="diff-number" aria-hidden="true">{{
            row[panel.side]?.number
          }}</span>
          <span class="diff-mark" aria-hidden="true">{{
            row[panel.side] ? marks[row[panel.side]!.kind] : ''
          }}</span>
          <code v-if="row[panel.side]"
            ><span class="sr-only">{{ labels[row[panel.side]!.kind] }} </span
            >{{ row[panel.side]?.text }}</code
          >
        </div>
      </div>
    </section>
    <section
      class="panel diff-panel diff-unified"
      aria-label="Line differences"
    >
      <header class="diff-head">
        <h2>Line differences</h2>
        <p class="muted">+ Added · − Removed</p>
      </header>
      <div class="diff-lines" tabindex="0" aria-label="Unified diff lines">
        <div
          v-for="(line, index) in unified"
          :key="index"
          class="diff-line"
          :data-kind="line.kind"
        >
          <span class="diff-number" aria-hidden="true">{{ line.number }}</span>
          <span class="diff-mark" aria-hidden="true">{{
            marks[line.kind]
          }}</span>
          <code
            ><span class="sr-only">{{ labels[line.kind] }} </span
            >{{ line.text }}</code
          >
        </div>
      </div>
    </section>
  </div>
</template>
