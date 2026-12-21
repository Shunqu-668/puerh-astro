// Storage and URLs accept published IDs only. Free-text form values never use this path.
export const quoteListKey = 'pdQuoteList';
export const quoteIntents = {
  quote: 'Оптовая цена',
  sample: 'Платные образцы',
  both: 'Цена партии и образцы',
};
export const personalIntents = {
  quote: 'Цена для себя',
  sample: 'Платные образцы',
  both: 'Цена и образцы',
};
export const quoteTrades = {
  wholesale: 'Оптовая закупка',
  personal: 'Для себя',
  'private-label': 'Под своей маркой',
};
export const quoteEntries = ['header', 'product', 'sticky', 'catalog', 'article', 'content', 'footer', 'service', 'direct'] as const;
export const deliveryChoices = {
  arrange: 'Прошу рассчитать доставку',
  forwarder: 'Передать моему перевозчику',
};

export function uniqueProducts(raw: unknown, catalog: ReadonlySet<string>): string[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((sku): sku is string => typeof sku === 'string' && catalog.has(sku)))];
}

export function readQuote(catalog: ReadonlySet<string>) {
  try { return uniqueProducts(JSON.parse(sessionStorage.getItem(quoteListKey) || '[]'), catalog); }
  catch { return []; }
}

export function saveQuote(skus: string[], catalog: ReadonlySet<string>): boolean {
  const valid = uniqueProducts(skus, catalog);
  try {
    if (valid.length) sessionStorage.setItem(quoteListKey, JSON.stringify(valid));
    else sessionStorage.removeItem(quoteListKey);
    return true;
  } catch { return false; }
}

export function inquiryConfig(params: URLSearchParams, isSample: boolean, entry?: string) {
  const single = (key: string) => params.getAll(key).length === 1 ? params.get(key) || '' : '';
  const topic = single('topic');
  const intent = single('intent');
  const trade = single('trade');
  const origin = single('entry') || entry;
  return {
    entry: quoteEntries.find(value => value === origin) || 'direct',
    intent: isSample ? (intent === 'both' ? 'both' : 'sample') : Object.hasOwn(quoteIntents, intent) ? intent : 'quote',
    trade: Object.hasOwn(quoteTrades, trade) ? trade : topic === 'private-label' ? 'private-label' : 'wholesale',
    topic,
    product: single('product'),
    list: single('list') === '1',
  };
}

export function publicDraft(choices: readonly string[], intent: string, trade: string, topic: string, delivery: string) {
  // Only labels resolved from published IDs and fixed selectors. No destinations,
  // quantities, names, addresses, references or other visitor-entered text.
  const purpose = trade === 'personal'
    ? intent === 'sample' ? 'Хочу взять чай на пробу для себя. Сколько это стоит?'
      : intent === 'both' ? 'Покупаю для себя. Подскажите цену чая и пробной порции.'
      : 'Хочу купить чай для себя. Подскажите, пожалуйста, цену.'
    : intent === 'sample' ? 'Сколько стоят образцы?'
    : intent === 'both' ? 'Подскажите, пожалуйста, оптовые цены и стоимость образцов.'
    : 'Подскажите, пожалуйста, оптовые цены.';
  return [
    'Здравствуйте! ' + purpose,
    topic && 'Запрос: ' + (trade === 'personal' ? topic.replace(/оптовая цена/gi, 'цена').replace(/Прайс для магазина/, 'Цена чая') : topic),
    trade === 'private-label' && topic !== 'Чай под своим брендом' ? 'Интересует упаковка под своей маркой.' : '',
    ...choices.map(name => '• ' + name),
    delivery === 'forwarder' ? 'У меня есть свой перевозчик.' : delivery === 'arrange' ? 'Прошу также рассчитать доставку.' : '',
  ].filter(Boolean).join('\n');
}
