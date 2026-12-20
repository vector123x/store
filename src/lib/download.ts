import type { Locale, Store } from './catalog';

// Applies only to the visible store buttons. Keep catalog and schema URLs clean.
export const trackingEnabled = true;

export function downloadLink(
  store: { key: Store; url: string },
  app: string,
  lang: Locale,
  position: 'detail' | 'sticky',
  source: string,
  enabled = trackingEnabled
) {
  if (!enabled) return { href: store.url };

  const locale = lang === 'zh' ? 'zh_cn' : 'en';
  const channel = locale + '_' + position;
  const tags = new URLSearchParams({
    utm_source: source,
    utm_medium: 'referral',
    utm_campaign: 'official_website_' + channel,
    utm_content: channel
  });
  const target = new URL(store.url);
  if (store.key === 'googlePlay') {
    target.searchParams.set('referrer', tags.toString());
  } else {
    // Label the HarmonyOS direct link without relying on AppGallery to report UTMs.
    tags.forEach((value, key) => target.searchParams.set(key, value));
  }
  return {
    href: target.href,
    'data-app-slug': app,
    'data-store': store.key === 'googlePlay' ? 'google_play' : 'appgallery',
    'data-position': position
  };
}
