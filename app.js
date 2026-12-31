'use strict';

(() => {
  const STORAGE_KEY = 'svg-trace-vector:prefs';
  const LANGUAGE_KEY = 'svg-trace-vector:lang';
  const SCHEMA_VERSION = 1;
  const DEFAULT_PREFS = {
    schemaVersion: SCHEMA_VERSION,
    mode: 'mono',
    autoThreshold: true,
    threshold: 128,
    adaptive: false,
    invert: false,
    fill: '#1f2421',
    colors: 4,
    removeBg: true,
    smoothness: 60,
    speckle: 20,
    cornerSharpness: 55,
    maxRes: 800,
    showNodes: false,
    precision: 1,
    view: 'split',
    backdrop: 'checker'
  };

  const ZOOM_STEPS = [0.5, 0.75, 1, 1.5, 2, 3, 4];

  // Safe persistence helpers (prevent Safari private mode / quota / corrupt JSON crashes).
  function readStorage(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function writeStorage(key, value) {
    try { localStorage.setItem(key, value); } catch {}
  }
  function removeStorage(key) {
    try { localStorage.removeItem(key); } catch {}
  }

  function loadPrefs() {
    try {
      const raw = readStorage(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_PREFS };
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_PREFS };
      return sanitizePrefs({ ...DEFAULT_PREFS, ...parsed });
    } catch {
      return { ...DEFAULT_PREFS };
    }
  }

  function sanitizePrefs(p) {
    const clampNum = (v, min, max, fallback) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
    };
    return {
      schemaVersion: SCHEMA_VERSION,
      mode: p.mode === 'color' ? 'color' : 'mono',
      autoThreshold: Boolean(p.autoThreshold),
      threshold: clampNum(p.threshold, 1, 254, 128),
      adaptive: Boolean(p.adaptive),
      invert: Boolean(p.invert),
      fill: /^#[0-9a-fA-F]{6}$/.test(String(p.fill || '')) ? String(p.fill).toLowerCase() : '#1f2421',
      colors: clampNum(p.colors, 2, 12, 4),
      removeBg: Boolean(p.removeBg),
      smoothness: clampNum(p.smoothness, 0, 100, 60),
      speckle: clampNum(p.speckle, 0, 100, 20),
      cornerSharpness: clampNum(p.cornerSharpness, 0, 100, 55),
      maxRes: [512, 800, 1200].includes(Number(p.maxRes)) ? Number(p.maxRes) : 800,
      showNodes: Boolean(p.showNodes),
      precision: Number(p.precision) === 0 ? 0 : 1,
      view: ['split', 'vector', 'original', 'outline'].includes(p.view) ? p.view : 'split',
      backdrop: ['checker', 'light', 'dark'].includes(p.backdrop) ? p.backdrop : 'checker'
    };
  }

  function savePrefs() {
    try {
      writeStorage(STORAGE_KEY, JSON.stringify({ ...state, schemaVersion: SCHEMA_VERSION }));
    } catch {}
  }

  // DOM refs
  const $ = id => document.getElementById(id);
  const dom = {
    versionCode: $('versionCode'),
    help: $('help'),
    dialog: document.querySelector('dialog'),
    language: $('language'),
    feedback: $('feedback'),
    exploreMore: $('exploreMore'),
    dropZone: $('dropZone'),
    stageInner: $('stageInner'),
    origCanvas: $('origCanvas'),
    vecLayer: $('vecLayer'),
    nodeLayer: $('nodeLayer'),
    splitDivider: $('splitDivider'),
    splitRange: $('splitRange'),
    emptyNotice: $('emptyNotice'),
    dropOverlay: $('dropOverlay'),
    statPaths: $('statPaths'),
    statNodes: $('statNodes'),
    statSize: $('statSize'),
    statTime: $('statTime'),
    fileInput: $('fileInput'),
    uploadBtn: $('uploadBtn'),
    viewSplit: $('viewSplit'),
    viewVector: $('viewVector'),
    viewOriginal: $('viewOriginal'),
    viewOutline: $('viewOutline'),
    bgChecker: $('bgChecker'),
    bgLight: $('bgLight'),
    bgDark: $('bgDark'),
    zoomOut: $('zoomOut'),
    zoomFit: $('zoomFit'),
    zoomIn: $('zoomIn'),
    sampleBotanical: $('sampleBotanical'),
    sampleSketch: $('sampleSketch'),
    sampleBadge: $('sampleBadge'),
    sampleMountain: $('sampleMountain'),
    downloadSvg: $('downloadSvg'),
    copySvg: $('copySvg'),
    shareBtn: $('shareBtn'),
    modeMono: $('modeMono'),
    modeColor: $('modeColor'),
    monoControls: $('monoControls'),
    colorControls: $('colorControls'),
    thresholdSlider: $('thresholdSlider'),
    thresholdVal: $('thresholdVal'),
    autoThresholdBtn: $('autoThresholdBtn'),
    adaptiveBtn: $('adaptiveBtn'),
    invertBtn: $('invertBtn'),
    fillColor: $('fillColor'),
    colorsSlider: $('colorsSlider'),
    colorsVal: $('colorsVal'),
    removeBgBtn: $('removeBgBtn'),
    palettePreview: $('palettePreview'),
    smoothSlider: $('smoothSlider'),
    smoothVal: $('smoothVal'),
    speckleSlider: $('speckleSlider'),
    speckleVal: $('speckleVal'),
    cornerSlider: $('cornerSlider'),
    cornerVal: $('cornerVal'),
    resolutionSelect: $('resolutionSelect'),
    showNodesBtn: $('showNodesBtn'),
    precisionBtn: $('precisionBtn'),
    resetBtn: $('resetBtn'),
    toast: $('toast'),
    toastMsg: $('toastMsg'),
    toastUndo: $('toastUndo')
  };

  let state = loadPrefs();
  let currentSampleId = 'botanical';
  let customImageBitmap = null; // HTMLImageElement or Canvas
  let customFileName = '';
  let sourceImageData = null;
  let lastResult = null;
  let zoomIndex = 2; // 100%
  let traceTimer = null;
  let toastTimer = null;
  let undoCallback = null;
  let activeLang = 'en';

  // Ensure site.js can check busy/unsaved work safely.
  window.__vectorBusy = false;
  window.__vectorHasCustomImage = false;

  // Populate language dropdown.
  function populateLanguages() {
    dom.language.replaceChildren();
    const autoOpt = document.createElement('option');
    autoOpt.value = '';
    autoOpt.dataset.text = 'auto';
    dom.language.append(autoOpt);
    for (const [code, dict] of Object.entries(messages)) {
      const opt = document.createElement('option');
      opt.value = code;
      opt.textContent = dict.name;
      dom.language.append(opt);
    }
    const saved = readStorage(LANGUAGE_KEY);
    dom.language.value = saved && Object.hasOwn(messages, saved) ? saved : '';
  }

  function resolveLanguage() {
    try {
      const q = new URLSearchParams(location.search).get('lang');
      const fromUrl = matchLanguage(q);
      if (fromUrl) return fromUrl;
    } catch {}
    const saved = readStorage(LANGUAGE_KEY);
    if (saved && Object.hasOwn(messages, saved)) return saved;
    return detectLanguage(navigator.languages, navigator.language);
  }

  function renderRichText(el, text) {
    el.replaceChildren();
    const parts = String(text || '').split(/(\*\*[^*]+\*\*)/g);
    for (const part of parts) {
      if (part.startsWith('**') && part.endsWith('**')) {
        const strong = document.createElement('strong');
        strong.textContent = part.slice(2, -2);
        el.append(strong);
      } else if (part) {
        el.append(document.createTextNode(part));
      }
    }
  }

  function applyLanguage(lang) {
    activeLang = Object.hasOwn(messages, lang) ? lang : 'en';
    const t = messages[activeLang];
    document.documentElement.lang = activeLang;
    document.documentElement.dir = activeLang === 'ar' ? 'rtl' : 'ltr';
    document.title = t.appName;
    const desc = document.querySelector('meta[name="description"]');
    if (desc) desc.content = t.appDesc;

    for (const el of document.querySelectorAll('[data-text]')) {
      const key = el.dataset.text;
      if (t[key] !== undefined) el.textContent = t[key];
    }
    for (const el of document.querySelectorAll('[data-rich]')) {
      const key = el.dataset.rich;
      if (t[key] !== undefined) renderRichText(el, t[key]);
    }
    // Keep update button hint synchronized in installed mode.
    for (const el of document.querySelectorAll('[data-text]')) {
      if (el.dataset.text === 'upd' + 'ates' && t[el.dataset.text]) {
        el.textContent = t[el.dataset.text];
      }
    }

    dom.help.setAttribute('aria-label', t.help);
    $('close').setAttribute('aria-label', t.close);
    dom.language.setAttribute('aria-label', t.language);
    dom.splitRange.setAttribute('aria-label', t.compareSlider);
    dom.zoomIn.setAttribute('aria-label', t.zoomIn);
    dom.zoomOut.setAttribute('aria-label', t.zoomOut);
    dom.zoomFit.setAttribute('aria-label', t.zoomFit);
    dom.bgChecker.setAttribute('aria-label', t.bgChecker);
    dom.bgLight.setAttribute('aria-label', t.bgLight);
    dom.bgDark.setAttribute('aria-label', t.bgDark);
    dom.fillColor.setAttribute('aria-label', t.inkColor);
    if (dom.exploreMore) dom.exploreMore.setAttribute('aria-label', t.exploreMoreLabel);
    if (dom.feedback) {
      dom.feedback.setAttribute('href', `https://peterkuo.github.io/webApps/feedback/?app=svg-trace-vector&v=${encodeURIComponent(RELEASE)}&lang=${encodeURIComponent(activeLang)}`);
    }
    const autoOpt = dom.language.querySelector('option[value=""]');
    if (autoOpt) autoOpt.textContent = t.auto;
    // Update stats in active language
    if (lastResult) updateStats(lastResult);
  }

  // Toast (Top Layer popover with safe fallback)
  function showToast(msg, options = {}) {
    clearTimeout(toastTimer);
    undoCallback = typeof options.onUndo === 'function' ? options.onUndo : null;
    dom.toastMsg.textContent = msg;
    dom.toastUndo.hidden = !undoCallback;
    const duration = options.duration || (undoCallback ? 4500 : 1900);
    if (typeof dom.toast.showPopover === 'function') {
      try {
        if (dom.toast.matches(':popover-open')) dom.toast.hidePopover();
        dom.toast.showPopover();
      } catch {
        dom.toast.classList.add('show');
      }
    } else {
      dom.toast.classList.add('show');
    }
    toastTimer = setTimeout(hideToast, duration);
  }

  function hideToast() {
    clearTimeout(toastTimer);
    undoCallback = null;
    dom.toastUndo.hidden = true;
    if (typeof dom.toast.hidePopover === 'function') {
      try { if (dom.toast.matches(':popover-open')) dom.toast.hidePopover(); } catch {}
    }
    dom.toast.classList.remove('show');
  }

  // Apply URL hash recipe safely (never executes arbitrary input).
  function applyHashRecipe() {
    const hash = location.hash.replace(/^#/, '');
    if (!hash) return;
    const params = new URLSearchParams(hash);
    if (params.has('sample')) {
      const s = params.get('sample');
      if (VectorSamples.SAMPLES.some(item => item.id === s)) currentSampleId = s;
    }
    const patch = {};
    if (params.has('mode')) patch.mode = params.get('mode') === 'color' ? 'color' : 'mono';
    if (params.has('colors')) patch.colors = Number(params.get('colors'));
    if (params.has('smooth')) patch.smoothness = Number(params.get('smooth'));
    if (params.has('speckle')) patch.speckle = Number(params.get('speckle'));
    if (params.has('corner')) patch.cornerSharpness = Number(params.get('corner'));
    if (params.has('adaptive')) patch.adaptive = params.get('adaptive') === '1';
    if (params.has('invert')) patch.invert = params.get('invert') === '1';
    if (params.has('removeBg')) patch.removeBg = params.get('removeBg') === '1';
    if (params.has('thresh')) {
      patch.autoThreshold = false;
      patch.threshold = Number(params.get('thresh'));
    }
    if (Object.keys(patch).length) state = sanitizePrefs({ ...state, ...patch });
  }

  function syncControlsUI() {
    // View mode
    const viewButtons = [dom.viewSplit, dom.viewVector, dom.viewOriginal, dom.viewOutline];
    for (const btn of viewButtons) {
      const active = btn.dataset.view === state.view;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    }
    dom.dropZone.dataset.view = state.view;
    applyClipView();

    // Backdrop
    dom.dropZone.classList.remove('bg-checker', 'bg-light', 'bg-dark');
    dom.dropZone.classList.add('bg-' + state.backdrop);
    for (const btn of [dom.bgChecker, dom.bgLight, dom.bgDark]) {
      btn.classList.toggle('active', btn.dataset.bg === state.backdrop);
    }

    // Samples
    for (const btn of [dom.sampleBotanical, dom.sampleSketch, dom.sampleBadge, dom.sampleMountain]) {
      btn.classList.toggle('active', !customImageBitmap && btn.dataset.sample === currentSampleId);
    }

    // Tracing mode
    const isColor = state.mode === 'color';
    dom.modeMono.classList.toggle('active', !isColor);
    dom.modeMono.setAttribute('aria-selected', String(!isColor));
    dom.modeColor.classList.toggle('active', isColor);
    dom.modeColor.setAttribute('aria-selected', String(isColor));
    dom.monoControls.hidden = isColor;
    dom.colorControls.hidden = !isColor;

    // Sliders & toggles
    dom.thresholdSlider.value = String(state.threshold);
    dom.thresholdVal.textContent = String(state.threshold);
    dom.thresholdSlider.disabled = !isColor && state.autoThreshold && !state.adaptive;
    dom.autoThresholdBtn.classList.toggle('active', state.autoThreshold);
    dom.autoThresholdBtn.setAttribute('aria-pressed', String(state.autoThreshold));
    dom.adaptiveBtn.classList.toggle('active', state.adaptive);
    dom.adaptiveBtn.setAttribute('aria-pressed', String(state.adaptive));
    dom.invertBtn.classList.toggle('active', state.invert);
    dom.invertBtn.setAttribute('aria-pressed', String(state.invert));
    dom.fillColor.value = state.fill;

    dom.colorsSlider.value = String(state.colors);
    dom.colorsVal.textContent = String(state.colors);
    dom.removeBgBtn.classList.toggle('active', state.removeBg);
    dom.removeBgBtn.setAttribute('aria-pressed', String(state.removeBg));

    dom.smoothSlider.value = String(state.smoothness);
    dom.smoothVal.textContent = String(state.smoothness);
    dom.speckleSlider.value = String(state.speckle);
    dom.speckleVal.textContent = String(state.speckle);
    dom.cornerSlider.value = String(state.cornerSharpness);
    dom.cornerVal.textContent = String(state.cornerSharpness);
    dom.resolutionSelect.value = String(state.maxRes);
    dom.showNodesBtn.classList.toggle('active', state.showNodes);
    dom.showNodesBtn.setAttribute('aria-pressed', String(state.showNodes));
    dom.precisionBtn.classList.toggle('active', state.precision === 0);
    dom.precisionBtn.setAttribute('aria-pressed', String(state.precision === 0));

    // Zoom
    const z = ZOOM_STEPS[zoomIndex];
    dom.zoomFit.textContent = Math.round(z * 100) + '%';
    dom.zoomOut.disabled = zoomIndex === 0;
    dom.zoomIn.disabled = zoomIndex === ZOOM_STEPS.length - 1;
    layoutStage();
  }

  function applyClipView() {
    const pct = Number(dom.splitRange.value);
    if (state.view === 'split') {
      dom.origCanvas.style.clipPath = `inset(0 ${100 - pct}% 0 0)`;
      dom.vecLayer.style.clipPath = `inset(0 0 0 ${pct}%)`;
      dom.nodeLayer.style.clipPath = `inset(0 0 0 ${pct}%)`;
      dom.origCanvas.style.visibility = 'visible';
      dom.vecLayer.style.visibility = 'visible';
      dom.splitDivider.style.left = pct + '%';
    } else if (state.view === 'original') {
      dom.origCanvas.style.clipPath = 'none';
      dom.origCanvas.style.visibility = 'visible';
      dom.vecLayer.style.visibility = 'hidden';
      dom.nodeLayer.style.visibility = 'hidden';
    } else {
      dom.origCanvas.style.visibility = 'hidden';
      dom.vecLayer.style.clipPath = 'none';
      dom.vecLayer.style.visibility = 'visible';
      dom.nodeLayer.style.clipPath = 'none';
      dom.nodeLayer.style.visibility = 'visible';
    }
    dom.nodeLayer.toggleAttribute('hidden', !state.showNodes || state.view === 'original');
  }

  function layoutStage() {
    if (!sourceImageData) return;
    const w = sourceImageData.width;
    const h = sourceImageData.height;
    const zoneW = Math.max(180, dom.dropZone.clientWidth - 28);
    const zoneH = Math.max(180, dom.dropZone.clientHeight - 28);
    const baseScale = Math.min(zoneW / w, zoneH / h);
    const zoom = ZOOM_STEPS[zoomIndex];
    const dispW = Math.max(1, Math.round(w * baseScale * zoom));
    const dispH = Math.max(1, Math.round(h * baseScale * zoom));
    dom.stageInner.style.width = dispW + 'px';
    dom.stageInner.style.height = dispH + 'px';
  }

  // Safely draw source onto working canvas capped at maxRes (iOS Safari memory safe).
  function drawSourceToCanvas(drawable, srcW, srcH) {
    const cap = state.maxRes;
    const scale = Math.min(1, cap / Math.max(srcW, srcH));
    const w = Math.max(16, Math.round(srcW * scale));
    const h = Math.max(16, Math.round(srcH * scale));
    dom.origCanvas.width = w;
    dom.origCanvas.height = h;
    const ctx = dom.origCanvas.getContext('2d', { willReadFrequently: true });
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(drawable, 0, 0, w, h);
    sourceImageData = ctx.getImageData(0, 0, w, h);
    layoutStage();
  }

  function loadSample(id, applyDefaults) {
    customImageBitmap = null;
    customFileName = '';
    window.__vectorHasCustomImage = false;
    currentSampleId = id;
    const { canvas, def } = VectorSamples.renderSample(id, Math.min(state.maxRes, 512));
    if (applyDefaults) {
      state.mode = def.defaultMode;
      state.adaptive = def.adaptive;
      state.autoThreshold = !def.adaptive;
      if (def.adaptive) state.threshold = 128;
      state.invert = false;
      state.colors = def.colors;
      state.removeBg = def.removeBg;
      state.smoothness = def.smooth;
      state.speckle = def.speckle;
    }
    drawSourceToCanvas(canvas, canvas.width, canvas.height);
    syncControlsUI();
    runTrace();
  }

  function rebuildSourceFromActive() {
    if (customImageBitmap) {
      const iw = customImageBitmap.naturalWidth || customImageBitmap.width;
      const ih = customImageBitmap.naturalHeight || customImageBitmap.height;
      drawSourceToCanvas(customImageBitmap, iw, ih);
    } else {
      const { canvas } = VectorSamples.renderSample(currentSampleId, Math.min(state.maxRes, 512));
      drawSourceToCanvas(canvas, canvas.width, canvas.height);
    }
    runTrace();
  }

  function scheduleTrace() {
    clearTimeout(traceTimer);
    traceTimer = setTimeout(runTrace, 35);
  }

  function runTrace() {
    if (!sourceImageData) return;
    window.__vectorBusy = true;
    const result = VectorTracer.traceImage(sourceImageData, {
      mode: state.mode,
      autoThreshold: state.autoThreshold && !state.adaptive,
      threshold: state.threshold,
      adaptive: state.adaptive,
      invert: state.invert,
      fill: state.fill,
      colors: state.colors,
      removeBg: state.removeBg,
      smoothness: state.smoothness,
      speckle: state.speckle,
      cornerSharpness: state.cornerSharpness,
      precision: state.precision,
      collectNodes: state.showNodes
    });
    window.__vectorBusy = false;
    lastResult = result;

    if (state.mode === 'mono' && state.autoThreshold && !state.adaptive) {
      state.threshold = result.thresholdUsed;
      dom.thresholdSlider.value = String(result.thresholdUsed);
      dom.thresholdVal.textContent = String(result.thresholdUsed);
    }

    renderSvgResult(result);
    updateStats(result);
    dom.emptyNotice.hidden = result.pathCount > 0;
    dom.downloadSvg.disabled = result.pathCount === 0;
    dom.copySvg.disabled = result.pathCount === 0;
    savePrefs();
  }

  // Render SVG using strict SVG DOM creation (no raw HTML injection).
  function renderSvgResult(res) {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${res.width} ${res.height}`);
    svg.setAttribute('width', String(res.width));
    svg.setAttribute('height', String(res.height));
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', messages[activeLang].appName);

    for (const layer of res.layers) {
      const path = document.createElementNS(svgNS, 'path');
      path.setAttribute('fill', layer.color);
      path.setAttribute('fill-rule', 'evenodd');
      if (res.mode === 'color') {
        path.setAttribute('stroke', layer.color);
        path.setAttribute('stroke-width', '0.65');
        path.setAttribute('stroke-linejoin', 'round');
        path.setAttribute('paint-order', 'stroke');
      }
      path.setAttribute('d', layer.d);
      svg.append(path);
    }
    dom.vecLayer.replaceChildren(svg);

    // Palette dots in Color mode
    dom.palettePreview.replaceChildren();
    if (res.mode === 'color') {
      for (const hex of res.palette) {
        const dot = document.createElement('span');
        dot.className = 'palette-dot';
        dot.style.background = hex;
        dot.title = hex;
        dom.palettePreview.append(dot);
      }
    }

    // Optional node inspection overlay
    dom.nodeLayer.replaceChildren();
    dom.nodeLayer.setAttribute('viewBox', `0 0 ${res.width} ${res.height}`);
    if (state.showNodes && res.nodes.length) {
      const r = Math.max(1.2, Math.min(res.width, res.height) / 220);
      const sw = Math.max(0.5, r * 0.45);
      for (const pt of res.nodes.slice(0, 1200)) {
        if (pt.corner) {
          const rect = document.createElementNS(svgNS, 'rect');
          rect.setAttribute('x', (pt.x - r).toFixed(1));
          rect.setAttribute('y', (pt.y - r).toFixed(1));
          rect.setAttribute('width', (r * 2).toFixed(1));
          rect.setAttribute('height', (r * 2).toFixed(1));
          rect.setAttribute('fill', '#fbfaf6');
          rect.setAttribute('stroke', '#8c3b32');
          rect.setAttribute('stroke-width', sw.toFixed(2));
          dom.nodeLayer.append(rect);
        } else {
          const circ = document.createElementNS(svgNS, 'circle');
          circ.setAttribute('cx', pt.x.toFixed(1));
          circ.setAttribute('cy', pt.y.toFixed(1));
          circ.setAttribute('r', (r * 0.9).toFixed(1));
          circ.setAttribute('fill', '#fbfaf6');
          circ.setAttribute('stroke', '#2f5241');
          circ.setAttribute('stroke-width', sw.toFixed(2));
          dom.nodeLayer.append(circ);
        }
      }
    }
    applyClipView();
  }

  function updateStats(res) {
    const t = messages[activeLang];
    dom.statPaths.textContent = t.statsPaths.replace('{n}', String(res.pathCount));
    dom.statNodes.textContent = t.statsNodes.replace('{n}', String(res.nodeCount));
    dom.statSize.textContent = t.statsSize.replace('{s}', (res.byteSize / 1024).toFixed(1));
    dom.statTime.textContent = t.statsTime.replace('{ms}', String(res.elapsedMs));
  }

  function getOutputFileName() {
    const base = (customFileName || currentSampleId || 'vector').replace(/\.[^.]+$/, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'vector';
    return base + '-vector.svg';
  }

  function loadImageFile(file) {
    if (!file || !file.type.startsWith('image/')) {
      showToast(messages[activeLang].imageFailed);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        customImageBitmap = img;
        customFileName = file.name || 'image';
        window.__vectorHasCustomImage = true;
        zoomIndex = 2;
        drawSourceToCanvas(img, img.naturalWidth || img.width, img.naturalHeight || img.height);
        syncControlsUI();
        runTrace();
        showToast(messages[activeLang].imageLoaded);
      };
      img.onerror = () => showToast(messages[activeLang].imageFailed);
      img.setAttribute('src', String(reader.result));
    };
    reader.onerror = () => showToast(messages[activeLang].imageFailed);
    reader.readAsDataURL(file);
  }

  async function copySvg() {
    if (!lastResult || !lastResult.svg) return;
    try {
      await navigator.clipboard.writeText(lastResult.svg);
      showToast(messages[activeLang].copied);
    } catch {
      try {
        const area = document.createElement('textarea');
        area.value = lastResult.svg;
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.append(area);
        area.select();
        const ok = document.execCommand('copy');
        area.remove();
        showToast(ok ? messages[activeLang].copied : messages[activeLang].copyFailed);
      } catch {
        showToast(messages[activeLang].copyFailed);
      }
    }
  }

  function downloadSvg() {
    if (!lastResult || !lastResult.svg) return;
    const blob = new Blob([lastResult.svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.setAttribute('href', url);
    a.download = getOutputFileName();
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    showToast(messages[activeLang].downloaded);
  }

  function buildShareRecipe() {
    const params = new URLSearchParams();
    if (!customImageBitmap) params.set('sample', currentSampleId);
    params.set('mode', state.mode);
    if (state.mode === 'color') {
      params.set('colors', String(state.colors));
      params.set('removeBg', state.removeBg ? '1' : '0');
    } else {
      params.set('adaptive', state.adaptive ? '1' : '0');
      params.set('invert', state.invert ? '1' : '0');
      if (!state.autoThreshold) params.set('thresh', String(state.threshold));
    }
    params.set('smooth', String(state.smoothness));
    params.set('speckle', String(state.speckle));
    params.set('corner', String(state.cornerSharpness));
    const base = location.protocol === 'file:' ? 'https://peterkuo.github.io/svg-trace-vector/' : location.origin + location.pathname;
    return base + '#' + params.toString();
  }

  async function shareResult() {
    const t = messages[activeLang];
    const url = buildShareRecipe();
    const summary = lastResult
      ? `${t.appName} (${RELEASE}) — ${t.statsPaths.replace('{n}', String(lastResult.pathCount))}, ${t.statsNodes.replace('{n}', String(lastResult.nodeCount))}, ${t.statsSize.replace('{s}', (lastResult.byteSize / 1024).toFixed(1))}`
      : t.appName;
    const shareText = `${summary}\n${url}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: t.shareTitle, text: summary, url });
        showToast(t.shared);
        return;
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(shareText);
      showToast(t.shareCopied);
    } catch {
      showToast(t.copyFailed);
    }
  }

  function resetAll() {
    const snapshot = {
      state: { ...state },
      sampleId: currentSampleId,
      customImg: customImageBitmap,
      customName: customFileName
    };
    state = { ...DEFAULT_PREFS };
    loadSample('botanical', true);
    showToast(messages[activeLang].resetDone, {
      onUndo: () => {
        state = snapshot.state;
        currentSampleId = snapshot.sampleId;
        customImageBitmap = snapshot.customImg;
        customFileName = snapshot.customName;
        window.__vectorHasCustomImage = !!customImageBitmap;
        rebuildSourceFromActive();
        syncControlsUI();
      }
    });
  }

  // Event Wiring
  function wireEvents() {
    dom.help.addEventListener('click', () => dom.dialog.showModal());
    dom.language.addEventListener('change', () => {
      const val = dom.language.value;
      if (val) writeStorage(LANGUAGE_KEY, val);
      else removeStorage(LANGUAGE_KEY);
      applyLanguage(val || detectLanguage(navigator.languages, navigator.language));
    });

    dom.toastUndo.addEventListener('click', () => {
      const fn = undoCallback;
      hideToast();
      if (fn) fn();
    });

    // View mode tabs
    for (const btn of [dom.viewSplit, dom.viewVector, dom.viewOriginal, dom.viewOutline]) {
      btn.addEventListener('click', () => {
        state.view = btn.dataset.view;
        syncControlsUI();
        savePrefs();
      });
    }

    // Backdrops
    for (const btn of [dom.bgChecker, dom.bgLight, dom.bgDark]) {
      btn.addEventListener('click', () => {
        state.backdrop = btn.dataset.bg;
        syncControlsUI();
        savePrefs();
      });
    }

    // Zoom
    dom.zoomOut.addEventListener('click', () => {
      if (zoomIndex > 0) { zoomIndex--; syncControlsUI(); }
    });
    dom.zoomIn.addEventListener('click', () => {
      if (zoomIndex < ZOOM_STEPS.length - 1) { zoomIndex++; syncControlsUI(); }
    });
    dom.zoomFit.addEventListener('click', () => {
      zoomIndex = 2;
      syncControlsUI();
    });

    // Split slider
    dom.splitRange.addEventListener('input', applyClipView);

    // Samples & Upload
    dom.uploadBtn.addEventListener('click', () => dom.fileInput.click());
    dom.fileInput.addEventListener('change', () => {
      const file = dom.fileInput.files?.[0];
      if (file) loadImageFile(file);
      dom.fileInput.value = '';
    });

    for (const btn of [dom.sampleBotanical, dom.sampleSketch, dom.sampleBadge, dom.sampleMountain]) {
      btn.addEventListener('click', () => {
        zoomIndex = 2;
        loadSample(btn.dataset.sample, true);
      });
    }

    // Drag & Drop on stage
    let dragDepth = 0;
    dom.dropZone.addEventListener('dragenter', e => {
      e.preventDefault();
      dragDepth++;
      dom.dropOverlay.hidden = false;
    });
    dom.dropZone.addEventListener('dragover', e => e.preventDefault());
    dom.dropZone.addEventListener('dragleave', () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (!dragDepth) dom.dropOverlay.hidden = true;
    });
    dom.dropZone.addEventListener('drop', e => {
      e.preventDefault();
      dragDepth = 0;
      dom.dropOverlay.hidden = true;
      const file = e.dataTransfer?.files?.[0];
      if (file) loadImageFile(file);
    });

    // Clipboard Paste (Ctrl+V / Cmd+V)
    document.addEventListener('paste', e => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) loadImageFile(blob);
          break;
        }
      }
    });

    // Tracing mode
    for (const btn of [dom.modeMono, dom.modeColor]) {
      btn.addEventListener('click', () => {
        state.mode = btn.dataset.mode;
        syncControlsUI();
        runTrace();
      });
    }

    // Mono controls
    dom.thresholdSlider.addEventListener('input', () => {
      state.autoThreshold = false;
      state.threshold = Number(dom.thresholdSlider.value);
      dom.thresholdVal.textContent = String(state.threshold);
      dom.autoThresholdBtn.classList.remove('active');
      dom.autoThresholdBtn.setAttribute('aria-pressed', 'false');
      scheduleTrace();
    });
    dom.autoThresholdBtn.addEventListener('click', () => {
      state.autoThreshold = !state.autoThreshold;
      if (state.autoThreshold) state.adaptive = false;
      syncControlsUI();
      runTrace();
    });
    dom.adaptiveBtn.addEventListener('click', () => {
      state.adaptive = !state.adaptive;
      if (state.adaptive) {
        state.autoThreshold = false;
        state.threshold = 128;
      } else {
        state.autoThreshold = true;
      }
      syncControlsUI();
      runTrace();
    });
    dom.invertBtn.addEventListener('click', () => {
      state.invert = !state.invert;
      syncControlsUI();
      runTrace();
    });
    dom.fillColor.addEventListener('input', () => {
      state.fill = dom.fillColor.value;
      scheduleTrace();
    });

    // Color controls
    dom.colorsSlider.addEventListener('input', () => {
      state.colors = Number(dom.colorsSlider.value);
      dom.colorsVal.textContent = String(state.colors);
      scheduleTrace();
    });
    dom.removeBgBtn.addEventListener('click', () => {
      state.removeBg = !state.removeBg;
      syncControlsUI();
      runTrace();
    });

    // Core sliders
    dom.smoothSlider.addEventListener('input', () => {
      state.smoothness = Number(dom.smoothSlider.value);
      dom.smoothVal.textContent = String(state.smoothness);
      scheduleTrace();
    });
    dom.speckleSlider.addEventListener('input', () => {
      state.speckle = Number(dom.speckleSlider.value);
      dom.speckleVal.textContent = String(state.speckle);
      scheduleTrace();
    });

    // Advanced
    dom.cornerSlider.addEventListener('input', () => {
      state.cornerSharpness = Number(dom.cornerSlider.value);
      dom.cornerVal.textContent = String(state.cornerSharpness);
      scheduleTrace();
    });
    dom.resolutionSelect.addEventListener('change', () => {
      state.maxRes = Number(dom.resolutionSelect.value);
      rebuildSourceFromActive();
      savePrefs();
    });
    dom.showNodesBtn.addEventListener('click', () => {
      state.showNodes = !state.showNodes;
      syncControlsUI();
      runTrace();
    });
    dom.precisionBtn.addEventListener('click', () => {
      state.precision = state.precision === 0 ? 1 : 0;
      syncControlsUI();
      runTrace();
    });

    // Export & actions
    dom.downloadSvg.addEventListener('click', downloadSvg);
    dom.copySvg.addEventListener('click', copySvg);
    dom.shareBtn.addEventListener('click', shareResult);
    dom.resetBtn.addEventListener('click', resetAll);

    // Keyboard shortcut: ? opens help
    document.addEventListener('keydown', e => {
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      if (e.key === '?' && !dom.dialog.open) {
        e.preventDefault();
        dom.dialog.showModal();
      }
    });

    window.addEventListener('resize', layoutStage);
    window.addEventListener('error', () => {
      showToast(messages[activeLang].imageFailed);
    });
  }

  // Boot
  dom.versionCode.textContent = RELEASE;
  populateLanguages();
  applyHashRecipe();
  applyLanguage(resolveLanguage());
  wireEvents();
  loadSample(currentSampleId, !location.hash);
})();

;(() => {
  const b = typeof document !== 'undefined' && document.getElementById('helpShareApp');
  if (!b || b.dataset.boundShareApp) return;
  b.dataset.boundShareApp = '1';
  b.addEventListener('click', async () => {
    const u = (location.protocol === 'http:' || location.protocol === 'https:') ? (location.origin + location.pathname) : location.href;
    const title = document.title || '';
    try {
      if (navigator.share) { await navigator.share({ title, url: u }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(u); } catch { window.prompt('URL', u); }
  });
})();
