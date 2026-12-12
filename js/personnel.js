/* Personnel schema v4: immutable assignment history and planned transfers. */

const SCHEMA_VERSION = 4;
const CATS = [
  {key:'auto', label:'Автоматична линия', short:'Автоматична', teams:['А','Б','В','Г']},
  {key:'manual', label:'Ръчна опаковка', short:'Ръчна', teams:['А','Б','В','Г']},
  {key:'stickers', label:'Стикери', short:'Стикери', teams:['1 смяна']}
];
const CAT_BY_KEY = Object.fromEntries(CATS.map(c=>[c.key,c]));
const MAIN_TEAMS = ['А','Б','В','Г'];

const DEFAULT_PERSONNEL_SETTINGS = {stickersStage1:4,stickersStage2:6};
let employees = [];
let personnelLoaded = false;
let settings = Object.assign({}, DEFAULT_PERSONNEL_SETTINGS);
let moveLog = [];
let activeFilter = 'all';
let searchTerm = '';
let toastTimer = null;

function deepClone(v){ return JSON.parse(JSON.stringify(v)); }
function localISODate(d=new Date()){ return ShiftSchedule.sofiaDate(d); }
function fmtDateBg(str){
  if(!str) return '—';
  const p=String(str).split('-');
  return p.length===3 ? `${p[2]}.${p[1]}.${p[0]}` : str;
}
function escapeHTML(value){
  return String(value ?? '').replace(/[&<>'"]/g, ch=>({
    '&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'
  }[ch]));
}
function teamClass(team){ return 'team-'+String(team).replaceAll(' ','_'); }
function catLabel(key){ return CAT_BY_KEY[key]?.label || key || '—'; }
const normalizeSettings = PersonnelModel.normalizeSettings;
const normalizeRole = PersonnelModel.normalizeRole;
const normalizeEmployee = PersonnelModel.normalizeEmployee;
function createDefaultData(){
  return {
    schemaVersion:SCHEMA_VERSION,
    employees:[],
    settings:deepClone(DEFAULT_PERSONNEL_SETTINGS),
    moveLog:[]
  };
}
function addLog(entry){
  moveLog.unshift(Object.assign({date:localISODate()},entry));
  moveLog=moveLog.slice(0,300);
}
function loadIncomingData(data, allowMigration){
  const src=HubDataValidation.validate('personnel',data);
  personnelLoaded = true;
  const version=Number(src.schemaVersion||1);

  // Preserve existing records and roles while normalizing teams.
  employees=src.employees.map(normalizeEmployee).filter(p=>p.id && p.name);
  settings=normalizeSettings(src.settings,employees);
  moveLog=Array.isArray(src.moveLog) ? src.moveLog : [];

  if(version < 3 && allowMigration){
    addLog({type:'migration',name:'Система',detail:'Стикери: 1 смяна · общи роли (schema v3)'});
  }
  return version !== SCHEMA_VERSION;
}

const SHIFT_LABELS = ShiftSchedule.LABELS;
const WEEKDAYS_SHORT = ['пн','вт','ср','чт','пт','сб','нд'];
function shiftCodeFor(team,dateObj){
  return ShiftSchedule.shiftCodeFor(team,dateObj);
}
function parseLocalDate(str){
  const [y,m,d]=str.split('-').map(Number);
  return new Date(y,m-1,d);
}

let personnelSaving = false;
const personnelDrafts = new Map();
if(typeof HubServer !== 'undefined') HubServer.guardUpdate?.({isBusy:() => personnelSaving,
  hasDraft:() => [...personnelDrafts.values()].some(draft => draft?.hasDraft())});
const sync = createFileSync({
  isBusy: () => personnelSaving || !!document.querySelector('.modal-backdrop.open'),
  dbName:'portfolio-personnel-fs-db',
  suggestedFileName:'personnel.json',
  localStorageKey:'portfolio-personnel-fallback',
  defaultData:createDefaultData,
  getData:()=>({schemaVersion:SCHEMA_VERSION,employees,settings,moveLog}),
  render:renderAll,
  onConnect:(data)=>{ loadIncomingData(data,true); },
  onRefresh:(data)=>{ loadIncomingData(data,false); },
  elements:{
    connDot:document.getElementById('connDot'),
    connText:document.getElementById('connText'),
    openFileBtn:document.getElementById('openFileBtn'),
    createFileBtn:document.getElementById('createFileBtn'),
    reconnectBtn:document.getElementById('reconnectBtn'),
    refreshBtn:document.getElementById('refreshBtn'),
    importFallback:document.getElementById('importFallback'),
    connNote:document.getElementById('connNote'),
    connRow:document.querySelector('#connPanel .conn-row')
  }
});

