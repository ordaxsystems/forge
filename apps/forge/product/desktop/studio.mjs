// Forge Studio — controller of the Studio shell.
// Read-only view over the canonical Forge read tools: it never writes to a
// repository, never claims a Task and never calls an MCP-only read. Every
// datum shown comes from window.ordax (Host bridge or Electron preload).
import {
  VIEWPORTS, PROJECT_STATES, parseRoute, routeFor, projectCard, overviewTotals, activityFeed,
  activeTask, gatewayState, previewState, relativeTime, clockTime, isProjectId,
  groupFeed, projectIssues, pulseSegments, forgeActivityFeed
} from './studio-model.mjs';
import {settleRead} from './studio-async.mjs';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'text') node.textContent = String(value);
    else if (key === 'style') node.setAttribute('style', value);
    else node.setAttribute(key, value === true ? '' : String(value));
  }
  for (const child of children) if (child) node.append(child);
  return node;
}

const STORAGE_KEY = 'forge.studio.v1';
function loadPrefs() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {}; } catch { return {}; }
}
function savePrefs(patch) {
  const next = {...loadPrefs(), ...patch};
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch {}
  return next;
}

const state = {
  api: null,
  status: null,
  projects: [],
  activity: new Map(),
  works: new Map(),
  preview: new Map(),
  conversation: new Map(),
  pilot: new Map(),
  viewInspection: null,
  route: parseRoute(location.hash),
  filter: '',
  side: loadPrefs().side || 'activity',
  viewMode: 'live',
  viewport: loadPrefs().viewport || 'fluid',
  loading: false,
  lastLoadedAt: null,
  // True only after a successful canonical read; a failed refresh keeps the
  // last data visible but marked stale instead of showing "0 projects".
  readOk: false,
  hostOnline: false,
  attempted: false,
  previewKey: null
};

async function call(operation, input = {}) {
  return state.api.orchestratorInvoke(operation, input);
}

async function settle(promise) {
  return settleRead(promise);
}

// ---------- data ----------
async function loadAll() {
  if (!state.api || state.loading) return;
  state.loading = true;
  setStatus('Atualizando…');
  try {
    const [status, list] = await Promise.all([settle(call('status')), settle(call('projects_list'))]);
    state.status = status?.__error ? null : status;
    state.hostOnline = Boolean(state.status);
    if (list?.__error || !Array.isArray(list?.projects)) {
      // Keep what was last read; never turn a failed read into "no projects".
      setStatus(state.readOk ? 'Sem conexão · mostrando a última leitura de ' + clockTime(state.lastLoadedAt)
        : 'Sem conexão com o Forge');
      return;
    }
    state.projects = list.projects.filter(project => isProjectId(project.id));
    const activities = await Promise.all(state.projects.map(project =>
      settle(call('project_activity', {projectId: project.id})).then(result => [project.id, result])));
    for (const [projectId, result] of activities) if (!result?.__error) state.activity.set(projectId, result);
    const current = state.route.projectId;
    if (current && state.projects.some(project => project.id === current)) await loadProject(current);
    state.readOk = true;
    state.lastLoadedAt = new Date().toISOString();
    setStatus(state.projects.length + ' projeto(s) · leitura canônica do Forge');
  } finally {
    state.loading = false;
    state.attempted = true;
    render();
  }
}

async function loadProject(projectId) {
  const [works, activity] = await Promise.all([
    settle(call('work_list', {projectId})),
    settle(call('project_activity', {projectId}))
  ]);
  if (!works?.__error) state.works.set(projectId, Array.isArray(works?.works) ? works.works : []);
  if (!activity?.__error) state.activity.set(projectId, activity);
  await loadPilot(projectId, activity);
  await loadPreview(projectId);
  if (state.side === 'conversation')
    await loadConversation(projectId, activeTask(activity)?.taskId || null, {mode: 'reset'});
}

async function loadPilot(projectId, activity) {
  const listing = await settle(call('orchestrators_list', {projectId}));
  if (listing?.__error) {
    state.pilot.set(projectId, {error: String(listing.__error).slice(0, 120)});
    return;
  }
  const orchestrators = Array.isArray(listing?.orchestrators) ? listing.orchestrators : [];
  const selectedId = activity?.project?.orchestratorId || activity?.orchestrator?.id || null;
  const selected = selectedId ? orchestrators.find(item => item.id === selectedId)
    : orchestrators.length === 1 ? orchestrators[0] : null;
  if (!selected) {
    state.pilot.set(projectId, {reason: orchestrators.length ? 'coordinator_selection_required' : 'no_coordinator',
      coordinatorCount: orchestrators.length});
    return;
  }
  const status = await settle(call('pilot_runtime_status', {projectId, orchestratorId: selected.id}));
  state.pilot.set(projectId, status?.__error
    ? {orchestrator: selected, error: String(status.__error).slice(0, 120)}
    : {orchestrator: selected, status});
}

async function loadPreview(projectId) {
  if (typeof state.api.forgeLivePreviewStatus !== 'function') {
    state.preview.set(projectId, {live: false, reason: 'desktop', message:
      'O View ao vivo roda no Forge pelo navegador (Host). Abra o Forge pelo link local para ver o projeto aqui.'});
    return;
  }
  const proof = await settle(Promise.resolve().then(() => state.api.forgeLivePreviewStatus(projectId)));
  state.preview.set(projectId, proof?.__error ? {live: false, reason: 'error', message: 'Não foi possível ler o preview pelo Host.'}
    : previewState(proof, projectId));
}

