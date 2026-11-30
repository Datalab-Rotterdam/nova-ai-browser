import { mount } from 'svelte';
import '@fontsource/poppins/400.css';
import '@fontsource/poppins/500.css';
import '@fontsource/poppins/600.css';
import 'bootstrap-icons/font/bootstrap-icons.css';
import '../lib/theme.scss';
import '../lib/nova-theme.scss';
import Options from './Options.svelte';

mount(Options, { target: document.getElementById('app')! });