function activePeople(category=null,team=null,date=localISODate()){
  return employees.map(p=>PersonnelModel.assignmentAt(p,date)).filter(p=>p.active && (!category || p.category===category) && (!team || p.team===team));
}
function activeCount(category=null,team=null,date=localISODate()){ return activePeople(category,team,date).length; }
function inactiveCount(){ return employees.filter(p=>!p.active).length; }
function renderSummary(){
  const total=activeCount();
  const auto=activeCount('auto');
  const manual=activeCount('manual');
  const stickers=activeCount('stickers');
  const inactive=inactiveCount();
  const stage1Gap=Math.max(0,settings.stickersStage1-stickers);
  const stage2Gap=Math.max(0,settings.stickersStage2-stickers);

  document.getElementById('heroSub').textContent=`${total} активни • ${inactive} извън активния състав • броят се обновява автоматично`;

  const teamMinis=(cat,teams)=>teams.map(t=>`<span class="team-mini"><b>${escapeHTML(t.replace('Група ',''))}</b> ${activeCount(cat,t)}</span>`).join('');
  const html=[
    `<div class="summary-card hero-total">
      <div class="summary-kicker">Общо активни</div>
      <div class="summary-value">${total}</div>
      <div class="summary-label">Производствен състав</div>
      <div class="summary-meta">Само хората със статус „Активен състав“.</div>
    </div>`,
    `<div class="summary-card">
      <div class="summary-kicker">Участък</div><div class="summary-value">${auto}</div>
      <div class="summary-label">Автоматична линия</div>
      <div class="team-mini-row">${teamMinis('auto',MAIN_TEAMS)}</div>
    </div>`,
    `<div class="summary-card">
      <div class="summary-kicker">Участък</div><div class="summary-value">${manual}</div>
      <div class="summary-label">Ръчна опаковка</div>
      <div class="team-mini-row">${teamMinis('manual',MAIN_TEAMS)}</div>
    </div>`,
    `<div class="summary-card">
      <div class="summary-kicker">Участък</div><div class="summary-value">${stickers}</div>
      <div class="summary-label">Стикери</div>
      <div class="team-mini-row">${teamMinis('stickers',['1 смяна'])}</div>
      <div class="stage-progress">
        <div class="stage-line"><span>1-ви етап · ${settings.stickersStage1}</span><b class="${stage1Gap?'short':'ok'}">${stage1Gap?'−'+stage1Gap:'готово'}</b></div>
        <div class="stage-line"><span>2-ри етап · ${settings.stickersStage2}</span><b class="${stage2Gap?'short':'ok'}">${stage2Gap?'−'+stage2Gap:'готово'}</b></div>
      </div>
    </div>`,
    `<div class="summary-card">
      <div class="summary-kicker">Допълнителни</div><div class="summary-value">${inactive}</div>
      <div class="summary-label">Извън активния състав</div>
      <div class="summary-meta">ТР, преси, предизвестие, напуснал и други бележки. Записите се пазят и могат да се върнат в състава.</div>
    </div>`
  ].join('');
  document.getElementById('summaryGrid').innerHTML=html;
}

const todayDateInput=document.getElementById('todayDate');
todayDateInput.value=localISODate();
todayDateInput.addEventListener('change',renderToday);
function peopleLines(list){
  if(!list.length) return '<span>—</span>';
  return list.slice().sort(sortPeople).map(p=>`<span translate="no">${escapeHTML(p.name)}</span> <span style="opacity:.58">(${escapeHTML(p.role)})</span>`).join('<br>');
}
function renderToday(){
  const dateObj=parseLocalDate(todayDateInput.value||localISODate());
  const grid=document.getElementById('todayGrid');
  const openTeams=new Set(Array.from(grid.querySelectorAll('.today-card[open]'),card=>card.dataset.team));
  grid.innerHTML=MAIN_TEAMS.map(t=>{
    const code=shiftCodeFor(t,dateObj);
    const auto=activePeople('auto',t,todayDateInput.value||localISODate());
    const manual=activePeople('manual',t,todayDateInput.value||localISODate());
    return `<details class="today-card" data-team="${t}"${openTeams.has(t)?' open':''}>
      <summary>
        <div class="tt"><span class="badge ${teamClass(t)}">Екип ${t}</span><span class="badge shift-${code}">${SHIFT_LABELS[code]}</span></div>
        <div class="today-total"><strong>${auto.length+manual.length}</strong><span>души общо</span></div>
        <div class="today-counts"><span class="count-pill">Автоматична <b>${auto.length}</b></span><span class="count-pill">Ръчна <b>${manual.length}</b></span></div>
        <div class="today-details-hint">Състав по имена</div>
      </summary>
      <div class="names">
        <div class="names-group"><div class="names-title">Автоматична линия</div>${peopleLines(auto)}</div>
        <div class="names-group"><div class="names-title">Ръчна опаковка</div>${peopleLines(manual)}</div>
      </div>
    </details>`;
  }).join('');

  const stickers=activeCount('stickers','1 смяна',todayDateInput.value||localISODate());
  const stickersCode=shiftCodeFor('СТИКЕРИ',dateObj);
  document.getElementById('stickersNote').innerHTML=`<b>Стикери:</b> понеделник–петък · ${ShiftSchedule.STICKERS.hours}.
    <span class="badge ${stickersCode === 'Н' ? 'shift-Н' : 'team-1_смяна'}">${stickersCode === 'Н' ? 'Почивка' : '1 смяна'} — ${stickers} души</span>`;
}

