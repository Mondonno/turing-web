export const measurementId = 'G-2P7GZXKLWQ';
const scriptId = 'turing-google-tag';
const disableKey = `ga-disable-${measurementId}` as const;
const preferenceKey = 'turing-analytics-consent';

type GoogleTagWindow = Window & {
  dataLayer?: IArguments[];
  [disableKey]?: boolean;
};

function gtag(..._args: unknown[]) {
  const google = window as GoogleTagWindow;
  (google.dataLayer ??= []).push(arguments);
}

function optedOut() {
  const browser = navigator as Navigator & { globalPrivacyControl?: boolean };
  if (browser.globalPrivacyControl) return true;
  try {
    // Removing the prompt does not invalidate a visitor's previous refusal.
    return localStorage.getItem(preferenceKey) === 'denied';
  } catch {
    return false;
  }
}

export function startAnalytics() {
  const google = window as GoogleTagWindow;
  if (optedOut()) {
    google[disableKey] = true;
    return;
  }
  if (google[disableKey] || document.getElementById(scriptId)) return;

  // Allow cookieless measurement without a prompt or an analytics storage grant.
  gtag('consent', 'default', {
    analytics_storage: 'denied',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  });
  gtag('set', 'ads_data_redaction', true);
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
