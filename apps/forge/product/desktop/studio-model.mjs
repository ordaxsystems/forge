// Forge Studio — pure read model for the Studio shell (no DOM, no network).
// Everything here derives presentation from the canonical Forge read tools
// (projects_list, status, project_activity, work_list, forge.live-preview/1).
// It never invents state: when a source is missing the result says so.

export const STUDIO_SCHEMA = 'forge.studio/1';

export const PROJECT_STATES = Object.freeze({
  working: {label: 'Trabalhando', tone: 'accent'},
  // A recorded Forge action inside PULSE_WINDOW_MS: the AI is acting through
  // the pen right now, even when no Task reservation is currently held.
  acting: {label: 'Em atividade', tone: 'accent'},
  // A Task reservation is held but no project work was recorded recently
  // (e.g. only the Forge's own maintenance keeps it renewed).
  reserved: {label: 'Reservado · sem ação recente', tone: 'muted'},
  waiting: {label: 'Esperando você', tone: 'warn'},
  stalled: {label: 'Parado · reserva expirada', tone: 'danger'},
  idle: {label: 'Parado', tone: 'muted'},
  unknown: {label: 'Sem leitura', tone: 'muted'}
});

// How recent the last recorded action must be to read as "acting now".
export const PULSE_WINDOW_MS = 10 * 60 * 1000;
// A reservation counts as "working" only with project work this recent.
export const RESERVED_IDLE_MS = 30 * 60 * 1000;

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
export function projectState(activity, projectId = null, now = Date.now()) {
  if (!validActivity(activity, projectId)) return 'unknown';
  const counts = activity.counts || {};
  const pendingNotes = Number(activity.userNoteInbox?.pendingCount || 0);
  const updates = Array.isArray(activity.workUpdates?.entries) ? activity.workUpdates.entries : [];
  const latestBlocked = updates.find(entry => entry.kind !== 'action' && entry.kind !== 'request');
  if (latestBlocked?.kind === 'blocked') return 'waiting';
  if (Number(counts.active || 0) > 0) {
    if (pendingNotes > 0) return 'waiting';
    // The project feed holds only project work (the Forge's own activity is
    // projected apart), so its last entry says whether anyone is working.
    const last = Date.parse(updates.find(entry => Number.isFinite(Date.parse(entry?.createdAt || '')))?.createdAt || '');
    return Number.isFinite(last) && now - last > RESERVED_IDLE_MS ? 'reserved' : 'working';
  }
  if (pendingNotes > 0) return 'waiting';
  // Recorded actions are canonical events: recent ones mean the AI is using
  // the Forge now, so an old expired reservation must not read as "stopped".
  if (projectPulse(activity, now).live) return 'acting';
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
    ingressCode: entry.ingress || null,
    // Human parts for the one-line row ("GPT editou App.tsx").
    line: activityLine(entry),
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
  const state = projectState(activity, project.id, now);
  const task = activeTask(activity);
  const pulse = projectPulse(activity, now);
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
    lastActivity: relativeTime(lastActivityAt(activity), now),
    pulse
  };
}

export function overviewTotals(cards) {
  return {
    projects: cards.length,
    working: cards.filter(card => card.state === 'working' || card.state === 'acting').length,
    waiting: cards.filter(card => card.state === 'waiting').length,
    stalled: cards.filter(card => card.state === 'stalled').length
  };
}