function renderConversation(projectId) {
  const record = state.conversation.get(projectId);
  const list = $('#convHistoryMessages');
  if (!record?.taskId) {
    $('#convHistoryStatus').textContent = 'Nenhuma Task vinculada à conversa deste projeto.';
    list.replaceChildren();
    $('#convHistoryOlder').disabled = true;
    $('#convHistoryRecent').hidden = true;
    return;
  }
  const total = Number(record.total || 0);
  $('#convHistoryStatus').textContent = record.loading ? 'Lendo histórico canônico…'
    : record.error ? 'Histórico indisponível: ' + record.error
    : (total ? 'Página ' + (record.pageIndex + 1) + ' · ' + record.messages.length + ' de ' + total + ' mensagens'
      : 'Esta Task ainda não tem mensagens persistidas.');
  $('#convHistoryOlder').disabled = record.loading || !record.hasMore;
  $('#convHistoryRecent').hidden = record.pageIndex === 0;
  $('#convHistoryRecent').disabled = record.loading || record.pageIndex === 0;
  list.replaceChildren(...record.messages.map(message => {
    const automatic = message.role === 'user' && message.author_source === 'orchestrator';
    const role = automatic ? 'orchestrator' : message.role === 'user' ? 'user' : 'assistant';
    const author = automatic ? 'OrdaX · envio automático' : message.role === 'user' ? 'Você' : 'ChatGPT';
    const at = message.created_at || message.createdAt || message.timestamp || '';
    const assets = Array.isArray(message.assets) ? message.assets : [];
    const assetNames = assets.slice(0, 8).map(asset => {
      const name = String(asset.display_name || asset.filename || asset.name || asset.kind || 'anexo');
      return name.split(/[\\\\/]/).at(-1).slice(0, 90);
    });
    const item = el('li', {class: 'conversation-message', 'data-role': role}, [
      el('div', {class: 'conversation-message-head'}, [
        el('strong', {text: author}),
        el('time', {datetime: at || null, text: relativeTime(at) || (at ? clockTime(at) : '')})
      ]),
      el('div', {class: 'conversation-message-body', text: String(message.content || '').slice(0, 12000)}),
      assets.length ? el('div', {class: 'conversation-message-assets', text:
        assetNames.join(' · ') + (assets.length > assetNames.length ? ' · +' + (assets.length - assetNames.length) : '')}) : null
    ]);
    return item;
  }));
}

async function loadConversation(projectId, taskId, {mode = 'reset'} = {}) {
  if (!projectId) return;
  let record = state.conversation.get(projectId);
  if (!taskId) {
    state.conversation.set(projectId, {taskId: null, messages: [], total: 0, hasMore: false,
      nextCursor: null, pageIndex: 0, cursors: [null], loading: false, error: null});
    renderConversation(projectId);
    return;
  }
  if (mode === 'reset' || !record || record.taskId !== taskId) {
    record = {taskId, messages: [], total: 0, hasMore: false, nextCursor: null,
      pageIndex: 0, cursors: [null], loading: false, error: null};
    state.conversation.set(projectId, record);
  }
  if (record.loading) return;
  let before = null;
  let targetPage = 0;
  if (mode === 'older') {
    if (!record.hasMore || !record.nextCursor) return;
    before = record.nextCursor;
    targetPage = record.pageIndex + 1;
  } else if (mode === 'recent') {
    if (record.pageIndex === 0) return;
    targetPage = record.pageIndex - 1;
    before = record.cursors[targetPage] ?? null;
  }
  if (typeof state.api?.loadMessagePage !== 'function') {
    record.error = 'leitura de mensagens não está disponível neste Host';
    renderConversation(projectId);
    return;
  }
  record.loading = true;
  record.error = null;
  renderConversation(projectId);
  try {
    const page = await settle(Promise.resolve().then(() => state.api.loadMessagePage(taskId, before)));
    if (page?.__error) throw Object.assign(new Error(page.__error), {code: page.__error});
    if (state.conversation.get(projectId) !== record || record.taskId !== taskId) return;
    record.messages = Array.isArray(page?.messages) ? page.messages : [];
    record.total = Number(page?.total_messages || 0);
    record.hasMore = page?.has_more === true;
    record.nextCursor = page?.next_cursor || null;
    record.pageIndex = targetPage;
    if (mode === 'older') record.cursors[targetPage] = before;
    record.cursors = record.cursors.slice(0, targetPage + 1);
  } catch (error) {
    if (state.conversation.get(projectId) === record)
      record.error = String(error?.code || error?.message || 'falha de leitura').slice(0, 120);
  } finally {
    if (state.conversation.get(projectId) === record) {
      record.loading = false;
      renderConversation(projectId);
    }
  }
}

