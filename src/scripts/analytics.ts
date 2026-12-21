import { maxContact } from '../data/contact-links';
// Only fixed event names and non-personal, allowlisted context leave the site.
import { activeArticle, currentPurchaseSource, sourceForBuyingLink, sourceParameters, type ArticleEntry } from './article-source';
import { materialParameters, connectMaterials, skipMeasurement, qaParameters, measurementURL, measurementReferrer, measuredCategories, measuredServices, measuredProductSlugs, measuredArticleSlugs, navigationParameters, catalogFilterParameters, type NavigationAction, type NavigationPlacement, type CatalogFilterState, type CatalogFilterAction } from './measurement-context';
import { isRequestReference } from './request-reference';
import { buyerNeedParameters, pickerParameters, teaLinkParameters, teaSelectionParameters, type PickerState, type PickerStep } from './tea-measurement';
export const goalNames = ['pd_inquiry_click', 'pd_sample_select', 'pd_inquiry_start', 'pd_inquiry_success', 'pd_sample_success', 'pd_contact_click', 'pd_article_read', 'pd_product_view', 'pd_form_error', 'pd_navigation', 'pd_catalog_filter'] as const;
type Goal = typeof goalNames[number];
export type FormError = 'validation' | 'selection' | 'server' | 'response' | 'network' | 'timeout';
type Context = {
  selection?: 'preset' | 'manual'; form?: 'contact' | 'sample'; destination?: 'contact' | 'sample';
  channel?: 'telegram' | 'max' | 'wechat' | 'whatsapp' | 'vk' | 'email' | 'phone';
  sku?: string; depth?: 25 | 50 | 75 | 100; error?: FormError; action?: NavigationAction;
  placement?: NavigationPlacement; target?: string; catalogFilter?: CatalogFilterState;
  requestRef?: string; deliveryState?: 'accepted' | 'delivered'; picker?: PickerState; teaLink?: DOMStringMap;
};
type MetricsWindow = Window & { ym?: (...args: unknown[]) => void };

export function trackTeaPicker(step: PickerStep, codes: string[], intent: string, changed?: string) {
  trackGoal('pd_navigation', { picker: { step, codes, intent, changed } });
}

