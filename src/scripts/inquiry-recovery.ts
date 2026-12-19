import { isRequestReference } from './request-reference';
import { showReceipt } from './inquiry-options';

type Kind = 'sample' | 'contact';
type AttemptMarker = { id: string; at: number };
const key = (kind: Kind) => 'pdUnconfirmed:' + kind;
const day = 86_400_000;

// Only an opaque reference and dispatch time. No text, contact, item or hash.
export function markSending(kind: Kind, id: string) {
  try { sessionStorage.setItem(key(kind), JSON.stringify({ id, at: Date.now() })); }
  catch { /* The current form still guards against repeated submissions. */ }
}
function readMarker(kind: Kind): AttemptMarker | undefined {
  try {
    const row = JSON.parse(sessionStorage.getItem(key(kind)) || 'null');
    if (isRequestReference(row?.id) && Number.isSafeInteger(row.at) &&
        Math.abs(Date.now() - row.at) <= day) return row;
    if (row) sessionStorage.removeItem(key(kind));
  } catch { /* Unavailable storage cannot block the form. */ }
}
export function forgetAttempt(kind: Kind, id: string) {
  try {
    if (readMarker(kind)?.id === id) sessionStorage.removeItem(key(kind));
  } catch { /* No storage. */ }
}

function summary(data: FormData, reference: string) {
  const rows = [
    ['Order type','Вид заказа'], ['Quote for','Что нужно'], ['Inquiry topic','Тема'],
    ['Items and quantities','Чай и количество'], ['Selected samples','Образцы'],
    ['Delivery','Доставка'], ['Destination','Куда отправить'], ['Postal code','Индекс'],
    ['Message','Комментарий'], ['Name','Имя'], ['Phone','Телефон'], ['email','Email'],
  ];
  const lines = ['Здравствуйте!', String(data.get('Request type') || 'Запрос'), 'Номер запроса: ' + reference];
  for (const [name,label] of rows) {
    const value = data.get(name);
    if (typeof value !== 'string' || !value) continue;
    const list = name === 'Selected samples' || name === 'Items and quantities';
    lines.push(label + (list ? ':\n' : ': ') + value);
  }
  return lines.join('\n');
}

export function setupRecovery(form: HTMLFormElement, kind: Kind, panel: HTMLElement, button: HTMLButtonElement, clearPrevious: () => void) {
  const copyArea = panel.querySelector<HTMLElement>('[data-recovery-copy]')!;
  const copy = panel.querySelector<HTMLButtonElement>('[data-copy-inquiry]')!;
  const text = panel.querySelector<HTMLTextAreaElement>('[data-summary-text]')!;
  const note = panel.querySelector<HTMLElement>('[data-summary-status]')!;
  const warning = panel.querySelector<HTMLElement>('[data-unconfirmed]')!;
  const retry = panel.querySelector<HTMLButtonElement>('[data-unlock]')!;
  const start = panel.querySelector<HTMLButtonElement>('[data-new-request]')!;
  const title = panel.querySelector<HTMLElement>('[data-failure-state]')!;
  let blocked: string | undefined;
  let generation = 0;
  let confirmedRetry: string | undefined;
  let restored: string | undefined;
  function resetCopy() {
    generation++;
    copy.onclick = null;
    note.textContent = '';
    text.value = '';
    text.hidden = true;
    copyArea.hidden = true;
  }
  function reset() {
    resetCopy();
    warning.hidden = true;
    blocked = undefined;
    restored = undefined;
    panel.classList.add('hidden');
  }
  function explain(reason: string, uncertain: boolean, ref?: string, data?: FormData) {
    resetCopy();
    title.textContent = reason;
    showReceipt(panel,ref);
    blocked = uncertain ? ref : undefined;
    warning.hidden = !blocked;
    button.disabled = !!blocked;
    if (data && ref) {
      copyArea.hidden = false;
      // Preserve exactly the version associated with this reference, only in memory.
      const version = generation;
      copy.onclick = async () => {
        const value = summary(data,ref);
        try {
          await navigator.clipboard.writeText(value);
          if (version !== generation) return;
          note.textContent = 'Запрос скопирован. Вставьте его в письмо, MAX или Telegram.';
          text.value = '';
          text.hidden = true;
        } catch {
          if (version !== generation) return;
          text.value = value;
          text.hidden = false;
          text.focus();
          text.select();
          note.textContent = 'Скопируйте выделенный текст вручную.';
        }
      };
    }
    panel.classList.remove('hidden');
  }
  function unlock(newRequest: boolean) {
    if (!blocked) return;
    forgetAttempt(kind,blocked);
    confirmedRetry = newRequest ? undefined : blocked;
    if (newRequest) clearPrevious();
    reset();
    button.disabled = false;
    if (newRequest) form.querySelector<HTMLInputElement>('[name="name"]')?.focus();
    else button.focus();
  }
  // Neither choice sends mail. The visitor still has to press Submit.
  retry.onclick = () => unlock(false);
  start.onclick = () => unlock(true);
  function restore() {
    const pending = readMarker(kind);
    if (pending && !blocked) {
      restored = pending.id;
      explain('У предыдущего запроса пока нет подтверждения. Сохраните номер.',true,pending.id);
    }
  }
  function resolved(id: string) {
    if (restored !== id) return false;
    reset();
    button.disabled = false;
    return true;
  }
  return { explain, restore, reset, resolved, blocked: () => !!blocked, takeRetry(ref:string) {
    const matches = confirmedRetry === ref;
    confirmedRetry = undefined;
    return matches;
  } };
}
