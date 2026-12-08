// Forge Studio — pure read model for the Studio shell (no DOM, no network).
// Everything here derives presentation from the canonical Forge read tools
// (projects_list, status, project_activity, work_list, forge.live-preview/1).
// It never invents state: when a source is missing the result says so.

export const STUDIO_SCHEMA = 'forge.studio/1';

export const PROJECT_STATES = Object.freeze({
  working: {label: 'Trabalhando', tone: 'accent'},
  waiting: {label: 'Esperando você', tone: 'warn'},
  stalled: {label: 'Sessão expirada', tone: 'danger'},
  idle: {label: 'Parado', tone: 'muted'},
  unknown: {label: 'Sem leitura', tone: 'muted'}
});

export const VIEWPORTS = Object.freeze([
  {id: 'fluid', label: 'Fluido', width: null},
  {id: 'mobile', label: '390', width: 390},
  {id: 'tablet', label: '768', width: 768},
  {id: 'desktop', label: '1440', width: 1440}
]);

const PROJECT_ID = /^project_[A-Za-z0-9-]{1,100}$/;

export function isProjectId(value) {
  return typeof value === 'string' && PROJECT_ID.test(value);
}

export function initials(name) {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  const letters = words.length === 1 ? words[0].slice(0, 1) : words[0][0] + words[1][0];
  return letters.toUpperCase();
}

// Stable hue per project so each one keeps its colour in the rail.
export function projectHue(id) {
  let hash = 0;
  for (const char of String(id || '')) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash % 360;
}

