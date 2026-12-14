import { catalogAssistance, teaSearchMatcher } from './tea-search';

const initialized = new WeakSet<HTMLElement>();
function setupCatalog() {
  document.querySelectorAll<HTMLElement>('[data-catalog-browser]').forEach(root => {
    if (initialized.has(root)) return;
    initialized.add(root);
    const form = root.querySelector<HTMLFormElement>('form')!;
    const query = form.querySelector<HTMLInputElement>('[name="q"]')!;
    const type = form.querySelector<HTMLSelectElement>('[name="type"]');
    const shape = form.querySelector<HTMLSelectElement>('[name="shape"]')!;
    const sort = root.querySelector<HTMLSelectElement>('[name="sort"]')!;
    const grid = root.querySelector<HTMLElement>('.catalog-grid')!;
    const items = [...root.querySelectorAll<HTMLElement>('[data-catalog-item]')];
    const count = root.querySelector<HTMLElement>('[data-result-count]')!;
    const reset = root.querySelector<HTMLButtonElement>('[data-reset-filters]')!;
    const empty = root.querySelector<HTMLElement>('.catalog-empty')!;
    const emptyTitle = empty.querySelector('h2')!;
    const emptyHint = empty.querySelector('p')!;
    const categoryLink = empty.querySelector<HTMLAnchorElement>('[data-service-page]')!;
    const inquiryLink = empty.querySelector<HTMLAnchorElement>('[data-service-quote]')!;
    const defaultTitle = emptyTitle.textContent;
    const defaultHint = emptyHint.textContent;
    const defaultAction = inquiryLink.textContent;
    const defaultHref = inquiryLink.href;
    const toggle = root.querySelector<HTMLButtonElement>('[data-toggle-filters]')!;
    function expandFilters(expanded: boolean) {
      root.dataset.filtersExpanded = String(expanded);
      toggle.setAttribute('aria-expanded', String(expanded));
      toggle.textContent = expanded ? 'Скрыть фильтры' : 'Фильтры и порядок';
    }
    toggle.addEventListener('click', () => expandFilters(root.dataset.filtersExpanded !== 'true'));
    function apply(writeUrl = true) {
      const matches = teaSearchMatcher(query.value);
      let found = 0;
      items.forEach(item => {
        const match = (!type?.value || item.dataset.kind === type.value) &&
          (!shape.value || item.dataset.shape === shape.value) &&
          matches(item.dataset.search || '');
        item.hidden = !match;
        if (match) found++;
      });
      count.textContent = String(found);
      empty.hidden = found > 0;
      if (!found) {
        const service = catalogAssistance(query.value);
        categoryLink.hidden = !service;
        if (service) categoryLink.href = service.page;
        else categoryLink.removeAttribute('href');
        categoryLink.textContent = service ? service.label + ' →' : '';
        emptyTitle.textContent = service ? 'Подберём по запросу' : defaultTitle;
        emptyHint.textContent = service?.hint || defaultHint;
        inquiryLink.textContent = service?.action || defaultAction;
        inquiryLink.href = service
          ? '/contact/?topic=' + service.topic + '&intent=quote&entry=catalog#inquiry-form'
          : defaultHref;
      }
      reset.hidden = !query.value && !type?.value && !shape.value && !sort.value;
      const ordered = [...items];
      if (sort.value) {
        const [key, direction] = sort.value.split('-');
        ordered.sort((a, b) => {
          const left = a.dataset[key];
          const right = b.dataset[key];
          if (left === undefined || right === undefined) return Number(left === undefined) - Number(right === undefined);
          return (Number(left) - Number(right)) * (direction === 'desc' ? -1 : 1);
        });
      }
      ordered.forEach(item => grid.append(item));
      if (writeUrl) {
        const url = new URL(location.href);
        for (const [name, value] of [['q', query.value.trim()], ['type', type?.value || ''], ['shape', shape.value], ['sort', sort.value]]) {
          if (value) url.searchParams.set(name, value);
          else url.searchParams.delete(name);
        }
        history.replaceState(history.state, '', url);
      }
    }
    function readUrl() {
      const params = new URLSearchParams(location.search);
      query.value = params.get('q') || '';
      if (type) {
        const requestedType = params.get('type') || '';
        type.value = Array.from(type.options).some(option => option.value === requestedType) ? requestedType : '';
      }
      const requestedShape = params.get('shape') || '';
      shape.value = Array.from(shape.options).some(option => option.value === requestedShape) ? requestedShape : '';
      sort.value = ['year-desc', 'year-asc', 'weight-asc', 'weight-desc'].includes(params.get('sort') || '') ? params.get('sort')! : '';
      apply(false);
    }
    form.hidden = false;
    root.querySelector<HTMLElement>('.catalog-sort')!.hidden = false;
    sort.addEventListener('change', () => apply());
    form.addEventListener('submit', event => { event.preventDefault(); apply(); });
    query.addEventListener('input', () => apply());
    form.addEventListener('change', () => apply());
    reset.addEventListener('click', () => { form.reset(); sort.value = ''; apply(); query.focus(); });
    readUrl();
    expandFilters(Boolean(type?.value || shape.value || sort.value));
    // Measurements start from the restored, filtered DOM rather than the SSR
    // defaults. The marker also covers analytics loading after this event.
    root.dataset.catalogReady = 'true';
    root.dispatchEvent(new Event('pd:catalog-ready'));
  });
}
setupCatalog();
document.addEventListener('astro:page-load', setupCatalog);