export function trackGoal(goal: Goal, context: Context = {}, article: ArticleEntry | null | undefined = currentPurchaseSource()) {
  if (!['puerhdirect.ru', 'www.puerhdirect.ru'].includes(location.hostname)) return;
  const ym = (window as MetricsWindow).ym;
  if (typeof ym !== 'function') return;
  if (!(goalNames as readonly string[]).includes(goal) || skipMeasurement()) return;
  const params = { ...sourceParameters(article ?? undefined), ...materialParameters(), ...qaParameters() };
  if (/^\/[a-z0-9/-]*$/.test(location.pathname)) params.page = location.pathname;
  if (goal === 'pd_sample_select' && (context.selection === 'preset' || context.selection === 'manual')) params.selection = context.selection;
  const form = document.querySelector<HTMLFormElement>('form[data-inquiry-form]');
  if (form && (context.form || goal === 'pd_contact_click')) {
    const { entry, trade, itemCount, teaCodes } = form.dataset;
    Object.assign(params, buyerNeedParameters(form.dataset.buyerNeed));
    // The first input can be the intent itself, before the change handler updates dataset.
    const intent = form.querySelector<HTMLSelectElement>('select[name="intent"]')?.value ?? form.dataset.intent;
    if (teaCodes) Object.assign(params, teaSelectionParameters(teaCodes.split('.')));
    if (entry && ['header','product','sticky','catalog','article','content','footer','service','direct'].includes(entry)) params.entry = entry;
    if (intent && ['sample','both','quote'].includes(intent)) params.intent = intent;
    if (trade && ['wholesale','private-label','personal'].includes(trade)) params.trade = trade;
    if (itemCount && /^(0|[1-9]\d?)$/.test(itemCount) && Number(itemCount) <= measuredProductSlugs.size) params.items = itemCount;
  }
  if (location.pathname === '/' && context.teaLink) Object.assign(params, teaLinkParameters(context.teaLink));
  if (context.form && ['contact', 'sample'].includes(context.form)) params.form = context.form;
  if (context.destination && ['contact', 'sample'].includes(context.destination)) params.destination = context.destination;
  if (context.channel && ['telegram', 'max', 'wechat', 'whatsapp', 'vk', 'email', 'phone'].includes(context.channel)) params.channel = context.channel;
  if (context.sku && measuredProductSlugs.has(context.sku)) params.sku = context.sku;
  if (context.depth && [25, 50, 75, 100].includes(context.depth)) params.depth_percent = String(context.depth);
  if (context.error && ['validation', 'selection', 'server', 'response', 'network', 'timeout'].includes(context.error)) params.error_type = context.error;
  const receiptEvent = ['pd_inquiry_success', 'pd_sample_success'].includes(goal) ||
    (goal === 'pd_form_error' && ['server', 'response', 'network', 'timeout'].includes(context.error || ''));
  if (receiptEvent && isRequestReference(context.requestRef)) {
    params.request_ref = context.requestRef;
    if ((goal === 'pd_inquiry_success' || goal === 'pd_sample_success') &&
        (context.deliveryState === 'accepted' || context.deliveryState === 'delivered')) {
      params.delivery_state = context.deliveryState;
    }
  }
  if (goal === 'pd_navigation') {
    const navigation = context.picker && location.pathname === '/' ? pickerParameters(context.picker)
      : context.action && context.placement && context.target
        ? navigationParameters(context.action, context.placement, context.target) : undefined;
    if (!navigation) return;
    Object.assign(params, navigation);
  }
  if (goal === 'pd_catalog_filter') {
    if (!context.catalogFilter) return;
    const filter = catalogFilterParameters(context.catalogFilter);
    if (!filter) return;
    Object.assign(params, filter);
  }
  // Analytics must never interrupt navigation, successful form handling or resets.
  try { ym(109468811, 'reachGoal', goal, params); } catch { /* Optional measurement. */ }
}

function navigationPlacement(anchor: Element): NavigationPlacement {
  if (anchor.closest('.site-nav')) return 'header';
  if (anchor.closest('.site-footer')) return 'footer';
  if (anchor.closest('[data-analytics-article]')) return 'article_body';
  if (anchor.closest('[data-related-articles]')) return 'related_articles';
  if (anchor.closest('.category-nav,.tea-category-links')) return 'category_nav';
  if (anchor.closest('.supply-options,.tea-sourcing,.sl-range,dialog.sl-picker')) return 'supply_options';
  if (anchor.closest('.catalog-grid,.tea-product-grid')) return 'product_grid';
  return 'content';
}