const monthNames=['Януари','Февруари','Март','Април','Май','Юни','Юли','Август','Септември','Октомври','Ноември','Декември'];
const schedMonth=document.getElementById('schedMonth');
const schedYear=document.getElementById('schedYear');
schedMonth.innerHTML=monthNames.map((m,i)=>`<option value="${i}">${m}</option>`).join('');
const now=new Date();
schedMonth.value=now.getMonth();
const yearsList=[now.getFullYear()-1,now.getFullYear(),now.getFullYear()+1,now.getFullYear()+2];
schedYear.innerHTML=yearsList.map(y=>`<option value="${y}">${y}</option>`).join('');
schedYear.value=now.getFullYear();
schedMonth.addEventListener('change',renderSchedule);
schedYear.addEventListener('change',renderSchedule);
let scrolledToToday=false;
function renderSchedule(){
  const year=parseInt(schedYear.value,10);
  const month=parseInt(schedMonth.value,10);
  const days=new Date(year,month+1,0).getDate();
  const cols=`76px repeat(${days},31px)`;
  const todayISO=localISODate();
  const todayDay=todayISO.startsWith(`${year}-${String(month+1).padStart(2,'0')}-`)?Number(todayISO.slice(8)):0;
  let head=`<div class="schedule-line schedule-head" style="grid-template-columns:${cols}"><div></div>`;
  for(let d=1;d<=days;d++){
    const o=new Date(year,month,d); const wd=(o.getDay()+6)%7; const wk=wd>=5;
    head+=`<div class="schedule-day${wk?' weekend':''}${d===todayDay?' today" aria-current="date':''}"><b>${d}</b><span>${WEEKDAYS_SHORT[wd]}</span></div>`;
  }
  head+='</div>';
  const rows=[...MAIN_TEAMS,'СТИКЕРИ'].map(t=>{
    let s=`<div class="schedule-line" style="grid-template-columns:${cols}"><div class="schedule-team-label"><span class="badge ${teamClass(t)}">${t}</span></div>`;
    for(let d=1;d<=days;d++){
      const o=new Date(year,month,d); const wd=(o.getDay()+6)%7; const wk=wd>=5; const code=shiftCodeFor(t,o);
      // Stickers work a regular day shift: keep code 1 for data, show "Р".
      const regular=t===ShiftSchedule.STICKERS.team && code!=='Н';
      s+=`<div class="schedule-cell shift-${code}${wk?' weekend':''}${d===todayDay?' today':''}" title="${d}.${month+1}.${year} — ${regular?'Редовна смяна · '+ShiftSchedule.STICKERS.hours:SHIFT_LABELS[code]}">${regular?'Р':code}</div>`;
    }
    return s+'</div>';
  }).join('');
  document.getElementById('schedWrap').innerHTML=`<div class="schedule-shell">${head}${rows}</div>`;
  // Narrow screens: bring today into view once, without fighting later manual scrolling.
  const todayHead=document.querySelector('#schedWrap .schedule-day.today');
  if(todayHead && !scrolledToToday){
    const box=document.querySelector('.sched-scroll');
    box.scrollLeft=todayHead.offsetLeft-box.clientWidth/2;
    scrolledToToday=true;
  }
}

