/*
 * TRG Ricketts Demo — интерфейс, холст, разметка, калибровка, отчёт.
 * Работает полностью в браузере, без сервера.
 */
(function () {
  'use strict';

  const TRG = window.TRG;
  if (!TRG || !TRG.LANDMARKS) {
    console.error('Не загружены модули landmarks.js / measurements.js');
    return;
  }

  const LANDMARKS = TRG.LANDMARKS;
  const LANDMARK_MAP = TRG.LANDMARK_MAP;
  const LANDMARK_GROUPS = TRG.LANDMARK_GROUPS;

  const $ = function (id) { return document.getElementById(id); };

  const els = {
    imageInput: $('imageInput'),
    emptyImageInput: $('emptyImageInput'),
    loadProjectBtn: $('loadProjectBtn'),
    projectInput: $('projectInput'),
    saveProjectBtn: $('saveProjectBtn'),
    reportBtn: $('reportBtn'),
    fitBtn: $('fitBtn'),
    zoomOutBtn: $('zoomOutBtn'),
    zoomInBtn: $('zoomInBtn'),
    zoomLabel: $('zoomLabel'),
    showLinesToggle: $('showLinesToggle'),
    showLabelsToggle: $('showLabelsToggle'),
    clearPointsBtn: $('clearPointsBtn'),
    scaleStatus: $('scaleStatus'),
    calibrationHint: $('calibrationHint'),
    calibrateBtn: $('calibrateBtn'),
    calibrationBox: $('calibrationBox'),
    calibrationProgress: $('calibrationProgress'),
    calibrationApplyRow: $('calibrationApplyRow'),
    calibrationMm: $('calibrationMm'),
    calibrationApplyBtn: $('calibrationApplyBtn'),
    calibrationCancelBtn: $('calibrationCancelBtn'),
    calibrationCancelLink: $('calibrationCancelLink'),
    manualPxPerMm: $('manualPxPerMm'),
    manualScaleApplyBtn: $('manualScaleApplyBtn'),
    placedCounter: $('placedCounter'),
    activePointHint: $('activePointHint'),
    landmarkList: $('landmarkList'),
    canvasWrap: $('canvasWrap'),
    canvas: $('canvas'),
    emptyState: $('emptyState'),
    canvasHint: $('canvasHint'),
    imageMeta: $('imageMeta'),
    resultsBody: $('resultsBody'),
    calibrationWarning: $('calibrationWarning'),
    recalcBtn: $('recalcBtn'),
    conclusionBox: $('conclusionBox'),
    copyConclusionBtn: $('copyConclusionBtn')
  };

  const ctx = els.canvas.getContext('2d');

  const DEFAULT_CALIBRATION_HINT = 'Для линейных измерений (выпуклость, положение резца и моляра) нужна калибровка: задайте расстояние между двумя точками на снимке в миллиметрах.';
  const CALIBRATION_MIN_SCALE = 0.25;
  const CALIBRATION_MAX_SCALE = 24;

  const state = {
    image: null,
    imageDataUrl: null,
    imageName: '',
    imageWidth: 0,
    imageHeight: 0,
    points: {},
    results: [],
    conclusion: null,
    activeId: null,
    selectedId: null,
    pxPerMm: null,
    calibration: { active: false, p1: null, p2: null },
    view: { scale: 1, offsetX: 0, offsetY: 0 },
    userZoomed: false,
    showLines: true,
    showLabels: true,
    canvasCssW: 1,
    canvasCssH: 1,
    dpr: 1
  };

  const pointer = { mode: null, id: null, startX: 0, startY: 0, offX: 0, offY: 0, hitId: null, moved: false };
  let hintTimer = null;
  let imageLoadToken = 0;

  /* ------------------------------------------------------------------ */
  /* Утилиты                                                             */
  /* ------------------------------------------------------------------ */

  function clamp(v, min, max) { return v < min ? min : (v > max ? max : v); }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function groupColor(lm) {
    const g = LANDMARK_GROUPS && LANDMARK_GROUPS[lm.group];
    return (g && g.color) || '#60a5fa';
  }

  function coordsText(pt) {
    return 'x: ' + Math.round(pt.x) + ' · y: ' + Math.round(pt.y) + ' px';
  }

  function showHint(text, ms) {
    els.canvasHint.textContent = text;
    els.canvasHint.hidden = false;
    clearTimeout(hintTimer);
    hintTimer = setTimeout(function () { els.canvasHint.hidden = true; }, ms || 2600);
  }

  function vec(a, b) { return { x: b.x - a.x, y: b.y - a.y }; }
  function vlen(v) { return Math.hypot(v.x, v.y); }
  function vdot(a, b) { return a.x * b.x + a.y * b.y; }

  /* ------------------------------------------------------------------ */
  /* Загрузка снимка                                                     */
  /* ------------------------------------------------------------------ */

  function sanitizePoints(raw) {
    const out = {};
    if (raw && typeof raw === 'object') {
      LANDMARKS.forEach(function (lm) {
        const p = raw[lm.id];
        if (p && typeof p.x === 'number' && typeof p.y === 'number' && isFinite(p.x) && isFinite(p.y)) {
          out[lm.id] = {
            x: clamp(p.x, 0, state.imageWidth),
            y: clamp(p.y, 0, state.imageHeight)
          };
        }
      });
    }
    return out;
  }

  function loadImageFromFile(file) {
    if (!file) return;
    if (!/^image\//.test(file.type || '')) {
      showHint('Выберите файл изображения (JPG, PNG, WebP или BMP).', 3500);
      return;
    }
    const reader = new FileReader();
    reader.onerror = function () { showHint('Не удалось прочитать файл.', 3500); };
    reader.onload = function () {
      openImage(String(reader.result), file.name || 'снимок', null);
    };
    reader.readAsDataURL(file);
  }

  function openImage(dataUrl, name, restore) {
    const token = ++imageLoadToken;
    const img = new Image();
    img.onload = function () {
      if (token !== imageLoadToken) return;
      if (!img.naturalWidth || !img.naturalHeight) {
        showHint('Не удалось определить размеры изображения.', 3500);
        return;
      }
      state.image = img;
      state.imageWidth = img.naturalWidth;
      state.imageHeight = img.naturalHeight;
      state.imageDataUrl = dataUrl;
      state.imageName = name || 'снимок';
      state.points = restore ? sanitizePoints(restore.points) : {};
      state.pxPerMm = restore && restore.pxPerMm > 0 ? restore.pxPerMm : null;
      state.selectedId = null;
      state.calibration = { active: false, p1: null, p2: null };
      state.userZoomed = false;
      const firstUnplaced = LANDMARKS.find(function (lm) { return !state.points[lm.id]; });
      state.activeId = (firstUnplaced || LANDMARKS[0]).id;

      cancelCalibration();
      els.emptyState.hidden = true;
      if (restore) showHint('Разметка загружена: точек — ' + Object.keys(state.points).length + '.', 2800);
      sizeCanvas();
      fitImage();
      refreshAll();
    };
    img.onerror = function () {
      if (token === imageLoadToken) showHint('Не удалось открыть изображение. Проверьте формат файла.', 4000);
    };
    img.src = dataUrl;
  }

  /* ------------------------------------------------------------------ */
  /* Холст: размеры и вид                                                */
  /* ------------------------------------------------------------------ */

  function sizeCanvas() {
    const rect = els.canvasWrap.getBoundingClientRect();
    const cw = Math.max(1, Math.round(rect.width));
    const ch = Math.max(1, Math.round(rect.height));
    const dpr = window.devicePixelRatio || 1;
    state.canvasCssW = cw;
    state.canvasCssH = ch;
    state.dpr = dpr;
    els.canvas.width = Math.round(cw * dpr);
    els.canvas.height = Math.round(ch * dpr);
  }

  function fitScale() {
    const pad = 36;
    const availW = Math.max(50, state.canvasCssW - pad * 2);
    const availH = Math.max(50, state.canvasCssH - pad * 2);
    if (!state.image) return 1;
    return Math.max(0.001, Math.min(availW / state.imageWidth, availH / state.imageHeight, 4));
  }

  function fitImage() {
    if (!state.image) { render(); return; }
    const s = fitScale();
    state.view = {
      scale: s,
      offsetX: (state.canvasCssW - state.imageWidth * s) / 2,
      offsetY: (state.canvasCssH - state.imageHeight * s) / 2
    };
    state.userZoomed = false;
    updateZoomLabel();
    render();
  }

  function updateZoomLabel() {
    els.zoomLabel.textContent = state.image ? Math.round(state.view.scale * 100) + '%' : '—';
  }

  function clientToCanvas(e) {
    const rect = els.canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function screenToImage(sx, sy) {
    const v = state.view;
    return { x: (sx - v.offsetX) / v.scale, y: (sy - v.offsetY) / v.scale };
  }

  function zoomAt(pos, factor) {
    if (!state.image) return;
    const v = state.view;
    const imgPt = screenToImage(pos.x, pos.y);
    const fit = fitScale();
    const minS = fit * CALIBRATION_MIN_SCALE;
    const maxS = Math.max(fit * CALIBRATION_MAX_SCALE, 6);
    const ns = clamp(v.scale * factor, minS, maxS);
    if (ns === v.scale) return;
    v.scale = ns;
    v.offsetX = pos.x - imgPt.x * ns;
    v.offsetY = pos.y - imgPt.y * ns;
    state.userZoomed = true;
    updateZoomLabel();
    render();
  }

  /* ------------------------------------------------------------------ */
  /* Отрисовка                                                           */
  /* ------------------------------------------------------------------ */

  function drawLine(c, a, b, color, width, dash) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.setLineDash(dash || []);
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(b.x, b.y);
    c.stroke();
    c.setLineDash([]);
  }

  function rrect(c, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rr, y);
    c.arcTo(x + w, y, x + w, y + h, rr);
    c.arcTo(x + w, y + h, x, y + h, rr);
    c.arcTo(x, y + h, x, y, rr);
    c.arcTo(x, y, x + w, y, rr);
    c.closePath();
  }

  function drawSquare(c, pt, half, color, width) {
    c.fillStyle = color;
    c.fillRect(pt.x - half, pt.y - half, half * 2, half * 2);
    if (width) {
      c.strokeStyle = 'rgba(10,18,34,0.9)';
      c.lineWidth = width;
      c.strokeRect(pt.x - half, pt.y - half, half * 2, half * 2);
    }
  }

  function drawCross(c, pt, half, color, width) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.setLineDash([]);
    c.beginPath();
    c.moveTo(pt.x - half, pt.y); c.lineTo(pt.x + half, pt.y);
    c.moveTo(pt.x, pt.y - half); c.lineTo(pt.x, pt.y + half);
    c.stroke();
  }

  /** Точка пересечения перпендикуляра из pt с бесконечной прямой a–b. */
  function footOnLine(pt, a, b) {
    const ab = vec(a, b);
    const L2 = vdot(ab, ab);
    if (!L2) return null;
    const t = vdot(vec(a, pt), ab) / L2;
    return { x: a.x + ab.x * t, y: a.y + ab.y * t };
  }

  const MEASURE_LINES = [
    { a: 'Ba', b: 'N', color: '#60a5fa' },    // основание черепа (лицевая ось)
    { a: 'Pt', b: 'Gn', color: '#34d399' },   // лицевая ось
    { a: 'Po', b: 'Or', color: '#c084fc' },   // франкфуртская горизонталь
    { a: 'N', b: 'Pog', color: '#fbbf24' },   // лицевая линия
    { a: 'Go', b: 'Me', color: '#fb923c' },   // плоскость нижней челюсти
    { a: 'DC', b: 'Xi', color: '#f472b6' },   // дуга нижней челюсти
    { a: 'Xi', b: 'Pm', color: '#f472b6' },
    { a: 'ANS', b: 'Xi', color: '#4ade80' },  // нижняя высота лица
    { a: 'Xi', b: 'Pog', color: '#4ade80' },
    { a: 'A', b: 'Pog', color: '#f87171' },   // линия A–Pog
    { a: 'L1a', b: 'L1', color: '#e879f9' }   // ось нижнего резца
  ];

  function drawLines(c, scale) {
    const p = state.points;
    const lw = 1.6 / scale;
    const thin = 1.2 / scale;
    const dash = [7 / scale, 5 / scale];

    MEASURE_LINES.forEach(function (l) {
      const a = p[l.a], b = p[l.b];
      if (a && b) drawLine(c, a, b, l.color, lw);
    });

    // Перпендикуляры: выпуклость точки A к N–Pog и положение L1 к A–Pog
    if (p.A && p.N && p.Pog) {
      const f = footOnLine(p.A, p.N, p.Pog);
      if (f) {
        drawLine(c, p.A, f, 'rgba(251,191,36,0.9)', thin, [3 / scale, 4 / scale]);
        drawSquare(c, f, 2.6 / scale, '#fbbf24', 1 / scale);
      }
    }
    if (p.L1 && p.A && p.Pog) {
      const f = footOnLine(p.L1, p.A, p.Pog);
      if (f) {
        drawLine(c, p.L1, f, 'rgba(248,113,113,0.9)', thin, [3 / scale, 4 / scale]);
        drawSquare(c, f, 2.6 / scale, '#f87171', 1 / scale);
      }
    }

    // PTV — вертикаль через Pt, перпендикулярно FH; проекция U6 вдоль FH
    if (p.Pt && p.Po && p.Or) {
      const fh = vec(p.Po, p.Or);
      const L = vlen(fh);
      if (L > 0) {
        const u = { x: fh.x / L, y: fh.y / L };
        const n = { x: -u.y, y: u.x };
        const ext = Math.max(state.imageWidth, state.imageHeight) * 0.6;
        const a = { x: p.Pt.x - n.x * ext, y: p.Pt.y - n.y * ext };
        const b = { x: p.Pt.x + n.x * ext, y: p.Pt.y + n.y * ext };
        drawLine(c, a, b, 'rgba(192,132,252,0.85)', thin, dash);
        if (p.U6) {
          const d = vdot(vec(p.Pt, p.U6), u);
          const q = { x: p.Pt.x + u.x * d, y: p.Pt.y + u.y * d };
          drawLine(c, p.U6, q, '#facc15', lw * 1.15);
          drawSquare(c, q, 3 / scale, '#facc15', 1 / scale);
        }
      }
    }
  }

  function drawCalibration(c, scale) {
    const cal = state.calibration;
    if (!cal || !cal.active) return;
    if (cal.p1 && cal.p2) {
      drawLine(c, cal.p1, cal.p2, '#22d3ee', 2 / scale, [8 / scale, 5 / scale]);
    }
    if (cal.p1) drawCross(c, cal.p1, 7 / scale, '#22d3ee', 2.2 / scale);
    if (cal.p2) drawCross(c, cal.p2, 7 / scale, '#22d3ee', 2.2 / scale);
    if (cal.p1 && cal.p2) {
      const d = Math.hypot(cal.p2.x - cal.p1.x, cal.p2.y - cal.p1.y);
      labelPill(c, (cal.p1.x + cal.p2.x) / 2, (cal.p1.y + cal.p2.y) / 2 - 18 / scale,
        Math.round(d) + ' px', '#22d3ee', scale);
    }
  }

  function labelPill(c, cx, cy, text, border, scale) {
    const fs = 11.5 / scale;
    c.font = '700 ' + fs + 'px "Segoe UI", Arial, sans-serif';
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    const tw = c.measureText(text).width;
    const padX = 6 / scale;
    const h = fs * 1.6;
    const w = tw + padX * 2;
    const x = cx - w / 2, y = cy - h / 2;
    rrect(c, x, y, w, h, 5 / scale);
    c.fillStyle = 'rgba(10,18,34,0.88)';
    c.fill();
    c.strokeStyle = border;
    c.lineWidth = 1 / scale;
    c.stroke();
    c.fillStyle = '#f8fafc';
    c.fillText(text, x + padX, y + h / 2 + 0.5 / scale);
  }

  function drawPoints(c, scale, opts) {
    const p = state.points;
    const r = 4.6 / scale;
    LANDMARKS.forEach(function (lm) {
      const pt = p[lm.id];
      if (!pt) return;
      const color = groupColor(lm);
      const sel = !!(opts.selection && state.selectedId === lm.id);
      if (sel) {
        c.beginPath();
        c.arc(pt.x, pt.y, r + 4.2 / scale, 0, Math.PI * 2);
        c.strokeStyle = 'rgba(255,255,255,0.9)';
        c.lineWidth = 1.6 / scale;
        c.stroke();
      }
      c.beginPath();
      c.arc(pt.x, pt.y, sel ? r * 1.25 : r, 0, Math.PI * 2);
      c.fillStyle = sel ? color : '#ffffff';
      c.fill();
      c.lineWidth = 2 / scale;
      c.strokeStyle = sel ? '#ffffff' : color;
      c.stroke();
    });
  }

  function drawPointLabels(c, scale, opts) {
    const p = state.points;
    const fs = 11.5 / scale;
    c.font = '700 ' + fs + 'px "Segoe UI", Arial, sans-serif';
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    const padX = 5 / scale;
    const h = fs * 1.55;

    LANDMARKS.forEach(function (lm) {
      const pt = p[lm.id];
      if (!pt) return;
      const isSel = !!(opts.selection && state.selectedId === lm.id);
      if (!opts.showLabels && !isSel) return;

      const color = groupColor(lm);
      const text = lm.label;
      const tw = c.measureText(text).width;
      const w = tw + padX * 2;
      let bx = pt.x + 9 / scale;
      let by = pt.y - 9 / scale - h;
      if (bx + w > state.imageWidth) bx = pt.x - 9 / scale - w;
      if (by < 0) by = pt.y + 9 / scale;
      if (bx < 0) bx = 0;

      rrect(c, bx, by, w, h, 5 / scale);
      c.fillStyle = 'rgba(10,18,34,0.86)';
      c.fill();
      c.strokeStyle = color;
      c.lineWidth = 1 / scale;
      c.stroke();
      c.fillStyle = '#f8fafc';
      c.fillText(text, bx + padX, by + h / 2 + 0.5 / scale);
    });
  }

  function drawScene(c, view, opts) {
    c.save();
    c.translate(view.offsetX, view.offsetY);
    c.scale(view.scale, view.scale);
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    c.drawImage(state.image, 0, 0, state.imageWidth, state.imageHeight);
    if (opts.showLines) drawLines(c, view.scale);
    if (opts.calibration) drawCalibration(c, view.scale);
    drawPoints(c, view.scale, opts);
    drawPointLabels(c, view.scale, opts);
    c.restore();
  }

  function render() {
    const dpr = state.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, state.canvasCssW, state.canvasCssH);
    if (!state.image) return;
    drawScene(ctx, state.view, {
      selection: true,
      calibration: true,
      showLines: state.showLines,
      showLabels: state.showLabels
    });
  }

  /* ------------------------------------------------------------------ */
  /* Обновление интерфейса                                               */
  /* ------------------------------------------------------------------ */

  function updateToolbar() {
    const hasImg = !!state.image;
    const hasPoints = Object.keys(state.points).length > 0;
    els.fitBtn.disabled = !hasImg;
    els.zoomOutBtn.disabled = !hasImg;
    els.zoomInBtn.disabled = !hasImg;
    els.saveProjectBtn.disabled = !hasImg;
    els.reportBtn.disabled = !hasImg;
    els.clearPointsBtn.disabled = !hasImg || !hasPoints;
    els.calibrateBtn.disabled = !hasImg || state.calibration.active;
    els.manualPxPerMm.disabled = !hasImg;
    els.manualScaleApplyBtn.disabled = !hasImg;
    if (!hasImg) els.zoomLabel.textContent = '—';
    else updateZoomLabel();
  }

  function updateCounter() {
    const placed = LANDMARKS.filter(function (lm) { return !!state.points[lm.id]; }).length;
    els.placedCounter.textContent = placed + ' / ' + LANDMARKS.length;
  }

  function updateScaleUI() {
    if (state.pxPerMm) {
      els.scaleStatus.textContent = 'задан';
      els.scaleStatus.classList.add('set');
      els.manualPxPerMm.value = String(Math.round(state.pxPerMm * 100) / 100);
      els.calibrationHint.textContent = 'Масштаб: 1 мм = ' + TRG.helpers.fmtNumber(state.pxPerMm, 2) + ' px. Можно перекалибровать по отрезку или изменить значение вручную.';
    } else {
      els.scaleStatus.textContent = 'не задан';
      els.scaleStatus.classList.remove('set');
      els.manualPxPerMm.value = '';
      els.calibrationHint.textContent = DEFAULT_CALIBRATION_HINT;
    }
  }

  function updateImageMeta() {
    if (!state.image) {
      els.imageMeta.hidden = true;
      return;
    }
    const parts = [
      state.imageName,
      state.imageWidth + '×' + state.imageHeight + ' px',
      state.pxPerMm ? ('1 мм = ' + TRG.helpers.fmtNumber(state.pxPerMm, 2) + ' px') : 'масштаб не задан'
    ];
    els.imageMeta.textContent = parts.join(' · ');
    els.imageMeta.hidden = false;
  }

  function renderLandmarkList() {
    const frag = document.createDocumentFragment();
    LANDMARKS.forEach(function (lm) {
      const placed = !!state.points[lm.id];
      const color = groupColor(lm);
      const li = document.createElement('li');
      li.className = 'landmark-item' +
        (placed ? ' placed' : '') +
        (state.activeId === lm.id ? ' active' : '');
      li.dataset.id = lm.id;
      li.title = lm.name + ': ' + lm.hint;
      let html = '<span class="lm-dot" style="background:' + color + '"></span>' +
        '<div class="lm-main">' +
          '<div class="lm-top"><span class="lm-id">' + esc(lm.label) + '</span>' +
          '<span class="lm-name">' + esc(lm.name) + '</span></div>' +
          '<div class="lm-coords">' + (placed ? esc(coordsText(state.points[lm.id])) : 'не задана') + '</div>' +
        '</div>';
      if (placed) {
        html += '<button type="button" class="lm-clear" data-clear="' + esc(lm.id) + '" title="Убрать точку">×</button>';
      }
      li.innerHTML = html;
      frag.appendChild(li);
    });
    els.landmarkList.innerHTML = '';
    els.landmarkList.appendChild(frag);
  }

  function updateListCoords(id) {
    const pt = state.points[id];
    if (!pt) return;
    const node = els.landmarkList.querySelector('.landmark-item[data-id="' + id + '"] .lm-coords');
    if (node) node.textContent = coordsText(pt);
  }

  function updateActiveHint() {
    const lm = state.activeId && LANDMARK_MAP[state.activeId];
    if (!lm || !state.image || state.calibration.active) {
      els.activePointHint.hidden = true;
      els.activePointHint.innerHTML = '';
      return;
    }
    const placed = !!state.points[lm.id];
    let tail;
    if (placed) {
      tail = 'Точка уже на снимке: перетащите её мышью или двигайте стрелками клавиатуры (Shift — быстрее). ' +
        (state.selectedId === lm.id ? 'Точка выделена.' : 'Кликните по ней, чтобы выделить.');
    } else {
      tail = 'Кликните по снимку, чтобы поставить точку. Уже поставленные точки можно перетаскивать и двигать стрелками.';
    }
    els.activePointHint.hidden = false;
    els.activePointHint.innerHTML =
      '<strong>' + esc(lm.label) + ' — ' + esc(lm.name) + '</strong>' +
      esc(lm.hint) + '<br>' + tail;
  }

  function verdictInfo(r) {
    if (r.status === 'normal') return { cls: 'normal', text: 'норма' };
    if (r.status === 'low') return { cls: 'low', text: 'ниже нормы' };
    if (r.status === 'high') return { cls: 'high', text: 'выше нормы' };
    if (r.status === 'uncalibrated') return { cls: 'uncalibrated', text: 'нужен масштаб' };
    return { cls: 'unknown', text: r.missing && r.missing.length ? 'нет точек' : 'нет данных' };
  }

  function updateResults() {
    const results = TRG.computeAll(state.points, state.pxPerMm);
    state.results = results;

    let html = '';
    results.forEach(function (r) {
      const v = verdictInfo(r);
      const tip = r.formula + (r.note ? ' · ' + r.note : '');
      const sub = r.note && r.status !== 'uncalibrated' ? r.note : r.formula;
      html += '<tr class="status-' + r.status + '" title="' + esc(tip) + '">' +
        '<td><span class="m-name">' + esc(r.shortName || r.name) + '</span>' +
        '<span class="m-sub">' + esc(sub) + '</span></td>' +
        '<td class="m-value">' + esc(r.display) + '</td>' +
        '<td class="m-norm">' + esc(r.normDisplay) + '</td>' +
        '<td><span class="verdict ' + v.cls + '">' + esc(v.text) + '</span></td>' +
        '</tr>';
    });
    els.resultsBody.innerHTML = html;

    const needsScale = results.some(function (r) { return r.status === 'uncalibrated'; });
    els.calibrationWarning.hidden = !needsScale;

    updateConclusion(results);
  }

  function updateConclusion(results) {
    const c = TRG.buildConclusion(results);
    state.conclusion = c;

    if (!state.image) {
      els.conclusionBox.innerHTML = '<p class="muted">Загрузите снимок и расставьте точки — здесь появится автоматическое заключение по нормам Ricketts.</p>';
      return;
    }

    const calc = c.summary.calculated;
    let h = '';
    h += '<span class="conclusion-title">Заключение по Ricketts</span>';
    h += '<p>Рассчитано показателей: <strong>' + calc + '</strong> из ' + c.summary.total + '.</p>';

    if (!calc) {
      h += '<p class="muted">Пока недостаточно данных для заключения — расставьте точки' +
        (state.pxPerMm ? '.' : ' и при необходимости задайте масштаб (мм).') + '</p>';
    } else if (!c.deviations.length) {
      h += '<p class="ok-text">Все рассчитанные показатели находятся в пределах нормы.</p>';
    } else {
      h += '<p class="deviations-title">Отклонения от нормы: ' + c.deviations.length + '</p>';
      h += '<ul class="concl-list">';
      c.deviations.forEach(function (r) {
        h += '<li><strong>' + esc(r.name) + ':</strong> ' + esc(r.display) + ' — ' +
          esc(TRG.helpers.statusDetail(r)) + ' <span class="muted">(норма ' + esc(r.normDisplay) + ')</span>' +
          (r.interpretation ? '<div class="concl-note">' + esc(r.interpretation) + '</div>' : '') +
          '</li>';
      });
      h += '</ul>';
      if (c.normal.length) {
        h += '<p><strong>В пределах нормы:</strong> ' +
          esc(c.normal.map(function (r) { return r.shortName + ' (' + r.display + ')'; }).join('; ')) + '.</p>';
      }
    }

    if (c.uncalculated.length) {
      if (calc > 0) {
        h += '<p class="muted"><strong>Не рассчитано:</strong> ' +
          esc(c.uncalculated.map(function (r) {
            return r.shortName + ' — ' + TRG.helpers.statusWord(r);
          }).join('; ')) + '.</p>';
      } else {
        h += '<ul class="concl-list muted">' +
          c.uncalculated.map(function (r) {
            return '<li>' + esc(r.name) + ' — ' + esc(TRG.helpers.statusWord(r)) + '</li>';
          }).join('') + '</ul>';
      }
    }

    h += '<p class="footnote">Демонстрационный расчёт для личного использования. Не является медицинским заключением или диагнозом.</p>';
    els.conclusionBox.innerHTML = h;
  }

  function refreshAll() {
    els.emptyState.hidden = !!state.image;
    updateToolbar();
    updateScaleUI();
    updateImageMeta();
    updateCounter();
    renderLandmarkList();
    updateActiveHint();
    updateResults();
    render();
  }

  function afterPointsChanged() {
    updateToolbar();
    updateCounter();
    renderLandmarkList();
    updateActiveHint();
    updateResults();
    updateImageMeta();
    render();
  }

  /* ------------------------------------------------------------------ */
  /* Выбор, размещение и перетаскивание точек                            */
  /* ------------------------------------------------------------------ */

  function selectLandmark(id, fromList) {
    const lm = LANDMARK_MAP[id];
    if (!lm) return;
    if (state.calibration.active) cancelCalibration();
    state.activeId = id;
    if (state.points[id]) state.selectedId = id;
    else if (fromList) state.selectedId = null;
    renderLandmarkList();
    updateActiveHint();
    render();
    if (state.image) els.canvas.style.cursor = state.points[id] ? 'pointer' : 'crosshair';
  }

  function nextUnplacedAfter(id) {
    const idx = LANDMARKS.findIndex(function (lm) { return lm.id === id; });
    for (let k = 1; k <= LANDMARKS.length; k++) {
      const lm = LANDMARKS[(idx + k) % LANDMARKS.length];
      if (!state.points[lm.id]) return lm;
    }
    return null;
  }

  function placePoint(id, x, y) {
    state.points[id] = {
      x: clamp(x, 0, state.imageWidth),
      y: clamp(y, 0, state.imageHeight)
    };
    state.selectedId = id;
    const next = nextUnplacedAfter(id);
    if (next) state.activeId = next.id;
    afterPointsChanged();
    if (next) {
      showHint('Точка ' + LANDMARK_MAP[id].label + ' поставлена. Следующая: ' + next.label + ' — ' + next.name + '.', 2200);
    } else {
      showHint('Все точки расставлены. Проверьте результат и при необходимости подвиньте точки.', 3000);
    }
  }

  function removePoint(id) {
    if (!state.points[id]) return;
    delete state.points[id];
    if (state.selectedId === id) state.selectedId = null;
    state.activeId = id;
    afterPointsChanged();
    els.canvas.style.cursor = 'crosshair';
  }

  function hitTest(sx, sy) {
    if (!state.image) return null;
    const p = screenToImage(sx, sy);
    const threshold = 11 / state.view.scale;
    let best = null;
    let bestD = Infinity;
    for (const id in state.points) {
      const q = state.points[id];
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d <= threshold && d < bestD) { bestD = d; best = id; }
    }
    return best;
  }

  function onPointerDown(e) {
    if (!state.image) return;
    const pos = clientToCanvas(e);

    if (e.button === 1 || e.button === 2) {
      e.preventDefault();
      pointer.mode = 'pan';
      pointer.id = e.pointerId;
      pointer.startX = pos.x;
      pointer.startY = pos.y;
      pointer.offX = state.view.offsetX;
      pointer.offY = state.view.offsetY;
      try { els.canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      els.canvas.style.cursor = 'grabbing';
      return;
    }
    if (e.button !== 0) return;

    if (state.calibration.active) {
      handleCalibrationClick(screenToImage(pos.x, pos.y));
      return;
    }

    const hit = hitTest(pos.x, pos.y);
    if (hit) {
      selectLandmark(hit, false);
      pointer.mode = 'drag';
      pointer.id = e.pointerId;
      pointer.hitId = hit;
      pointer.startX = pos.x;
      pointer.startY = pos.y;
      pointer.moved = false;
      try { els.canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      els.canvas.style.cursor = 'grabbing';
      return;
    }

    if (!state.activeId) {
      showHint('Выберите точку в списке слева, затем кликните по снимку.', 2600);
      return;
    }

    const img = screenToImage(pos.x, pos.y);
    if (img.x < -24 || img.y < -24 || img.x > state.imageWidth + 24 || img.y > state.imageHeight + 24) return;
    placePoint(state.activeId, img.x, img.y);
  }

  function onPointerMove(e) {
    if (!state.image) return;
    const pos = clientToCanvas(e);

    if (pointer.mode === 'pan' && e.pointerId === pointer.id) {
      state.view.offsetX = pointer.offX + (pos.x - pointer.startX);
      state.view.offsetY = pointer.offY + (pos.y - pointer.startY);
      state.userZoomed = true;
      render();
      return;
    }

    if (pointer.mode === 'drag' && e.pointerId === pointer.id) {
      const img = screenToImage(pos.x, pos.y);
      const pt = state.points[pointer.hitId];
      if (pt) {
        pt.x = clamp(img.x, 0, state.imageWidth);
        pt.y = clamp(img.y, 0, state.imageHeight);
        pointer.moved = true;
        updateListCoords(pointer.hitId);
        updateResults();
        render();
      }
      return;
    }

    if (state.calibration.active) {
      els.canvas.style.cursor = 'crosshair';
      return;
    }
    const over = hitTest(pos.x, pos.y);
    els.canvas.style.cursor = over ? 'pointer' : (state.activeId ? 'crosshair' : 'default');
  }

  function onPointerUp(e) {
    if (pointer.mode && e.pointerId === pointer.id) {
      const wasDrag = pointer.mode === 'drag';
      pointer.mode = null;
      pointer.id = null;
      pointer.hitId = null;
      try { els.canvas.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      if (wasDrag) {
        updateToolbar();
        renderLandmarkList();
        updateActiveHint();
      }
    }
    if (state.image) {
      const pos = clientToCanvas(e);
      if (state.calibration.active) els.canvas.style.cursor = 'crosshair';
      else els.canvas.style.cursor = hitTest(pos.x, pos.y) ? 'pointer' : (state.activeId ? 'crosshair' : 'default');
    }
  }

  function onPointerCancel(e) {
    if (pointer.mode && e.pointerId === pointer.id) {
      pointer.mode = null;
      pointer.id = null;
      pointer.hitId = null;
    }
    if (state.image) els.canvas.style.cursor = state.calibration.active ? 'crosshair' : 'default';
  }

  function onWheel(e) {
    if (!state.image) return;
    e.preventDefault();
    if (!e.deltaY) return;
    const delta = clamp(e.deltaY, -240, 240);
    const factor = Math.exp(-delta * 0.0016);
    zoomAt(clientToCanvas(e), factor);
  }

  /* ------------------------------------------------------------------ */
  /* Калибровка масштаба                                                 */
  /* ------------------------------------------------------------------ */

  function startCalibration() {
    if (!state.image) return;
    state.calibration = { active: true, p1: null, p2: null };
    els.calibrationBox.hidden = false;
    els.calibrationApplyRow.hidden = true;
    els.calibrationCancelLink.hidden = false;
    els.calibrationProgress.textContent = 'Кликните на снимке первую точку отрезка с известной длиной (например, по линейке или по метке на снимке).';
    els.canvasWrap.classList.add('calibrating');
    els.canvas.style.cursor = 'crosshair';
    updateToolbar();
    updateActiveHint();
    render();
  }

  function cancelCalibration() {
    state.calibration = { active: false, p1: null, p2: null };
    els.calibrationBox.hidden = true;
    els.calibrationApplyRow.hidden = true;
    els.calibrationCancelLink.hidden = true;
    els.canvasWrap.classList.remove('calibrating');
    if (state.image) {
      els.canvas.style.cursor = state.activeId ? 'crosshair' : 'default';
    }
    updateToolbar();
    if (state.image) {
      updateActiveHint();
      render();
    }
  }

  function handleCalibrationClick(pt) {
    const cal = state.calibration;
    if (!cal.p1) {
      cal.p1 = { x: pt.x, y: pt.y };
      els.calibrationProgress.textContent = 'Первая точка отмечена. Теперь кликните вторую точку отрезка.';
      render();
      return;
    }
    if (!cal.p2) {
      const d = Math.hypot(pt.x - cal.p1.x, pt.y - cal.p1.y);
      if (d < 2) {
        els.calibrationProgress.textContent = 'Слишком короткий отрезок — выберите точки подальше друг от друга.';
        return;
      }
      cal.p2 = { x: pt.x, y: pt.y };
      els.calibrationProgress.textContent = 'Отрезок задан (' + Math.round(d) + ' px). Укажите его реальную длину в миллиметрах и нажмите «Применить».';
      els.calibrationApplyRow.hidden = false;
      els.calibrationCancelLink.hidden = true;
      els.calibrationMm.focus();
      els.calibrationMm.select();
      render();
    }
  }

  function applyCalibration() {
    const cal = state.calibration;
    if (!cal.p1 || !cal.p2) return;
    const mm = parseFloat(String(els.calibrationMm.value).trim().replace(',', '.'));
    if (!(mm > 0) || !isFinite(mm)) {
      els.calibrationProgress.textContent = 'Введите положительное расстояние в миллиметрах (например, 10).';
      els.calibrationMm.focus();
      return;
    }
    const px = Math.hypot(cal.p2.x - cal.p1.x, cal.p2.y - cal.p1.y);
    setScale(px / mm);
    cancelCalibration();
    showHint('Масштаб задан: 1 мм = ' + TRG.helpers.fmtNumber(px / mm, 2) + ' px. Линейные показатели рассчитаны.', 3200);
  }

  function setScale(pxPerMm) {
    state.pxPerMm = pxPerMm;
    updateScaleUI();
    updateImageMeta();
    updateResults();
    updateToolbar();
    render();
  }

  function applyManualScale() {
    if (!state.image) return;
    const v = parseFloat(String(els.manualPxPerMm.value).trim().replace(',', '.'));
    if (!(v > 0) || !isFinite(v)) {
      showHint('Введите положительное число пикселей на 1 мм.', 2800);
      els.manualPxPerMm.focus();
      return;
    }
    if (state.calibration.active) cancelCalibration();
    setScale(v);
    showHint('Масштаб задан вручную: 1 мм = ' + TRG.helpers.fmtNumber(v, 2) + ' px.', 2600);
  }

  /* ------------------------------------------------------------------ */
  /* Клавиатура                                                          */
  /* ------------------------------------------------------------------ */

  const ARROW_MOVES = {
    ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]
  };

  function onKeyDown(e) {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;

    if (e.key === 'Escape') {
      if (state.calibration.active) {
        e.preventDefault();
        cancelCalibration();
        showHint('Калибровка отменена.', 2000);
      } else if (state.selectedId) {
        e.preventDefault();
        state.selectedId = null;
        renderLandmarkList();
        updateActiveHint();
        render();
      }
      return;
    }
    if (!state.image) return;

    const id = state.selectedId || (state.activeId && state.points[state.activeId] ? state.activeId : null);
    if (!id) return;

    if (Object.prototype.hasOwnProperty.call(ARROW_MOVES, e.key)) {
      const pt = state.points[id];
      if (!pt) return;
      e.preventDefault();
      const step = e.shiftKey ? 5 : 1;
      const mv = ARROW_MOVES[e.key];
      pt.x = clamp(pt.x + mv[0] * step, 0, state.imageWidth);
      pt.y = clamp(pt.y + mv[1] * step, 0, state.imageHeight);
      state.selectedId = id;
      if (state.activeId !== id) {
        state.activeId = id;
        renderLandmarkList();
        updateActiveHint();
      }
      updateListCoords(id);
      updateResults();
      render();
      return;
    }

    if ((e.key === 'Delete' || e.key === 'Backspace') && state.selectedId) {
      e.preventDefault();
      removePoint(state.selectedId);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Сохранение и загрузка разметки (JSON)                               */
  /* ------------------------------------------------------------------ */

  function saveProject() {
    if (!state.image) return;
    const data = {
      app: 'trg-ricketts-demo',
      version: 1,
      savedAt: new Date().toISOString(),
      image: {
        name: state.imageName,
        width: state.imageWidth,
        height: state.imageHeight,
        dataUrl: state.imageDataUrl
      },
      pxPerMm: state.pxPerMm,
      points: state.points
    };
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const base = (state.imageName || 'razmetka').replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]+/g, '_');
    const fileName = 'trg-ricketts-' + base + '.json';
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
    showHint('Разметка сохранена в файл ' + fileName, 3200);
  }

  function loadProjectFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onerror = function () { showHint('Не удалось прочитать файл разметки.', 3200); };
    reader.onload = function () {
      let data;
      try {
        data = JSON.parse(String(reader.result));
      } catch (err) {
        showHint('Файл повреждён или не является JSON.', 3600);
        return;
      }
      if (!data || data.app !== 'trg-ricketts-demo' || !data.image ||
          typeof data.image.dataUrl !== 'string' || data.image.dataUrl.indexOf('data:image/') !== 0) {
        showHint('Это не файл разметки TRG Ricketts Demo.', 3600);
        return;
      }
      openImage(data.image.dataUrl, data.image.name || 'снимок', {
        points: data.points,
        pxPerMm: (typeof data.pxPerMm === 'number' && data.pxPerMm > 0) ? data.pxPerMm : null
      });
    };
    reader.readAsText(file);
  }

  /* ------------------------------------------------------------------ */
  /* Отчёт / PDF                                                         */
  /* ------------------------------------------------------------------ */

  function buildReportImage() {
    if (!state.image) return null;
    const s = Math.min(1200 / state.imageWidth, 2.5);
    const w = Math.max(1, Math.round(state.imageWidth * s));
    const h = Math.max(1, Math.round(state.imageHeight * s));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const cx = c.getContext('2d');
    cx.fillStyle = '#0b1526';
    cx.fillRect(0, 0, w, h);
    drawScene(cx, { scale: s, offsetX: 0, offsetY: 0 }, {
      selection: false,
      calibration: false,
      showLines: true,
      showLabels: true
    });
    return c.toDataURL('image/png');
  }

  function buildReportHtml(results, conclusion, imgUrl) {
    const now = new Date();
    const dateStr = now.toLocaleDateString('ru-RU') + ' ' +
      now.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    const fmt = TRG.helpers.fmtNumber;
    const scaleStr = state.pxPerMm ? ('1 мм = ' + fmt(state.pxPerMm, 2) + ' px') : 'не задан';
    const placedCount = Object.keys(state.points).length;

    let rows = '';
    results.forEach(function (r) {
      const v = verdictInfo(r);
      let sub = '';
      if (r.status === 'low' || r.status === 'high') {
        sub = '<div class="sub">' + esc(TRG.helpers.statusDetail(r)) + '</div>' +
          (r.interpretation ? '<div class="sub">' + esc(r.interpretation) + '</div>' : '');
      } else if (r.status === 'uncalibrated') {
        sub = '<div class="sub">нужна калибровка масштаба</div>';
      } else if (r.status === 'unknown' && r.missing && r.missing.length) {
        sub = '<div class="sub">нет точек: ' + esc(r.missing.join(', ')) + '</div>';
      }
      rows += '<tr class="st-' + r.status + '">' +
        '<td><div class="name">' + esc(r.name) + '</div>' +
        '<div class="formula">' + esc(r.formula) + '</div></td>' +
        '<td class="num"><strong>' + esc(r.display) + '</strong></td>' +
        '<td class="num">' + esc(r.normDisplay) + '</td>' +
        '<td><span class="verdict ' + v.cls + '">' + esc(v.text) + '</span>' + sub + '</td>' +
        '</tr>';
    });

    const s = conclusion.summary;
    const summaryStr = 'Рассчитано показателей: ' + s.calculated + ' из ' + s.total +
      '. В норме: ' + s.normal + '. Отклонений: ' + s.deviations + '. Не рассчитано: ' + s.uncalculated + '.';

    return '<!DOCTYPE html>\n<html lang="ru"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<title>Протокол Ricketts — ' + esc(state.imageName) + '</title>' +
      '<style>' +
      'body{margin:0;background:#eef3f8;color:#14213d;font:13px/1.5 "Segoe UI",Arial,sans-serif}' +
      '.toolbar{position:sticky;top:0;display:flex;gap:12px;align-items:center;padding:10px 18px;background:#14213d;color:#dbe7ff;font-size:12px;z-index:5}' +
      '.toolbar button{height:34px;padding:0 16px;border:0;border-radius:8px;background:#2563eb;color:#fff;font-weight:700;font-size:13px;cursor:pointer}' +
      '.toolbar button:hover{background:#1d4ed8}' +
      '.page{max-width:840px;margin:18px auto 36px;background:#fff;padding:30px 34px;border-radius:12px;box-shadow:0 8px 24px rgba(20,33,61,.08)}' +
      'header{display:flex;justify-content:space-between;gap:20px;align-items:flex-start;border-bottom:2px solid #e3ebf5;padding-bottom:14px;margin-bottom:18px}' +
      'h1{margin:0 0 4px;font-size:21px;letter-spacing:-.01em}' +
      '.sub{margin:0;color:#6b7a90;font-size:12px}' +
      '.meta{text-align:right;color:#4b5b73;font-size:11.5px;line-height:1.6;white-space:nowrap}' +
      'h2{margin:22px 0 10px;font-size:14px;color:#14213d}' +
      '.figure{margin:0 0 6px;border-radius:10px;overflow:hidden;border:1px solid #1e2d47;background:#0b1526}' +
      '.figure img{display:block;width:100%;height:auto}' +
      '.caption{margin:7px 0 0;color:#6b7a90;font-size:11px}' +
      'table{width:100%;border-collapse:collapse;margin-top:6px}' +
      'th{text-align:left;font-size:10.5px;text-transform:uppercase;letter-spacing:.04em;color:#6b7a90;background:#f5f8fc;padding:8px 9px;border-bottom:1px solid #dbe4ef}' +
      'td{padding:8px 9px;border-bottom:1px solid #e9eff6;vertical-align:top;font-size:12px}' +
      'td.num{white-space:nowrap;font-variant-numeric:tabular-nums}' +
      '.name{font-weight:700}' +
      '.formula{color:#6b7a90;font-size:10.5px;margin-top:2px}' +
      '.sub{color:#6b7a90;font-size:10.5px;margin-top:3px}' +
      '.verdict{display:inline-block;padding:2px 8px;border-radius:999px;font-size:10.5px;font-weight:700;white-space:nowrap}' +
      '.verdict.normal{background:#e6f6ef;color:#12855f}' +
      '.verdict.low,.verdict.high{background:#fef1dc;color:#b45309}' +
      '.verdict.unknown,.verdict.uncalibrated{background:#eef1f5;color:#6b7a90}' +
      '.summary{margin:10px 0 0;color:#32425c;font-size:12px}' +
      '.conclusion{margin:0;padding:14px 16px;background:#f7f9fc;border:1px solid #dbe4ef;border-radius:10px;font:12.5px/1.55 "Segoe UI",Arial,sans-serif;color:#32425c;white-space:pre-wrap}' +
      'footer{margin-top:22px;padding-top:12px;border-top:1px solid #e3ebf5;color:#7a8798;font-size:11px;line-height:1.5}' +
      '@media print{body{background:#fff}.no-print{display:none!important}.page{max-width:none;margin:0;padding:0;box-shadow:none;border-radius:0}@page{size:A4;margin:12mm}.figure{-webkit-print-color-adjust:exact;print-color-adjust:exact}tr,.verdict,.conclusion{-webkit-print-color-adjust:exact;print-color-adjust:exact}}' +
      '</style></head><body>' +
      '<div class="toolbar no-print"><button type="button" onclick="window.print()">Печать / Сохранить в PDF</button>' +
      '<span>В диалоге печати выберите принтер или «Сохранить как PDF». Окно можно закрыть после сохранения.</span></div>' +
      '<main class="page">' +
      '<header><div><h1>Протокол цефалометрического анализа по Ricketts</h1>' +
      '<p class="sub">TRG Ricketts Demo · демонстрационный отчёт</p></div>' +
      '<div class="meta">Дата: ' + esc(dateStr) + '<br>Снимок: ' + esc(state.imageName) + '<br>' +
      'Размер: ' + state.imageWidth + '×' + state.imageHeight + ' px<br>Масштаб: ' + esc(scaleStr) + '</div></header>' +

      '<section><div class="figure"><img src="' + imgUrl + '" alt="Снимок ТРГ с разметкой"></div>' +
      '<div class="caption">Разметка: ' + placedCount + ' из ' + LANDMARKS.length + ' точек. ' +
      'Цветные линии — построения, используемые для расчёта показателей.</div></section>' +

      '<section><h2>Показатели Ricketts</h2>' +
      '<table><thead><tr><th>Показатель</th><th>Значение</th><th>Норма</th><th>Оценка</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table>' +
      '<p class="summary">' + esc(summaryStr) + '</p></section>' +

      '<section><h2>Заключение</h2><pre class="conclusion">' + esc(conclusion.text) + '</pre></section>' +

      '<footer>Отчёт сформирован в TRG Ricketts Demo ' + esc(dateStr) + '. ' +
      'Демонстрационный расчёт для личного использования: не является медицинским изделием, заключением или диагнозом. ' +
      'Проверяйте разметку, расчёты и клинические решения вместе с врачом-ортодонтом.</footer>' +
      '</main>' +
      '<script>window.addEventListener("load", function () { setTimeout(function () { window.print(); }, 500); });<\/script>' +
      '</body></html>';
  }

  function openReport() {
    if (!state.image) return;
    const results = TRG.computeAll(state.points, state.pxPerMm);
    const conclusion = TRG.buildConclusion(results);
    const imgUrl = buildReportImage();
    if (!imgUrl) { showHint('Не удалось подготовить изображение для отчёта.', 3200); return; }
    const html = buildReportHtml(results, conclusion, imgUrl);
    const win = window.open('', '_blank');
    if (!win) {
      showHint('Браузер заблокировал окно отчёта. Разрешите всплывающие окна для этой страницы и попробуйте снова.', 4500);
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
  }

  /* ------------------------------------------------------------------ */
  /* Копирование заключения                                              */
  /* ------------------------------------------------------------------ */

  function copyConclusion() {
    const text = state.conclusion ? state.conclusion.text : '';
    if (!text) return;
    const done = function (ok) {
      const btn = els.copyConclusionBtn;
      btn.textContent = ok ? 'Скопировано ✓' : 'Не удалось';
      setTimeout(function () { btn.textContent = 'Копировать'; }, 1600);
    };
    const fallback = function () {
      let ok = false;
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        ta.remove();
      } catch (err) { ok = false; }
      done(ok);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, fallback);
    } else {
      fallback();
    }
  }

  /* ------------------------------------------------------------------ */
  /* События                                                             */
  /* ------------------------------------------------------------------ */

  function bindEvents() {
    els.imageInput.addEventListener('change', function () {
      const f = els.imageInput.files && els.imageInput.files[0];
      els.imageInput.value = '';
      if (f) loadImageFromFile(f);
    });
    els.emptyImageInput.addEventListener('change', function () {
      const f = els.emptyImageInput.files && els.emptyImageInput.files[0];
      els.emptyImageInput.value = '';
      if (f) loadImageFromFile(f);
    });

    els.loadProjectBtn.addEventListener('click', function () { els.projectInput.click(); });
    els.projectInput.addEventListener('change', function () {
      const f = els.projectInput.files && els.projectInput.files[0];
      els.projectInput.value = '';
      if (f) loadProjectFile(f);
    });
    els.saveProjectBtn.addEventListener('click', saveProject);
    els.reportBtn.addEventListener('click', openReport);

    els.fitBtn.addEventListener('click', function () {
      fitImage();
      showHint('Снимок вписан в окно.', 1600);
    });
    els.zoomInBtn.addEventListener('click', function () {
      zoomAt({ x: state.canvasCssW / 2, y: state.canvasCssH / 2 }, 1.25);
    });
    els.zoomOutBtn.addEventListener('click', function () {
      zoomAt({ x: state.canvasCssW / 2, y: state.canvasCssH / 2 }, 1 / 1.25);
    });

    els.showLinesToggle.addEventListener('change', function () {
      state.showLines = els.showLinesToggle.checked;
      render();
    });
    els.showLabelsToggle.addEventListener('change', function () {
      state.showLabels = els.showLabelsToggle.checked;
      render();
    });

    els.clearPointsBtn.addEventListener('click', function () {
      if (!state.image) return;
      if (!Object.keys(state.points).length) return;
      if (!window.confirm('Удалить все расставленные точки? Масштаб сохранится.')) return;
      state.points = {};
      state.selectedId = null;
      state.activeId = LANDMARKS[0].id;
      if (state.calibration.active) cancelCalibration();
      afterPointsChanged();
      els.canvas.style.cursor = 'crosshair';
      showHint('Все точки удалены.', 2200);
    });

    els.landmarkList.addEventListener('click', function (e) {
      const clearBtn = e.target && e.target.closest ? e.target.closest('[data-clear]') : null;
      if (clearBtn) {
        removePoint(clearBtn.getAttribute('data-clear'));
        return;
      }
      const item = e.target && e.target.closest ? e.target.closest('.landmark-item') : null;
      if (item && item.dataset.id) selectLandmark(item.dataset.id, true);
    });

    // Калибровка
    els.calibrateBtn.addEventListener('click', startCalibration);
    els.calibrationApplyBtn.addEventListener('click', applyCalibration);
    els.calibrationCancelBtn.addEventListener('click', function () {
      cancelCalibration();
      showHint('Калибровка отменена.', 2000);
    });
    els.calibrationCancelLink.addEventListener('click', function () {
      cancelCalibration();
      showHint('Калибровка отменена.', 2000);
    });
    els.calibrationMm.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); applyCalibration(); }
      else if (e.key === 'Escape') { e.preventDefault(); cancelCalibration(); }
    });
    els.manualPxPerMm.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); applyManualScale(); }
    });
    els.manualScaleApplyBtn.addEventListener('click', applyManualScale);

    els.recalcBtn.addEventListener('click', function () {
      updateResults();
      updateImageMeta();
      render();
      showHint('Показатели пересчитаны.', 1500);
    });
    els.copyConclusionBtn.addEventListener('click', copyConclusion);

    // Холст
    els.canvas.addEventListener('pointerdown', onPointerDown);
    els.canvas.addEventListener('pointermove', onPointerMove);
    els.canvas.addEventListener('pointerup', onPointerUp);
    els.canvas.addEventListener('pointercancel', onPointerCancel);
    els.canvas.addEventListener('wheel', onWheel, { passive: false });
    els.canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    els.canvas.addEventListener('pointerleave', function () {
      if (!pointer.mode && state.image) {
        els.canvas.style.cursor = state.calibration.active ? 'crosshair' : (state.activeId ? 'crosshair' : 'default');
      }
    });

    // Перетаскивание файлов на холст
    els.canvasWrap.addEventListener('dragover', function (e) { e.preventDefault(); });
    els.canvasWrap.addEventListener('drop', function (e) {
      e.preventDefault();
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (!f) return;
      if (f.type === 'application/json' || /\.json$/i.test(f.name)) loadProjectFile(f);
      else if (/^image\//.test(f.type)) loadImageFromFile(f);
      else showHint('Перетащите снимок (JPG, PNG, WebP, BMP) или файл разметки JSON.', 3200);
    });

    window.addEventListener('keydown', onKeyDown);
  }

  /* ------------------------------------------------------------------ */
  /* Запуск                                                              */
  /* ------------------------------------------------------------------ */

  function init() {
    bindEvents();
    sizeCanvas();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(function () {
        sizeCanvas();
        if (state.image) {
          if (state.userZoomed) render();
          else fitImage();
        } else {
          render();
        }
      });
      ro.observe(els.canvasWrap);
    } else {
      window.addEventListener('resize', function () {
        sizeCanvas();
        if (state.image) { if (state.userZoomed) render(); else fitImage(); }
      });
    }

    updateToolbar();
    updateScaleUI();
    updateImageMeta();
    updateCounter();
    renderLandmarkList();
    updateActiveHint();
    updateResults();
    render();
  }

  init();
})();
