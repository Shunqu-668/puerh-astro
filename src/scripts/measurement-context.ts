// Explicit test visits and public route identifiers only. Never infer who a visitor is.
import { products } from '../data/products';

export const measuredArticleSlugs = new Set(Object.keys(import.meta.glob('../content/blog/*.md')).map(path => path.split('/').pop()!.slice(0, -3)));
export const measuredProductSlugs = new Set(products.map(product => product.slug));
export const measuredCategories = new Set([
  '/catalog/', '/catalog/raw-puerh/', '/catalog/ripe-puerh/', '/catalog/loose-puerh/',
  '/catalog/teaware/', '/catalog/other-tea/', '/catalog/green-tea/', '/catalog/oolong-tea/', '/catalog/red-tea/', '/catalog/gaba-tea/',
]);
export const measuredServices = new Set(['/private-label/']);

const qaKey = 'pdMeasurementQA';
const qaLifetime = 30 * 60 * 1000;
let qaLoaded = false;
let qaUntil = 0;
let handledCommand: string | undefined;

function storeQA() {
  try {
    if (qaUntil) sessionStorage.setItem(qaKey, JSON.stringify({ version: 1, expires: qaUntil }));
    else sessionStorage.removeItem(qaKey);
  } catch { /* Measurement also works for the current tab without storage. */ }
}

export function qaParameters(): Record<string, string> {
  const now = Date.now();
  if (!qaLoaded) {
    qaLoaded = true;
    try {
      const saved = JSON.parse(sessionStorage.getItem(qaKey) || 'null');
      if (saved?.version === 1 && typeof saved.expires === 'number' && saved.expires > now && saved.expires - now <= qaLifetime) qaUntil = saved.expires;
    } catch { /* Invalid or unavailable storage is not a test-visit signal. */ }
  }
  const commands = new URLSearchParams(location.search).getAll('pd_qa');
  if (commands.length === 1 && ['1', '0'].includes(commands[0])) {
    const command = location.pathname + ':' + commands[0];
    if (command !== handledCommand) {
      handledCommand = command;
      qaUntil = commands[0] === '1' ? now + qaLifetime : 0;
      storeQA();
    }
  }
  if (qaUntil && qaUntil <= now) { qaUntil = 0; storeQA(); }
  return qaUntil > now ? { traffic_type: 'qa' } : {};
}

// Keep the actual address/search/bookmark usable. Only the explicit measurement
// URL loses free text, debug flags and arbitrary query values.
export function measurementURL(): string {
  const safe = new URL(location.origin);
  safe.pathname = location.pathname;
  const query = new URLSearchParams(location.search);
  const exact = (key: string, value: string) => query.getAll(key).length === 1 && query.get(key) === value;
  const retainVKSource = (campaign: string, content: string) => {
    for (const [key, value] of [['utm_source', 'vk'], ['utm_medium', 'social'], ['utm_campaign', campaign], ['utm_content', content]]) safe.searchParams.set(key, value);
  };
  const match = location.pathname.match(/^\/blog\/([a-z0-9-]+)\/$/);
  const slug = match?.[1];
  if (slug && measuredArticleSlugs.has(slug)) {
    const content = exact('utm_content', slug) ? slug : exact('utm_content', slug + '_channel') ? slug + '_channel' : undefined;
    if (content && exact('utm_source', 'vk') && exact('utm_medium', 'social') && exact('utm_campaign', 'procurement_blog')) {
      retainVKSource('procurement_blog', content);
    }
  }
  const fixedVKLinks = [
    { path: '/', campaign: 'community_profile', content: 'website' },
    { path: '/catalog/other-tea/', campaign: 'community_profile', content: 'leaf_tea' },
    { path: '/catalog/', campaign: 'community_profile', content: 'catalog' },
    { path: '/private-label/', campaign: 'community_profile', content: 'private_label' },
    { path: '/catalog/other-tea/', campaign: 'community_service', content: 'tea_selection' },
    { path: '/catalog/gaba-tea/', campaign: 'assortment_update', content: 'gaba_20261207_wall' },
    { path: '/catalog/gaba-tea/', campaign: 'assortment_update', content: 'gaba_20261207_channel' },
    { path: '/catalog/product/2006-ripe-puerh-brick-puerzicha/', campaign: 'assortment_update', content: 'puerzicha_20261207_wall' },
    { path: '/catalog/product/2006-ripe-puerh-brick-puerzicha/', campaign: 'assortment_update', content: 'puerzicha_20261207_channel' },
    { path: '/catalog/gaba-tea/', campaign: 'community_profile', content: 'gaba' },
    { path: '/catalog/gaba-tea/', campaign: 'community_service', content: 'gaba' },
  ];
  const fixed = fixedVKLinks.find(item => item.path === location.pathname && exact('utm_campaign', item.campaign) && exact('utm_content', item.content));
  if (fixed && exact('utm_source', 'vk') && exact('utm_medium', 'social')) retainVKSource(fixed.campaign, fixed.content);
  return safe.href;
}

export function measurementReferrer(value: string): string {
  if (!value) return '';
  try {
    const url = new URL(value, location.origin);
    return ['http:', 'https:'].includes(url.protocol) ? url.origin + url.pathname : '';
  } catch { return ''; }
}

export type NavigationAction = 'category' | 'service' | 'product' | 'related_article';
export type NavigationPlacement = 'header' | 'footer' | 'category_nav' | 'supply_options' | 'product_grid' | 'article_body' | 'related_articles' | 'content';
export type CatalogFilterAction = 'search' | 'change' | 'reset' | 'submit';
export type CatalogFilterState = { searchUsed: boolean; teaType: string; shape: string; sort: string; resultCount: number; filterAction: CatalogFilterAction };

export function navigationParameters(action: NavigationAction, placement: NavigationPlacement, target: string): Record<string, string> | undefined {
  if (!['header', 'footer', 'category_nav', 'supply_options', 'product_grid', 'article_body', 'related_articles', 'content'].includes(placement)) return;
  const result = { action, placement, target_path: target } as Record<string, string>;
  if (action === 'category') return measuredCategories.has(target) ? result : undefined;
  if (action === 'service') return measuredServices.has(target) ? result : undefined;
  if (action === 'product') {
    const slug = target.match(/^\/catalog\/product\/([a-z0-9-]+)\/$/)?.[1];
    return slug && measuredProductSlugs.has(slug) ? { ...result, target_sku: slug } : undefined;
  }
  if (action === 'related_article') {
    const slug = target.match(/^\/blog\/([a-z0-9-]+)\/$/)?.[1];
    return slug && measuredArticleSlugs.has(slug) ? { ...result, target_article: slug } : undefined;
  }
}

export function catalogFilterParameters(state: CatalogFilterState): Record<string, string> | undefined {
  if (typeof state.searchUsed !== 'boolean' || !['all', 'raw', 'ripe', 'gaba'].includes(state.teaType) ||
      !['all', 'cake', 'brick', 'tuocha', 'longzhu', 'loose', 'extract'].includes(state.shape) ||
      !['default', 'year-desc', 'year-asc', 'weight-asc', 'weight-desc'].includes(state.sort) ||
      !['search', 'change', 'reset', 'submit'].includes(state.filterAction) ||
      !Number.isInteger(state.resultCount) || state.resultCount < 0 || state.resultCount > measuredProductSlugs.size) return;
  return { search_used: String(state.searchUsed), tea_type: state.teaType, shape: state.shape, sort: state.sort, result_count: String(state.resultCount), filter_action: state.filterAction };
}
