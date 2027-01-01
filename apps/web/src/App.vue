<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { getCredits, type Source } from './api';

// Stage 1 shell: the header, a placeholder for today's word, and the
// Credits list read from the API, which proves the web -> API -> MySQL path.
const sources = ref<Source[]>([]);
const error = ref<string | null>(null);

onMounted(async () => {
  try {
    sources.value = await getCredits();
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  }
});
</script>

<template>
  <header class="top">
    <img src="/icon.svg" alt="" width="36" height="36" />
    <span class="name">Riposte</span>
  </header>

  <main class="main">
    <section class="card" aria-labelledby="today">
      <h1 id="today">Today's word</h1>
      <p class="muted">The word of the day arrives in stage 3, once the first checked words are imported.</p>
    </section>

    <section class="card" aria-labelledby="credits">
      <h2 id="credits">Credits</h2>
      <p v-if="error" role="alert">Couldn't load credits: {{ error }}</p>
      <ul v-else class="credits">
        <li v-for="s in sources" :key="s.name">
          <a :href="s.url" rel="noopener" target="_blank">{{ s.name }}</a>
          · <a :href="s.license_url" rel="noopener" target="_blank">{{ s.license }}</a>
          <div class="muted">{{ s.attribution }}</div>
        </li>
      </ul>
    </section>
  </main>
</template>

<style scoped>
.top { display: flex; align-items: center; gap: 10px; padding: 16px 20px; background: var(--periwinkle); color: #fff; }
.name { font-family: Fraunces, Georgia, serif; font-weight: 700; font-size: 24px; }
.main { max-width: 640px; margin: 0 auto; padding: 16px; display: flex; flex-direction: column; gap: 16px; }
.card { background: #fff; border: 1px solid #e3e1ee; border-radius: 16px; padding: 18px 20px; }
h1, h2 { margin: 0 0 8px; font-family: Fraunces, Georgia, serif; color: var(--periwinkle-deep); }
.muted { color: var(--muted); }
.credits { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 12px; }
a { color: var(--periwinkle-deep); }
</style>