async function inspectForgeView() {
  const button = $('#viewInspect');
  const panel = $('#viewInspection');
  const title = $('#viewInspectionTitle');
  const status = $('#viewInspectionStatus');
  const detail = $('#viewInspectionDetail');
  const controls = $('#viewInspectionControls');
  button.disabled = true;
  panel.hidden = false;
  title.textContent = 'Inspeção somente leitura';
  status.textContent = 'consultando…';
  detail.textContent = 'Lendo o estado do Forge e os controles visíveis, sem clicar, focar ou capturar pixels.';
  controls.replaceChildren();
  try {
    const viewStatus = await settle(call('app_view_status'));
    const inspection = await settle(call('app_ui_inspect'));
    if (viewStatus?.__error && inspection?.__error) {
      status.textContent = 'indisponível';
      detail.textContent = 'O Host não conseguiu ler o estado nem inspecionar a interface: ' +
        String(inspection.__error).slice(0, 120);
      return;
    }
    const stateView = inspection?.state || inspection?.inspection || inspection;
    const headings = Array.isArray(stateView?.headings) ? stateView.headings : [];
    const visibleControls = Array.isArray(stateView?.controls) ? stateView.controls : [];
    const available = inspection?.available === true || stateView?.schema === 'ordax.forge.app-ui-dom/1';
    status.textContent = available ? 'inspecionado' : 'sem alvo visível';
    const parts = [];
    if (viewStatus?.__error) parts.push('Estado da janela: ' + String(viewStatus.__error));
    else if (viewStatus?.available === false) parts.push('Estado da janela: ' + String(viewStatus.reason || 'indisponível'));
    else parts.push('Estado da janela lido pelo Forge.');
    if (stateView?.title) parts.push('Tela: ' + String(stateView.title).slice(0, 120));
    if (stateView?.source) parts.push('Origem: ' + String(stateView.source).slice(0, 80));
    detail.textContent = parts.join(' · ');
    const rows = [
      ...headings.slice(0, 12).map(item => 'Título ' + String(item.level || '') + ': ' + String(item.text || '').slice(0, 120)),
      ...visibleControls.slice(0, 24).map((item, index) => {
        const label = String(item.label || ('Controle ' + index)).slice(0, 120);
        return label + (item.interactable === true ? ' · disponível' : item.disabled ? ' · desativado' : ' · somente leitura');
      })
    ];
    controls.replaceChildren(...rows.map(text => el('li', {text})));
    if (!rows.length) controls.append(el('li', {text: 'Nenhum título ou controle visível foi retornado.'}));
  } finally {
    button.disabled = false;
  }
}

let refreshTimer = null;
function scheduleRefresh(delay = 600) {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => { void loadAll(); }, delay);
}

// ---------- render ----------
function setStatus(text) {
  const line = $('#statusLine');
  if (line) line.textContent = text;
}

function cards() {
  return state.projects.map(project => projectCard(project, {
    activity: state.activity.get(project.id) || null,
    works: state.works.get(project.id) || null
  }));
}

function render() {
  const route = state.route;
  const studio = $('#studio');
  studio.dataset.route = route.view;
  const projectExists = route.view === 'project' && state.projects.some(project => project.id === route.projectId);
  const activeProject = projectExists ? state.projects.find(project => project.id === route.projectId) : null;
  const topbarTitle = $('#studioTopbarTitle');
  if (topbarTitle) topbarTitle.textContent = activeProject?.name || 'Painel geral';
  $('#overview').hidden = projectExists;
  $('#project').hidden = !projectExists;
  if (projectExists) $('#overviewLink').removeAttribute('aria-current');
  else $('#overviewLink').setAttribute('aria-current', 'page');
  // A dedicated edition holds exactly one project and cannot create another:
  // never offer a "Novo projeto" button that the architecture forbids.
  const dedicated = state.status?.projectScope?.mode === 'dedicated';
  for (const id of ['railNewProject', 'topbarNewProject']) { const node = $('#' + id); if (node) node.hidden = dedicated; }
  const createHint = $('#overviewEmptyCreate');
  if (createHint) createHint.hidden = dedicated;
  studio.dataset.stale = String(state.readOk && !state.hostOnline);
  renderHealth();
  renderRail();
  if (!$('#overview').hidden) renderOverview();
  if (!$('#project').hidden) renderProject(route.projectId);
  const updated = $('#statusUpdated');
  if (updated) updated.textContent = state.lastLoadedAt ? 'atualizado ' + clockTime(state.lastLoadedAt) : '';
}

function renderHealth() {
  const host = $('#healthHost');
  host.textContent = state.status ? 'online' : state.api ? 'sem leitura' : 'indisponível';
  host.dataset.tone = state.status ? 'accent' : 'danger';
  const topbarHost = $('#topbarHostStatus');
  if (topbarHost) {
    topbarHost.dataset.tone = state.status ? 'accent' : 'danger';
    topbarHost.lastChild.textContent = state.status ? 'Core online' : state.api ? 'Core sem leitura' : 'Core offline';
  }
  const gateway = gatewayState(state.status);
  const gatewayNode = $('#healthGateway');
  gatewayNode.textContent = gateway.label;
  gatewayNode.dataset.tone = gateway.tone;
  gatewayNode.title = gateway.detail || '';
  const totals = overviewTotals(cards());
  const active = $('#healthActive');
  active.textContent = state.readOk ? totals.working + ' de ' + totals.projects : '—';
  active.dataset.tone = totals.working ? 'accent' : 'muted';
}