// ---------- legibility: one human line per action ----------
// Verb (and optional noun) per Forge operation, so the feed reads as work
// done ("GPT editou App.tsx"), never as a tool log. Unknown operations fall
// back to their own name with spaces: nothing is hidden or invented.
const OPERATION_VERBS = Object.freeze({
  repository_document_open: 'abriu', repository_document_apply: 'editou',
  repository_document_save: 'salvou', repository_document_snapshot: 'leu',
  repository_document_list: 'listou documentos', repository_document_events: 'leu eventos de',
  repository_file_read: 'leu', project_file_read: 'leu', repository_file_write: 'gravou',
  project_file_write: 'gravou', repository_files_list: 'listou arquivos', project_files_list: 'listou arquivos',
  repository_inspect: 'inspecionou o repositório', repository_observe: 'observou o repositório',
  repository_git_status: 'conferiu o Git', repository_git_diff: 'conferiu as mudanças',
  repository_git_log: 'leu o histórico do Git', repository_git_branches: 'listou branches',
  repository_process_start: 'iniciou o processo', repository_process_stop: 'parou o processo',
  repository_process_status: 'conferiu o processo', repository_process_logs: 'leu os logs',
  repository_process_list: 'listou processos', project_command_run: 'rodou o comando',
  work_claim: 'reservou a Task', work_progress: 'registrou progresso', work_create: 'criou a Task',
  work_batch_create: 'criou Tasks', work_get: 'leu a Task', work_list: 'listou Tasks', work_plan: 'leu o plano',
  work_watch: 'acompanhou Tasks', work_accept: 'aceitou o marco', work_messages: 'leu mensagens',
  work_memory_set: 'atualizou a memória da Task', work_failover_prepare: 'preparou a troca de agente',
  work_draft_set: 'salvou rascunho', work_dependency_set: 'ligou dependências',
  work_repositories: 'leu repositórios da Task', work_repositories_set: 'definiu repositórios da Task',
  project_memory: 'atualizou a memória', project_memory_propose: 'propôs memória',
  project_handoff: 'leu o handoff', project_activity: 'leu a atividade', project_context: 'leu o contexto',
  project_preflight: 'conferiu o projeto', project_repositories: 'listou repositórios',
  project_page_create: 'criou a Page', project_page_update: 'atualizou a Page', project_page_read: 'leu a Page',
  project_pages_list: 'listou Pages', project_presentation_set: 'mostrou na tela',
  project_view_capture: 'capturou a tela do projeto', project_view_probe: 'conferiu o preview',
  project_view_live_inspect: 'inspecionou o preview', project_view_live_click: 'clicou no preview',
  project_view_live_fill: 'preencheu no preview', app_ui_inspect: 'inspecionou o Forge',
  app_view_capture: 'capturou a tela do Forge', app_view_status: 'conferiu a janela do Forge',
  status: 'conferiu o Forge', host_health: 'conferiu a saúde do Forge', projects_list: 'listou projetos',
  forge_discover: 'descobriu o Forge', command_get: 'conferiu um recibo', proposals_list: 'leu propostas',
  continuity_status: 'leu a continuidade', orchestrators_list: 'listou coordenadores'
});

const ACTOR_SHORT = {remote_gateway: 'GPT', owner_loopback: 'MCP local'};

function canonicalOperation(operation) {
  return String(operation || '').replace(/^forge_/, '');
}

export function operationVerb(operation) {
  const op = canonicalOperation(operation);
  return OPERATION_VERBS[op] || op.replace(/_/g, ' ');
}

// A repository path reads best as its file name; the full path stays in the
// detail and in the row's title. Non-path targets are kept as they are.
export function shortTarget(target) {
  const value = clipLine(target, 300);
  if (!value) return '';
  if (/[\\/]/.test(value) && !/\s/.test(value)) return value.split(/[\\/]/).filter(Boolean).at(-1) || value;
  return clipLine(value, 60);
}

// Human line parts for one feed entry. `kind` decides the shape: actions are
// actor + verb + object; written progress is its own first readable line.
export function activityLine(entry) {
  if (!entry || typeof entry !== 'object') return {actor: null, verb: '', object: '', text: '', failed: false};
  if (entry.kind === 'action') {
    const failed = entry.outcome === 'failed' || entry.outcome === 'error';
    return {
      actor: ACTOR_SHORT[entry.ingress] || null,
      verb: entry.operation ? operationVerb(entry.operation) : KIND_LABELS.action,
      object: shortTarget(entry.target),
      text: '',
      failed
    };
  }
  return {actor: entry.kind === 'request' ? 'Você' : null, verb: KIND_LABELS[entry.kind] || entry.kind || '',
    object: '', text: clipLine(firstReadableLine(entry.content), 220), failed: false};
}

