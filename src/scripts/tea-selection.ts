// Only public inventory categories travel between pages. Never accept raw labels or messages.
export const teaTypes = {
  puer: 'пуэр', oolong: 'улун', red: 'красный чай',
  green: 'зелёный чай', white: 'белый чай', gaba: 'ГАБА',
} as const;
export const whiteTeas = {
  yinzhen: 'Бай Хао Инь Чжэнь', mudan: 'Бай Му Дань', shoumei: 'Шоу Мэй',
} as const;
export const teaKeys = Object.keys(teaTypes) as (keyof typeof teaTypes)[];
export const whiteKeys = Object.keys(whiteTeas) as (keyof typeof whiteTeas)[];
const order = [...teaKeys, ...whiteKeys];

// Reject the full value on an ambiguous link: never silently send a partial order.
export function parseTeaSelection(params: URLSearchParams): string[] {
  const fields = params.getAll('pick');
  if (fields.length !== 1 || !fields[0] || fields[0].length > 80) return [];
  const codes = new Set(fields[0].split('.'));
  const sorted = order.filter(k => codes.has(k));
  if (!teaKeys.some(k => codes.has(k)) || sorted.join('.') !== fields[0]) return [];
  if (!codes.has('white') && whiteKeys.some(k => codes.has(k))) return [];
  return sorted;
}

export function teaLabels(codes: readonly string[]): string[] {
  const varieties = whiteKeys.filter(k => codes.includes(k)).map(k => whiteTeas[k]);
  return teaKeys.filter(k => codes.includes(k)).map(k =>
    k === 'white' && varieties.length ? teaTypes.white + ' (' + varieties.join(', ') + ')' : teaTypes[k]);
}

export function teaSelectionLabel(codes: readonly string[]): string {
  const text = teaLabels(codes).join(', ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}
