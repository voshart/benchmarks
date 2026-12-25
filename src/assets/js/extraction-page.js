function compareResults(a, b, direction) {
  if (a === null || b === null) return (a === null) - (b === null);
  const diff = typeof a === 'string' ? a.localeCompare(b) : a - b;
  return direction === 'ascending' ? diff : -diff;
}

function initExtraction() {
  const reports = [...document.querySelectorAll('.report')];
  const picker = document.getElementById('report');
  const singles = document.getElementById('singles');
  const overview = document.getElementById('backToOverview');
  const profile = document.getElementById('speedProfile');
  function updateSpeed() {
    const measured = profile.value === 'measured';
    document.getElementById('estimateNote').hidden = measured;
    document.getElementById('measuredNote').hidden = !measured;
    // Both profiles use the same positive scale factor, so full-precision ordering is unchanged.
    for (const cell of document.querySelectorAll('[data-measured]')) {
      cell.querySelector('span').textContent = cell.dataset[profile.value];
    }
  }
  const search = document.getElementById('search'),
    status = document.getElementById('status');
  let active;
  function filter() {
    const query = search.value.trim().toLowerCase();
    const rows = [...active.querySelectorAll('tbody tr')];
    let count = 0;
    for (const row of rows) {
      row.hidden =
        (!query && !singles.checked && row.hasAttribute('data-single')) ||
        !(row.dataset.name + ' ' + row.dataset.config).toLowerCase().includes(query);
      if (!row.hidden) count++;
    }
    active.querySelector('.empty').hidden = count > 0;
    status.textContent =
      count + ' of ' + rows.length + (active.id === 'overview' ? ' tools' : ' configurations');
    document.getElementById('singleFilter').hidden = active.id !== 'overview';
    singles.disabled = !!query;
    document.getElementById('singleLabel').textContent = query
      ? 'Searching all tools'
      : 'Include single-test tools';
    active.querySelector('.table-scroll').scrollTop = 0;
  }
  function sort(button, reset = false) {
    const th = button.parentElement;
    const key = button.dataset.sort;
    if (
      active.id === 'overview' &&
      Number(key) > 2 &&
      !button.hasAttribute('data-resource') &&
      !singles.checked
    ) {
      singles.checked = true;
      filter();
    }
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
    const metric = button.hasAttribute('data-resource')
      ? table.querySelector('[data-sort="1"]')
      : key === 'name'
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
    picker.value = active.id;
    overview.hidden = active.id === 'overview';
    profile.hidden = active.id !== 'overview';
    if (location.hash === '#speedMethod') document.getElementById('speedMethod').open = true;
    filter();
  }
  for (const button of document.querySelectorAll('[data-sort]')) {
    button.disabled = false;
    button.addEventListener('click', () => sort(button));
  }
  function navigate(id) {
    history.pushState(null, '', '#' + id);
    select();
  }
  picker.addEventListener('change', () => navigate(picker.value));
  overview.addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate('overview');
    picker.focus();
  });
  singles.addEventListener('change', filter);
  profile.addEventListener('change', updateSpeed);
  document.querySelector('a[href="#speedMethod"]').addEventListener('click', () => {
    document.getElementById('speedMethod').open = true;
  });
  window.addEventListener('hashchange', select);
  search.addEventListener('input', filter);
  document.getElementById('reset').addEventListener('click', () => {
    search.value = '';
    singles.checked = false;
    profile.value = 'normalized';
    updateSpeed();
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
  updateSpeed();
  select();
  document.body.dataset.enhanced = 'true';
}

if (typeof module === 'object') module.exports = { compareResults };
else initExtraction();