// Collapse consecutive identical actions (same actor, operation, outcome and
// Task, within 5 min) into one row: "GPT leu App.tsx e mais 5".
export function groupFeed(feed, windowMs = 5 * 60 * 1000) {
  const rows = [];
  for (const entry of Array.isArray(feed) ? feed : []) {
    const last = rows.at(-1);
    const near = last && Math.abs(Date.parse(last.at || '') - Date.parse(entry.at || '')) <= windowMs;
    if (last && entry.kind === 'action' && last.kind === 'action' && near &&
        last.operation === entry.operation && last.ingressCode === entry.ingressCode &&
        (last.outcome || 'ok') === (entry.outcome || 'ok') && last.taskTitle === entry.taskTitle) {
      last.count += 1;
      last.members.push(entry);
      continue;
    }
    rows.push({...entry, count: 1, members: [entry]});
  }
  return rows;
}

// ---------- "is it working?" — the pulse ----------
// Last recorded Forge event for the project, newest first in the projection.
export function projectPulse(activity, now = Date.now()) {
  const entries = Array.isArray(activity?.workUpdates?.entries) ? activity.workUpdates.entries : [];
  const latest = entries.find(entry => Number.isFinite(Date.parse(entry?.createdAt || '')));
  if (!latest) return {live: false, at: null, ago: '', actor: null, line: null, taskTitle: ''};
  const at = latest.createdAt;
  const age = now - Date.parse(at);
  return {
    live: age >= 0 && age <= PULSE_WINDOW_MS,
    at,
    ago: relativeTime(at, now),
    actor: latest.kind === 'action' ? (ACTOR_SHORT[latest.ingress] || null) : null,
    line: activityLine(latest),
    taskTitle: latest.taskTitle || ''
  };
}

const PREVIEW_PROMPT = projectName => 'No projeto "' + projectName + '", inicie o servidor de preview pelo Forge ' +
  '(forge_repository_process_start com previewPort) e confirme previewListener.verified em repository_process_status.';

