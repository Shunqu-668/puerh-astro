import type { PurchaseSource } from './article-source';
import { quoteEntries, quoteTrades, quoteIntents, personalIntents, deliveryChoices } from './quote-data';

/** Send only the public form contract. The mail handler owns all delivery settings. */
export function inquiryPayload(form: HTMLFormElement, elapsedMs: number, article?: PurchaseSource, material?: string): FormData {
  const source = new FormData(form);
  const body = new FormData();
  const copy = (key: string, label = key) => {
    const value = source.get(key);
    if (typeof value === 'string' && value.trim()) body.set(label, value.trim());
  };
  body.set('elapsedMs', String(elapsedMs));
  copy('botcheck');
  if (material && ['vk', 'vk_channel', 'catalog_pdf', 'telegram'].includes(material)) body.set('Material', material);
  body.set('Request type', form.id === 'sample-form' ? 'Запрос образцов' : 'Запрос с сайта');
  const entry = quoteEntries.find(key => key === form.dataset.entry);
  if (entry) body.set('Request entry', entry);
  const choice = (key: string, label: string, values: Record<string,string>) => {
    const value = source.get(key);
    if (typeof value === 'string' && Object.hasOwn(values, value)) body.set(label, values[value]);
  };
  choice('trade', 'Order type', quoteTrades);
  choice('intent', 'Quote for', source.get('trade') === 'personal' ? personalIntents : quoteIntents);
  choice('delivery', 'Delivery', deliveryChoices);
  copy('name', 'Name');
  copy('contact', 'Phone');
  copy('email');
  copy('inquiry_topic', 'Inquiry topic');
  copy('product_requested', 'Product');
  copy('product_sku', 'SKU');
  copy('selected_samples', 'Selected samples');
  copy('selected_products', 'Items and quantities');
  copy('destination', 'Destination');
  copy('postal_code', 'Postal code');
  copy('message', 'Message');
  if (article) {
    body.set('Article', `https://puerhdirect.ru/blog/${article.slug}/`);
    if (article.channel === 'vk_wall') body.set('Article channel', 'Сообщество VK');
    if (article.channel === 'vk_channel') body.set('Article channel', 'Канал VK');
  }
  // Do not forward query parameters, which could contain unrelated personal data.
  body.set('Page', form.id === 'sample-form' ? 'https://puerhdirect.ru/sample/' : 'https://puerhdirect.ru/contact/');
  return body;
}
