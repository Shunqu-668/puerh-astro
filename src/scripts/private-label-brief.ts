export const BRIEF_KEY = 'puerhdirect.privateLabelBrief.v1';
export const DRAFT_KEY = 'puerhdirect.privateLabelDraft.v1';
export const BRIEF_LIMIT = 1800;
export const DRAFT_TTL = 30 * 60 * 1000;
export const SOURCE_PATH = '/private-label/';
export const CONTACT_PATH = '/contact/?topic=private-label#inquiry-form';
export const TEXT_LIMITS: Record<string, number> = { formatNote: 70, tea: 150, buyer: 90, packagingNote: 120, materials: 140, destination: 70 };
export const OPTIONS: Record<string, Record<string, string>> = {
  format: { loose: 'листовой чай в пачке', cake: 'пуэр в обёртке или коробке', brick: 'плитка или кирпич', portion: 'лунчжу или другой порционный чай', set: 'набор из нескольких чаёв', other: 'другой формат' },
  quantityUnit: { packs: 'упаковок', kg: 'кг чая', sets: 'наборов', portions: 'порций' },
  currency: { RUB: 'RUB', CNY: 'CNY', USD: 'USD', EUR: 'EUR' },
  budgetUnit: { kg: 'за кг чая', pack: 'за готовую упаковку', project: 'на весь проект' },
  packaging: { label: 'готовый пакет с этикеткой', print: 'печать на пакете', wrapper: 'обёртка для прессованного чая', box: 'коробка или набор' },
  design: { logo: 'есть логотип или пример упаковки', draft: 'есть черновой макет', ready: 'есть макет, нужна проверка перед печатью' },
};
export type BriefFields = Record<string, string>;
const clean = (value = '') => value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim();
const chosen = (fields: BriefFields, field: string, fallback = 'уточним') => OPTIONS[field]?.[fields[field]] || fallback;
export function buildSummary(fields: BriefFields): string {
  const quantity = fields.quantity ? `${clean(fields.quantity)} ${chosen(fields, 'quantityUnit')}` : 'пока не определено';
  const budget = fields.budget ? `${clean(fields.budget)} ${chosen(fields, 'currency')} ${chosen(fields, 'budgetUnit', '(базу расчёта уточним)')}` : 'ориентир пока не задан';
  return [
    'Предварительный запрос на чай под своей маркой',
    `Формат: ${chosen(fields, 'format', 'пока выбираю')}${clean(fields.formatNote) ? `; ${clean(fields.formatNote)}` : ''}.`,
    `Количество: ${quantity}.`,
    `Чай или вкус: ${clean(fields.tea) || 'нужна помощь с подбором'}.`,
    `Где будем продавать или подавать: ${clean(fields.buyer) || 'уточним'}.`,
    `Бюджет покупателя: ${budget}. Это ориентир, не цена поставщика.`,
    `Упаковка: ${chosen(fields, 'packaging', 'нужен совет')}; масса чая: ${fields.packWeight ? `${clean(fields.packWeight)} г` : 'уточним'}.`,
    ...(clean(fields.packagingNote) ? [`Пожелания к упаковке: ${clean(fields.packagingNote)}.`] : []),
    `Оформление: ${chosen(fields, 'design', 'пока есть только идея')}.`,
    ...(clean(fields.materials) ? [`Материалы и вопросы: ${clean(fields.materials)}.`] : []),
    `Получение: ${clean(fields.destination) || 'место уточним'}.`,
    'Прошу уточнить условия для чая, фасовки и печати, а также стоимость платного образца и поставки.',
  ].join('\n');
}
export function validClock(value: unknown, now = Date.now()): value is { createdAt: string; expiresAt: string } {
  if (!value || typeof value !== 'object') return false;
  const x = value as Record<string, unknown>;
  if (typeof x.createdAt !== 'string' || typeof x.expiresAt !== 'string') return false;
  const created = Date.parse(x.createdAt), expires = Date.parse(x.expiresAt);
  return Number.isFinite(created) && Number.isFinite(expires) && created <= now && expires > now && expires > created && expires - created <= DRAFT_TTL;
}
