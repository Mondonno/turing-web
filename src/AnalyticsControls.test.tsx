import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { AnalyticsControls } from './AnalyticsControls';
import { measurementId } from './analytics';

const selector = '#turing-google-tag';
const script = () => document.querySelector<HTMLScriptElement>(selector);
const disableKey = 'ga-disable-' + measurementId;

afterEach(() => {
  cleanup();
  localStorage.clear();
  script()?.remove();
  Reflect.deleteProperty(window, 'dataLayer');
  Reflect.deleteProperty(window, disableKey);
  vi.restoreAllMocks();
});

it('blocks the tag before consent and remembers a refusal', async () => {
  const user = userEvent.setup();
  const view = render(<AnalyticsControls language="en" />);
  expect(script()).toBeNull();
  expect(Reflect.get(window, 'dataLayer')).toBeUndefined();
  await user.click(screen.getByRole('button', { name: 'Decline analytics' }));
  expect(script()).toBeNull();
  view.unmount();
  render(<AnalyticsControls language="pl" />);
  expect(script()).toBeNull();
  expect(screen.queryByRole('button', { name: 'Zezwól' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Ustawienia analityki' })).toBeTruthy();
});

it('configures the requested GA4 tag only after opt-in and stops on withdrawal', async () => {
  const user = userEvent.setup();
  render(<AnalyticsControls language="en" />);
  await user.click(screen.getByRole('button', { name: 'Allow analytics' }));
  expect(script()?.src).toBe('https://www.googletagmanager.com/gtag/js?id=G-2P7GZXKLWQ');
  expect(Reflect.get(window, disableKey)).toBe(false);
  const commands = () => (Reflect.get(window, 'dataLayer') as IArguments[]).map((args) => Array.from(args));
  expect(commands()[0]).toMatchObject(['consent', 'default', { analytics_storage: 'denied' }]);
  expect(commands()[1]).toMatchObject(['consent', 'update', { analytics_storage: 'granted', ad_storage: 'denied' }]);
  expect(commands()[3]).toMatchObject(['config', measurementId, { send_page_view: true }]);
  await user.click(screen.getByRole('button', { name: 'Analytics settings' }));
  await user.click(screen.getByRole('button', { name: 'Decline analytics' }));
  expect(Reflect.get(window, disableKey)).toBe(true);
  expect(commands().at(-1)).toMatchObject(['consent', 'update', { analytics_storage: 'denied' }]);
  expect(document.querySelectorAll(selector)).toHaveLength(1);
});
