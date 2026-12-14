import { inquiryPayload } from './inquiry-payload';
import { currentPurchaseSource, clearPurchaseSource } from './article-source';
import { trackGoal, type FormError } from './analytics';
import { attemptFor, type InquiryAttempt } from './request-reference';
import { materialParameters } from './measurement-context';
import { setupOptions, showReceipt } from './inquiry-options';
import { teaSearchMatcher } from './tea-search';

const initialized = new WeakSet<HTMLFormElement>();
const sampleStorageKey = 'pdSelectedSamples';
const isLocalPreview = () => !['https://puerhdirect.ru', 'https://www.puerhdirect.ru'].includes(location.origin);

function setupInquiries() {
  document.querySelectorAll<HTMLFormElement>('form[data-inquiry-form]').forEach(form => {
    if (initialized.has(form)) return;
    initialized.add(form);
    const button = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    const success = form.querySelector<HTMLElement>('#form-success')!;
    const error = form.querySelector<HTMLElement>('#form-error')!;
    const preview = form.querySelector<HTMLElement>('#form-preview')!;
    const selectionError = form.querySelector<HTMLElement>('#selection-error');
    const boxes = [...form.querySelectorAll<HTMLInputElement>('.sample-card input[type="checkbox"]')];
    const counter = form.querySelector<HTMLElement>('#count');
    const selectedField = form.querySelector<HTMLInputElement>('[name="selected_samples"]');
    const originalButton = button.innerHTML;
    let pending = false;
    const startedAt = Date.now();
    let previousAttempt: InquiryAttempt | undefined;
    let started = false;
    const formType = boxes.length ? 'sample' : 'contact';
    const selected = () => boxes.filter(box => box.checked);
    const sampleLabel = (box: HTMLInputElement) => [box.dataset.product, box.dataset.year].filter(Boolean).join(' · ');
    const options = setupOptions(form, () => selected().map(sampleLabel));
    let validationQueued = false;
    form.addEventListener('invalid', () => {
      if (validationQueued) return;
      validationQueued = true;
      // Native constraint validation can flush microtasks between invalid fields.
      // Coalesce those fields into one failed submission attempt.
      window.setTimeout(() => {
        trackGoal('pd_form_error', { form: formType, error: 'validation' });
        validationQueued = false;
      }, 0);
    }, true);
    form.addEventListener('input', event => {
      const field = event.target as HTMLInputElement;
      if (!started && ['name', 'contact', 'email', 'message'].includes(field.name)) {
        started = true;
        trackGoal('pd_inquiry_start', { form: formType });
      }
    });
    const sampleSearch = form.querySelector<HTMLInputElement>('#sample-search');
    const sampleType = form.querySelector<HTMLSelectElement>('#sample-type');
    const onlySelectedButton = form.querySelector<HTMLButtonElement>('#sample-only-selected');
    const resetFilters = form.querySelector<HTMLButtonElement>('#sample-reset-filters');
    const showMore = form.querySelector<HTMLButtonElement>('#sample-show-more');
    const selectedList = form.querySelector<HTMLUListElement>('#sample-selected-list');
    let onlySelected = false;
    let visibleLimit = 12;
    function filterSamples() {
      if (!sampleSearch) return;
      const matches = teaSearchMatcher(sampleSearch.value);
      const matching = boxes.filter(box => {
        return matches(box.dataset.search || '') && (!sampleType?.value || box.dataset.type === sampleType.value) && (!onlySelected || box.checked);
      });
      // Keep a preselected product visible even when it is beyond the first batch.
      const visible = new Set(matching.filter((box, index) => index < visibleLimit || box.checked));
      boxes.forEach(box => { box.closest<HTMLElement>('.sample-card')!.hidden = !visible.has(box); });
      const empty = form.querySelector<HTMLElement>('#sample-empty')!;
      empty.classList.toggle('hidden', matching.length > 0);
      empty.textContent = onlySelected ? 'Пока ничего не выбрано. Вернитесь ко всем видам чая.' : 'Ничего не найдено. Измените или сбросьте фильтры.';
      form.querySelector<HTMLElement>('#sample-visible-count')!.textContent = `Показано: ${visible.size} из ${matching.length}`;
      if (showMore) {
        showMore.hidden = visible.size >= matching.length;
        showMore.textContent = `Показать ещё · осталось ${matching.length - visible.size}`;
      }
      if (resetFilters) resetFilters.hidden = !sampleSearch.value.trim() && !sampleType?.value && !onlySelected;
      onlySelectedButton?.setAttribute('aria-pressed', String(onlySelected));
    }
    function updateSamples() {
      const checked = selected();
      if (boxes.length && form.isConnected) {
        try {
          if (checked.length) sessionStorage.setItem(sampleStorageKey, JSON.stringify(checked.map(box => box.value)));
          else sessionStorage.removeItem(sampleStorageKey);
        } catch { /* Selection still works when browser storage is unavailable. */ }
      }
      if (counter) counter.textContent = String(checked.length);
      if (selectedField) selectedField.value = checked.map(box => box.value + ' — ' + sampleLabel(box)).join('\n');
      boxes.forEach(box => { box.disabled = !box.checked && checked.length >= 5; });
      if (checked.length) selectionError?.classList.add('hidden');
      if (selectedList) {
        selectedList.replaceChildren();
        checked.forEach((box, index) => {
          const row = document.createElement('li');
          const label = document.createElement('span');
          label.textContent = sampleLabel(box);
          const remove = document.createElement('button');
          remove.type = 'button';
          remove.textContent = '×';
          remove.setAttribute('aria-label', `Убрать: ${label.textContent}`);
          remove.addEventListener('click', () => {
            box.checked = false;
            updateSamples();
            const next = selectedList.querySelectorAll<HTMLButtonElement>('button');
            (next[Math.min(index, next.length - 1)] || onlySelectedButton)?.focus();
          });
          row.append(label, remove);
          selectedList.append(row);
        });
        form.querySelector<HTMLElement>('#sample-summary-empty')!.hidden = checked.length > 0;
        form.querySelector<HTMLElement>('#sample-limit-note')!.hidden = checked.length < 5;
      }
      filterSamples();
      options.refresh();
    }
    boxes.forEach(box => box.addEventListener('change', () => {
      updateSamples();
      if (box.checked) trackGoal('pd_sample_select', { form: 'sample', sku: box.value, selection: 'manual' });
    }));
    if (sampleSearch) {
      form.querySelector<HTMLElement>('#sample-search-control')!.hidden = false;
      form.querySelector<HTMLElement>('#sample-summary')!.hidden = false;
      const filterChanged = () => { visibleLimit = 12; filterSamples(); };
      sampleSearch.addEventListener('input', filterChanged);
      sampleSearch.addEventListener('keydown', event => { if (event.key === 'Enter') event.preventDefault(); });
      sampleType?.addEventListener('change', filterChanged);
      onlySelectedButton?.addEventListener('click', () => {
        onlySelected = !onlySelected;
        sampleSearch.value = '';
        if (sampleType) sampleType.value = '';
        filterChanged();
      });
      resetFilters?.addEventListener('click', () => {
        sampleSearch.value = '';
        if (sampleType) sampleType.value = '';
        onlySelected = false;
        filterChanged();
      });
      showMore?.addEventListener('click', () => { visibleLimit += 12; filterSamples(); });
      form.querySelector('.sample-continue')?.addEventListener('click', () => {
        form.querySelector<HTMLElement>('#sample-details')?.focus({ preventScroll: true });
      });
      form.addEventListener('reset', () => queueMicrotask(() => {
        onlySelected = false;
        visibleLimit = 12;
        updateSamples();
      }));
    }
    const params = new URLSearchParams(location.search);
    const product = params.getAll('product').length === 1 ? params.get('product') : null;
    let missedPreset = '';
    const contact = form.querySelector<HTMLInputElement>('[name="contact"]');
    const email = form.querySelector<HTMLInputElement>('[name="email"]');
    contact?.addEventListener('input', () => contact.setCustomValidity(''));
    email?.addEventListener('input', () => contact?.setCustomValidity(''));
    const name = form.querySelector<HTMLInputElement>('[name="name"]');
    name?.addEventListener('input', () => name.setCustomValidity(''));
    if (boxes.length) {
      try {
        const saved = JSON.parse(sessionStorage.getItem(sampleStorageKey) || '[]');
        if (Array.isArray(saved)) {
          const valid = [...new Set(saved.filter(slug => typeof slug === 'string' && boxes.some(box => box.value === slug)))].slice(0, 5);
          boxes.forEach(box => { box.checked = valid.includes(box.value); });
        }
      } catch { /* Ignore unavailable or malformed storage without blocking the form. */ }
      const chosenBox = boxes.find(box => box.value === product);
      if (chosenBox && !chosenBox.checked && selected().length < 5) {
        chosenBox.checked = true;
        options.refresh();
        trackGoal('pd_sample_select', { form: 'sample', sku: chosenBox.value, selection: 'preset' });
      } else if (chosenBox && !chosenBox.checked) missedPreset = sampleLabel(chosenBox);
    }
    updateSamples();
    if (missedPreset && selectionError) {
      selectionError.textContent = 'Уже выбрано пять позиций. Чтобы добавить «' + missedPreset + '», сначала уберите одну из них.';
      selectionError.classList.remove('hidden');
    }
    if (isLocalPreview()) {
      form.action = '#';
      preview.textContent = 'Локальный просмотр: форма проверяется без отправки. | 本地预览：表单可验证，不会发送真实询盘。';
      preview.classList.remove('hidden');
    }
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (pending) return;
      success.classList.add('hidden');
      error.classList.add('hidden');
      if (boxes.length && (selected().length < 1 || selected().length > 5)) {
        trackGoal('pd_form_error', { form: formType, error: 'selection' });
        if (selectionError) selectionError.textContent = 'Выберите от 1 до 5 образцов.';
        selectionError?.classList.remove('hidden');
        selectionError?.scrollIntoView({ block: 'center' });
        return;
      }
      if (contact) {
        contact.value = contact.value.trim();
        contact.setCustomValidity(contact.value || email?.value.trim() ? '' : 'Укажите телефон или email для ответа.');
        if (contact.type === 'tel' && contact.value) {
          const digits = contact.value.replace(/\D/g, '');
          if (!/^[+()\d\s.-]+$/.test(contact.value) || digits.length < 7 || digits.length > 15) {
            contact.setCustomValidity('Укажите номер телефона с кодом страны.');
          }
        }
      }
      if (name?.required) {
        name.value = name.value.trim();
        name.setCustomValidity(name.value ? '' : 'Укажите ваше имя.');
      }
      if (email) email.value = email.value.trim();
      if (!form.reportValidity()) return;
      if (isLocalPreview()) {
        preview.textContent = 'Форма заполнена корректно. В локальном просмотре запрос не отправляется. | 填写校验通过；本地预览未发送询盘。';
        preview.classList.remove('hidden');
        preview.focus();
        return;
      }
      pending = true;
      button.disabled = true;
      button.textContent = 'Отправка…';
      form.setAttribute('aria-busy', 'true');
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 25000);
      const articleSource = currentPurchaseSource();
      let requestRef: string | undefined;
      let failure: FormError = 'network';
      let feedback = 'Подтверждение не пришло.';
      let panel = error;
      form.inert = true;
      try {
        options.refresh();
        const body = inquiryPayload(form, startedAt, articleSource, materialParameters().material);
        previousAttempt = await attemptFor(body, previousAttempt);
        requestRef = previousAttempt.reference;
        body.set('Request reference', requestRef);
        const response = await fetch('/api/inquiry', {
          method: 'POST', body, signal: controller.signal, mode: 'same-origin',
          redirect: 'error', referrerPolicy: 'origin', credentials: 'omit',
        });
        if (!response.ok) {
          failure = 'server';
          if (response.status === 503) feedback = 'Не удалось отправить запрос. Свяжитесь с нами напрямую.';
          if (response.status === 504) feedback = 'Подтверждение задерживается. Сохраните номер запроса.';
          if (response.status === 429) feedback = 'Слишком много попыток. Попробуйте позже.';
          if ([400, 413, 415].includes(response.status)) feedback = 'Проверьте контактные данные и объём сообщения.';
          throw new Error('Submission rejected');
        }
        failure = 'response';
        const data = await response.json();
        if (data?.ok !== true || data.requestId !== requestRef ||
            (data.status !== 'accepted' && data.status !== 'delivered')) {
          throw new Error('Unconfirmed submission');
        }
        success.querySelector<HTMLElement>('[data-delivery-state]')!.textContent =
          data.status === 'delivered' ? 'Почтовый сервер PUERH DIRECT принял письмо.' : 'Почтовая служба приняла запрос к отправке.';
        trackGoal(formType === 'sample' ? 'pd_sample_success' : 'pd_inquiry_success', { form: formType, requestRef }, articleSource ?? null);
        showReceipt(success, requestRef);
        previousAttempt = undefined;
        if (form.isConnected) clearPurchaseSource();
        started = false;
        form.reset();
        options.reset();
        updateSamples();
        panel = success;
      } catch {
        if (controller.signal.aborted) feedback = 'Время ожидания истекло. Сохраните номер запроса.';
        trackGoal('pd_form_error', { form: formType, error: controller.signal.aborted ? 'timeout' : failure, requestRef });
        error.querySelector<HTMLElement>('[data-failure-state]')!.textContent = feedback;
        showReceipt(error, requestRef);
      } finally {
        window.clearTimeout(timeout);
        pending = false;
        button.disabled = false;
        button.innerHTML = originalButton;
        form.removeAttribute('aria-busy');
        form.inert = false;
        panel.classList.remove('hidden');
        panel.focus();
      }
    });
    // A failed script load must never fall back to an unvalidated native POST.
    form.querySelector<HTMLElement>('[data-loading-note]')!.hidden = true;
    button.disabled = false;
  });
}
setupInquiries();
document.addEventListener('astro:page-load', setupInquiries);