// ---------- what needs the owner, with the reason and the way out ----------
// Every action stays inside the UI's passive authority: refresh, open a tab,
// open an existing screen, or copy the exact request for the AI (which holds
// the MCP authority). Nothing here claims a Task or writes to a repository.
export function projectIssues({projectId, projectName = 'este projeto', status = null, activity = null,
  preview = null, now = Date.now()} = {}) {
  const issues = [];
  const name = projectName || 'este projeto';
  const uncertain = Array.isArray(status?.uncertainByProject)
    ? Number(status.uncertainByProject.find(row => row.projectId === projectId)?.count || 0) : 0;
  if (uncertain > 0) issues.push({
    id: 'uncertain', tone: 'danger', title: uncertain === 1 ? 'Uma ação ficou com resultado incerto' : uncertain + ' ações ficaram com resultado incerto',
    reason: 'A conexão caiu antes de o Forge confirmar o efeito. Não repita nada até a IA conferir o recibo.',
    actions: [{kind: 'copy', label: 'Copiar pedido de conferência', text: 'No projeto "' + name + '", confira os recibos incertos ' +
      'com forge_command_get antes de qualquer nova escrita. Não repita a ação; reporte o que foi efetivado.'}]
  });
  if (!validActivity(activity, projectId)) return issues;
  const updates = Array.isArray(activity.workUpdates?.entries) ? activity.workUpdates.entries : [];
  const latestWritten = updates.find(entry => entry.kind !== 'action' && entry.kind !== 'request');
  if (latestWritten?.kind === 'blocked') issues.push({
    id: 'blocked', tone: 'warn', title: 'A IA precisa de uma decisão sua',
    reason: clipLine(firstReadableLine(latestWritten.content), 220) || 'A IA registrou um bloqueio.',
    actions: [{kind: 'tab', tab: 'activity', label: 'Ver na atividade'},
      {kind: 'link', href: './ui.html', label: 'Responder na área de trabalho'}]
  });
  const pending = Number(activity.userNoteInbox?.pendingCount || 0);
  if (pending > 0) issues.push({
    id: 'notes', tone: 'warn', title: pending === 1 ? 'Sua nota está sem resposta' : pending + ' notas suas estão sem resposta',
    reason: 'A IA ainda não respondeu o que você registrou na Task.',
    actions: [{kind: 'copy', label: 'Copiar pedido para a IA', text: 'No projeto "' + name + '", leia as notas pendentes ' +
      '(forge_project_activity → userNoteInbox) e responda cada uma com forge_work_progress kind=result e replyToSeq.'}]
  });
  const tasks = Array.isArray(activity.tasks) ? activity.tasks : [];
  const expired = tasks.filter(task => task.state === 'expired');
  if (expired.length && Number(activity.counts?.active || 0) === 0) {
    const task = expired[0];
    const since = relativeTime(task.claim?.leaseUntil || task.lastActivityAt, now);
    const acting = projectPulse(activity, now).live;
    issues.push({
      id: 'expired', tone: acting ? 'warn' : 'danger',
      title: acting ? 'A IA está agindo sem reservar a Task' : 'Ninguém está trabalhando agora',
      reason: 'A reserva da Task "' + clipLine(task.title, 80) + '" expirou' + (since ? ' ' + since : '') +
        (acting ? '. As ações aparecem, mas a Task não está protegida contra outro agente.' : '. Para continuar, a IA precisa reservá-la de novo.'),
      actions: [{kind: 'copy', label: 'Copiar pedido de retomada', text: 'Retome a Task "' + task.title + '" (' + task.taskId +
        ') no projeto "' + name + '": faça forge_work_claim com action=acquire, leia forge_project_handoff e continue do último checkpoint.'},
      {kind: 'tab', tab: 'tasks', label: 'Ver Tasks'}]
    });
  }
  if (preview && preview.live !== true && preview.reason !== 'desktop') {
    const noProcessPort = status && status.repositoryProcessPortAvailable === false;
    if (preview.reason === 'forge_preview_scope_unavailable' && noProcessPort) {
      const edition = status?.projectScope?.editionId || '<edição>';
      issues.push({
        id: 'preview', tone: 'muted', title: 'Preview sem permissão para rodar',
        reason: 'O Forge ainda não tem a permissão PROCESS deste projeto, então não pode subir o servidor de preview. ' +
          'Só você concede: feche o Forge e rode o comando no PowerShell, na pasta do Forge.',
        actions: [{kind: 'copy', label: 'Copiar comando de permissão', text: '.\\apps\\forge\\product\\scripts\\open-edition-ui.ps1 -Edition ' +
          edition + ' -RepositoryRoot "<pasta do repositório>" -ApproveRepositoryProcess'}, {kind: 'refresh', label: 'Verificar de novo'}]
      });
    } else if (preview.reason === 'forge_preview_no_live_process' || preview.reason === 'forge_preview_process_not_live') {
      issues.push({
        id: 'preview', tone: 'muted', title: 'Preview desligado', reason: preview.message || PREVIEW_REASONS[preview.reason],
        actions: [{kind: 'copy', label: 'Copiar pedido para a IA', text: PREVIEW_PROMPT(name)}, {kind: 'refresh', label: 'Verificar de novo'}]
      });
    } else {
      issues.push({
        id: 'preview', tone: 'muted', title: 'Preview indisponível', reason: preview.message || 'Não foi possível verificar o preview.',
        actions: [{kind: 'refresh', label: 'Verificar de novo'}]
      });
    }
  }
  return issues;
}

