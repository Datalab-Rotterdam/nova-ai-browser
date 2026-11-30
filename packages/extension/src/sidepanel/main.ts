import { mount } from 'svelte';
import '@fontsource/poppins/400.css';
import '@fontsource/poppins/500.css';
import '@fontsource/poppins/600.css';
import 'bootstrap-icons/font/bootstrap-icons.css';
import '../lib/theme.scss';
import '../lib/nova-theme.scss';
import { theme, type Theme } from '../lib/client-lib/stores/theme.store';
import App from './App.svelte';

// The theme picked on the settings page (same origin, same storage) applies here at once.
window.addEventListener('storage', (event) => {
    if (event.key === 'theme') theme.set((event.newValue as Theme | null) ?? 'auto');
});

mount(App, { target: document.getElementById('app')! });
