import { products } from '../data/products';
import { readQuote, saveQuote } from './quote-data';

const known = new Set(products.map(p => p.slug));
let selected = readQuote(known);
let stored = true;
const selectedPath = '/contact/?list=1&intent=quote&entry=catalog';

function render() {
  const target = selectedPath + (stored ? '' : selected.map(slug => '&item=' + encodeURIComponent(slug)).join('')) + '#inquiry-form';
  document.querySelectorAll<HTMLButtonElement>('[data-quote-sku]').forEach(button => {
    const container = button.closest<HTMLElement>('[data-quote-toggle]')!;
    const link = container.querySelector<HTMLAnchorElement>('[data-quote-open]')!;
    const included = selected.includes(button.dataset.quoteSku!);
    container.hidden = false;
    button.setAttribute('aria-pressed', String(included));
    button.setAttribute('aria-label', (included ? 'Убрать из заявки: ' : 'Добавить в заявку: ') + button.dataset.name);
    button.textContent = included ? '×' : '+ В заявку';
    link.hidden = !included;
    link.textContent = 'К заявке · ' + selected.length;
    link.setAttribute('href', target);
  });
  document.querySelectorAll<HTMLAnchorElement>('[data-quote-nav]').forEach(link => {
    // On a specific product, the header always refers to that product. Its
    // full quote list stays available separately below the product actions.
    if (link.dataset.product || ['/contact/', '/sample/'].includes(location.pathname)) return;
    if (link.dataset.quoteNav === '#sl-source' && !selected.length) {
      if (link.getAttribute('href') !== '#sl-source') {
        link.setAttribute('href', '#sl-source');
        link.textContent = 'Связаться';
      }
      return;
    }
    link.setAttribute('href', selected.length ? target.replace('entry=catalog', 'entry=header') : link.dataset.quoteNav!);
    link.textContent = selected.length ? 'Заявка · ' + selected.length : 'Запросить цену';
  });
}

document.addEventListener('click', event => {
  const button = (event.target as Element)?.closest<HTMLButtonElement>('[data-quote-sku]');
  const sku = button?.dataset.quoteSku;
  if (!sku || !known.has(sku)) return;
  selected = selected.includes(sku) ? selected.filter(id => id !== sku) : [...selected, sku];
  stored = saveQuote(selected, known);
  render();
});

// Preserve the actual control on client navigation, including old clean URLs.
// A direct entry and an unknown link do not inherit an earlier navigation.
document.addEventListener('astro:before-swap', event => {
  if (event.navigationType === 'traverse' || event.to.origin !== location.origin || !['/contact/', '/sample/'].includes(event.to.pathname)) return;
  const link = event.sourceElement?.closest('a[href]');
  const form = event.newDocument.querySelector<HTMLFormElement>('form[data-inquiry-form]');
  if (!link || !form) return;
  form.dataset.entry = link.closest('.site-nav') ? 'header'
    : link.closest('.site-footer') ? 'footer'
    : link.closest('.product-mobile-action') ? 'sticky'
    : link.closest('[data-analytics-product]') ? 'product'
    : link.closest('[data-analytics-article],.article-next') ? 'article'
    : link.closest('[data-catalog-browser]') ? 'catalog'
    : location.pathname === '/private-label/' ? 'service' : 'content';
});

function refresh() {
  if (stored) selected = readQuote(known);
  render();
}
render();
document.addEventListener('astro:page-load', refresh);
window.addEventListener('pageshow', refresh);