function renderRail() {
  const list = $('#railProjects');
  const filter = state.filter.trim().toLowerCase();
  const items = cards().filter(card => !filter || card.name.toLowerCase().includes(filter));
  list.replaceChildren(...items.map(card => {
    const current = state.route.view === 'project' && state.route.projectId === card.id;
    const sub = card.state === 'working' && card.task ? card.task.title
      : card.state === 'acting' && card.pulse.ago ? 'Em atividade · ' + card.pulse.ago : card.stateLabel;
    return el('li', {}, [el('a', {
      class: 'rail-project', href: routeFor('project', card.id), 'aria-current': current ? 'page' : null,
      title: card.name + ' — ' + card.stateLabel
    }, [
      el('span', {class: 'avatar', style: '--hue:' + card.hue, 'aria-hidden': 'true', text: card.initials}),
      el('span', {class: 'rail-project-copy'}, [
        el('strong', {text: card.name}),
        el('small', {'data-tone': card.tone, text: sub})
      ]),
      el('span', {class: 'dot', 'data-tone': card.tone, 'aria-label': card.stateLabel})
    ])]);
  }));
}

function renderOverview() {
  document.title = 'Painel geral · Forge';
  const all = cards();
  const totals = overviewTotals(all);
  const known = state.readOk;
  $('#kpiProjects').textContent = known ? String(totals.projects) : '—';
  $('#kpiWorking').textContent = known ? String(totals.working) : '—';
  $('#kpiWaiting').textContent = known ? String(totals.waiting) : '—';
  const kpiStalled = $('#kpiStalled');
  kpiStalled.textContent = known ? String(totals.stalled) : '—';
  kpiStalled.dataset.tone = totals.stalled ? 'danger' : 'muted';
  const gateway = gatewayState(state.status);
  const kpiGateway = $('#kpiGateway');
  kpiGateway.textContent = state.status ? gateway.label : '—';
  kpiGateway.dataset.tone = gateway.tone;
  $('#overviewUnread').hidden = state.hostOnline || !state.attempted;
  renderForgeActivity();
  $('#overviewEmpty').hidden = all.length > 0 || !known;
  $('#projectCards').replaceChildren(...all.map(card => {
    const issue = projectIssues({projectId: card.id, projectName: card.name, status: state.status,
      activity: state.activity.get(card.id) || null, preview: state.preview.get(card.id) || null})
      .find(item => item.tone !== 'muted');
    const pulseLine = card.pulse.line
      ? [card.pulse.actor || card.pulse.line.actor, card.pulse.line.verb, card.pulse.line.object || card.pulse.line.text]
        .filter(Boolean).join(' ') : '';
    return el('a', {class: 'card', href: routeFor('project', card.id), 'data-tone': card.tone}, [
    el('div', {class: 'card-head'}, [
      el('span', {class: 'avatar', style: '--hue:' + card.hue, 'aria-hidden': 'true', text: card.initials}),
      el('h2', {text: card.name}),
      el('span', {class: 'state-pill', 'data-tone': card.tone, text: card.stateLabel})
    ]),
    el('div', {class: 'card-pulse', 'data-live': String(card.pulse.live)}, [
      el('i', {'aria-hidden': 'true'}),
      el('span', {text: pulseLine ? 'Última ação: ' + pulseLine : 'Nenhuma ação registrada ainda.'}),
      card.pulse.ago ? el('time', {datetime: card.pulse.at, text: card.pulse.ago}) : null
    ]),
    el('div', {class: 'card-task', text: card.task ? 'Task: ' + card.task.title : 'Nenhuma Task em andamento.'}),
    issue ? el('div', {class: 'card-issue', 'data-tone': issue.tone, text: issue.title + ' — abrir para resolver'}) : null,
    card.pendingNotes ? el('div', {class: 'card-note', text: card.pendingNotes + ' nota(s) sua(s) aguardando resposta da IA'}) : null,
    card.objective ? el('div', {class: 'card-objective', text: card.objective}) : null,
    el('div', {class: 'card-meta'}, [
      el('span', {text: card.taskCount === 1 ? '1 Task' : card.taskCount + ' Tasks'}),
      el('span', {text: card.lastActivity ? 'última atividade ' + card.lastActivity : 'sem atividade'})
    ])
  ]);
  }));
}

