/* 胃安 v5.4 — 可旋转 3D 人体
 *
 * 关键点：
 * 1. model-viewer 是单例，跨「重新渲染」存活。app 每次点选都是 innerHTML 重建，
 *    如果每次新建，用户的旋转角度会被重置——所以这里把同一个元素搬进新容器。
 * 2. 库按需加载：只有真的进到人体图这一步才拉 956KB 的 model-viewer。
 * 3. 降级：WebGL 不可用、或模型加载失败时，露出 fallback 静态图。
 */
(function () {
  'use strict';
  var WA = window.WA;

  /* 热点坐标取自 blender 投影（glTF 坐标系，Y 向上）。
     正面 = +Z，所以初始机位不用旋转。 */
  var HOTSPOTS = [
    { id: 'neck_shoulder', n: 10, pos: '0.0000 0.6400 0.0880', label: '肩颈（脖子与两侧肩膀）' },
    { id: 'right_upper', n: 2, pos: '-0.0700 0.4000 0.1036', label: '右上腹（你的右侧 · 肝、胆）' },
    { id: 'epigastric', n: 1, pos: '0.0000 0.4050 0.1140', label: '上腹正中 · 心窝（剑突下）' },
    { id: 'left_upper', n: 3, pos: '0.0750 0.4020 0.1024', label: '左上腹（你的左侧 · 胃）' },
    { id: 'right_flank', n: 4, pos: '-0.1180 0.3300 0.0636', label: '右侧腹（右腰侧）' },
    { id: 'periumbilical', n: 5, pos: '0.0000 0.3020 0.0991', label: '脐周（肚脐周围）' },
    { id: 'left_flank', n: 6, pos: '0.1180 0.3300 0.0636', label: '左侧腹（左腰侧）' },
    { id: 'right_lower', n: 7, pos: '-0.0620 0.2450 0.0886', label: '右下腹（阑尾附近）' },
    { id: 'lower', n: 8, pos: '0.0000 0.2280 0.0992', label: '下腹 / 小腹（耻骨上）' },
    { id: 'left_lower', n: 9, pos: '0.0620 0.2450 0.0886', label: '左下腹' }
  ];

  var libPromise = null;
  var viewerEl = null;
  var failed = false;

  function loadLib() {
    if (libPromise) return libPromise;
    libPromise = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.type = 'module';
      s.src = 'assets/vendor/model-viewer.min.js';
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error('model-viewer load failed')); };
      document.head.appendChild(s);
    });
    return libPromise;
  }

  function supportsWebGL() {
    try {
      var c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext &&
        (c.getContext('webgl2') || c.getContext('webgl')));
    } catch (e) { return false; }
  }

  function build() {
    var mv = document.createElement('model-viewer');
    mv.setAttribute('src', 'assets/body-3d.glb');
    mv.setAttribute('camera-controls', '');
    mv.setAttribute('touch-action', 'pan-y');
    mv.setAttribute('interaction-prompt', 'none');
    mv.setAttribute('exposure', '1.05');
    mv.setAttribute('shadow-intensity', '0');
    mv.setAttribute('environment-image', 'neutral');
    mv.setAttribute('camera-orbit', '0deg 84deg 1.9m');

    // 调试/截图用：?orbit=150deg%2080deg%20auto 可以指定初始机位（只影响首次创建）
    try {
      var q = new URLSearchParams(window.location.search);
      var orbit = q.get('orbit');
      if (orbit && /^-?[\d.]+deg\s+-?[\d.]+deg\s+([\d.]+m|auto)$/.test(orbit.trim())) {
        mv.setAttribute('camera-orbit', orbit.trim());
      }
    } catch (e) { /* 老浏览器没有 URLSearchParams，忽略 */ }
    mv.setAttribute('min-field-of-view', '18deg');
    mv.setAttribute('max-field-of-view', '45deg');
    mv.setAttribute('disable-zoom', '');
    mv.setAttribute('alt', '人体上半身 3D，可拖动旋转；可见胃、肝、胆囊、胰腺、脾与肠道');
    mv.className = 'body3d-canvas';

    HOTSPOTS.forEach(function (h) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'body3d-hotspot';
      b.setAttribute('slot', 'hotspot-' + h.n);
      b.setAttribute('data-position', h.pos);
      b.setAttribute('data-normal', '0 0 1');
      b.setAttribute('data-action', 'mild-loc');
      b.setAttribute('data-id', h.id);
      b.setAttribute('aria-label', h.label);
      b.textContent = h.n;
      mv.appendChild(b);
    });

    mv.addEventListener('error', function () {
      failed = true;
      var slot = document.querySelector('[data-body3d]');
      if (slot) slot.classList.add('is-fallback');
    });

    return mv;
  }

  function currentLocation() {
    try {
      return WA.state.mild.answers.location;
    } catch (e) { return null; }
  }

  function markActive(root) {
    var sel = currentLocation();
    var spots = root.querySelectorAll('.body3d-hotspot');
    Array.prototype.forEach.call(spots, function (b) {
      var on = b.getAttribute('data-id') === sel;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  /* 每次 app 重渲染后调用：把单例 viewer 搬进新的容器，并同步选中态 */
  function sync() {
    var slot = document.querySelector('[data-body3d]');
    if (!slot) return;

    if (!supportsWebGL()) {
      slot.classList.add('is-fallback');
      return;
    }

    loadLib().then(function () {
      if (!viewerEl) {
        viewerEl = build();
        viewerEl.addEventListener('load', function () {
          slot.classList.add('is-ready');
        });
      }
      if (viewerEl.parentNode !== slot) {
        slot.appendChild(viewerEl);
      }
      markActive(viewerEl);

      // 兜底：8 秒还没 ready 就当加载失败，露出静态图
      setTimeout(function () {
        if (!slot.classList.contains('is-ready')) slot.classList.add('is-fallback');
      }, 8000);
    }).catch(function (err) {
      failed = true;
      slot.classList.add('is-fallback');
      if (window.console) console.warn('[body3d]', err);
    });
  }

  WA.body3d = { sync: sync, isFailed: function () { return failed; } };

  /* 包一层渲染，保证 innerHTML 重建之后 viewer 能回到新容器里 */
  var origAll = WA.renderAll;
  WA.renderAll = function () {
    var r = origAll.apply(this, arguments);
    try { sync(); } catch (e) { /* 不能因为 3D 失败拖垮页面 */ }
    return r;
  };

  var origScreen = WA.renderScreen;
  WA.renderScreen = function () {
    var r = origScreen.apply(this, arguments);
    try { sync(); } catch (e) { /* 同上 */ }
    return r;
  };
})();
