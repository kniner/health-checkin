import { render } from 'preact';
import { registerSW } from 'virtual:pwa-register';
import './styles/app.css';
import { App } from './app';
import { requestPersistentStorage } from './db/db';
import { checkForUpdate } from './db/backup';

render(<App />, document.getElementById('app')!);

// Offline support: the app updates itself quietly the next time it opens.
registerSW({ immediate: true });

// Ask the phone to keep our data even when storage runs low.
void requestPersistentStorage();

// After an update, the next save asks him to save a backup.
void checkForUpdate();