document.addEventListener('click', event => {
  const anchor = (event.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href]');
  // Only an actual fallback link counts as navigation. A handled trigger already
  // records its own open event, even when its fallback is /sample/ or /contact/.
  if (!anchor || (anchor.hasAttribute('data-tea-trigger') && event.defaultPrevented)) return;
  const teaLink = anchor.dataset.teaAction ? anchor.dataset : undefined;
  let url: URL;
  try { url = new URL(anchor.getAttribute('href') || '', location.href); } catch { return; }
  if (url.origin === location.origin) {
    const route = url.pathname.replace(/\/+$/, '');
    if (route === '/contact' || route === '/sample') {
      trackGoal('pd_inquiry_click', { destination: route === '/sample' ? 'sample' : 'contact', teaLink }, sourceForBuyingLink(anchor));
    }
    const target = route + '/';
    const placement = navigationPlacement(anchor);
    const product = target.match(/^\/catalog\/product\/([a-z0-9-]+)\/$/)?.[1];
    const related = target.match(/^\/blog\/([a-z0-9-]+)\/$/)?.[1];
    const action: NavigationAction | undefined = measuredCategories.has(target) ? 'category'
      : measuredServices.has(target) ? 'service'
      : product && measuredProductSlugs.has(product) ? 'product'
      : related && measuredArticleSlugs.has(related) && ['article_body', 'related_articles'].includes(placement) ? 'related_article' : undefined;
    if (action) trackGoal('pd_navigation', { action, placement, target, teaLink }, sourceForBuyingLink(anchor) ?? activeArticle());
    return;
  }
  const channel = url.protocol === 'mailto:' ? 'email' : url.protocol === 'tel:' ? 'phone'
    : ['t.me', 'telegram.me'].includes(url.hostname) ? 'telegram'
    : url.href === maxContact ? 'max'
    : ['wa.me', 'api.whatsapp.com'].includes(url.hostname) ? 'whatsapp'
    : ['vk.com', 'vk.ru'].includes(url.hostname) ? 'vk' : undefined;
  if (channel) trackGoal('pd_contact_click', { channel, teaLink }, sourceForBuyingLink(anchor));
});

let initialized = false;
let trackedMain: Element | null = null;
let stopReading = () => {};
let stopCatalog = () => {};

function trackCatalogFilters(main: Element): () => void {
  const cleanups: Array<() => void> = [];
  main.querySelectorAll<HTMLElement>('[data-catalog-browser]').forEach(root => {
    const form = root.querySelector<HTMLFormElement>('form');
    const query = root.querySelector<HTMLInputElement>('[name="q"]');
    const type = root.querySelector<HTMLSelectElement>('[name="type"]');
    const shape = root.querySelector<HTMLSelectElement>('[name="shape"]');
    const sort = root.querySelector<HTMLSelectElement>('[name="sort"]');
    const result = root.querySelector<HTMLElement>('[data-result-count]');
    if (!form || !query || !shape || !sort || !result) return;
    const controller = new AbortController();
    let timer: number | undefined;
    let pendingAction: CatalogFilterAction | undefined;
    const state = (filterAction: CatalogFilterAction): CatalogFilterState => ({
      searchUsed: Boolean(query.value.trim()),
      teaType: type?.value || root.dataset.fixedType || (location.pathname === '/catalog/raw-puerh/' ? 'raw' : location.pathname === '/catalog/ripe-puerh/' ? 'ripe' : 'all'),
      shape: shape.value || 'all', sort: sort.value || 'default', resultCount: Number(result.textContent), filterAction,
    });
    // Free text exists only in this in-memory dedup key, never in event parameters.
    const signature = () => JSON.stringify([query.value.toLocaleLowerCase('ru').replace(/ё/g, 'е').trim(), type?.value || '', shape.value, sort.value]);
    let ready = root.dataset.catalogReady === 'true';
    let previous = ready ? signature() : undefined;
    if (!ready) root.addEventListener('pd:catalog-ready', () => {
      ready = true;
      previous = signature();
    }, { once: true, signal: controller.signal });
    const emit = () => {
      if (timer !== undefined) window.clearTimeout(timer);
      timer = undefined;
      const action = pendingAction;
      pendingAction = undefined;
      const next = signature();
      if (!ready || !action || previous === next) return;
      previous = next;
      trackGoal('pd_catalog_filter', { catalogFilter: state(action) });
    };
    const schedule = (action: CatalogFilterAction, delay: number) => {
      if (!ready) return;
      if (timer !== undefined) window.clearTimeout(timer);
      pendingAction = action;
      timer = window.setTimeout(emit, delay);
    };
    query.addEventListener('input', () => schedule('search', 800), { signal: controller.signal });
    root.addEventListener('change', event => {
      if ((event.target as Element | null)?.matches('select[name="type"],select[name="shape"],select[name="sort"]')) schedule('change', 0);
    }, { signal: controller.signal });
    form.addEventListener('submit', () => schedule('submit', 0), { signal: controller.signal });
    root.querySelector('[data-reset-filters]')?.addEventListener('click', () => schedule('reset', 0), { signal: controller.signal });
    cleanups.push(() => { emit(); controller.abort(); });
  });
  return () => { cleanups.forEach(cleanup => cleanup()); };
}