function renderProject(projectId) {
  const project = state.projects.find(item => item.id === projectId);
  const activity = state.activity.get(projectId) || null;
  const card = projectCard(project, {activity, works: state.works.get(projectId) || null});
  document.title = card.name + ' · Forge';
  $('#projectTitle').textContent = card.name;
  const repo = $('#projectRepo');
  repo.hidden = !card.repository;
  repo.textContent = card.repository.replace(/^https:\/\/github\.com\//, '');
  const pill = $('#projectState');
  pill.textContent = card.stateLabel;
  pill.dataset.tone = card.tone;
  const task = activeTask(activity);
  $('#projectTask').textContent = task
    ? (task.state === 'active' ? 'Task ativa: ' : 'Última Task: ') + task.title +
      (task.lastActivityAt ? ' · ' + relativeTime(task.lastActivityAt) : '')
    : 'Sem Task ativa.';
  renderPulse(projectId, activity);
  renderAttention(projectId, card.name, activity);
  renderSide(projectId, activity);
  renderView(projectId);
}

// Pen (Forge) · hand (AI) · paper (project): the answer to "is it working?"
// at a glance, each part with its own honest state.
function renderPulse(projectId, activity) {
  const segments = pulseSegments({hostOnline: state.attempted ? state.hostOnline : null, status: state.status, activity,
    preview: state.preview.get(projectId) || null, projectId});
  const parts = [['pen', 'Caneta', 'Forge'], ['hand', 'Mão', 'IA'], ['paper', 'Papel', 'Projeto']];
  $('#projectPulse').replaceChildren(...parts.map(([key, metaphor, name]) => {
    const segment = segments[key];
    return el('li', {class: 'pulse-part', 'data-part': key, 'data-tone': segment.tone}, [
      el('span', {class: 'pulse-name'}, [el('i', {'aria-hidden': 'true'}), el('span', {text: name}),
        el('small', {text: metaphor})]),
      el('strong', {text: segment.label}),
      segment.detail ? el('span', {class: 'pulse-detail', title: segment.detail, text: segment.detail}) : null
    ]);
  }));
}

function renderAttention(projectId, projectName, activity) {
  const all = projectIssues({projectId, projectName, status: state.status, activity,
    preview: state.preview.get(projectId) || null});
  // The preview problem is shown where it happens: inside the empty preview.
  const previewIssue = all.find(issue => issue.id === 'preview') || null;
  $('#viewEmptyActions').replaceChildren(...(previewIssue ? previewIssue.actions.map(action => issueButton(action)) : []));
  if (previewIssue) {
    $('#viewEmptyTitle').textContent = previewIssue.title;
    $('#viewEmptyText').textContent = previewIssue.reason;
  }
  const issues = all.filter(issue => issue.id !== 'preview');
  const section = $('#projectAttention');
  section.hidden = issues.length === 0;
  section.replaceChildren(...issues.map(issue => el('article', {class: 'issue', 'data-tone': issue.tone, 'data-issue': issue.id}, [
    el('div', {class: 'issue-copy'}, [el('strong', {text: issue.title}), el('p', {text: issue.reason})]),
    el('div', {class: 'issue-actions'}, issue.actions.map(action => issueButton(action)))
  ])));
}

function issueButton(action) {
  if (action.kind === 'link') return el('a', {class: 'button', href: action.href, text: action.label});
  const button = el('button', {class: 'button', type: 'button', text: action.label});
  if (action.kind === 'copy') button.classList.add('primary');
  button.addEventListener('click', () => { void runIssueAction(action, button); });
  return button;
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = el('textarea', {class: 'copy-buffer', readonly: true, 'aria-hidden': 'true'});
    area.value = text;
    document.body.append(area);
    area.select();
    let copied = false;
    try { copied = document.execCommand('copy'); } catch {}
    area.remove();
    return copied;
  }
}

// Each action stays within the passive UI: copy the request for the AI, open
// a tab, or read again. The AI (MCP) keeps every claim and write authority.
async function runIssueAction(action, button) {
  if (action.kind === 'copy') {
    const label = action.label;
    const copied = await copyText(action.text);
    button.textContent = copied ? 'Copiado — cole para a IA' : 'Não deu para copiar';
    button.title = action.text;
    setTimeout(() => { button.textContent = label; }, 2600);
    return;
  }
  if (action.kind === 'tab') {
    state.side = action.tab;
    savePrefs({side: state.side});
    render();
    $('.side')?.scrollIntoView({behavior: 'smooth', block: 'start'});
    return;
  }
  if (action.kind === 'refresh') {
    const projectId = state.route.projectId;
    button.disabled = true;
    try { if (projectId) { state.previewKey = null; await loadProject(projectId); } await loadAll(); }
    finally { button.disabled = false; render(); }
  }
}

