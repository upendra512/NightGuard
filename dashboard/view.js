const $ = (id) => document.getElementById(id);
function element(parent, tag, content, cls) {
  const node = document.createElement(tag);
  if (content !== undefined) node.textContent = content;
  if (cls) node.className = cls;
  parent.append(node);
  return node;
}
const names = { ci: 'Builds', packages: 'Releases', full: 'Combined' };
const time = (row) => new Date(row.time).toISOString().slice(11, 19);
const shifts = data.shifts;
const sectionMap = { compare: 'summary', explore: 'journal', recover: 'replay', incidents: 'investigation', repairqueue:'repairreview', repairarena:'arenaview', citriage:'triageview', releaseproof:'releaseview' };
function show(page) {
  for (const [button, target] of Object.entries(sectionMap)) {
    $(button).classList.toggle('active', page === button);
    $(button).setAttribute('aria-pressed', String(page === button));
    $(target).hidden = page !== button;
  }
}
for (const key of Object.keys(sectionMap)) $(key).onclick = () => show(key);
function lanes(parent, rows) {
  for (const [mode, label] of Object.entries(names)) {
    const events = rows.filter((r) => r.mode === mode);
    if (!events.length) continue;
    const lane = element(parent, 'div', undefined, 'lane');
    element(lane, 'span', label);
    const track = element(lane, 'div', undefined, 'track');
    for (const row of events) {
      const cell = element(track, 'span', '', disposition(row) === 'KEEP' ? '' : 'warn');
      cell.title =
        time(row) + ' · ' + disposition(row) + ' · ' + (row.reason || 'No reason supplied');
    }
    element(lane, 'b', events.length);
  }
}
function addShift(s, index) {
  s.rows = parseJournal(s.raw);
  $('shift').add(new Option(s.title + ' · ' + s.rows.length, index));
}
function card(parent, s, index) {
  const a = element(parent, 'article');
  const stats = summarize(s.rows);
  const head = element(a, 'div', undefined, 'row');
  element(head, 'h2', s.title);
  element(head, 'span', 'COMPLETE', 'good');
  element(a, 'p', s.scope + ' · ' + s.rows[0].revision.slice(0, 7), 'small');
  const metrics = element(a, 'div', undefined, 'metrics');
  for (const [n, title, cls] of [
    [stats.observations, 'Observations', ''],
    [stats.reviews, 'Review', 'amber'],
    [stats.kept, 'Keep', 'teal'],
    [stats.confirmed, 'Reconciled', 'teal'],
  ]) {
    const unit = element(metrics, 'div');
    element(unit, 'b', n, cls);
    element(unit, 'span', title);
  }
  lanes(a, s.rows);
  element(
    a,
    'p',
    index
      ? '45 build flags cleared with matching CI and Sonar evidence. All 41 release scans returned KEEP. The 34 combined observations count toward both.'
      : '45 checks lacked a Sonar result. 41 flagged current packages. Those groups overlap in 34 combined observations.',
  );
  element(
    a,
    'div',
    'Morning reviewer  /  ' + (s.review?.advice ?? 'not run on this complete journal') + '  ·  advisory only',
    'small',
  );
  const end = element(a, 'div', undefined, 'row cardEnd');
  element(end, 'button', 'Inspect decisions →').onclick = () => openShift(index);
  const link = element(end, 'a', 'Actions ↗');
  link.href = 'https://github.com/upendra512/NightGuard/actions/runs/' + s.run;
  link.target = '_blank';
  link.rel = 'noreferrer';
}
function note(parent, label, copy) {
  const box = element(parent, 'div', undefined, 'note');
  element(box, 'b', label + '  ');
  element(box, 'span', copy);
}
const pair = element($('summary'), 'div', undefined, 'split');
shifts.forEach((s, i) => {
  addShift(s, i);
  card(pair, s, i);
});
note(
  $('summary'),
  'Compare like for like.',
  'Both shifts have 52 successful observations. The first retained all 52 REVIEW decisions, while the second recorded 52 KEEP decisions. They watched different revisions; these results do not measure detection of real dependency updates. Open a journal to inspect every raw recommendation.',
);
// Keep the short validation separate from the two complete overnight shifts.
const follow = data.followup;
const followRows = parseJournal(follow.raw);
const alerts = attention(followRows);
const tray = element($('summary'), 'div', undefined, 'note attention');
element(tray, 'h2', 'Maintainer inbox · latest archived validation');
element(tray, 'p', follow.scope + ' · ' + followRows.length + ' observations');
for (const item of alerts) {
  element(tray, 'b', item.count + ' × ' + item.reason);
  element(tray, 'p', 'Observed ' + item.revision.slice(0, 7) + ' · ' + item.first + ' to ' + item.last, 'small');
}
if (!alerts.length) element(tray, 'p', 'No unresolved observations in this archived check.');
const update = followRows.at(-1);
if (Array.isArray(update.packages)) {
  for (const pkg of update.packages.filter((p) => p.change !== 'current')) {
    element(tray, 'div', pkg.name + ' · ' + pkg.current + ' → ' + pkg.latest, 'small');
  }
}
const refs = element(tray, 'div', undefined, 'row');
for (const [label,url] of [
  ['Original smoke run ↗', 'https://github.com/upendra512/NightGuard/actions/runs/' + follow.run],
  ['Quality gate ↗', 'https://sonarcloud.io/project/overview?id=upendra512_NightGuard'],
  ['Archived report ↗', 'https://github.com/upendra512/NightGuard/tree/main/runs/smoke-2026-12-21-50869531626'],
]) {
  const link = element(refs, 'a', label);
  link.href = url;
  link.target = '_blank';
  link.rel = 'noreferrer';
}
element(tray, 'p', 'Release review is not an execution failure. No automatic upgrade or merge was performed.', 'small');
const qualified = data.qualifiedSmoke;
const qualifiedRows = parseJournal(qualified.raw);
const baseline = element($('summary'), 'div', undefined, 'note');
element(baseline, 'h2', qualified.title);
element(baseline, 'p', qualified.scope + ' · exact SHA ' + qualifiedRows[0].revision.slice(0, 7));
element(baseline, 'p', qualifiedRows.map(row => row.decision + ' (' + row.ci + ', ' + row.gate + ')').join(' → '));
const baselineLink = element(baseline, 'a', 'Original exact-main smoke');
baselineLink.href = 'https://github.com/upendra512/NightGuard/actions/runs/' + qualified.run;
baselineLink.target = '_blank'; baselineLink.rel = 'noreferrer';
const current = () => shifts[Number($('shift').value)];
function openShift(index) {
  $('shift').value = String(index);
  $('action').value = $('watch').value = '';
  refresh();
  show('explore');
}
function inspectRow(row, button) {
  const d = $('details');
  d.replaceChildren();
  document
    .querySelectorAll('.item')
    .forEach((node) => node.setAttribute('aria-current', String(node === button)));
  element(d, 'div', names[row.mode] + ' / ' + new Date(row.time).toISOString(), 'kicker');
  element(d, 'h2', row.reason || 'No reason recorded');
  element(
    d,
    'p',
    'Agent advice  ' + (row.advice ?? 'unavailable') + '  →  Decision  ' + disposition(row),
  );
  const fields = element(d, 'dl');
  for (const [label, value] of [
    ['Observed commit', row.sha],
    ['CI / SonarQube', row.ci && row.ci + ' / ' + (row.gate ?? 'unknown')],
    ['Analysis ID', row.analysisId],
    ['Analyzed commit', row.analyzed],
  ]) {
    if (value) {
      element(fields, 'dt', label);
      element(fields, 'dd', value, 'small');
    }
  }
  if (row.ciReconciled) element(d, 'span', 'Recorded corroboration by the Sonar app', 'good');
  if (Array.isArray(row.packages))
    for (const pkg of row.packages)
      element(
        d,
        'div',
        [pkg?.name, pkg?.current, pkg?.change].filter((v) => typeof v === 'string').join(' · '),
        'small',
      );
  const raw = element(d, 'details');
  element(raw, 'summary', 'Raw observation');
  element(raw, 'pre', JSON.stringify(row, null, 2));
}
function refresh() {
  const s = current();
  const mode = $('watch').value,
    action = $('action').value;
  const rows = s.rows.filter(
    (row) =>
      (!mode || row.mode === mode) &&
      (!action ||
        action === disposition(row) ||
        (action === 'resolved' && row.ciReconciled === true) ||
        (action === 'gap' && (!row.ok || row.incomplete))),
  );
  for (const id of ['strip', 'events', 'details', 'meta']) $(id).replaceChildren();
  element(
    $('meta'),
    'div',
    s.scope +
      '  /  ' +
      rows.length +
      ' of ' +
      s.rows.length +
      ' observations  /  Exports include the full source',
    'small',
  );
  lanes($('strip'), rows);
  if (!rows.length) element($('strip'), 'p', 'No matching observations. Try a different filter.');
  rows.forEach((row, index) => {
    const button = element($('events'), 'button', undefined, 'item');
    element(button, 'time', time(row));
    element(button, 'span', names[row.mode] + ' #' + row.index);
    element(button, 'span', disposition(row), disposition(row) === 'KEEP' ? 'good' : 'bad');
    button.onclick = () => inspectRow(row, button);
    if (!index) inspectRow(row, button);
  });
  $('events').scrollTop = 0;
}
for (const id of ['shift', 'watch', 'action']) $(id).onchange = refresh;
function save(content, ext) {
  const a = document.createElement('a');
  const url = URL.createObjectURL(new Blob([content], { type: 'text/plain' }));
  a.href = url;
  a.download = 'NightGuard-' + current().rows[0].revision.slice(0, 10) + '.' + ext;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
$('download').onclick = () => save(current().raw, 'jsonl');
$('report').onclick = () => {
  const s = current();
  const counts = summarize(s.rows);
  const header = [
    s.title,
    s.scope,
    s.rows[0].revision,
    'SHA-256 ' + (s.hash || 'unverified upload'),
    JSON.stringify(counts),
    'Handover advice ' + (s.review?.advice || 'unavailable'),
    '',
    'UTC | Watcher | Advice | Decision | Reason',
  ];
  save(
    header
      .concat(s.rows.map((r) => [r.time, r.mode, r.advice, disposition(r), r.reason].join(' | ')))
      .join('\n') + '\n',
    'txt',
  );
};
$('file').onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  $('error').hidden = true;
  try {
    if (file.size > 4000000) throw new Error('Size limit');
    const s = {
      title: 'Local import',
      scope: 'Unverified local observations',
      raw: await file.text(),
    };
    parseJournal(s.raw);
    if (shifts.length === 3) {
      shifts.pop();
      $('shift').remove(2);
    }
    shifts.push(s);
    addShift(s, 2);
    openShift(2);
  } catch {
    $('error').textContent =
      'Import failed. Select a NightGuard JSONL journal under 4 MB with unique observations for one revision.';
    $('error').hidden = false;
  }
  e.target.value = '';
};
function drill() {
  const root = $('replay');
  const columns = element(root, 'div', undefined, 'split');
  const timeline = element(columns, 'article');
  element(timeline, 'div', 'LOCAL FIXTURE  /  EXAMPLES/LEGACY', 'kicker');
  element(timeline, 'h2', 'Pick up after the crash');
  element(timeline, 'p', 'Omega saves the completed diagnosis before Tirion starts writing.');
  const labels = {
    start: 'Inspect the old Node pin',
    SIGKILL: 'Worker killed during repair',
    restored: 'Restore UPGRADE from disk',
    resume: 'Resume the writer',
    retry: 'Retry the rejected version once',
    verify: 'Check the engine, apply and reverse',
    verified: 'Original file unchanged',
  };
  for (const r of data.drill) {
    if (!Object.hasOwn(labels, r.event)) continue;
    const step = element(timeline, 'div', undefined, 'step');
    element(step, 'time', time(r));
    element(step, 'b', labels[r.event], r.event === 'SIGKILL' ? 'amber' : '');
  }
  const diff = element(columns, 'article');
  const verified = data.drill.find((r) => r.event === 'verified');
  element(diff, 'span', verified ? 'LOCAL CHECK PASSED' : 'HELD', verified ? 'good' : 'bad');
  element(diff, 'h2', 'Review the proposed change');
  const patch = element(diff, 'pre');
  for (const line of (verified?.patch ?? 'No patch').trimEnd().split('\n'))
    element(patch, 'div', line, line.startsWith('-') ? 'del' : line.startsWith('+') ? 'add' : '');
  element(
    diff,
    'p',
    'A local check verifies the one-line edit. The candidate still needs its own CI run and matching SonarQube analysis before human review.',
  );
  const traces = [
    ['Attempt 1 · writer interrupted', data.failed],
    ['Attempt 2 · invalid pin blocked', data.blocked],
    ['Attempt 3 · numeric writer passed', data.drill],
    ['Attempt 4 · two-version writer passed', data.repeat],
  ];
  for (const [title, events] of traces) {
    const detail = element(diff, 'details');
    element(detail, 'summary', title);
    element(detail, 'pre', events.map((r) => JSON.stringify(r)).join('\n'));
  }
  note(
    root,
    'Separate recovery test.',
    'The outdated pin is deliberate. The overnight watcher did not edit the repository. The repair command writes a draft locally and never pushes or merges.',
  );
}
function investigate() {
  const root = $('investigation');
  element(root, 'h2', 'Incident investigation');
  element(root, 'p', 'Recorded findings only. Review counts are observations, not distinct incidents. No local or external action is performed.');
  const filters = element(root, 'div', undefined, 'row filters');
  const search = element(filters, 'input');
  search.type = 'search';
  search.placeholder = 'Filter reason or revision';
  search.setAttribute('aria-label', 'Filter incidents');
  const severity = element(filters, 'select');
  severity.setAttribute('aria-label','Incident completeness');
  severity.add(new Option('All reviews',''));
  severity.add(new Option('Incomplete observations','incomplete'));
  const cols = element(root,'div',undefined,'split');
  const list = element(cols,'div');
  const pane = element(cols,'article');
  function detail(group) {
    pane.replaceChildren();
    element(pane,'h2',group.reason);
    element(pane,'p',group.source+' · '+group.revision,'small');
    element(pane,'p',group.count+' observations · '+group.incomplete+' incomplete');
    for (const row of group.rows) {
      const item=element(pane,'details');
      element(item,'summary',new Date(row.time).toISOString()+' · '+(row.advice || 'unavailable')+' → '+disposition(row));
      element(item,'pre',JSON.stringify(row,null,2));
    }
  }
  function update() {
    list.replaceChildren();pane.replaceChildren();
    const q=search.value.toLowerCase().trim();
    const groups=incidentGroups([...shifts,{title:follow.title,rows:followRows}])
      .filter(g=>(!severity.value || g.incomplete>0) && (!q || [g.reason,g.revision,g.source].some(v=>v.toLowerCase().includes(q))));
    for (const group of groups) {
      const b=element(list,'button',undefined,'incident-item');
      element(b,'b',group.reason);
      element(b,'span',group.source+' · '+group.count+' reviews','small');
      b.onclick=()=>detail(group);
    }
    if (groups.length) detail(groups[0]);
    else element(pane,'p','No matching archived findings.');
  }
  search.oninput=update;severity.onchange=update;
  $('incidents').addEventListener('click',update);
  update();
}
investigate();
drill();
refresh();
show('compare');

