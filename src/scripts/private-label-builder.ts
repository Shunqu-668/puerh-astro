import { BRIEF_KEY, DRAFT_KEY, BRIEF_LIMIT, DRAFT_TTL, SOURCE_PATH, CONTACT_PATH, TEXT_LIMITS, OPTIONS, buildSummary, validClock, type BriefFields } from './private-label-brief';

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
type Clock = { createdAt: string; expiresAt: string };

function mountBuilder(root: HTMLElement) {
  if (root.dataset.plbReady === 'true') return;
  const one = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const app = one<HTMLElement>('[data-plb-app]');
  const fields = [...root.querySelectorAll<Field>('[data-plb-field]')];
  const panels = [...root.querySelectorAll<HTMLFieldSetElement>('[data-plb-step]')];
  const progressButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-plb-go]')];
  const summary = one<HTMLTextAreaElement>('[data-plb-summary]');
  const error = one<HTMLElement>('[data-plb-error]');
  const status = one<HTMLElement>('[data-plb-status]');
  const previous = one<HTMLButtonElement>('[data-plb-prev]');
  const next = one<HTMLButtonElement>('[data-plb-next]');
  const send = one<HTMLButtonElement>('[data-plb-send]');
  const copy = one<HTMLButtonElement>('[data-plb-copy]');
  const staleNotice = one<HTMLElement>('[data-plb-summary-stale]');
  const transferError = one<HTMLElement>('[data-plb-transfer-error]');
  const resetConfirm = one<HTMLElement>('[data-plb-reset-confirm]');
  const storageNote = one<HTMLElement>('[data-plb-storage-note]');
  const nextLabels = ['Далее: чай и бюджет', 'Далее: упаковка', 'Далее: макет и материалы', 'Проверить текст запроса'];
  let step = 1;
  let clock: Clock | null = null;
  let expiryTimer: ReturnType<typeof setTimeout> | undefined;
  let storageAvailable = true;
  let summaryEdited = false;
  let reviewedFields = '';
  let needsReview = false;

  const values = (): BriefFields => Object.fromEntries(fields.map(field => [field.dataset.plbField!, field.value.trim()]));
  const fingerprint = () => JSON.stringify(values());
  const field = (key: string) => fields.find(control => control.dataset.plbField === key)!;
  const say = (text: string) => { status.textContent = text; };

  function unavailable() {
    storageAvailable = false;
    storageNote.textContent = 'В этой вкладке не удалось сохранить черновик. На последнем шаге скопируйте текст и вставьте его в форму связи.';
  }
  function removeSaved() {
    try { sessionStorage.removeItem(DRAFT_KEY); sessionStorage.removeItem(BRIEF_KEY); }
    catch { unavailable(); }
  }
  function expire() {
    if (!clock || Date.parse(clock.expiresAt) > Date.now()) return;
    removeSaved();
    clock = null;
    say('Срок сохранённого черновика истёк. Ответы остаются в открытой форме; при следующем изменении начнётся новый срок хранения.');
  }
  function startClock() {
    if (clock && validClock(clock)) return;
    const now = Date.now();
    clock = { createdAt: new Date(now).toISOString(), expiresAt: new Date(now + DRAFT_TTL).toISOString() };
    if (expiryTimer) clearTimeout(expiryTimer);
    expiryTimer = setTimeout(expire, DRAFT_TTL + 20);
  }
  function clearError() {
    error.hidden = true;
    error.textContent = '';
    for (const control of fields) control.removeAttribute('aria-invalid');
  }
  function showError(message: string, control?: Field) {
    error.textContent = message;
    error.hidden = false;
    if (control) { control.setAttribute('aria-invalid', 'true'); control.focus(); }
    else error.scrollIntoView({ block: 'nearest' });
  }
  function checkPanel(number: number): boolean {
    clearError();
    const controls = fields.filter(control => control.closest('[data-plb-step]')?.getAttribute('data-plb-step') === String(number));
    for (const control of controls) {
      const key = control.dataset.plbField!;
      if (control instanceof HTMLInputElement && control.type === 'number') {
        if (control.validity.badInput || (control.value && (!Number.isFinite(Number(control.value)) || Number(control.value) <= 0 || control.value.length > 18))) {
          showError('Укажите положительное число или оставьте поле пустым, если ещё не определились. Число может содержать до 18 знаков.', control);
          return false;
        }
      }
      if (TEXT_LIMITS[key] && control.value.length > TEXT_LIMITS[key]) {
        showError(`Сократите это поле до ${TEXT_LIMITS[key]} знаков. Ваш текст остаётся в поле.`, control);
        return false;
      }
    }
    if (number === 1 && field('quantity').value && !field('quantityUnit').value) {
      showError('Выберите, в чём указано количество, или оставьте количество пустым.', field('quantityUnit'));
      return false;
    }
    if (number === 2 && field('budget').value && !field('currency').value) {
      showError('Выберите валюту вашего бюджета или оставьте бюджет пустым.', field('currency'));
      return false;
    }
    return true;
  }
  function refreshCounter() {
    const size = summary.value.length;
    one<HTMLElement>('[data-plb-summary-count]').textContent = `${size} из ${BRIEF_LIMIT} знаков`;
    const invalid = !summary.value.trim() || size > BRIEF_LIMIT;
    summary.setAttribute('aria-invalid', String(invalid));
    send.disabled = invalid || needsReview;
    copy.disabled = !summary.value.trim();
    staleNotice.hidden = !needsReview;
    if (size > BRIEF_LIMIT) {
      error.textContent = `Сократите запрос до ${BRIEF_LIMIT} знаков. Текст сохранён в поле целиком; переход к отправке пока недоступен.`;
      error.hidden = false;
    }
  }
  function regenerate() {
    summary.value = buildSummary(values());
    summaryEdited = false;
    reviewedFields = fingerprint();
    needsReview = false;
    clearError();
    refreshCounter();
  }
  function saveDraft() {
    if (!storageAvailable) return;
    startClock();
    // Preserve the visible text on overflow, but never store a truncated payload.
    if (summary.value.length > BRIEF_LIMIT || fields.some(control => TEXT_LIMITS[control.dataset.plbField!] && control.value.length > TEXT_LIMITS[control.dataset.plbField!])) return;
    try {
      sessionStorage.removeItem(BRIEF_KEY);
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ version: 1, ...clock, sourcePath: SOURCE_PATH, step, fields: values(), summary: summary.value, summaryEdited, reviewedFields, needsReview }));
    } catch { unavailable(); }
  }
  function goTo(number: number, focus = true) {
    step = Math.max(1, Math.min(5, number));
    clearError();
    for (const panel of panels) panel.hidden = panel.dataset.plbStep !== String(step);
    progressButtons.forEach(button => {
      const active = Number(button.dataset.plbGo) === step;
      if (active) button.setAttribute('aria-current', 'step'); else button.removeAttribute('aria-current');
      button.setAttribute('aria-label', `Шаг ${button.dataset.plbGo}. ${button.textContent?.trim().replace(/^\d/, '').trim()}`);
    });
    one<HTMLElement>('[data-plb-progress]').textContent = `Шаг ${step} из 5: ${['формат и объём', 'чай и бюджет', 'упаковка', 'макет и материалы', 'проверка запроса'][step - 1]}`;
    previous.hidden = step === 1;
    next.hidden = step === 5;
    send.hidden = step !== 5;
    next.textContent = nextLabels[step - 1] || 'Далее';
    if (step === 5) {
      if (!summaryEdited) regenerate();
      else if (reviewedFields !== fingerprint()) needsReview = true;
      refreshCounter();
    }
    if (focus) panels[step - 1].querySelector<HTMLElement>('legend')?.focus();
  }
  function restore() {
    try {
      const saved = sessionStorage.getItem(DRAFT_KEY);
      if (!saved) return;
      if (saved.length > 12000) { removeSaved(); return; }
      const draft = JSON.parse(saved);
      if (draft?.version !== 1 || draft.sourcePath !== SOURCE_PATH || !validClock(draft) || !draft.fields || typeof draft.fields !== 'object' || typeof draft.summary !== 'string' || draft.summary.length > BRIEF_LIMIT) {
        removeSaved();
        say('Сохранённый черновик истёк или не может быть восстановлен. Можно начать новый запрос.');
        return;
      }
      for (const control of fields) {
        const key = control.dataset.plbField!;
        const value = draft.fields[key];
        if (typeof value !== 'string' || (TEXT_LIMITS[key] && value.length > TEXT_LIMITS[key]) || (control instanceof HTMLInputElement && control.type === 'number' && value.length > 18) || (key in OPTIONS && value && !(value in OPTIONS[key]))) { removeSaved(); return; }
      }
      for (const control of fields) control.value = draft.fields[control.dataset.plbField!];
      clock = { createdAt: draft.createdAt, expiresAt: draft.expiresAt };
      expiryTimer = setTimeout(expire, Math.max(1, Date.parse(clock.expiresAt) - Date.now() + 20));
      step = Number.isInteger(draft.step) && draft.step >= 1 && draft.step <= 5 ? draft.step : 1;
      summary.value = draft.summary;
      summaryEdited = draft.summaryEdited === true;
      reviewedFields = typeof draft.reviewedFields === 'string' ? draft.reviewedFields : '';
      needsReview = draft.needsReview === true;
      say('Восстановили черновик из этой вкладки. Проверьте ответы перед отправкой.');
    } catch {
      // Invalid JSON is not a storage outage; remove the unreadable draft when possible.
      try { sessionStorage.removeItem(DRAFT_KEY); sessionStorage.removeItem(BRIEF_KEY); }
      catch { unavailable(); }
    }
  }

  for (const control of fields) control.addEventListener('input', () => {
    clearError();
    transferError.hidden = true;
    if (summaryEdited) needsReview = reviewedFields !== fingerprint(); else regenerate();
    saveDraft();
  });
  summary.addEventListener('input', () => {
    summaryEdited = true;
    reviewedFields = fingerprint();
    needsReview = false;
    clearError();
    refreshCounter();
    saveDraft();
  });
  previous.addEventListener('click', () => { goTo(step - 1); saveDraft(); });
  next.addEventListener('click', () => { if (checkPanel(step)) { goTo(step + 1); saveDraft(); } });
  for (const button of progressButtons) button.addEventListener('click', () => {
    const target = Number(button.dataset.plbGo);
    if (target < step || checkPanel(step)) { goTo(target); saveDraft(); }
  });
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-plb-regenerate]')) button.addEventListener('click', () => { regenerate(); saveDraft(); summary.focus(); });
  one<HTMLButtonElement>('[data-plb-keep-summary]').addEventListener('click', () => {
    reviewedFields = fingerprint(); needsReview = false; refreshCounter(); saveDraft(); summary.focus();
  });
  copy.addEventListener('click', async () => {
    if (!summary.value.trim()) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(summary.value);
      say('Текст запроса скопирован. Сам запрос ещё не отправлен.');
    } catch {
      summary.focus(); summary.select();
      say('Текст выделен. Скопируйте его сочетанием клавиш или командой «Копировать» на телефоне. Запрос ещё не отправлен.');
    }
  });
  send.addEventListener('click', () => {
    for (let n = 1; n <= 4; n += 1) {
      goTo(n, false);
      if (!checkPanel(n)) { panels[n - 1].scrollIntoView({ block: 'nearest' }); return; }
    }
    goTo(5, false);
    if (needsReview || !summary.value.trim() || summary.value.length > BRIEF_LIMIT) { refreshCounter(); return; }
    startClock();
    const payload = { version: 1, ...clock, sourcePath: SOURCE_PATH, summary: summary.value.trim() };
    try {
      if (!storageAvailable) throw new Error('Storage unavailable');
      const serialized = JSON.stringify(payload);
      sessionStorage.setItem(BRIEF_KEY, serialized);
      if (sessionStorage.getItem(BRIEF_KEY) !== serialized) throw new Error('Storage write not retained');
      window.location.assign(CONTACT_PATH);
    } catch {
      unavailable(); transferError.hidden = false; summary.focus();
      say('Черновик не передан. Скопируйте текст и вставьте его в форму по ссылке.');
    }
  });
  one<HTMLButtonElement>('[data-plb-reset]').addEventListener('click', () => { resetConfirm.hidden = false; one<HTMLButtonElement>('[data-plb-reset-confirm-yes]').focus(); });
  one<HTMLButtonElement>('[data-plb-reset-cancel]').addEventListener('click', () => { resetConfirm.hidden = true; one<HTMLButtonElement>('[data-plb-reset]').focus(); });
  one<HTMLButtonElement>('[data-plb-reset-confirm-yes]').addEventListener('click', () => {
    removeSaved();
    if (expiryTimer) clearTimeout(expiryTimer);
    clock = null;
    for (const control of fields) control.value = '';
    summary.value = '';
    summaryEdited = false; reviewedFields = ''; needsReview = false;
    resetConfirm.hidden = true; transferError.hidden = true;
    goTo(1); say('Ответы и сохранённый черновик очищены. Запрос не отправлялся.');
  });
  root.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !resetConfirm.hidden) { resetConfirm.hidden = true; one<HTMLButtonElement>('[data-plb-reset]').focus(); }
  });
  window.addEventListener('pageshow', expire);
  restore();
  goTo(step, false);
  root.dataset.plbReady = 'true';
  app.hidden = false;
}

for (const root of document.querySelectorAll<HTMLElement>('[data-private-label-builder]')) mountBuilder(root);
