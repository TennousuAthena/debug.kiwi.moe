<script setup lang="ts">
import { computed } from 'vue'
import IpSection from './components/IpSection.vue'
import DnsSection from './components/DnsSection.vue'
import WarpSection from './components/WarpSection.vue'
import ThreatSection from './components/ThreatSection.vue'
import BrowserSection from './components/BrowserSection.vue'
import PopSection from './components/PopSection.vue'
import DomainSection from './components/DomainSection.vue'
import SpeedSection from './components/SpeedSection.vue'

const year = computed(() => new Date().getFullYear())
</script>

<template>
  <div class="page">
    <div class="aurora" aria-hidden="true" />

    <header class="hero">
      <p class="brand">debug.kiwi.moe</p>
      <h1>Kiwi 网络诊断与调试</h1>
      <p class="hero__tag">从 IP、DNS、Cloudflare 到浏览器与连通性，一次看清当前网络状态。</p>
    </header>

    <main class="stack">
      <IpSection />
      <DnsSection />
      <div class="split">
        <WarpSection />
        <ThreatSection />
      </div>
      <BrowserSection />
      <PopSection />
      <DomainSection />
      <SpeedSection />
    </main>

    <footer class="footer">
      <p>Copyright © {{ year }} Kiwi Net</p>
    </footer>
  </div>
</template>