function renderPilot(projectId, task) {
  const badge = $('#pilotBadge');
  const statusLine = $('#pilotStatus');
  const detail = $('#pilotDetail');
  const record = state.pilot.get(projectId);
  badge.dataset.tone = 'muted';
  if (!record) {
    badge.textContent = 'sem leitura';
    statusLine.textContent = 'Estado do Piloto ainda não foi consultado.';
    detail.textContent = task ? 'Task acompanhada: ' + task.title : 'Nenhuma Task selecionada.';
    return;
  }
  if (record.error) {
    badge.textContent = 'indisponível';
    statusLine.textContent = 'Não foi possível ler o estado canônico do Piloto: ' + record.error;
    detail.textContent = task ? 'Task acompanhada: ' + task.title : 'Nenhuma Task selecionada.';
    return;
  }
  if (record.reason === 'no_coordinator') {
    badge.textContent = 'sem coordenador';
    statusLine.textContent = 'Este projeto não tem um coordenador para consultar.';
    detail.textContent = task ? 'Task acompanhada: ' + task.title : '';
    return;
  }
  if (record.reason === 'coordinator_selection_required') {
    badge.textContent = 'seleção necessária';
    statusLine.textContent = 'Há mais de um coordenador; nenhum foi escolhido automaticamente.';
    detail.textContent = 'A seleção explícita evita mostrar o estado do Piloto de outro coordenador.';
    return;
  }
  const pilot = record.status;
  if (pilot?.schema === 'ordax.forge.pilot-runtime-status/1') {
    badge.textContent = pilot.consentEnabled === true ? 'consentido · executor ausente' : 'desativado';
    statusLine.textContent = pilot.consentEnabled === true
      ? 'O consentimento está registrado, mas o runtime recuperável do Pilot ainda não está disponível.'
      : 'O Pilot está desativado; nenhum scheduler ou envio GPT automático está ativo.';
    detail.textContent = 'Runtime: ' + (pilot.runtimeAvailable === true ? 'disponível' : 'indisponível') +
      ' · scheduler: ' + (pilot.schedulerActive === true ? 'ativo' : 'inativo') +
      ' · envios GPT automáticos: desativados' +
      (pilot.blockedReason ? ' · bloqueio: ' + pilot.blockedReason : '') +
      (task ? ' · Task: ' + task.title : '');
    return;
  }
  if (!pilot || typeof pilot !== 'object') {
    badge.textContent = 'sem leitura';
    statusLine.textContent = 'O serviço não retornou um estado válido do Piloto.';
    detail.textContent = '';
    return;
  }
  const disabled = pilot.enabled !== true || pilot.automaticGPTSends !== true;
  badge.textContent = disabled ? 'desativado' : 'observação';
  if (pilot.legacyRecordOnly === true)
    statusLine.textContent = 'O backend expõe apenas registros históricos de continuação; o Piloto automático está desativado.';
  else if (pilot.enabled !== true)
    statusLine.textContent = 'A continuação automática está desativada no estado canônico do Forge.';
  else
    statusLine.textContent = 'O estado do Piloto foi lido; envios automáticos não são executados pela interface.';
  const periodic = pilot.periodicReview?.state || 'não informada';
  const proposals = pilot.nextProposals;
  const budget = proposals && Number.isFinite(Number(proposals.remaining))
    ? ' · propostas restantes ' + Number(proposals.remaining) + '/' + Number(proposals.maximum || 0) : '';
  detail.textContent = 'Envios GPT automáticos: ' + (pilot.automaticGPTSends === true ? 'permitidos pelo serviço' : 'desativados') +
    ' · revisão periódica: ' + periodic + budget + (task ? ' · Task: ' + task.title : '');
}

// Technical detail of one feed row, only when expanded: operation, full
// target, Task and the raw result. The row itself stays one human line.
function entryDetail(entry, line) {
  const detail = entry.detail || entry.text || '';
  const members = entry.members || [entry];
  const facts = [
    entry.operation ? ['Operação', entry.operation] : null,
    entry.ingress ? ['Entrada', entry.ingress] : null,
    entry.taskTitle ? ['Task', entry.taskTitle] : null,
    entry.outcome ? ['Resultado', entry.outcome] : null
  ].filter(Boolean);
  const targets = members.map(member => member.target).filter(Boolean);
  const showRaw = detail && detail !== entry.summary && detail !== entry.operation && detail !== entry.target &&
    detail !== entry.line?.text;
  if (!facts.length && !targets.length && !showRaw) return null;
  return el('details', {class: 'entry-detail'}, [
    el('summary', {title: 'Ver detalhes técnicos'}, [line]),
    facts.length ? el('dl', {}, facts.flatMap(([term, value]) => [el('dt', {text: term}), el('dd', {text: value})])) : null,
    targets.length ? el('ul', {class: 'entry-targets'}, targets.map(target => el('li', {class: 'mono', text: target}))) : null,
    showRaw ? el('pre', {text: detail}) : null
  ]);
}

function dayLabel(iso) {
  const at = new Date(iso || '');
  if (!Number.isFinite(at.getTime())) return '';
  const today = new Date();
  const start = date => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diff = Math.round((start(today) - start(at)) / 86400000);
  if (diff === 0) return 'Hoje';
  if (diff === 1) return 'Ontem';
  return String(at.getDate()).padStart(2, '0') + '/' + String(at.getMonth() + 1).padStart(2, '0');
}

// One line per action: "GPT editou App.tsx e mais 2". Written progress keeps
// its own first line. Failures are marked, never hidden.
function feedRow(entry) {
  const line = entry.line || {};
  const extra = entry.count > 1 ? (line.object ? ' e mais ' + (entry.count - 1) : ' (' + entry.count + '×)') : '';
  const title = entry.kind === 'action'
    ? [entry.ingress, entry.operation, entry.target].filter(Boolean).join(' · ')
    : entry.summary || entry.text;
  const lineNode = el('div', {class: 'entry-line', title}, [
        line.actor ? el('span', {class: 'entry-actor', text: line.actor}) : null,
        entry.kind !== 'action' ? el('span', {class: 'entry-kind', text: line.verb}) : null,
        entry.kind === 'action' ? el('span', {class: 'entry-verb', text: line.verb}) : null,
        line.object ? el('strong', {class: 'entry-object', text: line.object}) : null,
        extra ? el('span', {class: 'entry-more', text: extra}) : null,
        entry.maintenance ? el('span', {class: 'entry-more', text: '· ' + entry.maintenance}) : null,
        line.text ? el('span', {class: 'entry-text', text: line.text}) : null,
        line.failed ? el('span', {class: 'entry-badge', text: 'falhou'}) : null
      ]);
  return el('li', {'data-kind': entry.kind, 'data-outcome': entry.outcome || null, 'data-failed': String(Boolean(line.failed))}, [
    el('time', {datetime: entry.at || null, text: entry.time}),
    el('div', {class: 'entry'}, [entryDetail(entry, lineNode) || lineNode])
  ]);
}

