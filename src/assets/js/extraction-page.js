function compareResults(a, b, direction) {
  if (a === null || b === null) return (a === null) - (b === null);
  const diff = typeof a === 'string' ? a.localeCompare(b) : a - b;
  return direction === 'ascending' ? diff : -diff;
}

function initExtraction() {
  const reports = [...document.querySelectorAll('.report')];
  const links = [...document.querySelectorAll('.views a')];
  const search = document.getElementById('search'),
    status = document.getElementById('status');
  let active;
  function filter() {
    const query = search.value.trim().toLowerCase();
    const rows = [...active.querySelectorAll('tbody tr')];
    let count = 0;
    for (const row of rows) {
      row.hidden = !(row.dataset.name + ' ' + row.dataset.config).toLowerCase().includes(query);
      if (!row.hidden) count++;
    }
    active.querySelector('.empty').hidden = count > 0;
    status.textContent = count + ' of ' + rows.length + ' configurations';
    active.querySelector('.table-scroll').scrollTop = 0;
  }
  function sort(button, reset = false) {
    const th = button.parentElement;
    const key = button.dataset.sort;
    const current = reset ? null : th.getAttribute('aria-sort');
    const direction = current
      ? current === 'ascending'
        ? 'descending'
        : 'ascending'
      : button.dataset.default || 'ascending';
    const table = button.closest('table');
    const body = table.tBodies[0];
    const rows = [...body.rows];
    const value = (row) =>
      key === 'name'
        ? row.dataset.name
        : row.cells[key].hasAttribute('data-value')
          ? Number(row.cells[key].dataset.value)
          : null;
    rows.sort(
      (a, b) =>
        compareResults(value(a), value(b), direction) ||
        a.dataset.name.localeCompare(b.dataset.name) ||
        a.dataset.config.localeCompare(b.dataset.config)
    );
    const metric =
      key === 'name'
        ? table.querySelector('[data-rank-column]') || table.querySelector('[data-sort="1"]')
        : button;
    table.querySelector('[data-rank-column]')?.removeAttribute('data-rank-column');
    metric.dataset.rankColumn = '';
    for (const row of rows) {
      row.querySelector('.position').textContent =
        row.cells[metric.dataset.sort].dataset.rank || '—';
      body.append(row);
    }
    table.querySelector('[aria-sort]')?.removeAttribute('aria-sort');
    th.setAttribute('aria-sort', direction);
    table.closest('.table-scroll').scrollTop = 0;
  }
  function select() {
    active = reports.find((r) => r.id === location.hash.slice(1)) || reports[0];
    for (const report of reports) report.hidden = report !== active;
    for (const link of links) {
      if (link.hash === '#' + active.id) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    filter();
  }
  for (const button of document.querySelectorAll('[data-sort]')) {
    button.disabled = false;
    button.addEventListener('click', () => sort(button));
  }
  for (const link of links)
    link.addEventListener('click', (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (location.hash !== link.hash) history.pushState(null, '', link.hash);
      select();
    });
  window.addEventListener('hashchange', select);
  search.addEventListener('input', filter);
  document.getElementById('reset').addEventListener('click', () => {
    search.value = '';
    sort(active.querySelector('[data-sort="1"]'), true);
    active.querySelector('.table-scroll').scrollLeft = 0;
    filter();
  });
  document.getElementById('themeToggle').addEventListener('click', () => {
    const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('bench-theme', theme);
    } catch {}
  });
  select();
  document.body.dataset.enhanced = 'true';
}

if (typeof module === 'object') module.exports = { compareResults };
else initExtraction();
