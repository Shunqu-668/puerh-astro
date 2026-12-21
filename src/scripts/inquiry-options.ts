import { quoteIntents, personalIntents, readQuote, saveQuote, uniqueProducts, inquiryConfig, publicDraft } from './quote-data';
import { teaSearchMatcher } from './tea-search';
import { parseTeaSelection, teaSelectionLabel } from './tea-selection';
import { importPrivateLabelBrief } from './private-label-handoff';

type ProductChoice = { slug: string; name: string; search: string };

export function setupOptions(form: HTMLFormElement, sampleChoices: () => string[]) {
  const params = new URLSearchParams(location.search);
  const isSample = form.id === 'sample-form';
  const config = inquiryConfig(params, isSample, form.dataset.entry);
  const topics: Record<string,string> = JSON.parse(form.dataset.inquiryTopics || '{}');
  let topic = Object.hasOwn(topics, config.topic) ? topics[config.topic] : '';
  // Keep existing product, basket and private-label links independent of home selections.
  const useTeaSelection = form.id === 'inquiry-form' &&
    !['topic', 'product', 'list', 'item', 'trade'].some(key => params.has(key));
  let teaCodes = useTeaSelection ? parseTeaSelection(params) : [];
  if (teaCodes.length) topic = teaSelectionLabel(teaCodes);
  const catalogue: ProductChoice[] = JSON.parse(form.dataset.productCatalog || '[]');
  const bySlug = new Map(catalogue.map(item => [item.slug, item]));
  const known = new Set(bySlug.keys());
  const initial = bySlug.get(config.product);
  const saved = config.list ? readQuote(known) : [];
  const fallback = config.list ? params.getAll('item') : [];
  let picked = uniqueProducts([config.product, ...saved, ...fallback], known);
  const label = (slug: string) => bySlug.get(slug)!.name;
  const select = (name: string) => form.querySelector<HTMLSelectElement>('[name="' + name + '"]')!;
  const intent = select('intent');
  const trade = select('trade');
  const delivery = select('delivery');
  const field = (name: string) => form.querySelector<HTMLInputElement>('[name="' + name + '"]')!;
  form.dataset.entry = config.entry;
  intent.value = config.intent;
  trade.value = config.trade;
  form.querySelector<HTMLElement>('[data-preferences]')!.hidden = false;
  if (config.topic === 'delivery-plan') form.querySelector<HTMLDetailsElement>('[data-delivery-panel]')!.open = true;
  const message = form.querySelector<HTMLTextAreaElement>('[name="message"]')!;
  const originalHint = message.placeholder;
  const note = form.querySelector<HTMLElement>('[data-paid-note]')!;
  const originalNote = note.textContent;
  const hints: Record<string, string> = {
    'fangcun': 'Что собрать в Китае? Перечислите товары и укажите, что нужно отправить вместе.',
    'packaging': 'Какой чай, сколько граммов в пачке? Нужен готовый пакет с наклейкой или печать на пакете?',
    'price-list': 'Например, нужен прайс на рассыпной шу и улуны для продажи на развес.',
    'by-taste': 'Какой вкус хочется сохранить? Что не нравится даже в небольшом количестве?',
    'repeat-order': 'Название или номер образца. Что важно сохранить, если партия уже сменилась?',
    'mixed-order': 'Перечислите чаи. Если у вас есть свой перевозчик в Китае, укажите город склада.',
    teaware: 'Например, нужен типот с магнитным сливом и стеклянной колбой. Какие детали соприкасаются с чаем?',
    'loose-puerh': 'Например, ищу рассыпной шу для продажи на развес. Хочу сравнить два варианта по цене за кг.',
    'private-label': 'Например, нужен чай в пачках по 50 г с нашей этикеткой. Какой тираж можно сделать?',
    'delivery-plan': 'Какой чай и сколько отправить? Когда хотите получить заказ?',
    'documents': 'Какие документы запрашивает ваш импортёр и для какой страны?',
    'gaba-tea': 'Например, хочу попробовать «Рубин» и «Сапфир». Какая обжарка у каждого из них?',
  };

  function refresh() {
    const names = isSample ? sampleChoices() : picked.map(label);
    form.dataset.itemCount = String(names.length);
    form.dataset.intent = intent.value;
    form.dataset.trade = trade.value;
    const personal = trade.value === 'personal';
    const labels = personal ? personalIntents : quoteIntents;
    for (const option of Array.from(intent.options)) option.textContent = labels[option.value as keyof typeof labels];
    message.placeholder = personal
      ? 'Напишите название чая, желаемый вес и город доставки.'
      : topic && Object.hasOwn(hints, config.topic) ? hints[config.topic]
      : teaCodes.length ? 'Укажите примерный объём по каждому чаю или опишите, какой вкус вы ищете.' : originalHint;
    note.hidden = intent.value === 'quote';
    note.textContent = topic && config.topic === 'teaware'
      ? 'Сначала уточним, можно ли заказать одну штуку на пробу и сколько будет стоить пересылка.'
      : originalNote;
    if (!isSample) {
      const first = picked[0];
      const name = first ? label(first) : '';
      // The home selection stays above any individual catalogue products added later.
      const hasTea = teaCodes.length > 0;
      const heading = hasTea ? topic : name || topic;
      form.dataset.teaCodes = teaCodes.join('.');
      field('product_requested').value = name;
      field('product_sku').value = first || '';
      field('inquiry_topic').value = topic;
      form.dataset.buyerNeed = topic && !hasTea ? config.topic : '';
      form.querySelector('#selected-product')!.classList.toggle('hidden', !heading || (!hasTea && picked.length > 1));
      form.querySelector('#selected-product-name')!.textContent = heading;
      form.querySelector('#clear-product')!.setAttribute('aria-label', 'Убрать: ' + heading);
      form.querySelector<HTMLElement>('[data-topic-extra]')!.hidden = hasTea || !first || !topic;
      form.querySelector('[data-topic-extra] span')!.textContent = topic;
      const quantities = Array.from(form.querySelectorAll<HTMLInputElement>('[data-quote-quantity]'));
      field('selected_products').value = picked.map((slug, i) => {
        const amount = quantities[i]?.value.trim() || 'количество уточню';
        return label(slug) + ' (' + slug + ') — ' + amount;
      }).join('\n');
    }
    if (form.isConnected) {
      const draft = publicDraft(names, intent.value, trade.value, topic, delivery.value);
      document.querySelectorAll<HTMLAnchorElement>('[data-draft-link]').forEach(a => {
        a.href = 'https://t.me/sqvivi777?text=' + encodeURIComponent(draft);
      });
      form.querySelector<HTMLElement>('[data-draft-note]')!.hidden = false;
    }
  }
  for (const choice of [trade, intent, delivery]) choice.addEventListener('change', refresh);
  if (isSample) return { refresh, reset: () => { intent.value = config.intent; trade.value = config.trade; refresh(); } };

  if (!params.has('product')) importPrivateLabelBrief(form, config.topic, initial?.slug || '');
  const options = form.querySelector<HTMLElement>('[data-quote-options]')!;
  const items = form.querySelector<HTMLElement>('[data-quote-items]')!;
  const picker = form.querySelector<HTMLElement>('[data-quote-picker]')!;
  const search = form.querySelector<HTMLInputElement>('#quote-search')!;
  const details = picker.querySelector<HTMLDetailsElement>('details')!;
  const load = picker.querySelector<HTMLButtonElement>('[data-quote-load]')!;
  const template = form.querySelector<HTMLTemplateElement>('#quote-item')!;
  picker.hidden = false;
  details.open = config.topic === 'mixed-order' && !picked.length;

  // The request opened from one product does not silently include an earlier
  // basket. The customer can explicitly import their saved list.
  let extra = readQuote(known).filter(slug => !picked.includes(slug));
  let editsBasket = config.list;
  function renderItems() {
    const existing = new Map(Array.from(items.querySelectorAll<HTMLElement>('[data-quote-item]')).map(row => [row.dataset.quoteItem, row]));
    const rows = picked.map(slug => {
      const row = existing.get(slug) || template.content.firstElementChild!.cloneNode(true) as HTMLElement;
      row.dataset.quoteItem = slug;
      const remove = row.querySelector<HTMLButtonElement>('[data-quote-remove]')!;
      remove.setAttribute('aria-label', 'Убрать: ' + label(slug));
      remove.onclick = () => toggle(slug);
      row.querySelector('[data-quote-title]')!.textContent = label(slug).replace(' · ГАБА · ', ' · ');
      row.querySelector<HTMLElement>('.choice-title')!.hidden = !teaCodes.length && picked.length === 1;
      row.querySelector('[data-quote-quantity]')!.setAttribute('aria-label', 'Количество, если известно: ' + label(slug));
      return row;
    });
    items.replaceChildren(...rows);
    options.querySelectorAll<HTMLButtonElement>('button').forEach(button => {
      const slug = button.dataset.choice!;
      const checked = picked.includes(slug);
      button.setAttribute('aria-pressed', String(checked));
      button.textContent = (checked ? '✓ ' : '+ ') + label(slug);
    });
    picker.querySelector('[data-quote-count]')!.textContent = picked.length > 1 ? 'В заявке: ' + picked.length : '';
    picker.querySelector<HTMLElement>('[data-quote-note]')!.hidden = picked.length === 0;
    load.hidden = !extra.some(slug => !picked.includes(slug));
    load.textContent = 'Добавить отмеченные в каталоге (' + extra.filter(slug => !picked.includes(slug)).length + ')';
    refresh();
  }
  function toggle(slug: string) {
    if (!known.has(slug)) return;
    const removing = picked.includes(slug);
    picked = removing ? picked.filter(sku => sku !== slug) : [...picked, slug];
    if (editsBasket) saveQuote(picked, known);
    renderItems();
  }
  function filter() {
    const matches = teaSearchMatcher(search.value);
    let count = 0;
    options.querySelectorAll<HTMLButtonElement>('button').forEach(button => {
      button.hidden = !matches(bySlug.get(button.dataset.choice!)!.search);
      if (!button.hidden) count++;
    });
    picker.querySelector<HTMLElement>('[data-quote-empty]')!.hidden = count > 0;
  }
  for (const product of catalogue) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.choice = product.slug;
    button.addEventListener('click', () => toggle(product.slug));
    options.append(button);
  }
  load.addEventListener('click', () => {
    picked = uniqueProducts([...picked, ...extra], known);
    editsBasket = true;
    extra = [];
    saveQuote(picked, known);
    renderItems();
  });
  search.addEventListener('input', filter);
  // A search is never a request to submit the form.
  search.addEventListener('keydown', event => { if (event.key === 'Enter') event.preventDefault(); });
  items.addEventListener('input', refresh);
  picker.querySelector('[data-quote-done]')!.addEventListener('click', () => {
    details.open = false;
    details.querySelector('summary')?.focus();
  });
  const clearTopic = () => {
    topic = '';
    teaCodes = [];
    message.placeholder = originalHint;
    if (config.topic === 'private-label') trade.value = 'wholesale';
    renderItems();
  };
  form.querySelector('[data-topic-extra] button')!.addEventListener('click', clearTopic);
  form.querySelector('#clear-product')!.addEventListener('click', () => {
    if (picked.length && !teaCodes.length) toggle(picked[0]);
    else clearTopic();
    form.querySelector<HTMLElement>('#selected-product:not(.hidden) button, [data-quote-details] summary')?.focus();
  });
  renderItems();
  return { refresh, reset() {
    if (editsBasket) {
      saveQuote([], known);
      editsBasket = false;
      picked = [];
    }
    intent.value = config.intent;
    trade.value = topic ? config.trade : 'wholesale';
    filter();
    renderItems();
  } };
}

export function showReceipt(panel: HTMLElement, reference?: string) {
  const receipt = panel.querySelector<HTMLElement>('[data-receipt]')!;
  receipt.hidden = !reference;
  if (!reference) return;
  receipt.querySelector('[data-request-ref]')!.textContent = reference;
  const status = receipt.querySelector('[data-copy-status]')!;
  status.textContent = '';
  receipt.querySelector<HTMLButtonElement>('[data-copy-ref]')!.onclick = async () => {
    try {
      await navigator.clipboard.writeText(reference);
      status.textContent = 'Номер скопирован.';
    } catch { status.textContent = 'Выделите и скопируйте номер вручную.'; }
  };
}