// The three parts of the metaphor, each with one honest state line:
// pen = the Forge itself, hand = the AI acting through it, paper = the project.
export function pulseSegments({hostOnline = false, status = null, activity = null, preview = null,
  projectId = null, now = Date.now()} = {}) {
  const uncertain = Array.isArray(status?.uncertainByProject)
    ? Number(status.uncertainByProject.find(row => row.projectId === projectId)?.count || 0) : 0;
  const pen = hostOnline === null ? {tone: 'muted', label: 'Conectando…', detail: 'Lendo o estado do Forge.'}
    : !hostOnline || !status
    ? {tone: 'danger', label: 'Sem conexão', detail: 'O Forge não respondeu. O que você vê pode estar desatualizado.'}
    : uncertain ? {tone: 'warn', label: 'Online', detail: uncertain + ' recibo(s) incerto(s)'}
      : {tone: 'accent', label: 'Online', detail: 'recibos em dia'};
  let hand;
  const state = projectState(activity, projectId, now);
  const pulse = projectPulse(activity, now);
  const lastLine = pulse.line ? [pulse.actor || pulse.line.actor, pulse.line.verb, pulse.line.object || pulse.line.text]
    .filter(Boolean).join(' ') : '';
  if (state === 'unknown') hand = {tone: 'muted', label: 'Sem leitura', detail: 'Atividade não lida.'};
  else if (state === 'working') hand = {tone: 'accent', label: 'Trabalhando', detail: lastLine
    ? lastLine + ' · ' + pulse.ago : 'Task reservada pela IA.'};
  else if (state === 'acting') hand = {tone: 'accent', label: 'Agindo agora', detail: lastLine + ' · ' + pulse.ago};
  else if (state === 'reserved') hand = {tone: 'muted', label: 'Reservada, sem ação', detail: pulse.at
    ? 'última ação no projeto ' + pulse.ago : 'Nenhuma ação no projeto ainda.'};
  else if (state === 'waiting') hand = {tone: 'warn', label: 'Esperando você', detail: lastLine ? 'última: ' + pulse.ago : ''};
  else hand = {tone: state === 'stalled' ? 'danger' : 'muted', label: 'Parada', detail: pulse.at
    ? 'última ação ' + pulse.ago : 'Nenhuma ação registrada.'};
  const paper = preview?.live === true
    ? {tone: 'accent', label: 'Ao vivo', detail: 'preview verificado · porta ' + preview.port}
    : {tone: 'muted', label: 'Preview desligado', detail: preview?.message || 'Lendo o preview…'};
  return {pen, hand, paper};
}

// ---------- the Forge's own activity (kept apart from every project) ----------
const MAINTENANCE_LABELS = {'forge-preview-supervisor': 'Supervisor de preview', 'forge-host-watchdog': 'Watchdog do Host'};

// Merge the Forge-scope entries each project projection returns into one
// feed for the Forge itself, newest first, without duplicates.
export function forgeActivityFeed(activities, limit = 30) {
  const seen = new Set();
  const rows = [];
  for (const activity of activities || []) {
    for (const entry of Array.isArray(activity?.forgeActivity?.entries) ? activity.forgeActivity.entries : []) {
      if (!entry || entry.kind !== 'action' || seen.has(entry.seq)) continue;
      seen.add(entry.seq);
      rows.push(entry);
    }
  }
  rows.sort((a, b) => (b.seq || 0) - (a.seq || 0));
  return activityFeed({workUpdates: {entries: rows.slice(0, limit)}}, limit).map(item => {
    const raw = rows.find(entry => entry.seq === item.seq) || {};
    const maintenance = MAINTENANCE_LABELS[raw.client] || null;
    return {...item, maintenance, line: maintenance ? {...item.line, actor: 'Forge'} : item.line};
  });
}