// The Forge's own work: listed on the overview, never inside a project.
function renderForgeActivity() {
  const feed = forgeActivityFeed([...state.activity.values()], 20);
  $('#forgeActivity').hidden = feed.length === 0;
  $('#forgeFeed').replaceChildren(...groupFeed(feed).map(entry => feedRow(entry)));
}

function renderFeedLive() {
  const box = $('#feedLive');
  const online = state.hostOnline;
  box.dataset.tone = online ? 'accent' : state.attempted ? 'danger' : 'muted';
  $('#feedLiveLabel').textContent = online ? 'Ao vivo' : state.attempted ? 'Desconectado' : 'Conectando…';
  $('#feedLiveDetail').textContent = online
    ? 'cada ação aparece aqui assim que é gravada' + (state.lastLoadedAt ? ' · lido ' + clockTime(state.lastLoadedAt) : '')
    : state.lastLoadedAt ? 'última leitura ' + clockTime(state.lastLoadedAt) : '';
}

const TASK_STATE_LABELS = {active: 'em andamento', expired: 'reserva expirada', idle: 'parada'};

function renderSide(projectId, activity) {
  for (const button of $$('[data-side]')) button.setAttribute('aria-selected', String(button.dataset.side === state.side));
  for (const panel of $$('[data-panel]')) panel.hidden = panel.dataset.panel !== state.side;
  const feed = activityFeed(activity, 60);
  $('#activityEmpty').hidden = feed.length > 0;
  renderFeedLive();
  const rows = [];
  let day = null;
  for (const entry of groupFeed(feed)) {
    const label = dayLabel(entry.at);
    if (label && label !== day) {
      day = label;
      rows.push(el('li', {class: 'feed-day', 'aria-hidden': 'true', text: label}));
    }
    rows.push(feedRow(entry));
  }
  $('#activityFeed').replaceChildren(...rows);
  const gateway = gatewayState(state.status);
  const convGateway = $('#convGateway');
  convGateway.textContent = gateway.label;
  convGateway.dataset.tone = gateway.tone;
  const task = activeTask(activity);
  $('#convSession').textContent = task?.chatLabel || (task?.state === 'active' ? 'sessão ativa' : 'nenhuma sessão ativa');
  $('#convNotes').textContent = String(Number(activity?.userNoteInbox?.pendingCount || 0));
  renderPilot(projectId, task);
  const conversationRecord = state.conversation.get(projectId);
  if (!conversationRecord || conversationRecord.taskId !== (task?.taskId || null))
    void loadConversation(projectId, task?.taskId || null, {mode: 'reset'});
  else renderConversation(projectId);
  const openChat = $('#openChat');
  openChat.hidden = typeof state.api?.setChatVisible !== 'function' || Boolean(window.ordaxHost?.hostMode);
  const works = state.works.get(projectId) || [];
  const tasks = Array.isArray(activity?.tasks) ? activity.tasks : [];
  const taskState = new Map(tasks.map(item => [item.taskId, item.state]));
  $('#tasksEmpty').hidden = works.length > 0;
  $('#tasksCount').textContent = works.length ? String(works.length) : '';
  $('#taskList').replaceChildren(...works.map(work => {
    const current = taskState.get(work.id) || 'idle';
    return el('li', {'data-state': current}, [
      el('strong', {text: work.title || work.id}),
      el('div', {class: 'task-meta'}, [
        el('span', {class: 'task-state', text: current !== 'idle' ? TASK_STATE_LABELS[current] : work.latest_run_status || work.status || TASK_STATE_LABELS.idle}),
        el('span', {text: relativeTime(work.updated_at)})
      ])
    ]);
  }));
}

function viewportWidth() {
  return VIEWPORTS.find(item => item.id === state.viewport)?.width ?? null;
}

function renderView(projectId) {
  const viewports = $('#viewports');
  if (!viewports.childElementCount) {
    viewports.replaceChildren(...VIEWPORTS.map(item => el('button', {
      type: 'button', 'data-viewport': item.id, 'aria-pressed': 'false', text: item.label,
      title: item.width ? item.width + ' px' : 'Largura do painel'
    })));
  }
  for (const button of $$('[data-viewport]', viewports))
    button.setAttribute('aria-pressed', String(button.dataset.viewport === state.viewport));
  for (const button of $$('[data-view-mode]'))
    button.setAttribute('aria-selected', String(button.dataset.viewMode === state.viewMode));
  viewports.hidden = state.viewMode === 'grid';

  const preview = state.preview.get(projectId) || previewState(null, projectId);
  const live = preview.live === true;
  $('#viewEmpty').hidden = live;
  if (!$('#viewEmptyActions').childElementCount) {
    $('#viewEmptyTitle').textContent = preview.reason === 'forge_preview_no_live_process' ? 'Preview desligado' : 'Preview indisponível';
    $('#viewEmptyText').textContent = live ? '' : preview.message || '';
  }
  $('#viewProof').textContent = live ? 'processo verificado · porta ' + preview.port : '';
  $('#viewReload').disabled = !live;
  $('#viewLive').hidden = !live || state.viewMode !== 'live';
  $('#viewGrid').hidden = !live || state.viewMode !== 'grid';
  if (!live) { state.previewKey = null; $('#viewIframe').removeAttribute('src'); $('#viewGrid').replaceChildren(); return; }

  const frame = $('#viewFrame');
  const width = viewportWidth();
  frame.style.width = width ? width + 'px' : '100%';
  frame.toggleAttribute('data-width', Boolean(width));
  const key = projectId + ':' + preview.processId + ':' + state.viewMode;
  if (state.previewKey === key) return;
  state.previewKey = key;
  if (state.viewMode === 'live') {
    $('#viewIframe').src = preview.src;
    $('#viewGrid').replaceChildren();
  } else {
    $('#viewIframe').removeAttribute('src');
    $('#viewGrid').replaceChildren(...VIEWPORTS.filter(item => item.width).map(item => el('div', {class: 'grid-cell'}, [
      el('span', {text: item.label + ' px'}),
      el('div', {class: 'view-frame', style: 'width:' + item.width + 'px'}, [
        el('iframe', {title: 'Projeto em ' + item.label + ' px', src: preview.src, sandbox: 'allow-scripts allow-same-origin',
          referrerpolicy: 'no-referrer', loading: 'lazy'})
      ])
    ])));
  }
}

