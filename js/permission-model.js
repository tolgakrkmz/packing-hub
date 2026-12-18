/* One permission model for the account editor and server authorization. */
((root, factory) => {
  const model = factory();
  if (typeof module === 'object' && module.exports) module.exports = model;
  else root.HubPermissions = model;
})(typeof globalThis === 'object' ? globalThis : this, () => {
  const notifications = typeof module === 'object' && module.exports ? require('./notification-model.js') : globalThis.HubNotificationModel;
  const groups = [
    {title: 'Край на смяната', module: 'shift-closeout', view: 'canViewShiftCloseout', flags: {canViewShiftCloseout: 'Преглед на липсващите отчети за смяната'}},
    {title: 'Производство', module: 'production-log', view: 'canViewProduction', flags: {canViewProduction: 'Преглед на производството', canCreateProduction: 'Добавяне на производствени отчети', canEditProduction: 'Корекции и изтриване в производството', canManageProductionSettings: 'Промяна на производствената цел'}},
    {title: 'Престои', module: 'line-downtime', view: 'canViewDowntime', flags: {canViewDowntime: 'Преглед на престоите', canCreateDowntime: 'Добавяне на престои', canEditDowntime: 'Корекции и изтриване на престои', canManageDowntimeSettings: 'Управление на причините за престой'}},
    {title: 'Двойки', module: 'pair-targets', view: 'canViewPairs', flags: {canViewPairs: 'Преглед на двойките', canCreatePairs: 'Планиране и първи отчет на двойки', canEditPairs: 'Корекции на отчетени двойки', canLowerRaisedPairs: 'Намаляване на таргети след „Повиши таргетите“'}},
    {title: 'Персонал', module: 'personnel', view: 'canViewPersonnel', flags: {canViewPersonnel: 'Преглед на персонала', canManagePersonnel: 'Управление на персонала'}},
    {title: 'Инструкции', module: 'package-instructions', view: 'canViewInstructions', flags: {canViewInstructions: 'Преглед на инструкциите', canManageInstructions: 'Управление на инструкции и приложения'}},
    {title: 'Статистика', module: 'statistics', view: 'canViewStatistics', flags: {canViewStatistics: 'Преглед на статистиката'}},
    {title: 'Задачи', module: 'tasks', view: 'canViewTasks', flags: {canViewTasks: 'Преглед на „Задачи“', canAssignTasks: 'Може да възлага задачи', canReportTasks: 'Отчитане на собствени задачи', canManageTasks: 'Редакция, отмяна и повторно отваряне', canReviewTasks: 'Потвърждаване и връщане за работа'}},
    {title: 'Глобални проблеми', module: 'problems', view: 'canViewProblems', flags: {canViewProblems: 'Преглед на „Глобални проблеми“', canCreateProblems: 'Записване на проблеми и предложения', canManageProblems: 'Редакция и решаване на всички проблеми'}},
    {title: 'Грешни етикети', module: 'deleted-labels', view: 'canViewDeletedLabels', flags: {canViewDeletedLabels: 'Грешни етикети: преглед и добавяне на етикет със снимка', canManageDeletedLabels: 'Грешни етикети: отбелязване като изтрит и премахване'}},
    {title: 'Стена', module: 'wall', view: 'canViewWall', flags: {canViewWall: 'Преглед на „Стена“ и реакции', canPostWall: 'Публикации и коментари в „Стена“'}},
    // No view flag: rating the own team must never open the ratings report.
    {title: 'Оценки на екипа', flags: {canRateTeam: 'Бързи оценки на хората от собствения екип', canViewRatings: 'Справка за оценките на всички екипи'}},
    {title: 'Акаунти', module: 'accounts', view: 'canViewAccounts', flags: {canViewAccounts: 'Преглед на акаунтите и правата', canManageAccounts: 'Управление на акаунти и права'}},
    {title: 'Потребителска активност', module: 'activity-log', view: 'canViewActivity', flags: {canViewActivity: 'Преглед на потребителската активност'}},
    {title: 'Статус на системата', module: 'system-status', view: 'canViewSystemStatus', flags: {canViewSystemStatus: 'Преглед на статуса на системата', canBackupSystem: 'Създаване на архив'}},
    {title: 'Импорт / експорт', module: 'data-import', flags: {canImportData: 'Импорт на данни', canExportReports: 'Експорт на отчети'}},
    {title: 'Известия', module: 'notifications', view: 'canViewNotifications', flags: {canViewNotifications: 'Център за известия', ...Object.fromEntries(Object.values(notifications.types).map(type => [type.flag, type.label]))}},
    {title: 'Общи права за отчетите', flags: {canCreateReports: 'Добавяне на отчети', canEditReports: 'Корекции и изтриване на отчети'}}
  ];
  const keys = groups.flatMap(group => Object.keys(group.flags));
  const reports = {
    'production-log': {view: 'canViewProduction', create: 'canCreateProduction', edit: 'canEditProduction', settings: 'canManageProductionSettings'},
    'line-downtime': {view: 'canViewDowntime', create: 'canCreateDowntime', edit: 'canEditDowntime', settings: 'canManageDowntimeSettings'},
    'pair-targets': {view: 'canViewPairs', create: 'canCreatePairs', edit: 'canEditPairs'}
  };
  const shared = new Set(['canViewNotifications', ...Object.entries(notifications.types).filter(([key]) => key.startsWith('task')).map(([, type]) => type.flag), 'canExportReports', 'canViewProduction', 'canViewDowntime', 'canViewPairs', 'canViewInstructions', 'canViewProblems']);
  const creation = new Set(['canCreateReports', 'canCreateProblems', ...Object.values(reports).map(report => report.create)]);
  function initialRight(role, key) {
    if (key === 'canReportTasks') return false; // Inherited from the task profile below.
    if (role === 'admin' || shared.has(key)) return true;
    if (role === 'operator' && creation.has(key)) return true;
    return role === 'observer' && key === 'canViewStatistics';
  }
  const defaults = Object.fromEntries(['admin', 'operator', 'observer'].map(role => [role,
    Object.fromEntries(keys.map(key => [key, initialRight(role, key)]))
  ]));
  function permissionsFor(user) {
    const base = user && Object.hasOwn(defaults, user.role) ? defaults[user.role] : null;
    if (!base) return Object.fromEntries(keys.map(key => [key, false]));
    const overrides = user.permissionOverrides || user.permissions || {};
    const explicit = key => Object.hasOwn(overrides, key);
    const result = Object.fromEntries(keys.map(key => [key, explicit(key) ? overrides[key] === true : base[key]]));
    if (!explicit('canReportTasks')) result.canReportTasks = user.taskSupervisor === true;
    if (!explicit('canViewShiftCloseout')) result.canViewShiftCloseout = user.role === 'admin' || user.taskSupervisor === true;
    for (const key of ['canReceiveShiftCloseoutDue','canReceiveShiftCloseoutOverdue']) if (!explicit(key)) result[key] = user.role === 'admin' || user.taskSupervisor === true;
    // Only the shift lead plans pairs, so admins are not reminded unless granted in Accounts.
    if (!explicit('canReceiveShiftPairsMissing')) result.canReceiveShiftPairsMissing = user.taskSupervisor === true;
    // The wall is for shift leads only; any other account, admins included, needs an explicit grant in Accounts.
    for (const key of ['canViewWall','canPostWall','canReceiveWallPosts']) if (!explicit(key)) result[key] = user.taskSupervisor === true;
    // Shift leads put labels for deletion; other accounts need a grant in Accounts.
    if (!explicit('canViewDeletedLabels')) result.canViewDeletedLabels = user.role === 'admin' || user.taskSupervisor === true;
    // Only those who delete labels are reminded about the forgotten ones.
    if (!explicit('canReceiveDeletedLabelOverdue')) result.canReceiveDeletedLabelOverdue = result.canManageDeletedLabels;
    if (!explicit('canRateTeam')) result.canRateTeam = user.taskSupervisor === true;
    for (const report of Object.values(reports)) {
      for (const [action, legacy] of [['create', 'canCreateReports'], ['edit', 'canEditReports']]) {
        if (!explicit(report[action])) result[report[action]] = result[legacy];
      }
      if (report.settings && !explicit(report.settings)) result[report.settings] = base[report.settings] && result.canEditReports;
    }
    for (const group of groups.filter(group => group.view)) {
      const actions = Object.keys(group.flags).filter(key => key !== group.view);
      const imports = ['production-log', 'line-downtime', 'pair-targets', 'personnel', 'package-instructions'].includes(group.module) && result.canImportData;
      if (!explicit(group.view)) result[group.view] ||= imports || actions.some(key => result[key]);
      if (!result[group.view]) for (const key of actions) result[key] = false;
    }
    return result;
  }
  function canViewModule(user, name) {
    const rights = permissionsFor(user);
    if (name === 'data-import') return rights.canImportData || rights.canExportReports;
    if (name === 'quick-questions') return rights.canViewStatistics;
    if (name === 'report-history') return Object.values(reports).some(report => rights[report.view] && rights[report.edit]);
    if (name === 'admin-panel') return ['canViewAccounts', 'canViewActivity', 'canViewSystemStatus', 'canImportData', ...Object.values(reports).map(report => report.edit)].some(key => rights[key]) || rights.canExportReports && (user?.role === 'admin' || (user?.permissionOverrides || user?.permissions || {}).canExportReports === true);
    const group = groups.find(group => group.module === name);
    return !!group?.view && rights[group.view];
  }
  return {groups, keys, defaults, reports, permissionsFor, canViewModule};
});