function trackPageContent() {
  const main = document.querySelector('main');
  if (!main || main === trackedMain) return;
  stopReading();
  stopCatalog();
  trackedMain = main;
  stopCatalog = trackCatalogFilters(main);
  const product = main.querySelector<HTMLElement>('[data-analytics-product]');
  if (product) trackGoal('pd_product_view', { sku: product.dataset.analyticsProduct });

  const article = main.querySelector<HTMLElement>('[data-analytics-article]');
  if (!article) return;
  const sent = new Set<number>();
  // Measure reached article depth after active, visible dwell, not claimed comprehension.
  let visibleMs = 0;
  let previousTick = performance.now();
  let previousVisible = document.visibilityState === 'visible';
  let lastActivity = performance.now();
  const active = () => { lastActivity = performance.now(); };
  const tick = () => {
    const now = performance.now();
    const visible = document.visibilityState === 'visible';
    const rect = article.getBoundingClientRect();
    if (visible && previousVisible && rect.top < innerHeight && rect.bottom > 0 && now - lastActivity < 60000) {
      visibleMs += Math.min(now - previousTick, 1500);
    }
    previousTick = now;
    previousVisible = visible;
    if (!visible || rect.height <= 0 || rect.top >= innerHeight || rect.bottom <= 0) return;
    const depth = Math.min(100, Math.max(0, ((innerHeight - rect.top) / rect.height) * 100));
    for (const threshold of [25, 50, 75, 100] as const) {
      if (!sent.has(threshold) && depth + 0.1 >= threshold && visibleMs >= threshold * 200) {
        sent.add(threshold);
        trackGoal('pd_article_read', { depth: threshold }, activeArticle());
      }
    }
  };
  const timer = window.setInterval(tick, 1000);
  const controller = new AbortController();
  for (const type of ['scroll', 'pointerdown', 'keydown']) {
    window.addEventListener(type, active, { passive: true, signal: controller.signal });
  }
  document.addEventListener('visibilitychange', tick, { signal: controller.signal });
  stopReading = () => { window.clearInterval(timer); controller.abort(); };
}

export function initializeAnalytics() {
  if (initialized || !['puerhdirect.ru', 'www.puerhdirect.ru'].includes(location.hostname)) return;
  if (skipMeasurement()) return;
  initialized = true;
  connectMaterials();
  const w = window as any;
  w.ym = w.ym || function (...args: unknown[]) { (w.ym.a = w.ym.a || []).push(args); };
  w.ym.l = Date.now();
  const tag = document.createElement('script');
  tag.async = true;
  tag.src = 'https://mc.yandex.ru/metrika/tag.js';
  document.head.append(tag);
  const qa = qaParameters();
  w.ym(109468811, 'init', { defer: true, clickmap: true, accurateTrackBounce: true, trackLinks: false, webvisor: true, ...(qa.traffic_type ? { params: qa } : {}) });
  let previousPage: string | undefined;
  const pageview = () => {
    if (skipMeasurement()) return;
    const url = measurementURL();
    if (previousPage === url) return;
    w.ym(109468811, 'hit', url, { title: document.title, referer: measurementReferrer(previousPage ?? document.referrer), params: { ...sourceParameters(currentPurchaseSource()), ...materialParameters(), ...qaParameters() } });
    previousPage = url;
  };
  pageview();
  document.addEventListener('astro:page-load', () => {
    pageview();
    trackPageContent();
  });
  document.addEventListener('astro:before-swap', () => { stopReading(); stopCatalog(); trackedMain = null; });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', trackPageContent, { once: true });
  else trackPageContent();
}
