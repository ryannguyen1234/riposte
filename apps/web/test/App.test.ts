import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App.vue';

afterEach(() => vi.unstubAllGlobals());

describe('App shell', () => {
  it('shows the credits the API returns', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      sources: [{ name: 'Wiktionary', url: 'https://en.wiktionary.org/', license: 'CC BY-SA 4.0',
        license_url: 'https://creativecommons.org/licenses/by-sa/4.0/', attribution: 'Wiktionary contributors' }],
    }))));
    const wrapper = mount(App);
    await flushPromises();
    expect(wrapper.text()).toContain('Riposte');
    expect(wrapper.text()).toContain('Wiktionary');
    expect(wrapper.text()).toContain('CC BY-SA 4.0');
  });

  it('says so when the API is down', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('nope', { status: 503 })));
    const wrapper = mount(App);
    await flushPromises();
    expect(wrapper.find('[role="alert"]').text()).toContain('503');
  });
});
