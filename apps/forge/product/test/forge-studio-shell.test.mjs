import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHostBrowserServer} from '../host/host-browser-server.mjs';
import {settleRead} from '../desktop/studio-async.mjs';
import {ORCHESTRATOR_TOOLS} from '../src/forge-contract.mjs';
import {assertPassiveUiOperation} from '../src/forge-passive-ui-policy.mjs';
import {
  parseRoute, routeFor, projectState, activeTask, activityFeed, activitySummary, projectCard, overviewTotals,
  gatewayState, previewState, initials, relativeTime, VIEWPORTS,
  activityLine, groupFeed, operationVerb, shortTarget, projectPulse, projectIssues, pulseSegments, PROJECT_STATES,
  forgeActivityFeed
} from '../desktop/studio-model.mjs';

const productRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = 'project_11111111-2222-3333-4444-555555555555';

test('Studio read requests settle on failure or timeout instead of leaving the shell loading', async () => {
  assert.equal(await settleRead(Promise.resolve('ready'), 50), 'ready');
  const offline = Object.assign(new Error('Host offline'), {code: 'host_offline'});
  assert.deepEqual(await settleRead(Promise.reject(offline), 50), {__error: 'host_offline'});
  assert.deepEqual(await settleRead(new Promise(() => {}), 5), {__error: 'timeout'});
});

const activity = (overrides = {}) => ({
  schema: 'ordax.forge.project-activity/1', project: {id: P},
  counts: {tasks: 2, active: 0, idle: 2, expired: 0},
  tasks: [
    {taskId: 'task_a', title: 'Refazer checkout', state: 'idle', lastActivityAt: '2026-12-02T20:00:00.000Z', claim: null},
    {taskId: 'task_b', title: 'Ajustar header', state: 'idle', lastActivityAt: '2026-12-02T21:00:00.000Z', claim: null}
  ],
  userNoteInbox: {pendingCount: 0},
  workUpdates: {entries: []},
  ...overrides
});

test('studio routes are hash based and only accept canonical project ids', () => {
  assert.deepEqual(parseRoute(''), {view: 'overview', projectId: null});
  assert.deepEqual(parseRoute('#/painel'), {view: 'overview', projectId: null});
  assert.equal(parseRoute('#/p/' + P).projectId, P);
  assert.equal(parseRoute('#/p/' + P + '/tasks').panel, 'tasks');
  assert.deepEqual(parseRoute('#/p/../../etc'), {view: 'overview', projectId: null});
  assert.deepEqual(parseRoute('#/p/javascript:alert(1)'), {view: 'overview', projectId: null});
  assert.equal(routeFor('project', P), '#/p/' + P);
  assert.equal(routeFor('project', 'bad id'), '#/painel');
});

test('project state is derived only from the canonical activity projection', () => {
  assert.equal(projectState(null), 'unknown');
  assert.equal(projectState({schema: 'other'}), 'unknown');
  assert.equal(projectState(activity()), 'idle');
  assert.equal(projectState(activity({counts: {active: 1}})), 'working');
  assert.equal(projectState(activity({counts: {active: 1}, userNoteInbox: {pendingCount: 2}})), 'waiting');
  assert.equal(projectState(activity({counts: {active: 0, expired: 1}})), 'stalled');
  assert.equal(projectState(activity({counts: {active: 1},
    workUpdates: {entries: [{kind: 'action'}, {kind: 'blocked', content: 'preciso de decisão'}]}})), 'waiting');
  assert.equal(projectState(activity({project: {id: 'project_other'}}), P), 'unknown');
});

test('active task prefers the occupied claim, then the most recent task', () => {
  assert.equal(activeTask(activity()).title, 'Ajustar header');
  const busy = activity({tasks: [...activity().tasks, {taskId: 'task_c', title: 'Em curso', state: 'active',
    claim: {chatLabel: 'GPT · Achegue-se'}, lastActivityAt: '2026-12-01T00:00:00.000Z'}]});
  assert.deepEqual(activeTask(busy).title, 'Em curso');
  assert.equal(activeTask(busy).chatLabel, 'GPT · Achegue-se');
  assert.equal(activeTask(null), null);
});

