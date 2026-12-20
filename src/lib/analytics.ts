type AnalyticsWindow = Window & {
  dataLayer?: IArguments[];
  gtag?: (...args: unknown[]) => void;
};

const storageKey = 'vector123-analytics';
const cookiePrefix = 'v123store';
type Choice = 'granted' | 'denied' | 'unset';

export function startAnalytics(browser: AnalyticsWindow) {
  const doc = browser.document;
  const panel = doc.querySelector<HTMLElement>('#analytics-consent');
  if (!panel || panel.dataset.ready) return;
  panel.dataset.ready = 'true';
  const read = (): Choice => {
    try {
      const value = browser.localStorage.getItem(storageKey);
      if (value === 'granted' || value === 'denied') return value;
    } catch { /* Storage may be blocked. Default to no analytics. */ }
    return 'unset';
  };

  const apply = (choice: Choice) => {
    panel.hidden = !panel.hasAttribute('data-settings') && choice !== 'unset';
    for (const label of panel.querySelectorAll<HTMLElement>('[data-state]')) {
      label.hidden = label.dataset.state !== choice;
    }
    if (choice === 'granted') {
      enableAnalytics(browser);
      return;
    }

    const id = doc.documentElement.dataset.ga4Id;
    if (!id || browser.location.origin !== 'https://store.vector123.com') return;
    const active = doc.querySelector('script[data-ga4-loader]');
    if (!active && choice === 'unset') return;
    if (active) {
      Reflect.set(browser, `ga-disable-${id}`, true);
      browser.gtag?.('consent', 'update', { analytics_storage: 'denied' });
    }
    // Never delete shared cookies belonging to other Vector123 sites.
    for (const name of [cookiePrefix + '_ga', cookiePrefix + '_ga_' + id.slice(2)]) {
      doc.cookie = name + '=; Max-Age=0; Path=/; Domain=store.vector123.com; Secure';
    }
    if (active) browser.location.reload();
  };

  for (const button of panel.querySelectorAll<HTMLButtonElement>('button[data-choice]')) {
    button.addEventListener('click', () => {
      const choice = button.dataset.choice === 'granted' ? 'granted' : 'denied';
      try { browser.localStorage.setItem(storageKey, choice); } catch { /* Current page only. */ }
      apply(choice);
    });
  }
  browser.addEventListener('storage', event => {
    if (event.key === storageKey || event.key === null) apply(read());
  });
  browser.addEventListener('pageshow', event => {
    if (event.persisted) apply(read());
  });
  apply(read());
}

function enableAnalytics(browser: AnalyticsWindow) {
  const doc = browser.document;
  const id = doc.documentElement.dataset.ga4Id;
  const canonical = doc.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  // A production build can also be served locally or on a preview URL.
  if (!id || !canonical || browser.location.origin !== new URL(canonical.href).origin) return;
  if (doc.querySelector('script[data-ga4-loader]')) return;

  const dataLayer = browser.dataLayer ??= [];
  function gtag(..._args: unknown[]) {
    // gtag.js consumes the arguments object for each queued command.
    dataLayer.push(arguments);
  }
  browser.gtag = gtag;
  gtag('consent', 'default', {
    analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied'
  });
  gtag('consent', 'update', { analytics_storage: 'granted' });
  const language = doc.documentElement.lang === 'zh-CN' ? 'zh_cn' : 'en';
  const app = doc.querySelector<HTMLAnchorElement>('a[data-app-slug]')?.dataset.appSlug;
  const settings = {
    cookie_domain: browser.location.hostname,
    cookie_prefix: cookiePrefix,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    send_page_view: false,
    page_location: canonical.href,
    page_referrer: doc.referrer ? new URL(doc.referrer).origin : ''
  };
  // The store tag can auto-send a view during 'js', before it reads 'config'.
  // Apply the same page and privacy settings before initialization and to this destination.
  gtag('set', settings);
  gtag('js', new Date());
  gtag('config', id, settings);
  gtag('event', 'page_view', {
    send_to: id, page_language: language, ...(app ? { app_slug: app } : {})
  });

  for (const link of doc.querySelectorAll<HTMLAnchorElement>('a[data-store]')) {
    const record = (event: MouseEvent) => {
      if (Reflect.get(browser, `ga-disable-${id}`)) return;
      if (event.defaultPrevented || event.button !== (event.type === 'click' ? 0 : 1)) return;
      gtag('event', 'store_click', {
        send_to: id,
        app_slug: link.dataset.appSlug,
        store_name: link.dataset.store,
        page_language: language,
        button_position: link.dataset.position
      });
    };
    link.addEventListener('click', record);
    link.addEventListener('auxclick', record);
  }

  const script = doc.createElement('script');
  script.dataset.ga4Loader = '';
  script.async = true;
  script.referrerPolicy = 'origin';
  script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
  doc.head.append(script);
}