function roleRank(p){
  const list=PersonnelModel.DEFAULT_ROLES;
  const idx=list.indexOf(p.role);
  return idx===-1?99:idx;
}
function sortPeople(a,b){ return roleRank(a)-roleRank(b) || a.name.localeCompare(b.name,'bg'); }
function matchesSearch(p){
  if(!searchTerm) return true;
  const original = `${p.name} ${p.role} ${p.note} ${p.team} ${catLabel(p.category)}`;
  return `${original} ${HubI18n.t(original)}`.toLowerCase().includes(searchTerm);
}
const catFiltersEl=document.getElementById('catFilters');
function renderCatFilters(){
  const tabs=[
    {key:'all',label:`Всички активни · ${activeCount()}`},
    {key:'auto',label:`Автоматична · ${activeCount('auto')}`},
    {key:'manual',label:`Ръчна · ${activeCount('manual')}`},
    {key:'stickers',label:`Стикери · ${activeCount('stickers')}`},
    {key:'inactive',label:`Допълнителни · ${inactiveCount()}`}
  ];
  catFiltersEl.innerHTML=tabs.map(t=>`<button class="chip${activeFilter===t.key?' active':''}" data-filter="${t.key}">${t.label}</button>`).join('');
  catFiltersEl.querySelectorAll('.chip').forEach(btn=>btn.addEventListener('click',()=>{
    activeFilter=btn.dataset.filter; renderCatFilters(); renderPeople();
  }));
}
document.getElementById('searchInput').addEventListener('input',e=>{ searchTerm=e.target.value.trim().toLowerCase(); renderPeople(); });
function personRow(p){
  const pending=(p.transfers||[]).find(t=>t.effectiveDate>localISODate());
  const plan=pending?`<span class="badge transfer-badge"><span>Планирано</span> <span translate="no">${escapeHTML(fmtDateBg(pending.effectiveDate))} · ${escapeHTML(pending.team)}</span></span>`:'';
  const note=p.note?`<span class="badge note-badge" translate="no" title="${escapeHTML(p.note)}">${escapeHTML(p.note)}</span>`:'';
  return `<div class="person-row">
    <div class="person-meta"><div class="person-name" translate="no">${escapeHTML(p.name)}</div><div class="person-role">${escapeHTML(p.role||'Без зададена роля')}</div></div>
    <div class="person-tags">${plan}${note}<button class="edit-btn" data-edit-person="${escapeHTML(p.id)}">Промени</button></div>
  </div>`;
}
function renderCategoryBlock(catKey){
  const cat=CAT_BY_KEY[catKey];
  const teams=cat.teams;
  const cards=teams.map(team=>{
    let list=activePeople(catKey,team).filter(matchesSearch).sort(sortPeople);
    if(searchTerm && !list.length) return '';
    return `<div class="team-card">
      <div class="team-card-head"><div class="team-title"><span class="badge ${teamClass(team)}">${escapeHTML(team)}</span><span>${escapeHTML(cat.short)}</span></div><div class="team-total">${list.length}${searchTerm?' резултата':' души'}</div></div>
      <div class="person-list">${list.length?list.map(personRow).join(''):'<div class="empty">Няма хора.</div>'}</div>
    </div>`;
  }).join('');
  if(searchTerm && !cards) return '';
  const count=activePeople(catKey).filter(matchesSearch).length;
  return `<section class="category-block"><div class="category-heading"><h3>${escapeHTML(cat.label)}</h3><span>${count} ${searchTerm?'съвпадения':'активни'}</span></div><div class="team-board${teams.length===1?' single-team':''}">${cards}</div></section>`;
}
function renderInactive(){
  const list=employees.filter(p=>!p.active && matchesSearch(p)).sort((a,b)=>a.name.localeCompare(b.name,'bg'));
  if(!list.length) return '<div class="empty">Няма съвпадения.</div>';
  return `<section class="category-block">
    <div class="category-heading"><h3>Допълнителна информация</h3><span>${list.length} записа</span></div>
    <div class="inactive-board">${list.map(p=>`<div class="inactive-card">
      <div class="person-meta"><div class="person-name" translate="no">${escapeHTML(p.name)}</div><div class="person-role">${escapeHTML(catLabel(p.category))} · ${escapeHTML(p.team)}${p.role?' · '+escapeHTML(p.role):''}</div>
      <div class="person-tags"><span class="badge status-inactive">Извън състава</span>${p.note?`<span class="badge note-badge" translate="no">${escapeHTML(p.note)}</span>`:''}</div></div>
      <button class="edit-btn" data-edit-person="${escapeHTML(p.id)}">Промени</button>
    </div>`).join('')}</div>
  </section>`;
}
function renderPeople(){
  let html='';
  if(activeFilter==='inactive') html=renderInactive();
  else if(activeFilter==='all') html=CATS.map(c=>renderCategoryBlock(c.key)).join('');
  else html=renderCategoryBlock(activeFilter);
  document.getElementById('peopleWrap').innerHTML=html||'<div class="empty">Няма съвпадения.</div>';
  document.querySelectorAll('[data-edit-person]').forEach(btn=>btn.addEventListener('click',()=>openPersonModal(btn.dataset.editPerson)));
}

