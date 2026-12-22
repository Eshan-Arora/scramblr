import { mount } from 'svelte';
import App from './App.svelte';
import './style.css';
import { prepareOffline } from './lib/offline.svelte';

const target = document.getElementById('root');
if (!target) throw new Error('Missing app root');
if (import.meta.env.DEV && new URLSearchParams(location.search).has('mockups')) {
  void import('./components/BlindMockups.svelte').then(({ default: Mockups }) => mount(Mockups, { target }));
} else mount(App, { target });

if (import.meta.env.PROD) prepareOffline();
