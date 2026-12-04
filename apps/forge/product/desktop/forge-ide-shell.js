// Forge IDE shell — front-end only, additive layer over the existing workbench.
// 3 columns TOTAL, counting the app's own sidebar: [Sidebar (nav + Explorer +
// Atividade + Evidências)] [Editor] [Prévia], like Codex/Lovable. The sidebar
// is collapsible (see mountRailCollapse) to free width, mainly for Prévia.
// It never touches the repository, the Host or the network: it only rearranges
// and observes DOM that ui.js / forge-shared-document-ui.mjs already render, and
// publishes a readable snapshot (#fdIdeState) so an MCP agent that inspects the
// UI sees the same structured view a person sees.
const $ = (selector, root = document) => root.querySelector(selector);
const el = (tag, attrs = {}, children = []) => {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'text') node.textContent = value;
    else if (value !== false && value !== null && value !== undefined) node.setAttribute(key, value === true ? '' : String(value));
  }
  for (const child of children) node.append(child);
  return node;
};

const BASE_DEVICES = [
  { id: 'fluid', label: 'Fluido', width: null, height: null, builtin: true },
  { id: 'tablet', label: 'Tablet 768', width: 768, height: null, builtin: true },
  { id: 'mobile', label: 'Mobile 390', width: 390, height: null, builtin: true }
];
const CUSTOM_PRESET_KEY = 'fdIdeCustomDevicePresets';
function normalizeDimension(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= 200 && number <= 4000 ? number : null;
}
function loadCustomPresets() {
  try {
    const stored = JSON.parse(localStorage.getItem(CUSTOM_PRESET_KEY) || '[]');
    if (!Array.isArray(stored)) return [];
    return stored.filter((item) => item && typeof item.id === 'string' &&
      item.id.startsWith('custom_') && typeof item.label === 'string' &&
      item.label.trim().length > 0 && normalizeDimension(item.width) !== null &&
      (item.height === null || item.height === undefined || normalizeDimension(item.height) !== null))
      .map((item) => ({ ...item, label: item.label.trim().slice(0, 48),
        width: normalizeDimension(item.width), height: normalizeDimension(item.height), builtin: false }));
  } catch { return []; }
}
function saveCustomPresets(list) {
  try { localStorage.setItem(CUSTOM_PRESET_KEY, JSON.stringify(list)); } catch {}
}