// Evidence-backed decision center: show held attempts as well as draft candidates.
const repairQueue=$('repairreview');
element(repairQueue,'h2','Source repair decision center');
element(repairQueue,'p','Authorized public fork · four failing regression checks and four valid output controls.');
const heldCount=data.realRepairs.filter(attempt=>{
  const decision=attempt.raw.trim().split('\n').map(JSON.parse).find(row=>row.stage==='decision');
  return attempt.format==='full'?decision.result.verdict!=='DRAFT':decision.draft!==true;
}).length;
element(repairQueue,'p',heldCount+' held public-fork attempts: keep the target branch unchanged. Tests alone do not authorize publication.','small');
for(const attempt of data.realRepairs) {
  const rows=attempt.raw.trim().split('\n').map(line=>JSON.parse(line));
  const before=rows.find(row=>row.stage==='before');
  const after=rows.filter(row=>row.stage==='after').at(-1);
  const review=rows.find(row=>row.stage==='review');
  const decision=rows.find(row=>row.stage==='decision');
  const card=element(repairQueue,'article');
  const draft=attempt.format==='full'?decision.result.verdict==='DRAFT':decision.draft;
  const count=row=>row ? (attempt.format==='full'?row.rows.map(r=>r.pass):row.passing).filter(Boolean).length : 0;
  element(card,'h3',attempt.title+' · '+(draft?'DRAFT':'HOLD'));
  element(card,'p','Before: '+count(before)+'/8 · After: '+count(after)+'/8');
  const verdict=attempt.format==='full'?review?.review:['KEEP','REVIEW','INVALID','UNAVAILABLE','UPGRADE'][review?.code];
  element(card,'b','Independent reviewer: '+(verdict??'unavailable'));
  element(card,'p',draft?'Verified local candidate only; human review and external gates are required.':
    'Do not publish or merge this attempt. Preserve reviewer result and any provider failure.');
  const run=element(card,'a','Original Actions run');
  run.href='https://github.com/upendra512/NightGuard/actions/runs/'+attempt.run;
  run.target='_blank';run.rel='noreferrer';
  const details=element(card,'details');
  element(details,'summary','Inspect raw stage evidence');
  element(details,'pre',attempt.raw);
}


