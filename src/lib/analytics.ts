declare global {
  interface Window {
    dataLayer: unknown[];
    gtag: (...args: unknown[]) => void;
  }
}

const env = (import.meta as any).env || {};
const defaultMeasurementId = 'G-7P4R85DG4C';

export const measurementId = (env.VITE_GA_MEASUREMENT_ID || defaultMeasurementId) as string;
export const isAnalyticsConfigured = Boolean(measurementId && measurementId !== 'G-XXXXXXXXXX');

export type AnalyticsScriptStatus = 'not_started' | 'not_configured' | 'loading' | 'loaded' | 'failed';

let analyticsScriptStatus: AnalyticsScriptStatus = 'not_started';

export const getAnalyticsScriptStatus = () => analyticsScriptStatus;

const setAnalyticsScriptStatus = (status: AnalyticsScriptStatus) => {
  analyticsScriptStatus = status;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('google-analytics-script-status', { detail: status }));
  }
};

export const initAnalytics = () => {
  if (typeof window === 'undefined') return;
  if (!isAnalyticsConfigured) {
    setAnalyticsScriptStatus('not_configured');
    return;
  }

  const existingScript = document.querySelector<HTMLScriptElement>('[data-google-analytics]');
  if (existingScript) {
    setAnalyticsScriptStatus(existingScript.dataset.loaded === 'true' ? 'loaded' : 'loading');
    return;
  }

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${measurementId}`;
  script.dataset.googleAnalytics = 'true';
  script.onload = () => {
    script.dataset.loaded = 'true';
    setAnalyticsScriptStatus('loaded');
  };
  script.onerror = () => setAnalyticsScriptStatus('failed');
  setAnalyticsScriptStatus('loading');
  document.head.appendChild(script);

  window.dataLayer = window.dataLayer || [];
  window.gtag = (...args: unknown[]) => window.dataLayer.push(args);
  window.gtag('js', new Date());
  window.gtag('config', measurementId, {
    send_page_view: true,
    anonymize_ip: true,
    cookie_flags: 'SameSite=None;Secure',
  });
};


export const trackPageView = (path: string) => {
  if (typeof window === 'undefined' || !measurementId || !window.gtag) return;

  window.gtag('event', 'page_view', {
    page_path: path,
    page_location: window.location.href,
    page_title: document.title,
    send_to: measurementId,
  });
};

export type AnalyticsEventResult =
  | { status: 'dispatched' }
  | { status: 'timeout' }
  | { status: 'unavailable' }
  | { status: 'error'; message: string };

export const trackEvent = (
  eventName: string,
  parameters: Record<string, unknown> = {},
): Promise<AnalyticsEventResult> => {
  if (
    typeof window === 'undefined' ||
    !isAnalyticsConfigured ||
    analyticsScriptStatus !== 'loaded' ||
    !window.gtag
  ) {
    return Promise.resolve({ status: 'unavailable' });
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: AnalyticsEventResult) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      resolve(result);
    };
    const timeout = window.setTimeout(() => finish({ status: 'timeout' }), 30000);

    try {
      window.gtag('event', eventName, {
        ...parameters,
        send_to: measurementId,
        event_callback: () => finish({ status: 'dispatched' }),
      });
    } catch (error) {
      finish({
        status: 'error',
        message: error instanceof Error ? error.message : String(error),
      });
    }
  });
};