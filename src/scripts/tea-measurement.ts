// Deliberately independent of labels, form prose and the link URL. A new public
// tea must also be approved for measurement before it can appear in a goal.
const categories = ['puer', 'oolong', 'red', 'green', 'white', 'gaba'];
const whiteTeas = ['yinzhen', 'mudan', 'shoumei'];
const allowed = [...categories, ...whiteTeas];
const intents = ['quote', 'sample', 'both'];

export type PickerStep = 'open' | 'add' | 'remove' | 'intent';
export type PickerState = { step: PickerStep; codes: string[]; intent: string; changed?: string };

export function teaSelectionParameters(codes: string[]): Record<string, string> | undefined {
  if (!Array.isArray(codes) || codes.length > allowed.length || new Set(codes).size !== codes.length ||
      !codes.every(code => allowed.includes(code))) return;
  if (!codes.includes('white') && codes.some(code => whiteTeas.includes(code))) return;
  const params: Record<string, string> = { tea_count: String(categories.filter(code => codes.includes(code)).length) };
  if (codes.length) params.tea_codes = allowed.filter(code => codes.includes(code)).join('.');
  return params;
}

export function pickerParameters({ step, codes, intent, changed }: PickerState): Record<string, string> | undefined {
  if (!['open', 'add', 'remove', 'intent'].includes(step) || !intents.includes(intent)) return;
  const tea = teaSelectionParameters(codes);
  if (!tea) return;
  const params: Record<string, string> = { action: 'tea_picker', placement: 'supply_options', stage: step, intent, ...tea };
  if (changed && allowed.includes(changed)) params.tea_changed = changed;
  return params;
}

// Fixed purchasing paths only. Never send product descriptions, postcode or user text.
export function buyerNeedParameters(need?: string): Record<string, string> {
  return need && ['price-list','by-taste','repeat-order','mixed-order','loose-puerh','gaba-tea','teaware','fangcun','packaging','private-label'].includes(need)
    ? { buyer_need: need } : {};
}

export function teaLinkParameters({ teaAction, teaIntent, teaCodes, buyerNeed }: DOMStringMap): Record<string, string> {
  if (!teaAction || !['form', 'telegram', 'catalog', 'quote', 'chat'].includes(teaAction)) return {};
  const params: Record<string, string> = { tea_action: teaAction, ...buyerNeedParameters(buyerNeed) };
  if (teaIntent && intents.includes(teaIntent)) params.intent = teaIntent;
  else if (teaAction === 'quote') params.intent = 'quote';
  if (teaCodes !== undefined) Object.assign(params, teaSelectionParameters(teaCodes ? teaCodes.split('.') : []));
  return params;
}