const personModal=document.getElementById('personModal');
const personForm=document.getElementById('personForm');
const personCategory=document.getElementById('personCategory');
const personTeam=document.getElementById('personTeam');
const personRole=document.getElementById('personRole');
const personNewRole=document.getElementById('personNewRole');
const NEW_ROLE='__new_role__';
personCategory.innerHTML=CATS.map(c=>`<option value="${c.key}">${escapeHTML(c.label)}</option>`).join('');
function populateTeams(preferred){
  const cat=CAT_BY_KEY[personCategory.value]||CATS[0];
  personTeam.innerHTML=cat.teams.map(t=>`<option value="${escapeHTML(t)}">${escapeHTML(t)}</option>`).join('');
  if(preferred && cat.teams.includes(preferred)) personTeam.value=preferred;
}
function populateRoles(preferred){
  const roles=PersonnelModel.roles(settings,employees);
  personRole.innerHTML=roles.map(r=>`<option value="${escapeHTML(r)}">${escapeHTML(r)}</option>`).join('')+`<option value="${NEW_ROLE}">+ Добави нова роля…</option>`;
  const normalized=normalizeRole(personCategory.value,preferred,roles);
  if(roles.includes(normalized)) personRole.value=normalized;
  if(preferred === NEW_ROLE) personRole.value=NEW_ROLE;
  updateNewRoleField();
}
function updateNewRoleField(){
  const adding=personRole.value === NEW_ROLE;
  document.getElementById('newRoleField').hidden=!adding;
  personNewRole.disabled=!adding;
  personNewRole.required=adding;
}
const transferPanel=document.getElementById('transferPanel');
const transferStart=document.getElementById('transferSearchStart');
const transferDate=document.getElementById('transferEffectiveDate');
const transferPlanned=document.getElementById('transferPlanned');
function transferImmediate(){ return !transferPlanned.checked; }
let editedPerson=null,editedPending=null,transferDirty=false,cancelPending=false;
if(typeof HubServer !== 'undefined') for(const id of ['personModal','settingsModal']) {
  const modal=document.getElementById(id);
  personnelDrafts.set(id,HubServer.formDraft?.(modal,{isOpen:()=>modal.classList.contains('open'),extra:()=>id==='personModal' && cancelPending}));
}
function uiText(text){ return typeof HubI18n==='undefined'?text:HubI18n.t(text); }
function needsTransfer(){
  if(!editedPerson) return false;
  const current=PersonnelModel.assignmentAt(editedPerson,localISODate());
  return current.category!==personCategory.value || current.team!==personTeam.value;
}
function renderTransfer(recommend=false){
  transferPanel.hidden=!editedPerson;
  const submit=personForm.querySelector('[type=submit]');
  if(!editedPerson){ submit.disabled=personnelSaving; return true; }
  const today=localISODate(),tomorrow=ShiftSchedule.addDays(today,1);
  const current=PersonnelModel.assignmentAt(editedPerson,today);
  const pending=(editedPerson.transfers||[]).find(t=>t.effectiveDate>today);
  document.getElementById('transferCurrent').textContent=uiText(catLabel(current.category))+' / '+current.team;
  document.getElementById('transferPending').textContent=cancelPending?uiText('Планираното преместване ще бъде отменено.'):pending?uiText('Планирано')+' · '+fmtDateBg(pending.effectiveDate)+' · '+uiText(catLabel(pending.category))+' / '+pending.team:'';
  document.getElementById('cancelTransferPlan').hidden=!pending || cancelPending;
  const immediate=transferImmediate(), minDate=immediate?today:tomorrow;
  transferStart.min=minDate; transferDate.min=minDate;
  let valid=true;
  const error=document.getElementById('transferError'); error.textContent='';
  document.getElementById('transferRecommendations').innerHTML='';
  document.getElementById('transferDays').innerHTML='';
  document.getElementById('transferWindow').textContent='';
  for(const id of ['transferBefore','transferAfter','transferDelta','transferRun','transferRest']) document.getElementById(id).textContent='—';
  const planning=needsTransfer() && !cancelPending;
  document.getElementById('transferPlannedField').hidden=cancelPending;
  document.getElementById('transferPlanDetails').hidden=immediate;
  transferStart.disabled=!planning||immediate; transferDate.disabled=!planning||immediate;
  if(planning&&immediate){ transferStart.value=today; transferDate.value=today; }
  if(planning){
    try{
      if(!transferStart.value || transferStart.value<minDate) throw new Error('Изберете бъдеща дата за активен човек.');
      const source={...editedPerson,active:document.getElementById('personActive').checked,transfers:(editedPerson.transfers||[]).filter(t=>immediate?t.effectiveDate<today:t.effectiveDate<=today)};
      const options=PersonnelModel.transferOptions(source,{category:personCategory.value,team:personTeam.value},transferStart.value);
      transferDate.max=ShiftSchedule.addDays(transferStart.value,31);
      if(recommend) transferDate.value=options.recommendedDate||transferStart.value;
      const row=options.candidates.find(t=>t.effectiveDate===transferDate.value);
      if(!row || transferDate.value<minDate) throw new Error('Изберете дата от периода за търсене.');
      valid=row.valid;
      if(!valid) error.textContent=uiText(row.reason==='inactive'?'Преместването е само за активен човек.':row.reason==='overlap'?'Смените се застъпват. Изберете друга дата.':'Преместването изисква почивен ден.');
      document.getElementById('transferWindow').textContent=uiText('Период за сравнение:')+' '+fmtDateBg(options.startDate)+' – '+fmtDateBg(options.endDate);
      for(const [id,value] of Object.entries({transferBefore:options.baselineDays,transferAfter:row.workingDays,transferDelta:row.delta>0?'+'+row.delta:row.delta,transferRun:row.longestRun,transferRest:row.restHours??'—'})) document.getElementById(id).textContent=String(value);
      const preferred=options.candidates.filter(t=>t.valid).sort((a,b)=>Number(b.effectiveDate===options.recommendedDate)-Number(a.effectiveDate===options.recommendedDate)||b.delta-a.delta||a.effectiveDate.localeCompare(b.effectiveDate)).slice(0,3);
      document.getElementById('transferRecommendations').innerHTML=preferred.length?preferred.map(t=>`<button type="button" class="chip" data-transfer-date="${t.effectiveDate}"><span>${t.effectiveDate===options.recommendedDate?'Препоръчана дата:':'Друга дата:'}</span> <span translate="no">${fmtDateBg(t.effectiveDate)} (${t.delta>0?'+':''}${t.delta})</span></button>`).join(''):'<span>Няма допустима дата в периода. Потърсете от по-късна дата.</span>';
      document.querySelectorAll('[data-transfer-date]').forEach(btn=>btn.addEventListener('click',()=>{transferDate.value=btn.dataset.transferDate;transferDirty=true;renderTransfer(false);}));
      const next={...source,transfers:[...source.transfers,{effectiveDate:row.effectiveDate,category:row.category,team:row.team}]};
      const label=(person,date)=>{const interval=PersonnelModel.scheduledInterval(person,date);return interval?(PersonnelModel.assignmentAt(person,date).category==='stickers'?ShiftSchedule.STICKERS.hours:ShiftSchedule.HOURS[interval.code]):uiText('Почивка');};
      document.getElementById('transferDays').innerHTML=Array.from({length:13},(_,n)=>{const date=ShiftSchedule.addDays(row.effectiveDate,n-6);return `<tr${date===row.effectiveDate?' class="transfer-effective"':''}><td translate="no">${fmtDateBg(date)}</td><td>${label(source,date)}</td><td>${label(next,date)}</td></tr>`;}).join('');
    }catch(problem){ valid=false; error.textContent=uiText(problem.message); }
  }
  if(!document.getElementById('personActive').checked && pending && !cancelPending){valid=false;error.textContent=uiText('Първо отменете планираното преместване.');}
  if(transferDirty && editedPending && editedPending.effectiveDate<=today){
    valid=false;error.textContent=uiText('Планираното преместване вече е в сила. Отворете актуалния запис.');
  }
  submit.disabled=!valid || personnelSaving;
  return valid;
}
personTeam.addEventListener('change',()=>{transferDirty=true;cancelPending=false;renderTransfer(true);});
transferPlanned.addEventListener('change',()=>{transferDirty=true;renderTransfer(true);});
transferStart.addEventListener('change',()=>{transferDirty=true;renderTransfer(true);});
transferDate.addEventListener('change',()=>{transferDirty=true;renderTransfer(false);});
document.getElementById('personActive').addEventListener('change',()=>renderTransfer(false));
document.getElementById('cancelTransferPlan').addEventListener('click',()=>{
  cancelPending=true;transferDirty=true;
  const current=PersonnelModel.assignmentAt(editedPerson,localISODate());
  personCategory.value=current.category;populateTeams(current.team);renderTransfer(false);
});
personRole.addEventListener('change',()=>{ updateNewRoleField(); if(personRole.value === NEW_ROLE) personNewRole.focus(); });
personCategory.addEventListener('change',()=>{
  const previousRole=personRole.value;
  populateTeams();
  populateRoles(previousRole);
  transferDirty=true; cancelPending=false; renderTransfer(true);
});
function openModal(el){ el.classList.add('open'); el.setAttribute('aria-hidden','false'); personnelDrafts.get(el.id)?.accept(); }
function closeModal(el){ if(personnelSaving) return; el.classList.remove('open'); el.setAttribute('aria-hidden','true'); }
document.querySelectorAll('[data-close-modal]').forEach(btn=>btn.addEventListener('click',()=>closeModal(document.getElementById(btn.dataset.closeModal))));
document.querySelectorAll('.modal-backdrop').forEach(modal=>modal.addEventListener('click',e=>{ if(e.target===modal) closeModal(modal); }));
document.addEventListener('keydown',e=>{ if(e.key==='Escape') document.querySelectorAll('.modal-backdrop.open').forEach(closeModal); });
function openPersonModal(id=''){
  const p=id?employees.find(x=>x.id===id):null;
  document.getElementById('personModalTitle').textContent=p?'Редакция на човек':'Нов човек';
  document.getElementById('personId').value=p?.id||'';
  document.getElementById('personName').value=p?.name||'';
  editedPerson=p?deepClone(p):null; transferDirty=false; cancelPending=false; transferPlanned.checked=true;
  const pending=(p?.transfers||[]).find(t=>t.effectiveDate>localISODate());
  editedPending=pending?{...pending}:null;
  const target=pending||(p?PersonnelModel.assignmentAt(p,localISODate()):null);
  personCategory.value=target?.category||'auto';
  personNewRole.value='';
  populateTeams(target?.team);
  populateRoles(p?.role||'');
  document.getElementById('personNote').value=p?.note||'';
  document.getElementById('personActive').checked=p ? p.active : true;
  document.getElementById('personError').textContent='';
  const tomorrow=ShiftSchedule.addDays(localISODate(),1);
  transferStart.value=pending && pending.effectiveDate>ShiftSchedule.addDays(tomorrow,31)?pending.effectiveDate:tomorrow;
  transferDate.value=pending?.effectiveDate||transferStart.value;
  renderTransfer(false);
  openModal(personModal);
  setTimeout(()=>document.getElementById('personName').focus(),0);
}
document.getElementById('addPersonBtn').addEventListener('click',()=>openPersonModal());
function nextEmployeeId(){
  const max=employees.reduce((m,p)=>Math.max(m,Number(String(p.id).match(/\d+/)?.[0]||0)),0);
  return `e${max+1}`;
}
function locationText(p){
  return `${catLabel(p.category)} / ${p.team} / ${p.active?'активен':'извън състава'}`;
}
async function saveWithFreshData(mutator){
  if(personnelSaving) return false;
  if(!sync.isReady){ showToast('Първо свържете валиден файл. Записът не е направен.'); return false; }
  personnelSaving = true;
  let before = deepClone({schemaVersion:SCHEMA_VERSION,employees,settings,moveLog});
  try {
    if(sync.fileHandle) await sync.refreshFromDisk({fresh:true});
    before = deepClone({schemaVersion:SCHEMA_VERSION,employees,settings,moveLog});
    await mutator();
    await sync.commitData();
    renderAll();
    return true;
  } catch(error) {
    loadIncomingData(before,false);
    renderAll();
    showToast(error.code === 'REPORT_CONFLICT' ? 'Съставът е променен от друг потребител. Опресни и опитай отново.' : 'Записът не е направен. Опитай отново.');
    return false;
  } finally { personnelSaving = false; }
}
personForm.addEventListener('submit',async e=>{
  e.preventDefault();
  if(personnelSaving) return;
  const id=document.getElementById('personId').value;
  const draft={
    name:document.getElementById('personName').value.trim(), category:personCategory.value, team:personTeam.value,
    role:normalizeRole(personCategory.value,personRole.value === NEW_ROLE ? personNewRole.value : personRole.value,PersonnelModel.roles(settings,employees)),
    note:document.getElementById('personNote').value.trim(), active:document.getElementById('personActive').checked
  };
  const errorEl=document.getElementById('personError'); errorEl.textContent='';
  if(!draft.name || personRole.value === NEW_ROLE && (!personNewRole.value.trim() || draft.role.length > 100)){ errorEl.textContent=uiText('Попълни име и избери роля / позиция.'); return; }
  if(id && !renderTransfer(false)) return;
  const planned=id && transferDirty && !cancelPending && needsTransfer() ? {effectiveDate:transferDate.value,category:draft.category,team:draft.team} : null;
  const button=personForm.querySelector('[type=submit]'); button.disabled=true;
  const saved=await saveWithFreshData(async()=>{
    if(id && transferDirty && editedPending && editedPending.effectiveDate<=localISODate()) throw new Error('stale transfer');
    const duplicate=employees.find(p=>p.id!==id && p.name.localeCompare(draft.name,'bg',{sensitivity:'base'})===0);
    if(duplicate) throw new Error('duplicate');
    if(!PersonnelModel.DEFAULT_ROLES.includes(draft.role)) settings=normalizeSettings({...settings,customRoles:[...(settings.customRoles||[]),draft.role]});
    if(id){
      const p=employees.find(x=>x.id===id);
      if(!p || JSON.stringify(p)!==JSON.stringify(editedPerson)) throw Object.assign(new Error('conflict'),{code:'REPORT_CONFLICT'});
      const before=deepClone(p);
      const next=transferDirty ? PersonnelModel.changeTransfer({...p,active:draft.active},planned,localISODate(),transferImmediate()) : p;
      if(!draft.active && (next.transfers||[]).some(t=>t.effectiveDate>localISODate())) throw new Error('pending');
      Object.assign(p,next,{name:draft.name,role:draft.role,note:draft.note,active:draft.active});
      addLog({type:'update',name:p.name,from:locationText(PersonnelModel.assignmentAt(before,localISODate())),to:locationText(PersonnelModel.assignmentAt(p,localISODate())),detail:planned?(transferImmediate()?'Незабавно преместване · ':'Планирано преместване · ')+planned.effectiveDate:cancelPending?'Отменено планирано преместване':p.note||''});
    }else{
      const p=Object.assign({id:nextEmployeeId()},draft); employees.push(p);
      addLog({type:'create',name:p.name,to:locationText(p),detail:p.note||''});
    }
  });
  if(!saved){ errorEl.textContent=uiText('Записът не е направен. Черновата остава във формата. Опресни и опитай отново.'); renderTransfer(false); return; }
  closeModal(personModal); showToast(id?'Промяната е записана.':'Човекът е добавен.');
});