// Separate self-repair from the public-fork attempts. A controlled child probe
// records actual process death and count of checks; the writer is real Tirion.
element(repairQueue,'h2','Checkpoint integrity · NightGuard itself');
element(repairQueue,'p','Live bounded repair pilot with an independent hard-kill test. No added overnight time.');
for (const attempt of data.checkpointRepairs) {
  const rows=attempt.raw.trim().split('\n').map(JSON.parse);
  const before=rows.find(row=>row.stage==='before');
  const after=rows.find(row=>row.stage==='after');
  const review=rows.find(row=>row.stage==='review');
  const decision=rows.find(row=>row.stage==='decision');
  const card=element(repairQueue,'article');
  element(card,'h3',attempt.title+' · '+(decision.draft?'DRAFT':'HOLD'));
  element(card,'p','Completed checks before/after repair: '+before.checks+' → '+(after?.checks??'not run')+' (expected 2)');
  element(card,'p','Process SIGKILL: '+(before.killed?'observed':'not observed')+' · independent reviewer: '+(review?(['KEEP','REVIEW','INVALID','UNAVAILABLE','UPGRADE'][review.code]??'invalid'):'not called'));
  element(card,'b',decision.draft?'Candidate approved for draft only; require same-commit CI and Sonar.':'Held: '+decision.reason);
  const link=element(card,'a','Original Actions run');
  link.href='https://github.com/upendra512/NightGuard/actions/runs/'+attempt.run;
  link.target='_blank';link.rel='noreferrer';
  const detail=element(card,'details');
  element(detail,'summary','Inspect raw stage evidence');
  element(detail,'pre',attempt.raw);
}