test('activity feed keeps MCP actions and progress bounded and labelled', () => {
  const feed = activityFeed(activity({workUpdates: {entries: [
    {seq: 3, kind: 'action', operation: 'repository_document_apply', target: 'src/App.tsx', content: 'x'.repeat(2000),
      ingress: 'remote_gateway', createdAt: '2026-12-02T21:15:00.000Z', outcome: 'ok'},
    {seq: 2, kind: 'progress', content: 'Header ajustado', createdAt: '2026-12-02T21:10:00.000Z'}
  ]}}));
  assert.equal(feed.length, 2);
  assert.equal(feed[0].operation, 'repository_document_apply');
  assert.equal(feed[0].ingress, 'GPT (gateway)');
  assert.equal(feed[0].text.length, 600);
  assert.equal(feed[1].kindLabel, 'progresso');
  assert.equal(feed[1].operation, null);
  assert.equal(feed[0].summary, 'GPT · repository_document_apply · ok — src/App.tsx');
  assert.equal(feed[0].detail, 'x'.repeat(2000));
  assert.equal(feed[1].summary, 'Header ajustado');
  assert.equal(feed[1].detail, 'Header ajustado');
});

test('activity summary never dumps a raw JSON result blob', () => {
  assert.equal(activitySummary({kind: 'action', operation: 'forge_projects_list', target: '', outcome: 'ok',
    ingress: 'remote_gateway', content: '{"projects":[{"id":"project_1"}]}'}), 'GPT · forge_projects_list · ok');
  assert.equal(activitySummary({kind: 'action', operation: 'repository_document_save',
    target: 'apps/forge/product/desktop/studio.mjs', outcome: 'failed', ingress: 'owner_loopback'}),
    'MCP local · repository_document_save · falhou — apps/forge/product/desktop/studio.mjs');
  assert.equal(activitySummary({kind: 'progress', content: '{"ok":true,"n":42}'}), 'progresso');
  assert.equal(activitySummary({kind: 'action', operation: 'project_memory', target: '', outcome: 'ok',
    ingress: 'remote_gateway', content: 'OPERACAO CONTINUA DO FORGE - versao 7, 04/12/2026 20:30Z. Substitui a versao 6.'}),
    'GPT · project_memory · ok — OPERACAO CONTINUA DO FORGE - versao 7, 04/12/2026 20:30Z. Substitui a versao 6.');
  assert.equal(activitySummary({kind: 'blocked', content: 'Falta decidir o nome\nsegunda linha'}), 'Falta decidir o nome');
  assert.equal(activitySummary(null), '');
});

test('cards, totals and gateway read only what exists', () => {
  const card = projectCard({id: P, name: 'Achegue-se', repository_url: 'https://github.com/a/b'},
    {activity: activity({counts: {active: 1}}), works: [{id: 'task_a', running_runs: 1}]});
  assert.equal(card.initials, 'A');
  assert.equal(card.state, 'working');
  assert.equal(card.works.running, 1);
  assert.deepEqual(overviewTotals([card]), {projects: 1, working: 1, waiting: 0, stalled: 0});
  assert.equal(gatewayState(null).state, 'off');
  assert.equal(gatewayState({remoteGateway: {configured: true, connected: true, activeRequestCount: 0}}).state, 'connected');
  assert.equal(gatewayState({remoteGateway: {configured: true, running: false, connected: false}}).state, 'down');
  assert.equal(initials('Tonart Studio'), 'TS');
  assert.equal(relativeTime('2026-12-02T21:00:00.000Z', Date.parse('2026-12-02T21:10:00.000Z')), 'há 10 min');
});

