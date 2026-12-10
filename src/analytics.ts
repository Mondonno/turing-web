export const measurementId = 'G-2P7GZXKLWQ';
const storageKey = 'turing-analytics-consent';
const scriptId = 'turing-google-tag';
const disableKey = `ga-disable-${measurementId}` as const;

export type AnalyticsChoice = 'granted' | 'denied';
type GoogleTagWindow = Window & {
  dataLayer?: IArguments[];
  [disableKey]?: boolean;
};

const deniedConsent = {
  analytics_storage: 'denied',
  ad_storage: 'denied',
  ad_user_data: 'denied',
  ad_personalization: 'denied',
};
const analyticsOnly = { ...deniedConsent, analytics_storage: 'granted' };

export function loadAnalyticsChoice(): AnalyticsChoice | null {
  try {
    const choice = localStorage.getItem(storageKey);
    return choice === 'granted' || choice === 'denied' ? choice : null;
  } catch {
    return null;
  }
}

export function saveAnalyticsChoice(choice: AnalyticsChoice) {
  try {
    localStorage.setItem(storageKey, choice);
  } catch {
    // Choice remains effective for the current page.
  }
}

function gtag(..._args: unknown[]) {
  const google = window as GoogleTagWindow;
  (google.dataLayer ??= []).push(arguments);
}

export function applyAnalyticsChoice(choice: AnalyticsChoice | null) {
  const google = window as GoogleTagWindow;
  const enabled = choice === 'granted';
  const alreadyLoaded = Boolean(document.getElementById(scriptId));
  if (google[disableKey] === !enabled) return;
  google[disableKey] = !enabled;

  if (alreadyLoaded) {
    gtag('consent', 'update', enabled ? analyticsOnly : deniedConsent);
    return;
  }
  if (!enabled) return;

  // Basic consent mode: do not contact Google until analytics is allowed.
  gtag('consent', 'default', deniedConsent);
  gtag('consent', 'update', analyticsOnly);
  gtag('js', new Date());
  gtag('config', measurementId, {
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    page_location: location.origin + location.pathname,
    send_page_view: true,
  });

  const script = document.createElement('script');
  script.id = scriptId;
  script.async = true;
  script.referrerPolicy = 'no-referrer';
  script.src = 'https://www.googletagmanager.com/gtag/js?id=' + measurementId;
  document.head.append(script);
}