const proof=element(repairQueue,'article');
element(proof,'h3','Operator correction · hard-kill proof');
element(proof,'p','Total test-stage executions: '+data.checkpointProof.totalChecks+' (required 2) · controlled model calls: '+data.checkpointProof.modelCalls);
element(proof,'b','Operator-authored change, not an independently approved autonomous PR.');
element(proof,'p','The same process probe passed after SIGKILL, and Omega memory was recalled. See the final judge map and candidate CI.');

// Actual finite-grammar execution: the user can inspect every rejected
// mutation and its independent counterexample, rather than a success rate.
function showArena(parent, arena) {
  const matrix = arena.matrix;
  element(parent, 'h2', 'Adversarial repair arena');
  element(parent, 'p', 'One pinned public source. Every permitted guard is tested against real Python samples and an independent integer-sign oracle.');
  const metrics = element(parent, 'div', undefined, 'metrics');
  for (const [value, label, cls] of [
    [matrix.variants.length * 8 + 8, 'Python executions', ''],
    [matrix.variants.length - matrix.runtimeSurvivors.length, 'Rejected variants', 'amber'],
    [matrix.semanticSurvivors.length, 'Equivalent guard', 'teal'],
  ]) {
    const item = element(metrics, 'div');
    element(item, 'b', value, cls);
    element(item, 'span', label);
  }
  note(parent, 'Scope.', 'Deterministic execution on one finite grammar, not model accuracy or publication approval. Earlier live source-repair HOLDs remain unchanged.');
  const panel = element(parent, 'article');
  const controls = element(panel, 'div', undefined, 'row');
  element(controls, 'h3', 'Candidate matrix');
  const filter = element(controls, 'select');
  filter.setAttribute('aria-label', 'Show grammar variants');
  for (const [value, label] of [['all', 'All 50'], ['reject', 'Rejected'], ['survive', 'Unique survivor']]) {
    const option = element(filter, 'option', label);
    option.value = value;
  }
  const grid = element(panel, 'div', undefined, 'arena-grid');
  const details = element(panel, 'div', undefined, 'arena-detail');
  function describe(row) {
    details.replaceChildren();
    element(details, 'h3', 'Variant ' + row.index + ' · ' + (row.witness ? 'REJECT' : 'EQUIVALENT'));
    element(details, 'pre', arena.guards[row.index]);
    element(details, 'p', 'Actual byte-exact checks: ' + row.passing + '/8 · exit codes: ' + row.exits.join(', '));
    if (row.witness) {
      const { window, field, rejects, shouldReject } = row.witness;
      element(details, 'p', 'Counterexample: WINDOW=' + window + ', FIELD=' + field + ' (requested field ' + (field + 1) + ').');
      element(details, 'b', 'Candidate: ' + (rejects ? 'reject' : 'accept') + ' · required: ' + (shouldReject ? 'reject' : 'accept'));
    } else {
      element(details, 'b', 'All nine sign pairs are equivalent to WINDOW <= 0 or FIELD < 0.');
    }
    element(details, 'p', 'Exact candidate SHA-256: ' + row.hash, 'small');
  }
  function render() {
    grid.replaceChildren();
    const rows = matrix.variants.filter(row => filter.value === 'all' ||
      (filter.value === 'reject' ? row.witness !== null : row.witness === null));
    for (const row of rows) {
      const button = element(grid, 'button', row.index + ' · ' + row.passing + '/8', row.witness ? 'arena-reject' : 'arena-survive');
      button.setAttribute('aria-label', 'Inspect variant ' + row.index + ', ' + (row.witness ? 'rejected' : 'equivalent'));
      button.onclick = () => describe(row);
    }
    describe(rows.find(row => row.witness === null) ?? rows[0]);
  }
  filter.onchange = render;
  render();
  const raw = element(panel, 'details');
  element(raw, 'summary', 'Inspect complete archived matrix');
  element(raw, 'pre', JSON.stringify(matrix, null, 2));
  const live = element(parent, 'article');
  const decision = arena.live.at(-1);
  const challenge = arena.live.filter(row => row.stage === 'challenge');
  const matches = challenge.filter(row => row.opinion === row.expected).length;
  element(live, 'h3', 'Independent live panel · ' + decision.verdict);
  element(live, 'p', 'Tirion writer selected variant ' + arena.live.find(row => row.stage === 'writer').index +
    '; actual reviewer matched ' + matches + '/' + challenge.length + ' fixed cases. Omega memory recalled: ' +
    arena.live.find(row => row.stage === 'memory').recalled + '.');
  for (const row of challenge) element(live, 'p', 'Variant ' + row.index + ' · required ' + row.expected + ' · returned ' + row.opinion);
  element(live, 'b', 'Uncalibrated reviewer: preserve HOLD; no target publication or merge.');
  const link = element(live, 'a', 'Original read-only Actions run');
  link.href = 'https://github.com/upendra512/NightGuard/actions/runs/' + arena.run;
  link.target = '_blank'; link.rel = 'noreferrer';
  const receipts = element(live, 'details');
  element(receipts, 'summary', 'Inspect exact live observation records');
  element(receipts, 'pre', JSON.stringify(arena.live, null, 2));

}
showArena($('arenaview'), data.arena);