const settingsModal=document.getElementById('settingsModal');
document.getElementById('settingsBtn').addEventListener('click',()=>{
  document.getElementById('stickersStage1').value=settings.stickersStage1;
  document.getElementById('stickersStage2').value=settings.stickersStage2;
  openModal(settingsModal);
});
document.getElementById('settingsForm').addEventListener('submit',async e=>{
  e.preventDefault();
  const stage1=Math.max(0,parseInt(document.getElementById('stickersStage1').value,10)||0);
  const stage2=Math.max(0,parseInt(document.getElementById('stickersStage2').value,10)||0);
  if(!await saveWithFreshData(async()=>{
    settings={...settings,stickersStage1:stage1,stickersStage2:stage2};
    addLog({type:'settings',name:'Стикери',detail:`Етап 1: ${stage1} души · Етап 2: ${stage2} души`});
  })) return;
  closeModal(settingsModal);
  showToast('Настройките са записани.');
});

function renderLog(){
  const el=document.getElementById('logList');
  if(!moveLog.length){ el.innerHTML='<div class="empty">Все още няма промени.</div>'; return; }
  el.innerHTML=moveLog.slice(0,60).map(m=>{
    const date=escapeHTML(fmtDateBg(m.date));
    if(m.type==='migration') return `<div class="log-item"><span class="log-date">${date}</span><span><b translate="no">${escapeHTML(m.name||'Система')}</b> — ${escapeHTML(m.detail||'Миграция')}</span></div>`;
    if(m.type==='settings') return `<div class="log-item"><span class="log-date">${date}</span><span><b>Настройки:</b> ${escapeHTML(m.detail||'')}</span></div>`;
    if(m.type==='create') return `<div class="log-item"><span class="log-date">${date}</span><span><b translate="no">${escapeHTML(m.name)}</b> — добавен → ${escapeHTML(m.to||'')}</span></div>`;
    if(m.type==='update') return `<div class="log-item"><span class="log-date">${date}</span><span><b translate="no">${escapeHTML(m.name)}</b>: ${escapeHTML(m.from||'')} → ${escapeHTML(m.to||'')}${m.detail?' · <span translate="no">'+escapeHTML(m.detail)+'</span>':''}</span></div>`;
    // Accept the legacy history shape: {date, name, from, to}.
    return `<div class="log-item"><span class="log-date">${date}</span><span><b translate="no">${escapeHTML(m.name||'')}</b>: ${escapeHTML(m.from||'')} → ${escapeHTML(m.to||'')}</span></div>`;
  }).join('');
}

