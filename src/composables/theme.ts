import { computed, onMounted, onUnmounted, ref, watch } from 'vue'

export type ThemePreference = 'system' | 'light' | 'dark'
export type ResolvedTheme = 'light' | 'dark'

const STORAGE_KEY = 'kiwi-theme'
const ORDER: ThemePreference[] = ['system', 'light', 'dark']

const META: Record<
  ThemePreference,
  { label: string; title: string }
> = {
  system: { label: '系统', title: '主题：跟随系统' },
  light: { label: '浅色', title: '主题：浅色' },
  dark: { label: '深色', title: '主题：深色' },
}

function readStored(): ThemePreference {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw === 'light' || raw === 'dark' || raw === 'system') return raw
  } catch {
    /* ignore */
  }
  return 'system'
}

function systemTheme(): ResolvedTheme {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function resolveTheme(pref: ThemePreference): ResolvedTheme {
  return pref === 'system' ? systemTheme() : pref
}

export function applyResolvedTheme(resolved: ResolvedTheme) {
  document.documentElement.setAttribute('data-theme', resolved)
}

const preference = ref<ThemePreference>(readStored())

export function useTheme() {
  const resolved = computed(() => resolveTheme(preference.value))
  const meta = computed(() => META[preference.value])

  function setPreference(next: ThemePreference) {
    preference.value = next
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      /* ignore */
    }
    applyResolvedTheme(resolveTheme(next))
  }

  function cycleTheme() {
    const i = ORDER.indexOf(preference.value)
    setPreference(ORDER[(i + 1) % ORDER.length]!)
  }

  let mql: MediaQueryList | null = null
  function onSystemChange() {
    if (preference.value === 'system') {
      applyResolvedTheme(systemTheme())
    }
  }

  onMounted(() => {
    applyResolvedTheme(resolveTheme(preference.value))
    mql = window.matchMedia('(prefers-color-scheme: dark)')
    mql.addEventListener('change', onSystemChange)
  })

  onUnmounted(() => {
    mql?.removeEventListener('change', onSystemChange)
  })

  watch(preference, (pref) => {
    applyResolvedTheme(resolveTheme(pref))
  })

  return {
    preference,
    resolved,
    meta,
    setPreference,
    cycleTheme,
  }
}

/** Apply stored theme before Vue mounts (reduces flash). */
export function initTheme() {
  applyResolvedTheme(resolveTheme(readStored()))
}