export function parseRoute(hash) {
  const value = String(hash || '').replace(/^#/, '');
  if (value === '' || value === '/' || value === '/painel') return {view: 'overview', projectId: null};
  const match = /^\/p\/([^/?#]+)(?:\/(view|tasks|memory|activity|conversation))?$/.exec(value);
  if (match && isProjectId(decodeURIComponent(match[1])))
    return {view: 'project', projectId: decodeURIComponent(match[1]), panel: match[2] || null};
  return {view: 'overview', projectId: null};
}

export function routeFor(view, projectId = null) {
  if (view === 'project' && isProjectId(projectId)) return '#/p/' + encodeURIComponent(projectId);
  return '#/painel';
}

export function relativeTime(iso, now = Date.now()) {
  const at = Date.parse(iso || '');
  if (!Number.isFinite(at)) return '';
  const seconds = Math.max(0, Math.round((now - at) / 1000));
  if (seconds < 45) return 'agora';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return 'há ' + minutes + ' min';
  const hours = Math.round(minutes / 60);
  if (hours < 24) return 'há ' + hours + ' h';
  const days = Math.round(hours / 24);
  return 'há ' + days + (days === 1 ? ' dia' : ' dias');
}

export function clockTime(iso) {
  const at = new Date(iso || '');
  if (!Number.isFinite(at.getTime())) return '';
  return String(at.getHours()).padStart(2, '0') + ':' + String(at.getMinutes()).padStart(2, '0');
}

function validActivity(activity, projectId) {
  return activity?.schema === 'ordax.forge.project-activity/1' &&
    (!projectId || activity.project?.id === projectId || activity.project === undefined);
}

// One state per project, from the canonical activity projection only.
export function projectState(activity, projectId = null) {
  if (!validActivity(activity, projectId)) return 'unknown';
  const counts = activity.counts || {};
  const pendingNotes = Number(activity.userNoteInbox?.pendingCount || 0);
  const updates = Array.isArray(activity.workUpdates?.entries) ? activity.workUpdates.entries : [];
  const latestBlocked = updates.find(entry => entry.kind !== 'action' && entry.kind !== 'request');
  if (latestBlocked?.kind === 'blocked') return 'waiting';
  if (Number(counts.active || 0) > 0) return pendingNotes > 0 ? 'waiting' : 'working';
  if (pendingNotes > 0) return 'waiting';
  if (Number(counts.expired || 0) > 0) return 'stalled';
  return 'idle';
}

export function activeTask(activity) {
  const tasks = Array.isArray(activity?.tasks) ? activity.tasks : [];
  const active = tasks.find(task => task.state === 'active');
  if (active) return {taskId: active.taskId, title: active.title, state: 'active', chatLabel: active.claim?.chatLabel || null,
    lastActivityAt: active.lastActivityAt || null};
  const recent = [...tasks].sort((a, b) => String(b.lastActivityAt || '').localeCompare(String(a.lastActivityAt || '')))[0];
  return recent ? {taskId: recent.taskId, title: recent.title, state: recent.state, chatLabel: recent.claim?.chatLabel || null,
    lastActivityAt: recent.lastActivityAt || null} : null;
}

const KIND_LABELS = {
  action: 'ação', progress: 'progresso', checkpoint: 'checkpoint', blocked: 'bloqueio', result: 'resultado', request: 'sua nota'
};

const ACTOR_LABELS = {remote_gateway: 'GPT', owner_loopback: 'MCP local'};
const OUTCOME_LABELS = {ok: 'ok', failed: 'falhou', error: 'erro'};

const clipLine = (value, max) => {
  const line = String(value || '').split(/\r?\n/)[0].trim();
  return line.length > max ? line.slice(0, max - 1) + '…' : line;
};

// First human-readable line of a free-text content. A raw JSON result blob
// (the fallback detail of an owner action) never reads as a summary: when
// the text parses as JSON, prefer a readable field, else give up so the
// caller falls back to the kind label instead of dumping the blob.
function firstReadableLine(text) {
  const line = String(text || '').split(/\r?\n/).map(part => part.trim()).find(Boolean) || '';
  if (!line.startsWith('{') && !line.startsWith('[')) return line;
  try {
    const parsed = JSON.parse(String(text || ''));
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      for (const key of ['summary', 'message', 'text', 'title', 'name', 'operation'])
        if (typeof parsed[key] === 'string' && parsed[key].trim()) return parsed[key].trim().split(/\r?\n/)[0];
    }
  } catch { /* not readable JSON: fall through to the kind label */ }
  return '';
}

// One readable line per activity entry - "GPT · forge_projects_list · ok — <alvo>".
// The raw result JSON never appears here; it stays in `detail`, shown only expanded.
export function activitySummary(entry) {
  if (!entry || typeof entry !== 'object') return '';
  if (entry.kind === 'action') {
    const actor = ACTOR_LABELS[entry.ingress] || null;
    const operation = typeof entry.operation === 'string' && entry.operation ? entry.operation : null;
    const outcome = typeof entry.outcome === 'string' && entry.outcome ? (OUTCOME_LABELS[entry.outcome] || entry.outcome) : 'ok';
    if (!operation) return clipLine(firstReadableLine(entry.content) || KIND_LABELS.action, 140);
    const head = [actor, operation, outcome].filter(Boolean).join(' · ');
    const target = clipLine(entry.target, 120);
    // Short human preview when the content is prose (project_memory, a saved
    // file note). A JSON blob or a single token has no preview: firstReadableLine
    // is empty for JSON, and a spaceless run is not prose.
    const preview = clipLine(firstReadableLine(entry.content), 100);
    const parts = [head];
    if (target) parts.push(target);
    if (preview && preview.includes(' ') && preview !== operation && preview !== target) parts.push(preview);
    return parts.join(' — ');
  }
  return clipLine(firstReadableLine(entry.content), 140) || (KIND_LABELS[entry.kind] || entry.kind || '');
}

export function activityFeed(activity, limit = 40) {
  const entries = Array.isArray(activity?.workUpdates?.entries) ? activity.workUpdates.entries : [];
  return entries.slice(0, limit).map(entry => ({
    seq: entry.seq,
    at: entry.createdAt || null,
    time: clockTime(entry.createdAt),
    kind: entry.kind,
    kindLabel: KIND_LABELS[entry.kind] || entry.kind,
    operation: entry.kind === 'action' ? entry.operation || null : null,
    target: entry.kind === 'action' ? entry.target || '' : '',
    text: String(entry.content || '').slice(0, 600),
    // Human line for the panel; the raw result stays in `detail`, expanded only.
    summary: activitySummary(entry),
    detail: String(entry.content || '').slice(0, 2000),
    outcome: entry.outcome || null,
    ingress: entry.ingress === 'remote_gateway' ? 'GPT (gateway)' : entry.ingress === 'owner_loopback' ? 'MCP local' : null,
    taskTitle: entry.taskTitle || ''
  }));
}

export function lastActivityAt(activity) {
  const feed = activityFeed(activity, 1)[0];
  if (feed?.at) return feed.at;
  return activeTask(activity)?.lastActivityAt || null;
}

export function workSummary(works) {
  const list = Array.isArray(works) ? works : [];
  const running = list.filter(work => Number(work.running_runs || 0) > 0 || work.latest_run_status === 'running').length;
  const accepted = list.filter(work => work.acceptance?.verified === true || work.status === 'completed').length;
  return {total: list.length, running, accepted};
}

export function gatewayState(status) {
  const gateway = status?.remoteGateway;
  if (!gateway || gateway.configured === false) return {state: 'off', label: 'não configurado', tone: 'muted'};
  if (gateway.connected) return {state: 'connected', label: 'conectado', tone: 'accent',
    detail: gateway.activeRequestCount ? gateway.activeRequestCount + ' pedido(s) em curso' : ''};
  if (gateway.running) return {state: 'connecting', label: 'conectando', tone: 'warn', detail: gateway.lastErrorCode || ''};
  return {state: 'down', label: 'desconectado', tone: 'danger', detail: gateway.lastErrorCode || ''};
}

const PREVIEW_REASONS = {
  forge_preview_no_live_process: 'Nenhum servidor de preview rodando neste projeto.',
  forge_preview_multiple_live_processes: 'Mais de um servidor de preview ativo; o Forge não escolhe sozinho.',
  forge_preview_process_not_live: 'O processo de preview terminou.',
  forge_preview_listener_not_owned: 'A porta não pertence ao processo do projeto.',
  forge_preview_listener_unavailable: 'O processo ainda não abriu a porta.',
  forge_preview_process_scope_changed: 'O processo mudou de escopo.',
  forge_preview_verification_failed: 'Não foi possível verificar o preview.',
  forge_preview_scope_unavailable: 'Projeto sem escopo de preview.'
};

export function previewState(proof, projectId) {
  if (proof?.schema === 'forge.live-preview/1' && proof.projectId === projectId && proof.verified === true &&
      /^process_[a-f0-9-]{36}$/.test(proof.processId || '') && Number.isSafeInteger(proof.port) &&
      proof.port >= 1024 && proof.port <= 65535)
    return {live: true, processId: proof.processId, port: proof.port,
      src: '/preview/live?projectId=' + encodeURIComponent(projectId) + '&processId=' + encodeURIComponent(proof.processId)};
  const reason = proof?.reason && PREVIEW_REASONS[proof.reason] ? proof.reason : 'forge_preview_verification_failed';
  return {live: false, reason, message: proof ? PREVIEW_REASONS[reason] : 'Lendo o estado do preview…'};
}

// Overview card for one project, combining the reads that exist for it.
export function projectCard(project, {activity = null, works = null, now = Date.now()} = {}) {
  const state = projectState(activity, project.id);
  const task = activeTask(activity);
  const summary = workSummary(works);
  const pendingNotes = Number(activity?.userNoteInbox?.pendingCount || 0);
  return {
    id: project.id,
    name: project.name || 'Projeto sem nome',
    objective: project.objective || '',
    repository: project.repository_url || '',
    initials: initials(project.name),
    hue: projectHue(project.id),
    state,
    stateLabel: PROJECT_STATES[state].label,
    tone: PROJECT_STATES[state].tone,
    task,
    pendingNotes,
    works: summary,
    taskCount: summary.total || Number(activity?.counts?.tasks || 0),
    lastActivity: relativeTime(lastActivityAt(activity), now)
  };
}

export function overviewTotals(cards) {
  return {
    projects: cards.length,
    working: cards.filter(card => card.state === 'working').length,
    waiting: cards.filter(card => card.state === 'waiting').length,
    stalled: cards.filter(card => card.state === 'stalled').length
  };
}
