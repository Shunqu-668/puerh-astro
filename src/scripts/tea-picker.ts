import { teaKeys, teaLabels, teaSelectionLabel, whiteKeys } from './tea-selection';
import { trackTeaPicker } from './analytics';

const questions = {
  quote: 'Подскажите, пожалуйста, оптовые цены.',
  sample: 'Какие образцы можно заказать и сколько они стоят?',
  both: 'Подскажите, пожалуйста, оптовые цены и стоимость образцов.',
};
const catalogLabels = {
  puer: 'Смотреть пуэр', oolong: 'Подробнее об улунах', red: 'О красном чае',
  green: 'О зелёном чае', white: '', gaba: 'Смотреть ГАБА',
};
type Intent = keyof typeof questions;
type Tea = keyof typeof catalogLabels;

export function setupTeaPicker() {
  const panel = document.querySelector<HTMLDialogElement>('dialog.sl-picker');
  if (!panel?.showModal || panel.dataset.ready) return;
  const one = <T extends HTMLElement = HTMLElement>(sel: string) => panel.querySelector<T>(sel)!;
  const tile = (key: Tea) => document.querySelector<HTMLAnchorElement>(`.sl-tile[data-tea-trigger="${key}"]`)!;
  const request = one<HTMLAnchorElement>('.sl-request');
  const direct = one<HTMLAnchorElement>('.sl-draft');
  const browse = one<HTMLAnchorElement>('.sl-catalog');
  const header = one('#pick-title');
  const options = one('.sl-options');
  const telegram = document.querySelector<HTMLAnchorElement>('.sl-source a[href^="https://t.me/"]')!;
  const white = whiteKeys.map(key => one<HTMLInputElement>(`.sl-varieties input[value="${key}"]`));
  const inputs = teaKeys.map(key => {
    const row = document.createElement('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.value = key;
    const visual = document.createElement('span');
    const photo = tile(key).querySelector('img')!.cloneNode(false) as HTMLImageElement;
    photo.alt = '';
    visual.append(photo, teaSelectionLabel([key]));
    row.append(box, visual);
    options.append(row);
    return box;
  });

  function update(step: 'open' | 'add' | 'remove' | 'intent', changed?: string) {
    const intent = one<HTMLInputElement>('.sl-mode input:checked').value as Intent;
    const chosen = teaKeys.filter((_, i) => inputs[i].checked);
    const single = chosen.length === 1 ? chosen[0] : null;
    const includeWhite = chosen.includes('white');
    if (!includeWhite) white.forEach(input => input.checked = false);
    one('.sl-white').hidden = !includeWhite;
    const codes = [...chosen, ...whiteKeys.filter((_, i) => white[i].checked)];
    const packed = codes.join('.');
    const items = teaLabels(codes);
    const list = items.map((s,i) => i === 0 ? s : (i === items.length-1 ? ' и ' : ', ') + s).join('');
    const draft = 'Здравствуйте! ' + (list ? 'Ищу ' + list + '. ' : '') + questions[intent];
    header.textContent = single ? teaSelectionLabel([single]) : intent === 'sample' ? 'Чай на пробу' : 'Подбор чая';
    one('.sl-summary').textContent = draft;
    one('.sl-letter').hidden = !codes.length;

    // Only fixed public IDs cross the page boundary. A quote list is not a basket of SKUs.
    const search = new URLSearchParams({ entry: 'content', intent });
    if (packed) search.set('pick', packed);
    request.href = '/contact/?' + search + '#inquiry-form';
    const message = new URL(telegram.href);
    message.searchParams.set('text', draft);
    direct.href = message.href;
    const byName = intent !== 'quote' && chosen.length <= 1 && (!single || single === 'puer' || single === 'gaba');
    browse.hidden = !byName && (!single || !catalogLabels[single]);
    if (byName) {
      browse.href = '/sample/?entry=content&intent=' + intent;
      one('.sl-catalog span').textContent = single === 'gaba' ? 'Выбрать ГАБА по названию'
        : single === 'puer' ? 'Выбрать пуэр по названию' : 'Выбрать пуэр и ГАБА по названию';
    } else if (single && catalogLabels[single]) {
      browse.href = tile(single).getAttribute('href')!;
      one('.sl-catalog span').textContent = catalogLabels[single];
    }
    for (const link of [request, direct, browse]) {
      link.dataset.teaCodes = packed;
      link.dataset.teaIntent = intent;
    }
    trackTeaPicker(step, codes, intent, changed);
  }

  // The original anchors remain usable without JS, with modifier keys and in new tabs.
  for (const a of document.querySelectorAll<HTMLAnchorElement>(
    '[data-tea-trigger], .site-nav a[href="/sample/"], .site-footer a[href="/sample/"]'
  )) {
    a.dataset.teaTrigger ||= 'sample';
    a.setAttribute('aria-haspopup', 'dialog');
    a.addEventListener('click', e => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      const key = a.dataset.teaTrigger;
      const mode = key === 'sample' ? 'sample' : 'quote';
      one<HTMLInputElement>(`.sl-mode input[value="${mode}"]`).checked = true;
      inputs.forEach(input => input.checked = input.value === key);
      white.forEach(input => input.checked = false);
      panel.showModal();
      e.preventDefault();
      update('open', mode === 'quote' ? key : undefined);
      panel.scrollTop = 0;
      header.focus({ preventScroll: true });
    });
  }
  panel.addEventListener('change', event => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    if (input.type === 'radio') update('intent');
    else update(input.checked ? 'add' : 'remove', input.value);
  });
  one('.sl-close').addEventListener('click', () => panel.close());
  panel.addEventListener('click', e => {
    if (e.target !== panel) return;
    const r = panel.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) panel.close();
  });
  browse.addEventListener('click', () => {
    if (browse.getAttribute('href')?.startsWith('#')) panel.close();
  });
  panel.dataset.ready = 'true';
}
