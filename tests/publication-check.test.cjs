const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {fixtures,approvedAssets,inspect,privateTokens,checkSnapshot,commitsForPush} = require('../scripts/check-publication.cjs');
const root = path.resolve(__dirname,'..');
const git = (cwd,args) => execFileSync('git',args,{cwd,stdio:['pipe','pipe','pipe']}).toString('utf8').trim();
function repo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'publication-guard-'));
  git(dir,['init','-b','main']);
  git(dir,['config','user.name','Demo Tester']);
  git(dir,['config','user.email','demo@example.invalid']);
  return dir;
}
test('only unchanged, reviewed demo fixtures are accepted',() => {
  for(const file of Object.keys(fixtures)) {
    const content = fs.readFileSync(path.join(root,file));
    assert.doesNotThrow(() => inspect(file,content));
    assert.throws(() => inspect(file,Buffer.concat([content,Buffer.from(' ')])),/fixture has changed/);
  }
});
test('only the exact reviewed logo, README badges and PNG exports are approved; arbitrary images and SVG changes are blocked',() => {
  const file = 'assets/package-hub-mark.svg';
  assert.deepEqual(Object.keys(approvedAssets), ['assets/readme-badges.svg', file, 'assets/package-hub-icon-180.png', 'assets/package-hub-icon-192.png', 'assets/package-hub-icon-512.png']);
  const content = fs.readFileSync(path.join(root,file));
  assert.doesNotThrow(() => inspect(file,content));
  for(const other of ['assets/other.svg','assets/package-hub-mark.png','assets/private/logo.svg','js/logo.svg']) assert.throws(() => inspect(other,content),/Unapproved/);
  assert.throws(() => inspect(file,content,[],'120000'),/Unapproved/);
  // Pinning rejects every altered source, including executable or resource-loading SVG.
  for(const addition of ['<script>alert(1)</script>', '<rect onload="alert(1)"/>', '<foreignObject/>', '<image href="https://example.invalid/image.png"/>', '<use href="data:image/svg+xml,example"/>', '<style>rect{fill:url(https://example.invalid/image.svg)}</style>', '<!DOCTYPE svg [<!ENTITY source SYSTEM "file:///example">]>']) {
    const altered = Buffer.from(content.toString('utf8').replace('</svg>', addition + '</svg>'));
    assert.throws(() => inspect(file,altered),/static asset has changed/);
  }
  assert.throws(() => inspect(file,Buffer.concat([content,Buffer.from(' ')])),/static asset has changed/);
  const restricted = 'Synthetic Restricted Example';
  assert.throws(() => inspect(file,content,[path.basename(file).toLowerCase()]),/Private source/);
  assert.throws(() => inspect(file,Buffer.from(restricted)),error => !error.message.includes(restricted));
});
test('README badges require the exact reviewed SVG and regular file mode', () => {
  const file = 'assets/readme-badges.svg', content = fs.readFileSync(path.join(root, file));
  assert.doesNotThrow(() => inspect(file, content));
  assert.throws(() => inspect(file, content, [], '120000'), /Unapproved/);
  assert.throws(() => inspect('assets/private-badges.svg', content), /Unapproved/);
  assert.throws(() => inspect(file, Buffer.concat([content, Buffer.from(' ')])), /static asset has changed/);
  const restricted = 'Synthetic Restricted Example';
  assert.throws(() => inspect(file, content, ['vanilla javascript']), /Private source/);
  assert.throws(() => inspect(file, Buffer.from(restricted)), error => !error.message.includes(restricted));
});
test('PNG approval requires the reviewed bytes and regular file mode; hidden additions and arbitrary binary files are blocked', () => {
  for (const size of [180, 192, 512]) {
    const file = `assets/package-hub-icon-${size}.png`, content = fs.readFileSync(path.join(root, file));
    assert.doesNotThrow(() => inspect(file, content));
    assert.throws(() => inspect(file, content, [], '120000'), /Unapproved/);
    assert.throws(() => inspect(file, content, [path.basename(file).toLowerCase()]), /Private source/);
    const altered = Buffer.from(content); altered[altered.length - 1] ^= 1;
    assert.throws(() => inspect(file, altered), /static asset has changed/);
    assert.throws(() => inspect(file, Buffer.concat([content, Buffer.from('Synthetic Restricted Example')])), /static asset has changed/);
    for (const other of ['assets/photo.png', 'assets/package-hub-icon-256.png', 'data/logo.png', 'js/logo.js']) {
      assert.throws(() => inspect(other, content), /Unapproved|Binary/);
    }
  }
});
test('documents, backups, unknown data files and symlinks are blocked',() => {
  for(const file of ['data/personnel-copy.json','data/profiles/company.pdf','backup/report.json','private/config.js','js/archive.zip']) {
    assert.throws(() => inspect(file,Buffer.from('synthetic test')),/Unapproved/);
  }
  assert.throws(() => inspect('js/example.js',Buffer.from('synthetic'),[],'120000'),/Unapproved/);
  assert.throws(() => inspect('js/example.js',Buffer.from([0,1,2])),/Binary/);
});
test('server source and named deployment files are allowed but databases, environment files and deployment backups are blocked',() => {
  for(const file of ['server/server.cjs','Dockerfile','compose.yaml','.dockerignore','scripts/auto-update.sh','scripts/install-auto-update.sh','scripts/package-hub-auto-update.service','scripts/package-hub-auto-update.timer']) assert.doesNotThrow(() => inspect(file,Buffer.from('Reviewed source')));
  for(const file of ['server/hub.sqlite','server/hub.db','server/.env','.env','compose-private.yaml','server-state/backup.sqlite','scripts/private-update.sh','scripts/private-update.service']) assert.throws(() => inspect(file,Buffer.from('Synthetic local data')),/Unapproved/);
  const restricted = 'Synthetic Restricted Example';
  for(const file of ['server/server.cjs','Dockerfile','compose.yaml']) assert.throws(() => inspect(file,Buffer.from(restricted),[restricted.toLowerCase()]),/Private source/);
});
test('only named backup service sources are allowed; host configuration and archives remain blocked', () => {
  for (const file of ['server/backups.cjs', 'server/backup-cli.cjs', 'server/restore.cjs', 'server/restore-cli.cjs', 'scripts/backup.sh', 'scripts/install-backups.sh', 'scripts/restore-rehearsal.sh', 'scripts/package-hub-backup.service', 'scripts/package-hub-backup.timer']) assert.doesNotThrow(() => inspect(file, Buffer.from('Reviewed source')));
  for (const file of ['scripts/package-hub-backup.conf', 'scripts/private-backup.sh', 'scripts/private-backup.timer', 'backups/status.json', 'backups/host-failure', 'data/backup.sqlite']) assert.throws(() => inspect(file, Buffer.from('Fictional local state')), /Unapproved/);
});
test('only the named technical documents are allowed and private content is still blocked', () => {
  const restricted = 'Synthetic Restricted Example';
  for (const file of ['GUIDE.md', 'BACKUP-RECOVERY-SCENARIOS.md', 'SYSTEM-STATUS-SCENARIOS.md', 'RESTART-OUTAGE-SCENARIOS.md', 'scripts/check-restart-readiness.sh']) {
    assert.doesNotThrow(() => inspect(file, Buffer.from('Reviewed technical scenarios')));
    assert.throws(() => inspect(file, Buffer.from(restricted), [restricted.toLowerCase()]), /Private source/);
  }
  for (const other of ['PRIVATE-GUIDE.md', 'private/GUIDE.md', 'RECOVERY-REPORT.md', 'backups/SCENARIOS.md', 'private/BACKUP-RECOVERY-SCENARIOS.md', 'SYSTEM-STATUS-REPORT.md', 'private/SYSTEM-STATUS-SCENARIOS.md', 'RESTART-OUTAGE-REPORT.md', 'private/RESTART-OUTAGE-SCENARIOS.md', 'scripts/private-restart.sh', 'scripts/restart-host.conf']) assert.throws(() => inspect(other, Buffer.from('Fictional local document')), /Unapproved/);
});
test('the named security review accepts technical findings while retaining every publication guard', () => {
  const file = 'SECURITY-REVIEW.md', restricted = 'Synthetic Restricted Example';
  assert.doesNotThrow(() => inspect(file, Buffer.from('Technical demo security findings')));
  assert.throws(() => inspect(file, Buffer.from(restricted), [restricted.toLowerCase()]), /Private source/);
  assert.throws(() => inspect(file, Buffer.from([0, 1, 2])), /Binary/);
  assert.throws(() => inspect(file, Buffer.from('Technical review'), [], '120000'), /Unapproved/);
  for (const other of ['SECURITY-PRIVATE.md', 'private/SECURITY-REVIEW.md']) assert.throws(() => inspect(other, Buffer.from('Technical review')), /Unapproved/);
});
test('only the named maintenance adapter, units, override and fictional Python tests are approved', () => {
  for (const file of ['scripts/maintenance-host.py', 'scripts/install-maintenance.sh', 'scripts/package-hub-maintenance.socket', 'scripts/package-hub-maintenance.service', 'compose.maintenance.yaml', 'tests/maintenance-host-test.py']) assert.doesNotThrow(() => inspect(file, Buffer.from('Reviewed source')));
  for (const file of ['scripts/private.py', 'scripts/package-hub-maintenance.conf', 'maintenance/status.json', 'maintenance/control.sock', 'compose.maintenance-private.yaml', 'tests/private.py']) assert.throws(() => inspect(file, Buffer.from('Fictional private state')), /Unapproved/);
});
test('only the reviewed CI workflow is approved; other workflows and actions stay blocked', () => {
  assert.doesNotThrow(() => inspect('.github/workflows/ci.yml', Buffer.from('name: CI')));
  assert.throws(() => inspect('.github/workflows/ci.yml', Buffer.from('name: CI'), [], '120000'), /Unapproved/);
  for (const other of ['.github/workflows/deploy.yml', '.github/workflows/ci.yaml', '.github/actions/setup/action.yml', '.github/dependabot.yml', 'private/.github/workflows/ci.yml']) assert.throws(() => inspect(other, Buffer.from('name: Synthetic')), /Unapproved/);
  const token = ['ghp', '_', 'z'.repeat(30)].join('');
  assert.throws(() => inspect('.github/workflows/ci.yml', Buffer.from(token)), /Credential/);
});
test('private reference matches stop publication without revealing the value',() => {
  const syntheticToken = 'Synthetic Restricted Example';
  assert.throws(() => inspect('js/example.js',Buffer.from(syntheticToken),[syntheticToken.toLowerCase()]),error => {
    assert.ok(!error.message.includes(syntheticToken));
    return /Private source content/.test(error.message);
  });
});
test('local reference inspection distinguishes system migration labels from employee names',() => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'publication-reference-'));
  try {
    fs.mkdirSync(path.join(dir,'data')); fs.mkdirSync(path.join(dir,'js'));
    const write = (file,value) => fs.writeFileSync(path.join(dir,file),JSON.stringify(value));
    write('data/personnel.json',{employees:[{name:'Synthetic Employee'}],moveLog:[{type:'migration',name:'Synthetic System Label'},{type:'create',name:'Synthetic Former Employee'}]});
    write('data/pair-targets.json',{entries:[]});
    write('data/package-instructions.json',{});
    fs.writeFileSync(path.join(dir,'js/employees-seed.js'),'const DEFAULT_EMPLOYEES = [];');
    fs.writeFileSync(path.join(dir,'js/file-sync.js'),'');
    const tokens = privateTokens(dir);
    assert.ok(tokens.includes('synthetic employee'));
    assert.ok(tokens.includes('synthetic former employee'));
    assert.ok(!tokens.includes('synthetic system label'));
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
});
test('non-demo credentials and secret key markers are blocked',() => {
  const admin = ['const ADMIN_','PASSWORD = "synthetic-only";'].join('');
  const shifts = ['const SHIFT_','PASSWORDS = {"demo":"synthetic-only"};'].join('');
  const marker = ['-----BEGIN ','PRIVATE KEY-----'].join('');
  const token = ['ghp','_','z'.repeat(30)].join('');
  for(const content of [admin,shifts,marker,token]) assert.throws(() => inspect('js/example.js',Buffer.from(content)),/credential|Credential/);
});
test('the staged content is checked even if the working file was cleaned afterwards',() => {
  const dir = repo();
  try {
    fs.mkdirSync(path.join(dir,'js'));
    const file = path.join(dir,'js/example.js');
    fs.writeFileSync(file,'Synthetic Restricted Example');
    git(dir,['add','js/example.js']);
    fs.writeFileSync(file,'Safe example code');
    assert.throws(() => checkSnapshot('--staged',['synthetic restricted example'],dir),/Private source/);
    git(dir,['add','js/example.js']);
    assert.equal(checkSnapshot('--staged',['synthetic restricted example'],dir),1);
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
});
test('push scanning includes an unsafe older commit even when the tip is clean',() => {
  const dir = repo();
  try {
    fs.mkdirSync(path.join(dir,'js'));
    const file = path.join(dir,'js/example.js');
    fs.writeFileSync(file,'Safe example code');git(dir,['add','.']);git(dir,['commit','-m','Safe baseline']);
    const baseline = git(dir,['rev-parse','HEAD']);
    fs.writeFileSync(file,'Synthetic Restricted Example');git(dir,['add','.']);git(dir,['commit','-m','Synthetic unsafe example']);
    fs.writeFileSync(file,'Safe example code');git(dir,['add','.']);git(dir,['commit','-m','Clean tip']);
    const tip = git(dir,['rev-parse','HEAD']);
    const commits = commitsForPush(`refs/heads/feature ${tip} refs/heads/feature ${baseline}\n`,dir);
    assert.equal(commits.length,2);
    assert.equal(checkSnapshot(tip,['synthetic restricted example'],dir),1);
    assert.ok(commits.some(commit => {
      try { checkSnapshot(commit,['synthetic restricted example'],dir); return false; } catch { return true; }
    }));
    assert.throws(() => commitsForPush('invalid references',dir),/validate outgoing/);
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
});