// ---------- events ----------
function onRoute() {
  const next = parseRoute(location.hash);
  const changed = next.projectId !== state.route.projectId;
  state.route = next;
  if (next.view === 'project') savePrefs({lastProjectId: next.projectId});
  savePrefs({lastRoute: location.hash || '#/painel'});
  render();
  if (changed && next.view === 'project' && state.api) void loadProject(next.projectId).then(render);
}

function bind() {
  window.addEventListener('hashchange', onRoute);
  $('#refreshAll').addEventListener('click', () => void loadAll());
  $('#projectFilter').addEventListener('input', event => { state.filter = event.target.value; renderRail(); });
  document.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); $('#projectFilter').focus(); }
  });
  const studio = $('#studio');
  const collapse = $('#railCollapse');
  const applyCollapse = collapsed => {
    studio.classList.toggle('rail-collapsed', collapsed);
    collapse.setAttribute('aria-pressed', String(collapsed));
    collapse.setAttribute('aria-label', collapsed ? 'Expandir barra' : 'Recolher barra');
  };
  applyCollapse(loadPrefs().railCollapsed === true);
  collapse.addEventListener('click', () => {
    const collapsed = !studio.classList.contains('rail-collapsed');
    savePrefs({railCollapsed: collapsed});
    applyCollapse(collapsed);
  });
  for (const button of $$('[data-side]')) button.addEventListener('click', () => {
    state.side = button.dataset.side;
    savePrefs({side: state.side});
    render();
  });
  for (const button of $$('[data-view-mode]')) button.addEventListener('click', () => {
    state.viewMode = button.dataset.viewMode;
    render();
  });
  $('#viewports').addEventListener('click', event => {
    const button = event.target.closest('[data-viewport]');
    if (!button) return;
    state.viewport = button.dataset.viewport;
    savePrefs({viewport: state.viewport});
    render();
  });
  $('#viewInspect').addEventListener('click', () => { void inspectForgeView(); });
  $('#convHistoryRefresh').addEventListener('click', () => {
    const projectId = state.route.projectId;
    const activity = state.activity.get(projectId);
    void loadConversation(projectId, activeTask(activity)?.taskId || null, {mode: 'reset'});
  });
  $('#convHistoryOlder').addEventListener('click', () => {
    const projectId = state.route.projectId;
    void loadConversation(projectId, state.conversation.get(projectId)?.taskId || null, {mode: 'older'});
  });
  $('#convHistoryRecent').addEventListener('click', () => {
    const projectId = state.route.projectId;
    void loadConversation(projectId, state.conversation.get(projectId)?.taskId || null, {mode: 'recent'});
  });
  $('#viewReload').addEventListener('click', async () => {
    const projectId = state.route.projectId;
    if (!projectId) return;
    state.previewKey = null;
    await loadPreview(projectId);
    render();
  });
  $('#openChat').addEventListener('click', () => { void settle(state.api.setChatVisible(true)); });
  // Reconnect = reopen this same local address: the Host bridge opens a new
  // session on load. No retry of any earlier request is made.
  for (const button of $$('[data-reconnect]')) button.addEventListener('click', () => location.reload());
}

async function boot() {
  bind();
  if (!location.hash) {
    const prefs = loadPrefs();
    const lastProject = isProjectId(prefs.lastProjectId) ? prefs.lastProjectId : null;
    history.replaceState(null, '', lastProject && prefs.lastRoute?.startsWith('#/p/') ? routeFor('project', lastProject) : '#/painel');
    state.route = parseRoute(location.hash);
  }
  render();
  try { if (window.ordaxHost?.ready) await window.ordaxHost.ready; } catch {}
  state.api = window.ordax || null;
  if (!state.api || typeof state.api.orchestratorInvoke !== 'function') {
    setStatus('Forge indisponível: abra pelo link local do Host ou pelo aplicativo.');
    render();
    return;
  }
  if (typeof state.api.onOrchestratorChanged === 'function') state.api.onOrchestratorChanged(() => scheduleRefresh());
  await loadAll();
  // The event stream carries mutations; a slow poll covers claim leases
  // expiring and preview processes changing without a write event.
  setInterval(() => { if (document.visibilityState === 'visible') scheduleRefresh(0); }, 20000);
}

void boot();

export const __studioState = state;
export const __studioStates = PROJECT_STATES;
