import { BRIEF_KEY, BRIEF_LIMIT, SOURCE_PATH, validClock } from './private-label-brief';

// A same-tab, short-lived brief is imported only into its explicit destination.
// Free text stays out of the URL, measurement context and hidden SKU fields.
export function importPrivateLabelBrief(form: HTMLFormElement, topic: string, product: string) {
  if (location.pathname !== '/contact/' || topic !== 'private-label' || product) return;
  const message = form.querySelector<HTMLTextAreaElement>('[name="message"]');
  const panel = form.querySelector<HTMLElement>('[data-private-label-brief]');
  const status = panel?.querySelector<HTMLElement>('[data-brief-status]');
  const pending = panel?.querySelector<HTMLElement>('[data-brief-pending]');
  const preview = panel?.querySelector<HTMLTextAreaElement>('[data-brief-preview]');
  const error = panel?.querySelector<HTMLElement>('[data-brief-error]');
  if (!message || !panel || !status || !pending || !preview || !error) return;
  let brief: unknown;
  const forget = () => { try { sessionStorage.removeItem(BRIEF_KEY); } catch { /* Optional storage. */ } };
  try { brief = JSON.parse(sessionStorage.getItem(BRIEF_KEY) || 'null'); }
  catch { forget(); return; }
  if (!brief) return;
  const value = brief as Record<string, unknown>;
  if (value.version !== 1 || value.sourcePath !== SOURCE_PATH || !validClock(brief) ||
      typeof value.summary !== 'string' || !value.summary.trim() || value.summary.length > BRIEF_LIMIT ||
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value.summary)) {
    forget(); return;
  }
  const summary = value.summary;
  panel.hidden = false;
  const apply = () => {
    const next = message.value.trim() ? `${message.value.trim()}\n\n${summary}` : summary;
    if (next.length > message.maxLength) {
      error.hidden = false;
      error.textContent = 'Всё описание не помещается в поле запроса. Сократите свой текст или перенесите нужные пункты из описания ниже. Ничего не было удалено.';
      return;
    }
    message.value = next;
    message.rows = Math.max(message.rows, 8);
    status.textContent = 'Описание из конструктора добавлено в запрос. Проверьте его и оставьте контакт для ответа. Запрос ещё не отправлен.';
    pending.hidden = true;
    error.hidden = true;
    forget();
  };
  if (!message.value.trim()) apply();
  else {
    status.textContent = 'У вас уже есть текст запроса. Можно добавить описание из конструктора или оставить свой текст.';
    preview.value = summary;
    pending.hidden = false;
  }
  panel.querySelector<HTMLButtonElement>('[data-brief-append]')?.addEventListener('click', () => { apply(); if (pending.hidden) message.focus(); });
  panel.querySelector<HTMLButtonElement>('[data-brief-dismiss]')?.addEventListener('click', () => { forget(); panel.hidden = true; });
}
