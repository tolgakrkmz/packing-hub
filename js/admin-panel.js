(() => {
  if (typeof HubServer === 'undefined' || !HubServer.canViewModule('admin-panel')) {
    document.getElementById('adminPanelMessage').textContent = 'Админ панелът изисква право за поне един от неговите модули.';
    return;
  }
  for (const card of document.querySelectorAll('[data-module]')) card.hidden = !HubServer.canViewModule(card.dataset.module);
  const canImport = HubServer.can('canImportData'), canExport = HubServer.can('canExportReports');
  const transfer = document.getElementById('adminTransfer');
  transfer.hidden = !canImport && !canExport;
  const module = new URLSearchParams(location.search).get('module');
  if (['production-log','line-downtime','pair-targets'].includes(module)) {
    transfer.href = '/data-import?module=' + module;
    document.querySelector('[data-module=report-history]').href = '/report-history?module=' + module;
  }
  if (!canImport || !canExport) document.getElementById('adminTransferDescription').textContent = canImport ? 'Добавяне и проверка на данни.' : 'Сваляне на текущите отчети.';
  if (HubServer.user.role === 'admin') {
    const section = document.getElementById('adminAppearance'), select = document.getElementById('seasonMode'), status = document.getElementById('seasonStatus');
    const add = (value, text) => select.append(Object.assign(document.createElement('option'), {value, textContent: text}));
    const today = HubSeasons.active('auto');
    add('auto', 'Автоматично по дати' + ' (сега: ' + (today ? today.name : 'обикновен екран') + ')');
    add('standard', 'Винаги обикновен екран');
    for (const season of HubSeasons.list) add(season.id, 'Показвай винаги: ' + season.name);
    const render = mode => {
      const current = HubSeasons.active(mode);
      select.value = mode;
      document.getElementById('seasonList').replaceChildren(...HubSeasons.list.map(season => {
        const item = document.createElement('li');
        item.textContent = season.icon + ' ' + season.name + ' — ' + HubSeasons.dates(season) + (season.hint ? ' (' + season.hint + ')' : '') + (season === current ? ' · включен сега' : '');
        return item;
      }));
    };
    HubServer.json('/api/appearance').then(data => { render(data.mode); section.hidden = false; }).catch(() => {});
    document.getElementById('seasonSave').addEventListener('click', async () => {
      try {
        const data = await HubServer.send('/api/appearance', 'PUT', {mode: select.value});
        try { localStorage.setItem('package-hub-season-mode', data.mode); } catch { /* cache only */ }
        render(data.mode);
        status.textContent = 'Запазено. Другите устройства го виждат при следващото отваряне.';
      } catch (error) { status.textContent = error.message; }
    });
  }
  document.getElementById('adminModules').hidden = false;
})();
