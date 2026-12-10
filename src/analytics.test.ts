import { afterEach, expect, it, vi } from 'vitest';
import { measurementId, startAnalytics } from './analytics';

const selector = '#turing-google-tag';
const script = () => document.querySelector<HTMLScriptElement>(selector);
const disableKey = 'ga-disable-' + measurementId;
const commands = () => (Reflect.get(window, 'dataLayer') as IArguments[])
  .map((args) => Array.from(args));

afterEach(() => {
  localStorage.clear();
  script()?.remove();
  Reflect.deleteProperty(window, 'dataLayer');
  Reflect.deleteProperty(window, disableKey);
  vi.restoreAllMocks();
});

it('loads once without requiring a click and never grants storage', () => {
  startAnalytics();
  startAnalytics();
  expect(document.querySelectorAll(selector)).toHaveLength(1);
  expect(script()?.src).toBe('https://www.googletagmanager.com/gtag/js?id=G-2P7GZXKLWQ');
  expect(commands()[0]).toEqual(['consent', 'default', {
    analytics_storage: 'denied',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  }]);
  expect(commands().filter(([command]) => command === 'consent')).toHaveLength(1);
  expect(commands()[3]).toMatchObject(['config', measurementId, { send_page_view: true }]);
});

it('keeps blocking the tag after a previously saved refusal', () => {
  localStorage.setItem('turing-analytics-consent', 'denied');
  startAnalytics();
  expect(script()).toBeNull();
  expect(Reflect.get(window, 'dataLayer')).toBeUndefined();
  expect(Reflect.get(window, disableKey)).toBe(true);
});