test('preview state opens only a verified Host process through /preview/live', () => {
  const processId = 'process_12345678-1234-1234-1234-123456789abc';
  const live = previewState({schema: 'forge.live-preview/1', projectId: P, verified: true, processId, port: 5181}, P);
  assert.equal(live.live, true);
  assert.equal(live.src, '/preview/live?projectId=' + encodeURIComponent(P) + '&processId=' + processId);
  assert.equal(previewState({schema: 'forge.live-preview/1', projectId: 'project_x', verified: true, processId, port: 5181}, P).live, false);
  assert.equal(previewState({schema: 'forge.live-preview/1', projectId: P, verified: true, processId, port: 80}, P).live, false);
  const off = previewState({schema: 'forge.live-preview/1', projectId: P, verified: false, reason: 'forge_preview_no_live_process'}, P);
  assert.equal(off.live, false);
  assert.match(off.message, /Nenhum servidor/);
  assert.deepEqual(VIEWPORTS.map(item => item.width), [null, 390, 768, 1440]);
});

test('studio controller calls only passive read tools allowed to the UI', async () => {
  const source = await fs.readFile(path.join(productRoot, 'desktop', 'studio.mjs'), 'utf8');
  const operations = [...source.matchAll(/call\('([a-z_]+)'/g)].map(match => match[1]);
  assert.deepEqual([...new Set(operations)].sort(), ['app_ui_inspect', 'app_view_status', 'orchestrators_list', 'pilot_runtime_status', 'project_activity', 'projects_list', 'status', 'work_list']);
  const byOperation = new Map(ORCHESTRATOR_TOOLS.map(tool => [tool.operation, tool]));
  for (const operation of operations) {
    assert.equal(byOperation.get(operation)?.readOnly, true, operation + ' must be read-only');
    assert.doesNotThrow(() => assertPassiveUiOperation(operation, {dedicatedProject: true}));
  }
  assert.doesNotMatch(source, /innerHTML|insertAdjacentHTML|eval\(|new Function/);
  assert.match(source, /state\.api\.loadMessagePage\(taskId, before\)/, 'conversation reads canonical task messages');
  assert.doesNotMatch(source, /state\.api\.(?:send|orchestratorMcp)\s*\(/, 'Studio must not submit chat messages or raw MCP calls');
  assert.match(source, /conversation-message-body.*text:/, 'transcript uses textContent-backed nodes');
});

test('Studio exposes the persisted conversation and read-only Forge View inspector', async () => {
  const html = await fs.readFile(path.join(productRoot, 'desktop', 'studio.html'), 'utf8');
  const source = await fs.readFile(path.join(productRoot, 'desktop', 'studio.mjs'), 'utf8');
  for (const id of ['convHistoryMessages', 'convHistoryRefresh', 'convHistoryOlder', 'convHistoryRecent',
    'viewInspect', 'viewInspection', 'viewInspectionControls', 'pilotBadge', 'pilotDetail']) assert.match(html, new RegExp('id="' + id + '"'));
  assert.match(source, /call\('app_view_status'\)/);
  assert.match(source, /call\('app_ui_inspect'\)/);
  assert.match(source, /loadConversation\(projectId, task\?\.taskId/);
  assert.match(source, /automaticGPTSends/);
  assert.match(source, /legacyRecordOnly/);
});

test('Studio shell adopts Achegue-se sidebar/topbar identity and responsive navigation', async () => {
  const html = await fs.readFile(path.join(productRoot, 'desktop', 'studio.html'), 'utf8');
  const css = await fs.readFile(path.join(productRoot, 'desktop', 'studio.css'), 'utf8');
  const theme = await fs.readFile(path.join(productRoot, 'desktop', 'forge-shell-theme.css'), 'utf8');
  const appHtml = await fs.readFile(path.join(productRoot, 'desktop', 'ui.html'), 'utf8');
  const source = await fs.readFile(path.join(productRoot, 'desktop', 'studio.mjs'), 'utf8');
  assert.match(html, /class="studio-topbar"/);
  assert.match(html, /id="studioTopbarTitle"/);
  assert.match(html, /id="topbarHostStatus"/);
  assert.match(html, /id="railCollapse"/);
  assert.match(html, /href="\.\/forge-shell-theme\.css"/);
  assert.match(appHtml, /href="\.\/forge-shell-theme\.css\?v=1"/);
  assert.match(appHtml, /id="brandMode">Workspace/);
  assert.doesNotMatch(appHtml, /Projeto dedicado/);
  assert.match(theme, /\.app-shell/);
  assert.match(theme, /\.left-rail/);
  assert.match(theme, /\.fd-nav/);
  assert.doesNotMatch(html, /class="rail-classic"/);
  assert.match(theme, /--accent:\s*#123E3D/);
  assert.match(theme, /--bg:\s*#FAFBF7/);
  assert.match(css, /\.studio-topbar\s*\{[^}]*position:\s*sticky/s);
  assert.match(css, /@media \(max-width: 720px\)/);
  assert.match(source, /studioTopbarTitle/);
  assert.match(source, /topbarHostStatus/);
});
test('Core project onboarding creates only a project and binds through the trusted native folder picker', async () => {
  const html = await fs.readFile(path.join(productRoot, 'desktop', 'ui.html'), 'utf8');
  const source = await fs.readFile(path.join(productRoot, 'desktop', 'orchestrator-ui.mjs'), 'utf8');
  const theme = await fs.readFile(path.join(productRoot, 'desktop', 'forge-shell-theme.css'), 'utf8');
  const preload = await fs.readFile(path.join(productRoot, 'desktop', 'preload.cjs'), 'utf8');
  const main = await fs.readFile(path.join(productRoot, 'desktop', 'main.mjs'), 'utf8');
  const service = await fs.readFile(path.join(productRoot, 'src', 'orchestrator-service.mjs'), 'utf8');
  const start = source.indexOf("$('newProjectForm').addEventListener('submit',event=>{");
  const end = source.indexOf("$('renameProjectForm').addEventListener('submit',event=>{", start);
  assert.ok(start >= 0 && end > start);
  const createHandler = source.slice(start, end);
  assert.match(createHandler, /command\('project_create',input\)/);
  assert.doesNotMatch(createHandler, /mission_create/);
  assert.match(source, /forgeWorkspaceChoose/);
  assert.match(source, /forgeWorkspaceStatus/);
  assert.match(html, /id="bindProjectWorkspaceButton"/);
  assert.match(html, /Objetivo do projeto \(opcional\)/);
  assert.match(theme, /\.project-identity button/);
  assert.match(preload, /forgeWorkspaceChoose: projectId => ipcRenderer\.invoke\('ordax:forge:workspace:choose',projectId\)/);
  assert.match(main, /dialog\.showOpenDialog\(win,/);
  assert.match(main, /forgeLocalWorkspaces\.bindSelected\(projectId,chosen\.filePaths\[0\]\)/);
  assert.match(service, /operation==='project_create'/);
});
test('host serves the Studio shell under the same restrictive policy', async () => {
  const server = createHostBrowserServer({productRoot, assetsRoot: path.join(productRoot, 'data', 'assets'), invoke: async () => null});
  const {origin} = await server.listen();
  try {
    for (const route of ['/studio', '/studio.html', '/studio.css', '/studio.mjs', '/studio-model.mjs', '/studio-async.mjs', '/host-browser-bridge.js', '/forge-shell-theme.css']) {
      const response = await fetch(origin + route);
      assert.equal(response.status, 200, route);
      assert.match(response.headers.get('content-security-policy'), /default-src 'none'; script-src 'self'/);
      assert.match(response.headers.get('x-frame-options'), /DENY/);
    }
    const page = await (await fetch(origin + '/studio')).text();
    assert.doesNotMatch(page, /<script>(?!\s*<\/script>)|<script(?![^>]*\bsrc=)[^>]*>/, 'no inline scripts under script-src self');
    for (const id of ['railProjects', 'overview', 'project', 'viewIframe', 'activityFeed', 'taskList',
      'convHistoryMessages', 'viewInspect', 'viewInspection', 'pilotBadge', 'pilotDetail', 'hostBrowserConfirmation',
      'hostBrowserConfirmationApprove', 'hostBrowserConfirmationCancel', 'hostBrowserSessionNotice'])
      assert.match(page, new RegExp('id="' + id + '"'), id);
    assert.match(page, /sandbox="allow-scripts allow-same-origin"/);
  } finally { await server.close(); }
});

test('recent recorded actions read as "Em atividade" even with an expired reservation', () => {
  const now = Date.parse('2026-12-08T03:00:00.000Z');
  const expired = activity({counts: {tasks: 1, active: 0, idle: 0, expired: 1},
    tasks: [{taskId: 'task_a', title: 'Refazer checkout', state: 'expired', claim: {leaseUntil: '2026-12-08T00:00:00.000Z'}}],
    workUpdates: {entries: [{kind: 'action', operation: 'forge_repository_document_apply', target: 'src/App.tsx',
      ingress: 'remote_gateway', outcome: 'ok', createdAt: '2026-12-08T02:58:00.000Z'}]}});
  assert.equal(projectState(expired, P, now), 'acting');
  assert.equal(PROJECT_STATES.acting.tone, 'accent');
  assert.equal(projectState(expired, P, now + 60 * 60 * 1000), 'stalled', 'old actions do not count as acting');
  const pulse = projectPulse(expired, now);
  assert.equal(pulse.live, true);
  assert.equal(pulse.actor, 'GPT');
  assert.equal(pulse.ago, 'há 2 min');
  assert.equal(projectPulse(activity(), now).live, false);
  const card = projectCard({id: P, name: 'Achegue-se'}, {activity: expired, now});
  assert.equal(card.state, 'acting');
  assert.equal(overviewTotals([card]).working, 1);
});

test('feed rows read as one human line and repeated reads collapse', () => {
  assert.equal(operationVerb('forge_repository_document_apply'), 'editou');
  assert.equal(operationVerb('unknown_tool_name'), 'unknown tool name');
  assert.equal(shortTarget('apps/forge/product/desktop/studio.mjs'), 'studio.mjs');
  assert.equal(shortTarget('ordaxsystems/acheguese main'), 'ordaxsystems/acheguese main');
  assert.deepEqual(activityLine({kind: 'action', operation: 'repository_document_save', target: 'src/a/App.tsx',
    ingress: 'owner_loopback', outcome: 'failed', content: '{"error":"x"}'}),
  {actor: 'MCP local', verb: 'salvou', object: 'App.tsx', text: '', failed: true});
  assert.equal(activityLine({kind: 'progress', content: '{"ok":true}'}).text, '', 'raw JSON never becomes the line');
  assert.equal(activityLine({kind: 'request', content: 'Botão fixo\nsegunda'}).actor, 'Você');
  const feed = activityFeed(activity({workUpdates: {entries: [
    {seq: 4, kind: 'action', operation: 'repository_file_read', target: 'a.ts', ingress: 'remote_gateway', createdAt: '2026-12-02T21:03:00.000Z'},
    {seq: 3, kind: 'action', operation: 'repository_file_read', target: 'b.ts', ingress: 'remote_gateway', createdAt: '2026-12-02T21:02:00.000Z'},
    {seq: 2, kind: 'action', operation: 'repository_file_read', target: 'c.ts', ingress: 'owner_loopback', createdAt: '2026-12-02T21:01:00.000Z'},
    {seq: 1, kind: 'progress', content: 'Feito', createdAt: '2026-12-02T21:00:00.000Z'}
  ]}}));
  assert.equal(feed[0].line.verb, 'leu');
  const rows = groupFeed(feed);
  assert.deepEqual(rows.map(row => row.count), [2, 1, 1], 'different actor is never merged');
  assert.deepEqual(rows[0].members.map(member => member.target), ['a.ts', 'b.ts']);
});

test('problems carry a reason and a way out that stays inside the passive UI', () => {
  const now = Date.parse('2026-12-08T03:00:00.000Z');
  const stalled = activity({counts: {tasks: 1, active: 0, idle: 0, expired: 1},
    tasks: [{taskId: 'task_a', title: 'Refazer checkout', state: 'expired', claim: {leaseUntil: '2026-12-08T00:00:00.000Z'}}],
    userNoteInbox: {pendingCount: 1},
    workUpdates: {entries: [{kind: 'blocked', content: 'Qual frete usar?', createdAt: '2026-12-07T20:00:00.000Z'}]}});
  const status = {repositoryProcessPortAvailable: false, projectScope: {mode: 'dedicated', editionId: 'acheguese'},
    uncertainByProject: [{projectId: P, count: 1}, {projectId: 'project_other', count: 4}]};
  const issues = projectIssues({projectId: P, projectName: 'Achegue-se', status, activity: stalled, now,
    preview: {live: false, reason: 'forge_preview_scope_unavailable', message: 'Projeto sem escopo de preview.'}});
  assert.deepEqual(issues.map(issue => issue.id), ['uncertain', 'blocked', 'notes', 'expired', 'preview']);
  assert.match(issues[0].title, /Uma ação/, 'counts only this project');
  assert.match(issues[3].reason, /expirou há 3 h/);
  assert.match(issues[3].actions[0].text, /task_a/);
  assert.match(issues[4].actions[0].text, /-Edition acheguese .*-ApproveRepositoryProcess/);
  for (const issue of issues) {
    assert.ok(issue.reason.length > 10, issue.id + ' explains why');
    assert.ok(issue.actions.length > 0, issue.id + ' offers a way out');
    for (const action of issue.actions) assert.ok(['copy', 'tab', 'link', 'refresh'].includes(action.kind), action.kind);
  }
  const noProcess = projectIssues({projectId: P, status: {repositoryProcessPortAvailable: true}, activity: activity(),
    preview: {live: false, reason: 'forge_preview_no_live_process', message: 'Nenhum servidor de preview rodando neste projeto.'}});
  assert.equal(noProcess[0].title, 'Preview desligado');
  assert.deepEqual(projectIssues({projectId: P, activity: activity(), preview: {live: true}}), []);
});

test('the pulse never guesses: offline, connecting and acting are distinct', () => {
  const now = Date.parse('2026-12-02T21:05:00.000Z');
  assert.equal(pulseSegments({hostOnline: null}).pen.label, 'Conectando…');
  assert.equal(pulseSegments({hostOnline: false}).pen.tone, 'danger');
  assert.equal(pulseSegments({hostOnline: true, status: {}, activity: null, projectId: P}).hand.label, 'Sem leitura');
  const acting = activity({workUpdates: {entries: [{kind: 'action', operation: 'repository_document_apply',
    target: 'src/App.tsx', ingress: 'remote_gateway', createdAt: '2026-12-02T21:04:00.000Z'}]}});
  const segments = pulseSegments({hostOnline: true, status: {}, activity: acting, projectId: P, now,
    preview: {live: true, port: 5181}});
  assert.equal(segments.hand.label, 'Agindo agora');
  assert.equal(segments.hand.detail, 'GPT editou App.tsx · há 1 min');
  assert.equal(segments.paper.label, 'Ao vivo');
});

test('Studio shows state, problems and live feed without inventing data', async () => {
  const html = await fs.readFile(path.join(productRoot, 'desktop', 'studio.html'), 'utf8');
  const source = await fs.readFile(path.join(productRoot, 'desktop', 'studio.mjs'), 'utf8');
  const css = await fs.readFile(path.join(productRoot, 'desktop', 'studio.css'), 'utf8');
  for (const id of ['projectPulse', 'projectAttention', 'feedLive', 'overviewUnread', 'kpiStalled', 'viewEmptyActions', 'tasksCount'])
    assert.match(html, new RegExp('id="' + id + '"'), id);
  assert.match(html, /data-reconnect/);
  const offlineNotice = html.match(/<div class="notice" id="hostBrowserOfflineNotice"[\s\S]*?<\/div>/);
  assert.ok(offlineNotice, 'offline notice exists');
  assert.match(offlineNotice[0], /id="hostBrowserReconnectNow"/, 'offline notice button probes the Host session instead of reloading the page');
  assert.doesNotMatch(offlineNotice[0], /data-reconnect/, 'offline notice button must not reload the page');
  assert.match(source, /state\.readOk/, 'a failed read never renders as zero projects');
  assert.match(source, /projectScope\?\.mode === 'dedicated'/, 'no Novo projeto in a dedicated edition');
  assert.match(source, /navigator\.clipboard\.writeText/);
  assert.match(css, /@media \(min-width: 721px\) and \(max-width: 1100px\)/);
  assert.match(css, /\.side \{ order: -1;/, 'phone shows activity before the preview');
  assert.match(css, /prefers-reduced-motion/);
});

test('a reservation kept alive without project work is not shown as working', () => {
  const now = Date.parse('2026-12-08T05:00:00.000Z');
  const held = entries => activity({counts: {tasks: 1, active: 1, idle: 0, expired: 0}, workUpdates: {entries}});
  assert.equal(projectState(held([]), P, now), 'working', 'a fresh reservation with no work yet still reads as working');
  assert.equal(projectState(held([{kind: 'progress', content: 'ok', createdAt: '2026-12-08T04:50:00.000Z'}]), P, now), 'working');
  assert.equal(projectState(held([{kind: 'progress', content: 'ok', createdAt: '2026-12-08T03:00:00.000Z'}]), P, now), 'reserved');
  assert.equal(PROJECT_STATES.reserved.tone, 'muted');
  assert.equal(overviewTotals([{state: 'reserved'}]).working, 0);
  assert.equal(pulseSegments({hostOnline: true, status: {}, projectId: P, now,
    activity: held([{kind: 'progress', content: 'ok', createdAt: '2026-12-08T03:00:00.000Z'}])}).hand.label, 'Reservada, sem ação');
});

test('the Forge\'s own activity is one separate feed, never a project\'s', async () => {
  const forge = (seq, operation, client = null) => ({seq, kind: 'action', operation, target: '', ingress: 'owner_loopback',
    client, scope: 'forge', createdAt: '2026-12-08T04:0' + seq + ':00.000Z'});
  const a = activity({forgeActivity: {entries: [forge(3, 'work_claim', 'forge-preview-supervisor'), forge(1, 'projects_list')]}});
  const b = activity({forgeActivity: {entries: [forge(2, 'host_health'), forge(1, 'projects_list')]}});
  const feed = forgeActivityFeed([a, b]);
  assert.deepEqual(feed.map(entry => entry.seq), [3, 2, 1], 'merged, newest first, no duplicates');
  assert.equal(feed[0].maintenance, 'Supervisor de preview');
  assert.equal(feed[0].line.actor, 'Forge');
  assert.equal(feed[1].line.verb, 'conferiu a saúde do Forge');
  assert.deepEqual(activityFeed(a), [], 'Forge entries never enter the project feed');
  const html = await fs.readFile(path.join(productRoot, 'desktop', 'studio.html'), 'utf8');
  assert.match(html, /id="forgeActivity"/);
  assert.match(html, /Não entram na atividade de nenhum projeto/);
});