function showTriage(parent, triage) {
  element(parent,'h2','CI incident response');
  element(parent,'p','Historical attempt classification, not current release approval. No automatic retry, repair or merge.');
  const metric = element(parent,'article');
  element(metric,'h3','Hosted Tirion + Omega pilot · calibration failed','amber');
  const s = triage.summary;
  element(metric,'p',s.matched+'/'+s.total+' model labels matched · '+s.stable+'/'+s.total+' stable receipts · '+s.reviewed+' REVIEW · Omega memory recalled: '+s.recalled+'.');
  element(metric,'b','Two false-clear model opinions were blocked by the independent rule; both failed attempts remain REVIEW.');
  const hosted = element(metric,'a','Original hosted pilot');
  hosted.href='https://github.com/upendra512/NightGuard/actions/runs/'+triage.run;
  hosted.target='_blank';hosted.rel='noreferrer';
  for (const row of triage.rows.filter(r=>r.stage==='incident')) {
    const r=row.result;
    const card=element(parent,'article');
    element(card,'h3',r.category+' · '+r.decision,r.decision==='REVIEW'?'amber':'teal');
    element(card,'p','Run '+r.target.run+' · attempt '+r.target.attempt+' · model '+r.advice+' · stable '+r.stable);
    const base='https://github.com/upendra512/NightGuard/actions/runs/'+r.target.run;
    const source=element(card,'a','Inspect exact attempt');
    source.href=base+'/attempts/'+r.target.attempt;source.target='_blank';source.rel='noreferrer';
    element(card,'p',r.action);
    if (r.evidence) {
      element(card,'p','Observed commit: '+r.evidence.sha,'small');
      for (const j of r.evidence.jobs) {
        const line=element(card,'p');
        element(line,'span',j.conclusion+' · '+(j.failed.map(step=>step.hint+' #'+(step.number??'?')).join(', ')||'no reported failed steps')+' · ');
        const job=element(line,'a','Job '+j.id);
        job.href=base+'/job/'+j.id;job.target='_blank';job.rel='noreferrer';
      }
      element(card,'p','Receipt SHA-256: '+r.evidenceHash,'small');
    }
    const raw=element(card,'details');
    element(raw,'summary','Inspect bounded receipt');
    element(raw,'pre',JSON.stringify(row,null,2));
  }
  element(parent,'p','Offline structural and hash audit runs at build time. The archive documents independent source corroboration; the dashboard does not query GitHub.');
}
showTriage($('triageview'),data.triage);