function mount(workbench) {
  if (workbench.dataset.fdIde === 'ready') return true;
  const columns = $('.fd-workbench-columns', workbench);
  const inspector = $('.fd-workbench-inspector', workbench);
  const conversation = $('.fd-workbench-conversation', workbench);
  const select = $('#forgeLiveDocumentSelect');
  const editorPane = $('#forgeLiveEditorPane');
  const previewPane = $('#forgeLivePreviewPane');
  const evidencePane = $('#forgeLiveEvidencePane');
  const previewTabButton = $('#fdInspectorPreviewTab');
  if (!columns || !inspector || !editorPane || !previewPane) return false;
  workbench.dataset.fdIde = 'ready';
  workbench.classList.add('fd-ide');

  // ---- 2 columns here (Editor | Prévia); the sidebar (nav + Explorer +
  // Atividade + Evidências, below) is the 3rd column of the 3 total.
  columns.classList.add('fd-ide-columns');
  const col2 = el('div', { class: 'fd-ide-col fd-ide-col-editor' });
  const col3 = el('div', { class: 'fd-ide-col fd-ide-col-preview' });
  columns.append(col2, col3);
  const rail = $('.left-rail');
  const railExtra = el('div', { class: 'fd-ide-rail-extra' });
  if (rail) rail.append(railExtra);
  const col1 = railExtra; // Explorer/Atividade/Evidências mount into the sidebar itself.

  // ---- Explorer (mirrors the verified shared-document list; no new file access)
  const explorerList = el('ul', { class: 'fd-ide-tree', role: 'tree', 'aria-label': 'Arquivos do projeto' });
  const explorerCount = el('span', { class: 'fd-ide-badge', text: '0' });
  const explorer = el('section', { class: 'fd-ide-explorer', 'aria-label': 'Explorador de arquivos' }, [
    el('header', { class: 'fd-ide-pane-head' }, [el('strong', { text: 'EXPLORADOR' }), explorerCount]),
    explorerList
  ]);

  const renderExplorer = () => {
    explorerList.textContent = '';
    const options = select ? [...select.options] : [];
    explorerCount.textContent = String(options.length);
    if (!options.length) {
      explorerList.append(el('li', { class: 'fd-ide-empty', text: 'Nenhum arquivo aberto pelo OrdaX MCP ainda.' }));
      return;
    }
    const groups = new Map();
    for (const option of options) {
      const raw = option.textContent.trim() || option.value;
      const parts = raw.split(/[\\/]/);
      const name = parts.pop();
      const dir = parts.join('/') || '.';
      if (!groups.has(dir)) groups.set(dir, []);
      groups.get(dir).push({ option, name, raw });
    }
    for (const [dir, files] of [...groups].sort((a, b) => a[0].localeCompare(b[0]))) {
      const folder = el('li', { class: 'fd-ide-folder', role: 'group' }, [el('span', { class: 'fd-ide-folder-name', text: '▾ ' + dir })]);
      const inner = el('ul', { role: 'group' });
      for (const { option, name, raw } of files.sort((a, b) => a.name.localeCompare(b.name))) {
        const selected = option.selected;
        const button = el('button', {
          type: 'button', class: 'fd-ide-file', role: 'treeitem', title: raw,
          'aria-selected': selected ? 'true' : 'false', 'data-path': raw, text: name
        });
        button.addEventListener('click', () => {
          select.value = option.value;
          select.dispatchEvent(new Event('change', { bubbles: true }));
          queueMicrotask(renderExplorer);
        });
        inner.append(el('li', {}, [button]));
      }
      folder.append(inner);
      explorerList.append(folder);
    }
  };

  // Atividade ao vivo (chat/relatos) sits under the explorer, in the same column.
  col1.append(explorer);
  if (conversation) { conversation.classList.add('fd-ide-activity'); col1.append(conversation); }

  // Evidências: no longer a column — a collapsible drawer tucked under the explorer.
  const evidenceToggle = el('button', { type: 'button', class: 'fd-ide-evidence-toggle', text: '▸ Evidências' });
  const evidenceWrap = el('div', { class: 'fd-ide-evidence-wrap', hidden: true });
  if (evidencePane) {
    evidencePane.hidden = false; // we control visibility via evidenceWrap now
    evidenceWrap.append(evidencePane);
    evidenceToggle.addEventListener('click', () => {
      const open = evidenceWrap.hidden;
      evidenceWrap.hidden = !open;
      evidenceToggle.textContent = (open ? '▾' : '▸') + ' Evidências';
    });
    col1.append(evidenceToggle, evidenceWrap);
  }

  // ---- Editor column ---------------------------------------------------
  editorPane.hidden = false;
  col2.append(editorPane);

  // ---- Preview column: always on, with a responsive toolbar the person (or
  // an MCP agent, via window.fdIde) can fully customize — free-form width and
  // height, not just 3 fixed presets, and new sized "areas" can be saved. ---
  let device = 'fluid';
  let customSize = { width: null, height: null };
  let customPresets = loadCustomPresets();
  const allDevices = () => [...BASE_DEVICES, ...customPresets];

  const chipsWrap = el('div', { class: 'fd-ide-chips' });
  const widthInput = el('input', { type: 'number', class: 'fd-ide-size-input', placeholder: 'largura px', min: '200', max: '4000', 'aria-label': 'Largura personalizada em pixels' });
  const heightInput = el('input', { type: 'number', class: 'fd-ide-size-input', placeholder: 'altura (auto)', min: '200', max: '4000', 'aria-label': 'Altura personalizada em pixels' });
  const nameInput = el('input', { type: 'text', class: 'fd-ide-name-input', placeholder: 'nome da área (opcional)', maxlength: '48', 'aria-label': 'Nome da área personalizada' });
  const applySizeButton = el('button', { type: 'button', class: 'fd-ide-chip', title: 'Aplicar largura/altura personalizada', text: 'Aplicar' });
  const savePresetButton = el('button', { type: 'button', class: 'fd-ide-chip', title: 'Salvar o tamanho atual como uma nova área/preset', text: '+ Área' });

  function renderChips() {
    chipsWrap.textContent = '';
    for (const preset of allDevices()) {
      const pressed = device === preset.id;
      const group = el('span', { class: 'fd-ide-chip-group' });
      const button = el('button', { type: 'button', class: 'fd-ide-chip', 'data-device': preset.id, 'aria-pressed': pressed ? 'true' : 'false', text: preset.label });
      button.addEventListener('click', () => setDevice(preset.id));
      group.append(button);
      if (!preset.builtin) {
        const remove = el('button', { type: 'button', class: 'fd-ide-chip-x', 'aria-label': 'Remover área ' + preset.label, title: 'Remover esta área', text: '×' });
        remove.addEventListener('click', (event) => { event.stopPropagation(); removePreset(preset.id); });
        group.append(remove);
      }
      chipsWrap.append(group);
    }
  }

  function applySize(width, height) {
    previewPane.style.setProperty('--fd-ide-device-width', width ? width + 'px' : '100%');
    previewPane.style.setProperty('--fd-ide-device-height', height ? height + 'px' : '100%');
    previewPane.dataset.device = device;
    widthInput.value = width || '';
    heightInput.value = height || '';
    renderChips();
    publish();
  }
  function setDevice(id) {
    const preset = allDevices().find((item) => item.id === id) || BASE_DEVICES[0];
    device = preset.id;
    customSize = { width: preset.width, height: preset.height };
    applySize(preset.width, preset.height);
  }
  // Free-form size, driven either by the width/height fields or directly by
  // an MCP agent calling window.fdIde.setCustomSize(width, height).
  function setCustomSize(width, height) {
    const nextWidth = normalizeDimension(width);
    const nextHeight = normalizeDimension(height);
    const invalidWidth = width !== null && width !== undefined && width !== '' && nextWidth === null;
    const invalidHeight = height !== null && height !== undefined && height !== '' && nextHeight === null;
    if (invalidWidth || invalidHeight) return false;
    device = 'custom';
    customSize = { width: nextWidth, height: nextHeight };
    applySize(customSize.width, customSize.height);
    return true;
  }
  // Save the current (or given) size as a new named, removable preset chip —
  // this is the "adicionar novas áreas" the person asked for: the responsive
  // picker isn't limited to the 3 built-ins, it can grow.
  function addPreset(label, width, height) {
    const requestedWidth = width ?? customSize.width;
    const requestedHeight = height ?? customSize.height;
    const w = normalizeDimension(requestedWidth);
    const h = normalizeDimension(requestedHeight);
    if (w === null || (requestedHeight !== null && requestedHeight !== undefined && h === null)) return null;
    const id = 'custom_' + (window.crypto?.randomUUID?.() || Date.now().toString(36) + '_' + Math.random().toString(36).slice(2));
    const finalLabel = String(label || '').trim().slice(0, 48) || (w + (h ? '×' + h : '') + 'px');
    customPresets = [...customPresets, { id, label: finalLabel, width: w, height: h, builtin: false }];
    saveCustomPresets(customPresets);
    renderChips();
    setDevice(id);
    return id;
  }
  function removePreset(id) {
    customPresets = customPresets.filter((item) => item.id !== id);
    saveCustomPresets(customPresets);
    if (device === id) setDevice('fluid'); else renderChips();
  }

  applySizeButton.addEventListener('click', () => {
    const w = widthInput.value ? Number(widthInput.value) : null;
    const h = heightInput.value ? Number(heightInput.value) : null;
    const applied = setCustomSize(w, h);
    widthInput.setAttribute('aria-invalid', applied ? 'false' : 'true');
    heightInput.setAttribute('aria-invalid', applied ? 'false' : 'true');
    if (!applied) routeLabel.textContent = 'Use medidas entre 200 e 4000 px';
  });
  savePresetButton.addEventListener('click', () => {
    const w = widthInput.value ? Number(widthInput.value) : customSize.width;
    const h = heightInput.value ? Number(heightInput.value) : customSize.height;
    if (!w) { widthInput.focus(); return; }
    const id = addPreset(nameInput.value, w, h);
    if (id) nameInput.value = '';
    else routeLabel.textContent = 'Não foi possível salvar: confira as medidas (200–4000 px)';
  });

  const reload = el('button', { type: 'button', class: 'fd-ide-chip', title: 'Reverificar e recarregar a prévia (Ctrl+Alt+R)', text: '↻ Recarregar' });
  reload.addEventListener('click', reloadPreview);
  const routeLabel = el('span', { class: 'fd-ide-route', 'aria-live': 'polite', text: 'Prévia aguardando servidor verificado' });
  const sizeRow = el('div', { class: 'fd-ide-sizerow' }, [widthInput, heightInput, applySizeButton, nameInput, savePresetButton]);
  const toolbar = el('div', { class: 'fd-ide-previewbar', role: 'toolbar', 'aria-label': 'Controles da prévia' }, [
    chipsWrap, reload, routeLabel, sizeRow
  ]);
  previewPane.hidden = false;
  col3.append(toolbar, previewPane);

  // ---- MCP control surface: an agent can drive the responsive preview
  // directly (set a preset, apply an arbitrary size, add/remove areas)
  // without clicking anything, just like a person using the chips/inputs.
  window.fdIde = {
    setDevice, setCustomSize, addPreset, removePreset,
    listDevices: () => allDevices(),
    reloadPreview: () => reloadPreview(),
    getState: () => snapshot()
  };

  function reloadPreview() {
    const refresh = $('#workSurfaceRefresh');
    if (refresh && !refresh.hidden) refresh.click();
    else {
      const frame = $('#workSurfaceFrame');
      const src = frame?.getAttribute('src');
      if (src) { frame.setAttribute('src', 'about:blank'); requestAnimationFrame(() => frame.setAttribute('src', src)); }
    }
  }

  // The app's own tab bar / width slider controlled a single switchable pane;
  // with three permanent columns that machinery is redundant, so it's hidden
  // rather than removed (keeps the app's own listeners harmless).
  inspector.classList.add('fd-ide-inspector-collapsed');

  // The underlying app only refreshes the live preview while its own
  // internal state thinks the "Prévia" tab is selected. Select it once so
  // that polling keeps running even though we show it as a standing column
  // instead of a tab.
  if (previewTabButton && previewTabButton.getAttribute('aria-selected') !== 'true') previewTabButton.click();

  // ---- Status bar + MCP-readable state
  const statusItems = {
    file: el('span', { class: 'fd-ide-status-item', 'data-k': 'file' }),
    preview: el('span', { class: 'fd-ide-status-item', 'data-k': 'preview' }),
    proof: el('span', { class: 'fd-ide-status-item', 'data-k': 'proof' }),
    activity: el('span', { class: 'fd-ide-status-item', 'data-k': 'activity' }),
    mode: el('span', { class: 'fd-ide-status-item', 'data-k': 'mode' })
  };
  const statusBar = el('footer', { id: 'fdIdeStatusBar', class: 'fd-ide-statusbar', role: 'status', 'aria-live': 'polite' }, Object.values(statusItems));
  const stateNode = el('div', { id: 'fdIdeState', class: 'fd-ide-state', role: 'region', 'aria-label': 'Estado estruturado do IDE para o MCP', hidden: true });
  workbench.append(statusBar, stateNode);

  const text = (selector) => ($(selector)?.textContent || '').trim();
  function snapshot() {
    const files = select ? [...select.options].map((o) => ({ path: o.textContent.trim() || o.value, open: o.selected })) : [];
    const frame = $('#workSurfaceFrame');
    return {
      schema: 'forge.ide.state/2',
      layout: 'columns-3',
      railCollapsed: document.body.classList.contains('fd-ide-rail-collapsed'),
      device,
      responsive: {
        device,
        width: customSize.width,
        height: customSize.height,
        presets: allDevices().map((item) => ({ id: item.id, label: item.label, width: item.width, height: item.height, builtin: !!item.builtin }))
      },
      openFile: files.find((f) => f.open)?.path || null,
      files,
      editorStatus: text('#forgeLiveDocumentStatus'),
      preview: {
        visible: !$('#workSurfacePreview')?.hidden,
        state: text('#previewRuntimeState'),
        proof: text('#workSurfaceProof'),
        route: text('#workSurfaceFilename'),
        frameSrc: frame?.getAttribute('src') || null
      },
      task: text('#forgeLiveTaskContext'),
      activity: text('#forgeLiveNarrationStatus')
    };
  }
  let lastJson = '';
  function publish() {
    const state = snapshot();
    const json = JSON.stringify(state);
    if (json === lastJson) return;
    lastJson = json;
    workbench.dataset.ideFile = state.openFile || '';
    workbench.dataset.idePreview = state.preview.visible ? 'live' : 'closed';
    stateNode.textContent = json;
    statusItems.file.textContent = '📄 ' + (state.openFile || 'sem arquivo');
    statusItems.preview.textContent = '◉ ' + (state.preview.state || 'prévia fechada');
    statusItems.proof.textContent = state.preview.proof ? '✔ ' + state.preview.proof : '';
    statusItems.activity.textContent = state.activity ? '⚡ ' + state.activity : '';
    statusItems.mode.textContent = 'colunas-3 · ' + (state.responsive.width ? state.responsive.width + 'px' + (state.responsive.height ? '×' + state.responsive.height + 'px' : '') : state.device);
    routeLabel.textContent = state.preview.route || 'Prévia aguardando servidor verificado';
    renderExplorer();
  }

  const observer = new MutationObserver(() => publish());
  const watch = ['#forgeLiveDocumentSelect', '#forgeLiveDocumentStatus', '#previewRuntimeState', '#workSurfaceProof', '#workSurfaceFilename', '#workSurfacePreview', '#forgeLiveTaskContext', '#forgeLiveNarrationStatus']
    .map((selector) => $(selector)).filter(Boolean);
  for (const node of watch) observer.observe(node, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['aria-selected', 'hidden', 'src'] });
  select?.addEventListener('change', publish);
  setInterval(() => {
    // Defensive: if anything ever flips the app's own tab selection away
    // from "preview", the live refresh loop (gated on that internal state)
    // would silently stop. Reassert it so the standing column keeps working.
    if (previewTabButton && previewTabButton.getAttribute('aria-selected') !== 'true') previewTabButton.click();
    publish();
  }, 3000);

  document.addEventListener('keydown', (event) => {
    if (!event.ctrlKey || !event.altKey) return;
    const key = event.key.toLowerCase();
    const actions = { r: reloadPreview };
    if (actions[key]) { event.preventDefault(); actions[key](); }
  });

  setDevice('fluid');
  renderExplorer();
  publish();
}

