import type { JSX } from 'preact';
import { ToastHost } from './components/ui';
import { backPath } from './components/entry';
import { match, useRoute, type Route } from './router';
import { Backup, BackupAfterUpdate } from './screens/Backup';
import { BpCheckin } from './screens/BpCheckin';
import { FoodLog } from './screens/FoodLog';
import { SendData } from './screens/SendData';
import { DayPicker } from './screens/DayPicker';
import { Home } from './screens/Home';
import { Kit } from './screens/Kit';
import { MyDay } from './screens/MyDay';
import { MyNumbers } from './screens/MyNumbers';
import { NameScreen } from './screens/Name';
import { NotFound } from './screens/NotFound';
import { StoolLog } from './screens/StoolLog';
import { SymptomLog } from './screens/SymptomLog';
import { WaterEarlier } from './screens/WaterEarlier';

type Render = (params: Record<string, string>, route: Route) => JSX.Element;

/** Screens by URL. The first match wins. */
const routes: [string, Render][] = [
  ['/', () => <Home />],
  ['/bp', (_, r) => <BpCheckin query={r.query} back={backPath(r.query)} />],
  ['/bp/edit/:id', (p, r) => <BpCheckin id={p.id} query={r.query} back={backPath(r.query)} />],
  ['/stool', (_, r) => <StoolLog query={r.query} back={backPath(r.query)} />],
  ['/stool/edit/:id', (p, r) => <StoolLog id={p.id} query={r.query} back={backPath(r.query)} />],
  ['/food', (_, r) => <FoodLog query={r.query} back={backPath(r.query)} />],
  ['/food/edit/:id', (p, r) => <FoodLog id={p.id} query={r.query} back={backPath(r.query)} />],
  ['/symptoms', (_, r) => <SymptomLog query={r.query} back={backPath(r.query)} />],
  ['/symptoms/edit/:id', (p, r) => <SymptomLog id={p.id} query={r.query} back={backPath(r.query)} />],
  ['/water', (_, r) => <WaterEarlier query={r.query} />],
  ['/day', () => <MyDay />],
  ['/day/:date', (p) => <MyDay date={p.date} />],
  ['/numbers', (_, r) => <MyNumbers back={backPath(r.query)} />],
  ['/pick', (_, r) => <DayPicker query={r.query} />],
  ['/send', () => <SendData />],
  ['/name', () => <NameScreen />],
  ['/backup', (_, r) => <Backup back={backPath(r.query)} />],
  ...(import.meta.env.DEV ? [['/kit', () => <Kit />] as [string, Render]] : []),
];

export function App() {
  const route = useRoute();
  let screen = <NotFound />;
  for (const [pattern, render] of routes) {
    const params = match(pattern, route.path);
    if (params) {
      // Keyed by the full URL so each visit starts with a fresh form.
      screen = <div key={location.hash}>{render(params, route)}</div>;
      break;
    }
  }
  return (
    <>
      {screen}
      <BackupAfterUpdate screen={location.hash} />
      <ToastHost />
    </>
  );
}