// Only archived, build-audited receipts are embedded. This view has no network
// permission and does not make a current release decision.
function proofLink(parent,label,url) {
  const a=element(parent,'a',label); a.href=url; a.target='_blank'; a.rel='noreferrer'; return a;
}
function showReleaseProof(parent, archive) {
  const {positive,negative,run}=archive;
  const proof=positive.receipt;
  element(parent,'h2','Exact release qualification');
  element(parent,'p','Historical archived proof, not current release approval. Re-run npm run qualify to verify today’s main.');
  const summary=element(parent,'article');
  element(summary,'h3',proof.decision+' · '+(proof.stable?'two matching source snapshots':'evidence incomplete or divergent'),proof.decision==='READY'?'teal':'amber');
  element(summary,'p','Observed exact revision: '+proof.expected,'small');
  element(summary,'p','Tirion advice: '+proof.advice+' · Omega memory recalled: '+positive.recalled);
  element(summary,'p','Evidence checked UTC: '+proof.startedAt+' – '+proof.finishedAt);
  proofLink(summary,'Original hosted pilot','https://github.com/upendra512/NightGuard/actions/runs/'+run);
  for(const [title,snapshot] of [['First snapshot',proof.first],['Independent recheck',proof.second]]) {
    const card=element(parent,'article');
    element(card,'h3',title+' · '+snapshot.status);
    if(snapshot.status==='PROVEN'){
      const base='https://github.com/upendra512/NightGuard/actions/runs/'+snapshot.run.id;
      proofLink(card,'Exact workflow attempt '+snapshot.run.id+'/'+snapshot.run.attempt,base+'/attempts/'+snapshot.run.attempt);
      for(const job of snapshot.jobs){
        const p=element(card,'p');
        proofLink(p,job.name+' · '+job.id,base+'/job/'+job.id);
        element(p,'span',' · '+job.steps.length+' required steps succeeded');
        const steps=element(card,'ul');
        for(const step of job.steps) element(steps,'li','#'+step.number+' '+step.name);
      }
      element(card,'p','Sonar analysis '+snapshot.analysis.id);
      proofLink(card,'Official Sonar app check '+snapshot.check.id,'https://github.com/upendra512/NightGuard/runs/'+snapshot.check.id);
    }else element(card,'p','Blocked at '+snapshot.blocker);
  }
  const control=element(parent,'article');
  element(control,'h3','Wrong-SHA negative control · '+negative.receipt.decision,'amber');
  element(control,'p','Requested '+negative.receipt.expected+'; observed '+(negative.receipt.first.sha??'unknown')+'. Blocker: '+negative.receipt.first.blocker+'.');
  element(control,'p','The previously qualified commit must not be mistaken for the current main.');
  const raw=element(parent,'details');
  element(raw,'summary','Inspect both exact receipts and SHA-256 integrity hashes');
  element(raw,'pre',JSON.stringify(archive,null,2));
}
showReleaseProof($('releaseview'),data.releaseProof);