function showToast(message){
  const el=document.getElementById('toast');
  el.textContent=message; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>el.classList.remove('show'),2200);
}

function renderAll(){
  document.getElementById('rosterEmptyState').hidden=personnelLoaded;
  document.getElementById('rosterDashboard').hidden=!personnelLoaded;
  if(!personnelLoaded) return;
  renderSummary();
  renderToday();
  renderCatFilters();
  renderPeople();
  renderSchedule();
  renderLog();
}

let renderedPersonnelDay=localISODate();
function refreshPersonnelDay(){
  const day=localISODate();
  if(day===renderedPersonnelDay || personnelSaving || document.querySelector('.modal-backdrop.open')) return;
  if(todayDateInput.value===renderedPersonnelDay) todayDateInput.value=day;
  renderedPersonnelDay=day; renderAll();
}
setInterval(refreshPersonnelDay,30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden) refreshPersonnelDay();});
document.addEventListener('keydown',e=>{
  const modal=document.querySelector('.modal-backdrop.open');
  if(e.key!=='Tab' || !modal) return;
  const fields=[...modal.querySelectorAll('button,input,select,[tabindex]')].filter(el=>!el.disabled && el.tabIndex>=0 && el.getClientRects().length);
  const first=fields[0],last=fields.at(-1);
  if(e.shiftKey && document.activeElement===first){e.preventDefault();last.focus();}
  else if(!e.shiftKey && document.activeElement===last){e.preventDefault();first.focus();}
});
sync.init();