// ---- Collapsible left rail: frees width for the 3 IDE columns, mainly the
// Prévia column, so the MCP (and a person) gets a wider, more responsive
// view of the running pages. Independent of the workbench mount above —
// the rail exists even before a project/workbench is open.
function mountRailCollapse() {
  const rail = $('.left-rail');
  if (!rail || rail.dataset.fdCollapse === 'ready') return;
  rail.dataset.fdCollapse = 'ready';
  const toggle = el('button', {
    type: 'button', class: 'fd-ide-rail-toggle', 'aria-pressed': 'false',
    'aria-label': 'Recolher barra lateral', title: 'Recolher/expandir barra lateral (Ctrl+Alt+B)'
  });
  rail.prepend(toggle);

  let collapsed = false;
  try { collapsed = localStorage.getItem('fdIdeRailCollapsed') === '1'; } catch {}
  function apply() {
    document.body.classList.toggle('fd-ide-rail-collapsed', collapsed);
    toggle.setAttribute('aria-pressed', collapsed ? 'true' : 'false');
    toggle.textContent = collapsed ? '»' : '«';
    toggle.setAttribute('aria-label', collapsed ? 'Expandir barra lateral' : 'Recolher barra lateral');
  }
  function setCollapsed(next) {
    collapsed = next;
    try { localStorage.setItem('fdIdeRailCollapsed', collapsed ? '1' : '0'); } catch {}
    apply();
  }
  toggle.addEventListener('click', () => setCollapsed(!collapsed));
  document.addEventListener('keydown', (event) => {
    if (event.ctrlKey && event.altKey && event.key.toLowerCase() === 'b') { event.preventDefault(); setCollapsed(!collapsed); }
  });
  apply();
}

function boot() {
  mountRailCollapse();
  const workbench = $('#forgeLiveWorkbench');
  return workbench ? mount(workbench) : false;
}
if (!boot()) {
  const wait = new MutationObserver(() => { mountRailCollapse(); if (boot()) wait.disconnect(); });
  wait.observe(document.documentElement, { childList: true, subtree: true });
}
