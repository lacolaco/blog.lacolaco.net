/// <reference types="gtag.js" />

import { PRODUCTION_HOSTNAME } from '../site-constants';
import type { PostPageAnalyticsProps } from './post/analytics-props';

export const GA_MEASUREMENT_ID = 'G-0BEKSBSM5X';

/** 部分一致だと blog.lacolaco.net.evil.com などが通るので完全一致で判定する */
export function isProductionHost(hostname: string): boolean {
  return hostname.toLowerCase() === PRODUCTION_HOSTNAME;
}

export interface GtagWindow {
  dataLayer?: unknown[];
  gtag?: Gtag.Gtag;
  pushToDataLayer?: Gtag.Gtag;
}

export interface InitAnalyticsOptions {
  hostname: string;
  win: GtagWindow;
  loadScript: (src: string) => void;
  gtagProps?: PostPageAnalyticsProps;
}

export function initAnalytics({ hostname, win, loadScript, gtagProps }: InitAnalyticsOptions): boolean {
  if (!isProductionHost(hostname)) return false;
  if (!win.pushToDataLayer) return false;
  win.gtag = win.pushToDataLayer;
  win.gtag('js', new Date());
  win.gtag('config', GA_MEASUREMENT_ID, gtagProps ?? {});
  loadScript(`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`);
  return true;
}
