<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import { tips, type TipKey } from '../data/tips'

const props = withDefaults(
  defineProps<{
    tip?: string
    tipKey?: TipKey
    delayMs?: number
    as?: 'span' | 'strong' | 'code' | 'h2'
  }>(),
  {
    delayMs: 520,
    as: 'span',
  },
)

defineOptions({ inheritAttrs: false })

const visible = ref(false)
const coords = ref({ x: 0, y: 0 })
const bubble = ref<HTMLElement | null>(null)
const EDGE = 8
let timer: number | null = null

const text = computed(() => {
  if (props.tip) return props.tip
  if (props.tipKey) return tips[props.tipKey]
  return ''
})

function clearTimer() {
  if (timer != null) {
    window.clearTimeout(timer)
    timer = null
  }
}

function showFrom(el: HTMLElement) {
  clearTimer()
  timer = window.setTimeout(async () => {
    const rect = el.getBoundingClientRect()
    coords.value = { x: EDGE, y: EDGE }
    visible.value = true
    await nextTick()
    const box = bubble.value?.getBoundingClientRect()
    if (!box) return
    // Keep the bubble inside the viewport; flip below the target when there is no room above.
    const maxX = Math.max(EDGE, window.innerWidth - box.width - EDGE)
    const x = Math.min(Math.max(rect.left + rect.width / 2 - box.width / 2, EDGE), maxX)
    const above = rect.top - box.height - EDGE
    coords.value = { x, y: above >= EDGE ? above : rect.bottom + EDGE }
  }, props.delayMs)
}

function onEnter(e: Event) {
  showFrom(e.currentTarget as HTMLElement)
}

function onLeave() {
  clearTimer()
  visible.value = false
}

onBeforeUnmount(clearTimer)
</script>

<template>
  <component
    :is="as"
    class="tip"
    v-bind="$attrs"
    @mouseenter="onEnter"
    @mouseleave="onLeave"
  >
    <slot />
  </component>

  <Teleport to="body">
    <div
      v-if="visible && text"
      ref="bubble"
      class="tip-bubble"
      role="tooltip"
      :style="{ left: `${coords.x}px`, top: `${coords.y}px` }"
    >
      {{ text }}
    </div>
  </Teleport>
</template>
