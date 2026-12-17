import { BackLink, Screen, ScreenTitle } from '../components/ui';

export function NotFound() {
  return (
    <Screen>
      <BackLink to="#/" label="Home" />
      <ScreenTitle title="Page not found" sub="Tap Home to go back." />
    </Screen>
  );
}
