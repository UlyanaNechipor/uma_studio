/* Shape of Sense · поведение страницы. Без библиотек.
   Порядок при загрузке:
     прелоадер (логотип заливается и улетает в шапку) → меню в шапке →
     тексты первого экрана → галерея и фигура справа раскрываются шторкой → заливка заголовка.
   Дальше при прокрутке: блоки появляются по очереди, заголовки разделов заливаются за прокруткой.
   Плюс: смена темы (круг от кнопки), фон за курсором, галерея, фигура справа (WebGL). */
(function () {
  'use strict';
  var html = document.documentElement;
  /* «Уменьшение движения» в системе (на айфоне: Универсальный доступ → Движение) — режим задаёт
     MOTION_REDUCED в build.mjs, класс ставит скрипт в <head>:
       html.rm     — спокойный режим: прелоадер, проявления, галерея и табло есть, но без смещений и полётов;
       html.rm-off — всё движение выключено (как было раньше). */
  var reduce = html.classList.contains('rm-off');
  var calm = html.classList.contains('rm');
  var mouse = matchMedia('(hover: hover) and (pointer: fine)').matches;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var ready = [];   // что запустить, когда прелоадер ушёл

  /* ================= НАСТРОЙКИ ================= */
  var PL = { fillDelay: 550, fill: 1200, flight: 1250 };         // мс: прелоадер
  var HERO_DELAY = 550;      // мс после вылета логотипа: тексты первого экрана
  var GALLERY_DELAY = 800;   // мс после вылета: раскрытие галереи
  var TITLE_DELAY = 950;     // мс после вылета: заливка главного заголовка
  var TITLE_FILL = 1150;     // мс: заливка главного заголовка
  var FEATHER = 0.9;         // мягкий край заливки, в долях кегля
  var LEAD_FILL = 0.12;      // доля заливки заголовка раздела в момент его появления
  var STEP = 140;            // мс: шаг между элементами, появившимися вместе
  var GALLERY_INTERVAL = 1700;   // мс между сменами кадров (было 2800 — галерея стала активнее)
  /* ============================================= */

  /* ---------------- прелоадер ---------------- */
  function preloader() {
    var pl = $('#preloader'), logo = $('.pl__logo'), ink = $('.pl__ink'), target = $('.hd__logo');
    function release() {
      html.classList.add('is-ready');
      ready.forEach(function (f) { f(); });
      ready = [];
    }
    if (!pl || reduce) { if (pl) pl.classList.add('is-gone'); html.classList.add('is-docked', 'hero-in'); release(); return; }
    // логотип по центру экрана, шириной экран минус поля
    function place() {
      var vw = innerWidth, m = vw >= 768 ? 64 : 32, w = logo.offsetWidth;
      var k = (vw - m) / w;
      logo.style.transform = 'translate(' + (-w * k / 2) + 'px,' + (-logo.offsetHeight * k / 2) + 'px) scale(' + k + ')';
    }
    function start() {
      place();
      pl.classList.add('is-ready');
      var t0 = performance.now() + PL.fillDelay;
      (function fill(now) {
        var p = clamp((now - t0) / PL.fill, 0, 1);
        var e = 1 - Math.pow(1 - p, 3);                       // мягкое торможение
        var a = e * 110 - 10;                                   // окно с мягким краем 10%
        ink.style.setProperty('--a', a + '%'); ink.style.setProperty('--b', (a + 10) + '%');
        if (p < 0.72) return requestAnimationFrame(fill);       // выглядит залитым — вылетаем
        ink.style.setProperty('--a', '100%'); ink.style.setProperty('--b', '110%');
        fly();
      })(performance.now());
    }
    function fly() {
      if (calm) {                                               // без полёта: логотип и фон тают
        pl.classList.add('is-fade', 'is-done');
        setTimeout(function () { html.classList.add('is-docked'); pl.classList.add('is-gone'); }, 700);
        setTimeout(function () { html.classList.add('hero-in'); }, 500);
        return release();
      }
      // долетаем ровно в логотип шапки
      place();                                                  // окно могло смениться за время заливки
      var t = target.getBoundingClientRect(), w = logo.offsetWidth, h = logo.offsetHeight;
      var k = t.width / w;
      // логотип садится на ещё чёрный экран: фон прелоадера держится весь полёт,
      // и только когда логотип встал на место, экран снимается и следом проявляется шапка, затем первый экран
      pl.classList.add('is-fly');
      logo.style.transform = 'translate(' + (t.left - innerWidth / 2) + 'px,' + (t.top + t.height / 2 - h * k / 2 - innerHeight / 2) + 'px) scale(' + k + ')';
      setTimeout(function () { html.classList.add('is-docked'); pl.classList.add('is-done', 'is-gone'); release(); }, PL.flight * .8);
      setTimeout(function () { html.classList.add('hero-in'); }, PL.flight * .8 + 220);
    }
    var go = function () { start(); go = function () {}; };
    if (document.fonts && document.fonts.load) {
      Promise.all([document.fonts.load('700 100px Manrope'), document.fonts.load('300 100px Manrope')]).then(function () { go(); }, function () { go(); });
    }
    setTimeout(function () { go(); }, 1500);
    setTimeout(function () { if (!html.classList.contains('is-ready')) { pl.classList.add('is-gone'); html.classList.add('is-docked', 'hero-in'); release(); } }, 8000);
  }

  /* ---------------- заливка заголовков ---------------- */
  var fills = [];
  function colors() {
    var cs = getComputedStyle(html);
    function rgb(v) {
      var d = document.createElement('i'); d.style.color = v; document.body.appendChild(d);
      var c = getComputedStyle(d).color.match(/\d+/g).slice(0, 3).map(Number); d.remove(); return c;
    }
    var base = rgb(cs.getPropertyValue('--fill-base').trim()), ink = rgb(cs.getPropertyValue('--fill-ink').trim());
    // ступени мягкого края: 100% → 84% → 50% → 16% → 0%
    return [1, 0.84, 0.5, 0.16, 0].map(function (k) {
      return 'rgb(' + [0, 1, 2].map(function (i) { return Math.round(base[i] + (ink[i] - base[i]) * k); }).join(',') + ')';
    });
  }
  var C = null;
  function paint(line) {
    var p = line._p, f = line._f, c = C;
    line.style.backgroundImage = 'linear-gradient(90deg,' + c[0] + ' 0px,' + c[0] + ' ' + (p - f) + 'px,' + c[1] + ' ' + (p - f * .75) + 'px,' +
      c[2] + ' ' + (p - f * .5) + 'px,' + c[3] + ' ' + (p - f * .25) + 'px,' + c[4] + ' ' + p + 'px,' + c[4] + ' 100%)';
  }
  // разбивка текста на строки по фактическим переносам
  function split(el) {
    if (!el._src) el._src = el.innerHTML;
    el.innerHTML = el._src;
    var words = [];
    (function walk(n) {
      [].slice.call(n.childNodes).forEach(function (c) {
        if (c.nodeType === 3) {
          var frag = document.createDocumentFragment();
          // делим только по обычным пробелам: неразрывные (после предлогов) держат слова вместе
          c.nodeValue.split(/([ \t\n\r]+)/).forEach(function (w) {
            if (!w) return;
            if (/^[ \t\n\r]+$/.test(w)) frag.appendChild(document.createTextNode(w));
            else { var s = document.createElement('span'); s.textContent = w; words.push(s); frag.appendChild(s); }
          });
          c.replaceWith(frag);
        } else if (c.nodeName !== 'BR') walk(c);
      });
    })(el);
    var rows = [], last = null;
    words.forEach(function (w) {
      var top = Math.round(w.offsetTop);
      if (top !== last) { rows.push([]); last = top; }
      rows[rows.length - 1].push(w.textContent);
    });
    el.innerHTML = rows.map(function (r) { return '<span class="fl-line">' + r.join(' ') + '</span>'; }).join('');
    return $$('.fl-line', el);
  }
  // телефон: если строка заголовка подходит к краю экрана ближе 16 px — трекинг плотнее ровно настолько,
  // чтобы буквы встали на поле (не плотнее −0.04em)
  function fitEdges(it, fs) {
    it.el.style.letterSpacing = '';
    if (innerWidth >= 480) return;
    var vw = document.documentElement.clientWidth, ls = parseFloat(getComputedStyle(it.el).letterSpacing) || 0;
    for (var t = 0; t < 3; t++) {
      var over = 0, per = 0;
      it.lines.forEach(function (l) {
        var b = l.getBoundingClientRect(), o = b.right - (vw - 16), n = l.textContent.length;
        if (o > over && n > 1) { over = o; per = o / (n - 1); }
      });
      if (over <= 0.5) return;
      ls = Math.max(ls - per - 0.01, -0.04 * fs);
      it.el.style.letterSpacing = ls + 'px';
      it.lines = split(it.el);
      if (ls <= -0.04 * fs) return;
    }
  }
  function build(it) {
    var fs = parseFloat(getComputedStyle(it.el).fontSize) || 16;
    it.lines = split(it.el);
    fitEdges(it, fs);
    it.f = fs * FEATHER;
    it.w = it.lines.map(function (l) { return l.getBoundingClientRect().width; });
    it.total = it.w.reduce(function (a, b) { return a + b; }, 0) || 1;
    render(it, it.shown || 0, true);
  }
  // прогресс 0..1 → строки по очереди, каждая пропорционально своей ширине
  function render(it, e, force) {
    if (!force && Math.abs(e - (it.shown || 0)) < 0.0005) return;
    it.shown = e;
    var acc = 0;
    it.lines.forEach(function (line, k) {
      var a = acc / it.total, b = (acc + it.w[k]) / it.total; acc += it.w[k];
      var t = e <= a ? 0 : e >= b ? 1 : (e - a) / (b - a);
      line._p = Math.round(t * (it.w[k] + it.f) * 2) / 2; line._f = it.f; paint(line);
    });
  }
  function fillInit() {
    C = colors();
    $$('[data-fill]').forEach(function (el) {
      var it = { el: el, mode: el.getAttribute('data-fill') || 'scroll', target: 0, floor: 0, shown: 0 };
      fills.push(it); build(it);
    });
    if (reduce) { fills.forEach(function (it) { render(it, 1, true); }); return; }
    // главный заголовок — по времени после прелоадера
    ready.push(function () {
      fills.filter(function (it) { return it.mode === 'load'; }).forEach(function (it) {
        setTimeout(function () {
          var t0 = performance.now();
          (function step(now) { var p = clamp((now - t0) / TITLE_FILL, 0, 1); it.target = p; render(it, p); if (p < 1) requestAnimationFrame(step); })(t0);
        }, TITLE_DELAY);
      });
    });
    // заголовки разделов — за прокруткой: от «верх на 85% экрана» до «низ на 65%», с плавным догонянием
    var last = performance.now();
    (function tick(now) {
      var dt = Math.min(0.1, (now - last) / 1000); last = now;
      var vh = innerHeight;
      fills.forEach(function (it) {
        if (it.mode !== 'scroll') return;
        var r = it.el.getBoundingClientRect();
        var s0 = vh * 0.85 - r.top, s1 = vh * 0.65 - r.bottom;     // >0 — точка пройдена
        var p = clamp(s0 / (s0 - s1 || 1), 0, 1);
        it.target = Math.max(p, it.floor);
        var cur = it.shown + (it.target - it.shown) * (1 - Math.exp(-dt / 0.17));
        render(it, Math.abs(it.target - cur) < 0.001 ? it.target : cur);
      });
      requestAnimationFrame(tick);
    })(last);
  }
  // заголовок появился (класс is-in) — заливка сама проходит первые 12%
  function leadFill(el) {
    var it = fills.filter(function (x) { return x.el === el || el.contains(x.el); })[0];
    if (!it || it.mode !== 'scroll' || it.lead) return;
    it.lead = true;
    setTimeout(function () {
      var t0 = performance.now();
      (function step(now) { var p = clamp((now - t0) / 1100, 0, 1); it.floor = LEAD_FILL * (1 - Math.pow(1 - p, 2)); if (p < 1) requestAnimationFrame(step); })(t0);
    }, 250);
  }

  /* ---------------- появление при прокрутке ---------------- */
  // кейс на телефоне: текст виден целиком. Сворачивания под «+» на сайте нет —
  // остался только снос старых классов, если страница пришла из кеша со свёрнутым текстом.
  function caseMore(root) {
    var boxes = $$('.uma-project__intro, .uma-project__head', root);
    if (!boxes.length) return;
    boxes.forEach(function (b) { b.classList.remove('is-clamped'); b.classList.remove('is-open'); });
  }
  // образцы шрифтов на телефоне («Aa Bb Cc») — как картинка: ровно во всю ширину колонки, каким бы ни был шрифт
  function fitSamples(root) {
    var els = $$('.uma-project__sample-m, [data-fit-w]', root);
    if (!els.length) return;
    var fit = function () {
      els.forEach(function (e) {
        if (!e.offsetParent) return;
        e.style.fontSize = '100px';
        var w = e.scrollWidth, box = e.parentNode.clientWidth * (+e.getAttribute('data-fit-w') || 1);
        if (w) e.style.fontSize = (100 * box / w).toFixed(2) + 'px';
      });
    };
    fit();
    addEventListener('resize', fit);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
    if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', fit);
  }
  function reveal(root) {
    // что появляется: прямые части каждого блока (кроме первого экрана), колонки подвала
    // root — новый кейс в «книге»: появляются только его блоки, наблюдение начинается сразу
    // внутри блоков кейса появляется каждый кадр и мокап по очереди, а не блок целиком
    var INNER = '.uma-project__row > *, .uma-project__pair > *, .uma-project__mock > *, '
      + '.uma-project__phones > *, .uma-project__screens > *, .uma-project__show > *';
    var items = $$(root ? '.uma-project > :not(.uma-project__section), .uma-project__section > *, ' + INNER
      : 'main > section:not(.hero) > *, .cs-sheet > :not(.cs-sec):not(.cs-cover), .cs-sec > *, .uma-project > :not(.uma-project__section), .uma-project__section > *, ' + INNER + ', .about__photos > img, .lab__it, .svc, .cta__act > *, .about__act > *, .ft > *', root)
      .filter(function (el) { return !el.matches('.projects__list, .lab__grid, .about__photos, .about__act, .cta__act'); });
    items.forEach(function (el) { el.classList.add('rv'); });
    // мобилка, услуги: выезжают слева, по очереди
    if (innerWidth < 768) $$('.svc').forEach(function (el) { el.style.setProperty('--rv-x', '-56px'); el.style.setProperty('--rv-y', '0px'); });
    if (reduce || !window.IntersectionObserver) { items.forEach(function (el) { el.classList.add('is-in'); }); return; }
    var queue = [], timer = 0;
    // картинки внутри кадра: не стартуем opacity-анимацию, пока декод не готов — иначе «дрожит» появление
    function whenReady(el, done) {
      var imgs = $$('img', el).filter(function (im) { return !im.complete; });
      if (!imgs.length) { done(); return; }
      var left = imgs.length, doneOnce = false;
      function one() { if (--left <= 0 && !doneOnce) { doneOnce = true; done(); } }
      imgs.forEach(function (im) {
        im.addEventListener('load', one, { once: true });
        im.addEventListener('error', one, { once: true });
      });
      setTimeout(function () { if (!doneOnce) { doneOnce = true; done(); } }, 900);
    }
    function flush() {
      timer = 0;
      queue.sort(function (a, b) { var ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); return (ra.top - rb.top) || (ra.left - rb.left); });
      queue.forEach(function (el, i) {
        el.style.setProperty('--rv-d', (i * STEP / 1000) + 's');
        whenReady(el, function () {
          el.classList.add('is-in');
          if (el.hasAttribute('data-fill')) leadFill(el);
        });
      });
      queue = [];
    }
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        // лента «Нашей роли»: плашки за правым краем в кадр не попадают — появляются вместе с первыми,
        // иначе висят сдвинутыми вниз, распирают ленту и всплывают по одной при листании вбок
        var rail = e.target.parentNode && e.target.parentNode.matches && e.target.parentNode.matches('.uma-project__roles');
        (rail ? [].slice.call(e.target.parentNode.children) : [e.target]).forEach(function (el) {
          if (queue.indexOf(el) < 0 && !el.classList.contains('is-in')) { io.unobserve(el); queue.push(el); }
        });
      });
      if (queue.length && !timer) timer = setTimeout(flush, 30);
    }, { rootMargin: '0px 0px -12% 0px' });
    if (root) { requestAnimationFrame(function () { items.forEach(function (el) { io.observe(el); }); }); return; }
    // подвал: линия сверху прочерчивается, когда он дошёл до экрана
    var ft = $('.ft');
    if (ft) { if (reduce) ft.classList.add('is-lines'); else new IntersectionObserver(function (es, o) { if (es[0].isIntersecting) { o.disconnect(); ft.classList.add('is-lines'); } }, { rootMargin: '0px 0px -8% 0px' }).observe(ft); }
    // до ухода прелоадера ничего не появляется
    ready.push(function () { setTimeout(function () { items.forEach(function (el) { io.observe(el); }); }, (reduce || !$('#preloader')) ? 0 : HERO_DELAY + 300); });
  }

  /* ---------------- видео кейса ----------------
     src ставится только когда ролик близко к экрану (постер до этого).
     За кадром — пауза. На узких экранах — вертикальная версия, если есть.
     При «меньше движения» видео не грузится — остаётся постер. */
  function video(root) {
    var list = $$('video[data-video]', root || document); if (!list.length || reduce) return;
    var narrow = innerWidth < 768;   // телефон: вертикальная версия ролика; планшеты и десктоп — горизонтальная
    var probe = document.createElement('video');
    // VP9 берём только там, где браузер уверен в нём ('probably'), и не в Safari: Safari иногда отвечает,
    // что умеет webm, а ролик не декодирует и не сообщает об ошибке — остаётся стоп-кадр. Ему отдаём mp4.
    var ua = navigator.userAgent, safari = /Safari\//.test(ua) && !/Chrome|Chromium|CriOS|Edg|OPR|Android/.test(ua);
    var vp9 = !safari && !!(probe.canPlayType && probe.canPlayType('video/webm; codecs="vp9"') === 'probably');
    // один и тот же mp4/webm на странице (мокап + блок телефонов) качаем один раз
    var shared = Object.create(null);
    function play(v) { var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); }
    function load(v) {
      if (v.dataset.on) return;
      v.dataset.on = '1';
      v.muted = true; v.setAttribute('muted', ''); v.playsInline = true; v.autoplay = true;
      v.addEventListener('loadeddata', function () { play(v); });
      v.addEventListener('canplay', function () { play(v); });
      if (narrow && v.getAttribute('data-poster-m')) v.poster = v.getAttribute('data-poster-m');
      var heavy = (narrow && v.getAttribute('data-src-m')) || v.getAttribute('data-src');
      var light = vp9 && ((narrow && v.getAttribute('data-src-m-webm')) || v.getAttribute('data-src-webm'));
      var pick = light || heavy;
      function fallback() {
        if (v.dataset.fallback || !light || !heavy || v.src.indexOf(heavy.split('?')[0]) >= 0) return;
        v.dataset.fallback = '1'; v.src = heavy; shared[heavy] = v; v.load(); play(v);
      }
      v.addEventListener('error', fallback);
      // повтор того же URL: браузерный HTTP-кэш; src всё равно нужен каждому <video>
      v.src = pick;
      if (pick) shared[pick] = v;
      v.load(); play(v);
      if (light) setTimeout(function () { if (v.readyState < 2 && v.networkState !== 2) fallback(); }, 8000);
    }
    function bind(v) {
      if (!window.IntersectionObserver) { load(v); return; }
      // подгружаем заранее (~экран), чтобы к появлению уже был кадр, но не все ролики сразу
      new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (e.isIntersecting) { load(e.target); play(e.target); }
          else if (e.target.dataset.on) e.target.pause();
        });
      }, { rootMargin: '240px 0px', threshold: 0.02 }).observe(v);
    }
    list.forEach(bind);
  }

  /* ---------------- тема ---------------- */
  function theme() {
    var KEY = 'uma-theme', btn = $('[data-theme-toggle]'), cv = $('#wipe'), ctx = cv.getContext('2d'), busy = false;
    function label() { btn.setAttribute('aria-label', html.classList.contains('light-theme') ? 'Тёмная тема' : 'Светлая тема'); }
    function set(light) {
      html.classList.toggle('light-theme', light);
      try { localStorage.setItem(KEY, light ? 'light' : 'dark'); } catch (e) {}
      C = colors(); fills.forEach(function (it) { render(it, it.shown, true); });
      label();
    }
    label();
    btn.addEventListener('click', function () {
      if (busy) return;
      var light = !html.classList.contains('light-theme');
      if (reduce || calm) return set(light);           // без расходящегося круга: цвета меняются плавно
      // круг цвета новой темы расходится от кнопки
      busy = true; html.classList.add('is-wiping');
      cv.width = innerWidth; cv.height = innerHeight;
      var b = btn.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
      var max = Math.hypot(innerWidth, innerHeight) * 1.1, r = 0, switched = false;
      var col = light ? '#fbfbfb' : '#111211';   // = --c-paper / --c-ink
      (function step() {
        r += (max - r) * 0.12 + 15;
        ctx.clearRect(0, 0, cv.width, cv.height);
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
        if (!switched && r >= max * 0.45) { switched = true; set(light); }
        if (r >= max) { ctx.clearRect(0, 0, cv.width, cv.height); busy = false; html.classList.remove('is-wiping'); return; }
        requestAnimationFrame(step);
      })();
    });
  }

  /* ---------------- фон за курсором ----------------
     Физика как на khasiyev.com: ленивый lerp (~0.11), инерция скорости, мягкий длинный шлейф,
     на hover/click — сильнее «нагрев». Только fine-pointer; на таче выключен. */
  function trail() {
    if (reduce || !mouse) return;
    var cv = $('#trail'), ctx = cv.getContext('2d'), RES = 0.5;
    var hc = $('.hd__trail'), hctx = hc && hc.getContext('2d'), hd = $('.hd');
    var off = document.createElement('canvas'), oc = off.getContext('2d', { willReadFrequently: true }), img = null;
    var LUT_L = new Uint8ClampedArray(256), LUT_D = new Uint8ClampedArray(256 * 3);
    var INK = [17, 18, 17], LIFT = 50;
    for (var q = 0; q < 256; q++) {
      var m0 = q / 255, d0 = Math.pow(m0, .8);
      LUT_L[q] = 255 - 34 * d0;
      for (var c = 0; c < 3; c++) LUT_D[q * 3 + c] = LIFT * d0 * INK[c] / 18;
    }
    /* k — доля сглаживания за кадр 60fps; dt мс → независимый от FPS lerp (как lerpK на khasiyev) */
    function lerpK(k, dtMs) { return 1 - Math.pow(1 - k, 60 * Math.min(64, Math.max(0, dtMs)) / 1000); }
    function size() {
      cv.width = Math.ceil(innerWidth * RES); cv.height = Math.ceil(innerHeight * RES); ctx.setTransform(RES, 0, 0, RES, 0, 0);
      off.width = cv.width; off.height = cv.height; oc.setTransform(RES, 0, 0, RES, 0, 0); img = ctx.createImageData(cv.width, cv.height);
      if (hc) { hc.width = cv.width; hc.height = Math.ceil((hd.offsetHeight + 120) * RES); }
    }
    function copyHeader() {
      if (!hc) return;
      hctx.clearRect(0, 0, hc.width, hc.height);
      hctx.drawImage(cv, 0, 0, cv.width, hc.height, 0, 0, hc.width, hc.height);
    }
    size(); addEventListener('resize', size);
    var mx = -1000, my = -1000, sx = -1000, sy = -1000, vx = 0, vy = 0, spd = 0;
    var pts = [], MAX = 140, running = false, last = 0, boost = 1, pulse = 0, hot = false;
    function input(x, y) {
      if (sx !== -1000) { var dx = x - mx, dy = y - my; spd = Math.min(1, spd + Math.hypot(dx, dy) / 90); }
      mx = x; my = y; if (sx === -1000) { sx = x; sy = y; } wake();
    }
    addEventListener('mousemove', function (e) { input(e.clientX, e.clientY); }, { passive: true });
    document.addEventListener('mouseleave', function () { mx = my = -1000; hot = false; boost = 1; });
    document.addEventListener('mouseenter', function (e) { if (e && e.clientX != null) input(e.clientX, e.clientY); });
    // интерактив: ссылки/кнопки — сильнее след; клик — короткий импульс
    function isHit(el) { return !!(el && el.closest && el.closest('a, button, [role="button"], .prow, .hd__theme, .btn')); }
    addEventListener('pointerover', function (e) { if (isHit(e.target)) { hot = true; boost = 1.45; } }, { passive: true });
    addEventListener('pointerout', function (e) {
      if (isHit(e.target) && !isHit(e.relatedTarget)) { hot = false; boost = 1; }
    }, { passive: true });
    addEventListener('pointerdown', function (e) {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      // как ReactiveField: snap позиции + burst 1.4
      pulse = 1.4;
      if (mx !== -1000) { sx = mx; sy = my; }
      else if (e.clientX != null) { mx = sx = e.clientX; my = sy = e.clientY; }
      pts.unshift({ x: sx, y: sy, h: 0.84 * boost, age: 0 });
      if (pts.length > MAX) pts.length = MAX;
      wake();
    }, { passive: true });
    function wake() { if (running) return; running = true; last = performance.now(); cv.style.visibility = 'visible'; if (hc) hc.style.visibility = 'visible'; requestAnimationFrame(frame); }
    function frame(now) {
      var dtMs = Math.min(64, Math.max(0, now - last)); var dt = dtMs / 1000; last = now;
      var follow = lerpK(0.11, dtMs);   // ReactiveField: lerp 0.11
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      spd *= Math.pow(0.86, dt * 60);   // speed *= 0.86 / frame
      pulse *= Math.pow(0.8, dt * 60);  // burst *= 0.8 / frame
      if (mx !== -1000) {
        var ox = sx, oy = sy;
        sx += (mx - sx) * follow; sy += (my - sy) * follow;
        vx = sx - ox; vy = sy - oy;
        var p0 = pts[0];
        var dd = p0 ? Math.hypot(sx - p0.x, sy - p0.y) : 0;
        // inject только при движении/burst — на месте не греем (главное правило)
        var moving = dd > 3 || spd > 0.08;
        var heat = 0;
        if (pulse > 0.05) heat = Math.max(heat, 0.9 * pulse * boost);
        if (moving) heat = Math.max(heat, (0.55 + 0.45 * spd + (hot ? 0.2 : 0)) * boost);
        if (!p0 && heat > 0.08) pts.unshift({ x: sx, y: sy, h: heat, age: 0 });
        else if (dd > 3 && heat > 0.08) {
          var ns = Math.min(36, Math.ceil(dd / 3.5));
          for (var k = 1; k <= ns; k++) pts.unshift({ x: p0.x + (sx - p0.x) * k / ns, y: p0.y + (sy - p0.y) * k / ns, h: heat * (0.7 + 0.3 * spd), age: 0 });
          if (pts.length > MAX) pts.length = MAX;
        }
      } else { sx = sy = -1000; }
      // остывание всех точек ~1.3 с от полной яркости; на месте — только оно
      pts.forEach(function (p) { p.h -= dt * 0.75; p.age += dt; });
      pts = pts.filter(function (p) { return p.h > 0; });
      var LT = document.documentElement.classList.contains('light-theme');
      oc.globalCompositeOperation = 'source-over'; oc.fillStyle = '#000'; oc.fillRect(0, 0, innerWidth, innerHeight);
      oc.globalCompositeOperation = 'lighten';
      var stretch = 1 + Math.min(0.55, Math.hypot(vx, vy) * 0.045);   // растяжение по скорости
      for (var i = pts.length - 1; i >= 0; i--) {
        var p = pts[i], r = (50 + 22 * Math.min(1, p.age / 1.4)) * (0.9 + 0.15 * Math.min(1, p.h));
        var v = Math.round(255 * Math.pow(Math.min(1, p.h), .68));
        oc.save(); oc.translate(p.x, p.y);
        if (Math.hypot(vx, vy) > 0.4) oc.rotate(Math.atan2(vy, vx));
        oc.scale(stretch * 0.72, 1 / Math.sqrt(stretch));
        var g = oc.createRadialGradient(0, 0, 0, 0, 0, r);
        g.addColorStop(0, 'rgb(' + v + ',0,0)'); g.addColorStop(.48, 'rgb(' + (v * .55 | 0) + ',0,0)'); g.addColorStop(1, '#000');
        oc.fillStyle = g; oc.beginPath(); oc.arc(0, 0, r, 0, 6.2832); oc.fill();
        oc.restore();
      }
      var src = oc.getImageData(0, 0, off.width, off.height).data, out = img.data;
      for (var j = 0; j < src.length; j += 4) {
        var q = src[j];
        if (LT) { out[j] = out[j + 1] = out[j + 2] = LUT_L[q]; }
        else { out[j] = LUT_D[q * 3]; out[j + 1] = LUT_D[q * 3 + 1]; out[j + 2] = LUT_D[q * 3 + 2]; }
        out[j + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      copyHeader();
      // останавливаем цикл, когда всё остыло (в т.ч. курсор на месте)
      if (!pts.length && pulse < 0.02 && spd < 0.02) {
        running = false; cv.style.visibility = 'hidden'; if (hc) hc.style.visibility = 'hidden'; return;
      }
      requestAnimationFrame(frame);
    }
  }

  /* ---------------- галерея первого экрана ---------------- */
  function gallery() {
    var box = $('[data-gallery]'); if (!box) return;
    var strip = $('.hg__strip', box), btn = $('.hg__pause', box);
    var slides = $$('.hg__slide', box), n = slides.length;
    // сначала только первый кадр: остальные не отнимают у него канал на медленной сети и догружаются следом
    var first = $('img', slides[0]);
    function whenLoaded(im, cb, max) {
      var done = false;
      function fin() { if (done) return; done = true; cb(); }
      if (!im || (im.complete && im.naturalWidth)) return fin();
      im.addEventListener('load', fin); im.addEventListener('error', fin); setTimeout(fin, max);
    }
    whenLoaded(first, function () {
      slides.forEach(function (s, k) { var im = $('img', s); if (im && k) setTimeout(function () { im.loading = 'eager'; }, k * 200); });
    }, 3000);
    /* Кадры лежат друг на друге. Новый въезжает с одной стороны и выталкивает старый в другую;
       направление меняется по кругу: сверху вниз, снизу вверх, слева направо, справа налево.
       [x, y] — откуда въезжает новый кадр (в долях кадра); старый уходит в противоположную сторону. */
    var DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0]], d = 0;
    var i = 0, timer = 0, paused = false, visible = true, shown = false;
    function place(sl, x, y, anim) {
      sl.style.transition = anim ? '' : 'none';
      sl.style.transform = 'translate3d(' + (x * 100) + '%,' + (y * 100) + '%,0)';
    }
    slides.forEach(function (sl, k) { place(sl, 0, k ? 1 : 0, false); sl.style.visibility = k ? 'hidden' : ''; });
    function go(k, dir) {
      if (k === i) return;
      var inc = slides[k], out = slides[i];
      // новый — за краем, без анимации
      place(inc, dir[0], dir[1], false); inc.style.visibility = ''; inc.style.zIndex = 2; out.style.zIndex = 1;
      inc.offsetHeight;
      place(inc, 0, 0, true); place(out, -dir[0], -dir[1], true);
      out.classList.remove('is-active'); inc.classList.add('is-active');
      var o = out; setTimeout(function () { if (!o.classList.contains('is-active')) o.style.visibility = 'hidden'; }, 1000);
      i = k;
    }
    function next(dir) { go((i + 1) % n, dir || DIRS[d++ % DIRS.length]); }
    function prev(dir) { go((i - 1 + n) % n, dir); }
    function schedule() {
      clearTimeout(timer);
      if (!shown || paused || !visible || document.hidden || reduce) return;
      timer = setTimeout(function () { next(); schedule(); }, GALLERY_INTERVAL);
    }
    btn.addEventListener('click', function () {
      paused = !paused;
      box.classList.toggle('is-paused', paused);
      btn.setAttribute('aria-pressed', paused); btn.setAttribute('aria-label', paused ? 'Продолжить' : 'Пауза');
      if (!paused) next();
      schedule();
    });
    // свайп на телефоне
    var x0 = null;
    box.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    box.addEventListener('touchend', function (e) {
      if (x0 === null) return; var dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 40) { dx < 0 ? next([1, 0]) : prev([-1, 0]); schedule(); }
    });
    if (mouse) { box.tabIndex = 0; box.addEventListener('keydown', function (e) { var K = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key]; if (K) { e.preventDefault(); (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? next : prev)(K); schedule(); } }); }
    if (window.IntersectionObserver) new IntersectionObserver(function (es) { visible = es[0].isIntersecting; schedule(); }).observe(box);
    document.addEventListener('visibilitychange', schedule);
    ready.push(function () {
      setTimeout(function () {
        // шторка открывается, когда первый кадр уже загружен (но не ждём его дольше 3 секунд)
        whenLoaded(first, function () {
          box.classList.add('is-in');
          var aside = $('.hero__aside'); if (aside) aside.classList.add('is-in');
          shown = true; setTimeout(schedule, 600);
        }, 3000);
      }, reduce ? 0 : GALLERY_DELAY);
    });
  }

  /* ---------------- фигура справа (WebGL) ---------------- */
  function aside() {
    var el = $('.hero__aside'), cv = $('.hero__cv');
    if (!el || !cv) return;
    // фигуры нет на мобильной раскладке; если окно потом расширили до десктопа — запускаем тогда
    if (getComputedStyle(el).display === 'none') {
      var mq = matchMedia('(min-width: 768px)');
      var on = function () { if (mq.matches) { mq.removeEventListener ? mq.removeEventListener('change', on) : mq.removeListener(on); aside(); } };
      mq.addEventListener ? mq.addEventListener('change', on) : mq.addListener(on);
      return;
    }
    var gl = cv.getContext('webgl2', { antialias: false, alpha: false });
    if (!gl) return;
    var VS = '#version 300 es\nin vec2 p;out vec2 vUv;void main(){vUv=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
    /* жидкий градиент: мягкие изогнутые ленты (индиго → фиолетовый → пурпур) текут вокруг чёрной пустоты, мелкое зерно;
       курсор закручивает поток вокруг себя и тянет его следом */
    /* заглушка справа: одна плавная растяжка «чернота → глубокий синий → королевский синий → ледяной белый → персик → терракота»;
       чёрная пустота в левом верхнем углу, тёмная масса уходит в правый нижний — светлая лента лежит между ними дугой;
       лёгкое колыхание, упругий отклик на курсор, плёночное зерно */
    var FS = ['#version 300 es', 'precision highp float;', 'in vec2 vUv;out vec4 frag;',
      'uniform vec2 uRes;uniform float uTime;uniform vec2 uMouse;uniform float uWake;uniform float uFrame;uniform vec2 uVel;uniform float uLight;',
      'float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}',
      'vec3 pal(float t){t=clamp(t,0.,1.);',
      '  vec3 c=mix(vec3(.004,.006,.012),vec3(.012,.13,.44),smoothstep(.06,.27,t));',
      '  c=mix(c,vec3(.065,.47,.95),smoothstep(.24,.48,t));',
      '  c=mix(c,vec3(.92,.97,1.),smoothstep(.46,.6,t));',
      '  c=mix(c,vec3(.98,.65,.36),smoothstep(.58,.78,t));',
      '  c=mix(c,vec3(.76,.23,.05),smoothstep(.76,.96,t));return c;}',
      'void main(){vec2 uv=vUv;float asp=uRes.x/max(uRes.y,1.);',
      'vec2 p=vec2((uv.x-.5)*asp/.8+.5,uv.y);',
      /* колыхание: медленное, малой амплитуды */
      'float t=uTime*.36;p.x+=sin(t+p.y*2.)*.009+cos(t*.7-p.x*1.5)*.005;p.y+=cos(t*.8+p.x*1.8)*.008;',
      /* упругий отклик: курсор тянет слой за собой, раздвигает и слегка закручивает */
      'vec2 m=vec2((uMouse.x-.5)*asp/.8+.5,1.-uMouse.y);vec2 d=p-m;float inf=exp(-dot(d,d)/.14)*uWake;',
      'p-=vec2(uVel.x,-uVel.y)*.035*inf;p+=d*inf*.22;p+=vec2(-d.y,d.x)*inf*.1;',
      /* форма: плавный изгиб пространства одной низкой частотой — дуги без изломов */
      'vec2 q=p;q.y+=.05*sin(q.x*2.6+.9);q.x+=.035*sin(q.y*2.2-.3);',
      'float h=length((q-vec2(.1,.86))*vec2(.95,1.12));',            // расстояние от чёрной пустоты слева сверху
      'float dk=length((q-vec2(1.02,-.12))*vec2(.95,1.25));',         // тёмная масса справа снизу
      'float f=smoothstep(.3,1.02,h)*mix(.22,1.,smoothstep(.22,.78,dk));',
      'vec3 col=pal(f);',
      /* плёночное зерно — только в цвете, чернота остаётся чистой */
      'float lum=dot(col,vec3(.299,.587,.114));',
      'col+=(hash(gl_FragCoord.xy+fract(uTime*.08)*917.)-.5)*.115*smoothstep(.015,.22,lum);',
      'frag=vec4(clamp(col,0.,1.),1.);}'].join('\n');
    function sh(t, s) { var o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }
    var pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    var U = {}; ['uRes', 'uTime', 'uMouse', 'uWake', 'uFrame', 'uVel', 'uLight'].forEach(function (k) { U[k] = gl.getUniformLocation(pr, k); });
    var W = 0, H = 0, RES = Math.min(window.devicePixelRatio || 1, 2), FPS = 30;
    function size() {
      var b = cv.getBoundingClientRect(), w = Math.max(1, Math.round(b.width * RES)), h = Math.max(1, Math.round(b.height * RES));
      if (w === W && h === H) return; W = cv.width = w; H = cv.height = h; gl.viewport(0, 0, w, h); gl.uniform2f(U.uRes, w, h);
    }
    var mx = .5, my = .5, tx = mx, ty = my, wake = 0, wakeT = 0, vx = 0, vy = 0, lt = document.documentElement.classList.contains('light-theme') ? 1 : 0;
    if (mouse && !reduce) {
      el.addEventListener('pointermove', function (e) { var b = cv.getBoundingClientRect(); tx = (e.clientX - b.left) / b.width; ty = (e.clientY - b.top) / b.height; wakeT = 1; });
      el.addEventListener('pointerleave', function () { wakeT = 0; });
    }
    var visible = true, raf = 0, t0 = performance.now(), last = t0, lastDraw = 0, frame = 0;
    function draw(now) {
      raf = 0;
      if (!reduce && now - lastDraw < 1000 / FPS - 2 && el.classList.contains('is-ready')) return loop();
      lastDraw = now; size();
      var dt = Math.min(.05, (now - last) / 1000); last = now;
      var ox = mx, oy = my, k = Math.min(1, dt * 5); mx += (tx - mx) * k; my += (ty - my) * k;
      var kv = Math.min(1, dt * 4), dd = Math.max(dt, 1e-3); vx += ((mx - ox) / dd - vx) * kv; vy += ((my - oy) / dd - vy) * kv;
      wake += ((wakeT - wake)) * Math.min(1, dt * (wakeT ? 3 : 1.2));
      gl.uniform1f(U.uTime, reduce ? 0 : (now - t0) / 1000); gl.uniform2f(U.uMouse, mx, my);
      gl.uniform2f(U.uVel, Math.max(-1.5, Math.min(1.5, vx)) * (W / H), Math.max(-1.5, Math.min(1.5, vy)));
      gl.uniform1f(U.uLight, 0);   // заглушка всегда в тёмном варианте, тема на неё не влияет
      gl.uniform1f(U.uWake, wake); gl.uniform1f(U.uFrame, reduce ? 0 : frame++);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      el.classList.add('is-ready');
      if (!reduce) loop();
    }
    function loop() { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(draw); }
    if (window.IntersectionObserver) new IntersectionObserver(function (es) { visible = es[0].isIntersecting; loop(); }).observe(el);
    document.addEventListener('visibilitychange', function () { last = performance.now(); loop(); });
    addEventListener('resize', function () { W = 0; loop(); });
    if (window.MutationObserver) new MutationObserver(function () { loop(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    raf = requestAnimationFrame(draw);
  }

  /* ---------------- переливающаяся форма в рамке справа (WebGL) ----------------
     Капли собираются к центру → из них проявляется стеклянная форма с радужной плёнкой →
     она перетекает: куб → пирамида → шар → капсула → тор → эффектно взрывается на капли → капли дрейфуют у краёв; по кругу.
     Курсор: у формы — вытягивает её край к себе, у капель — капли липнут к нему.
     Форма — рейтрейсинг смешанных SDF; капли — 2D-поле метаболов с той же радужной заливкой.
     За формой еле видна размытая надпись shape of sense (обычный текст под прозрачным холстом). */
  function mercury() {
    var el = $('.hero__aside'), cv = $('.hero__cv');
    if (!el || !cv) return;
    if (getComputedStyle(el).display === 'none') {
      var mq = matchMedia('(min-width: 768px)');
      var on0 = function () { if (mq.matches) { mq.removeEventListener ? mq.removeEventListener('change', on0) : mq.removeListener(on0); mercury(); } };
      mq.addEventListener ? mq.addEventListener('change', on0) : mq.addListener(on0);
      return;
    }
    var gl = cv.getContext('webgl', { antialias: false, alpha: true, premultipliedAlpha: true });
    if (!gl) return;
    el.classList.add('is-mercury');
    if (!$('.hero__ghost', el)) { var gh = document.createElement('div'); gh.className = 'hero__ghost'; gh.innerHTML = 'shape<br>of sense'; el.insertBefore(gh, cv); }
    var MAX = 40;
    var VS = 'attribute vec2 p; void main(){ gl_Position = vec4(p,0.,1.); }';
    var FS = ['precision highp float;',
      'uniform vec2 R; uniform vec3 P[' + MAX + ']; uniform int N; uniform float DARK; uniform float T;',
      'uniform float BS; uniform float MO; uniform mat3 RM; uniform vec4 CU; uniform float FL;',
      'float h3(vec3 p){ p = fract(p*.3183099+.1); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }',
      'float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f);',
      '  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),',
      '             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }',
      'float smin(float a, float b, float k){ float h = clamp(.5+.5*(b-a)/k,0.,1.); return mix(b,a,h) - k*h*(1.-h); }',
      'float sdPyr(vec3 p, float h){ float m2 = h*h+.25; p.xz = abs(p.xz); p.xz = (p.z>p.x) ? p.zx : p.xz; p.xz -= .5;',
      '  vec3 q = vec3(p.z, h*p.y-.5*p.x, h*p.x+.5*p.y); float s = max(-q.x,0.); float t = clamp((q.y-.5*p.z)/(m2+.25),0.,1.);',
      '  float a = m2*(q.x+s)*(q.x+s)+q.y*q.y; float b = m2*(q.x+.5*t)*(q.x+.5*t)+(q.y-m2*t)*(q.y-m2*t);',
      '  float d2 = min(q.y,-q.x*m2-q.y*.5) > 0. ? 0. : min(a,b); return sqrt((d2+q.z*q.z)/m2)*sign(max(q.z,-p.y)); }',
      'float shp(vec3 p, float L){',
      '  vec3 qb = abs(p) - vec3(L*.78) + L*.28; float dBox = length(max(qb,0.)) + min(max(qb.x,max(qb.y,qb.z)),0.) - L*.28;',
      '  float dPyr = sdPyr(p/(L*2.)+vec3(0.,.42,0.), 1.)*(L*2.) - L*.14;',
      '  float dSph = length(p) - L*.95;',
      '  vec3 pa = p - vec3(clamp(p.x,-L*.85,L*.85),0.,0.); float dCap = length(pa) - L*.5;',
      '  vec2 qt = vec2(length(p.xz) - L*.72, p.y); float dTor = length(qt) - L*.34;',
      '  float m = MO; float w0 = max(0.,1.-abs(m)), w1 = max(0.,1.-abs(m-1.)), w2 = max(0.,1.-abs(m-2.)), w3 = max(0.,1.-abs(m-3.)), w4 = max(0.,1.-abs(m-4.));',
      '  return (dBox*w0 + dPyr*w1 + dSph*w2 + dCap*w3 + dTor*w4) / max(w0+w1+w2+w3+w4, 1e-3); }',
      'float map(vec3 p, float S){ float L = S*.19*BS; float d = shp(RM*p, max(L,1e-3));',
      '  if (CU.w > .001) d = smin(d, length(p - CU.xyz) - S*.035*CU.w, S*.12*CU.w);',
      '  return d; }',
      // радужная плёнка: оттенок зависит от угла к зрителю и медленно плывущего шума
      'vec3 irid(float t){ return .5 + .5*cos(6.2832*(t + vec3(0.,.33,.67))); }',
      'void main(){',
      '  vec2 sp = vec2(gl_FragCoord.x, R.y - gl_FragCoord.y); float S = min(R.x,R.y); vec2 c = R*.5;',
      '  vec3 o = vec3(sp.x - c.x, c.y - sp.y, S);',
      '  float tb = -1.;',
      '  if (BS > .01) { float t = 0.; for (int i=0;i<56;i++){ float d = map(o - vec3(0.,0.,t), S); if (d < .35) { tb = t; break; } t += d; if (t > 2.*S) break; } }',
      '  float f = 0.; vec2 g = vec2(0.);',
      '  for (int i=0;i<' + MAX + ';i++){ if (i >= N) break; vec2 q = sp - P[i].xy; float R2 = P[i].z*P[i].z*4.; float u = dot(q,q)/R2;',
      '    if (u < 1.) { float w = 1.-u; f += w*w*w; g += -6.*w*w/R2*q; } }',
      '  float TH = .42, gn = max(length(g), 1e-6), dist = (TH - f)/gn;',
      '  float aa = tb > 0. ? 1. : clamp(.5 - dist, 0., 1.);',
      '  if (aa <= 0.) { gl_FragColor = vec4(0.); return; }',
      '  vec3 n; vec3 lp;',
      '  if (tb > 0.) { vec3 p = o - vec3(0.,0.,tb); float e = .7;',
      '    n = normalize(vec3(map(p+vec3(e,0,0),S)-map(p-vec3(e,0,0),S), map(p+vec3(0,e,0),S)-map(p-vec3(0,e,0),S), map(p+vec3(0,0,e),S)-map(p-vec3(0,0,e),S)));',
      '    lp = RM*p/S; }',
      '  else { float K = 2.2, ex = exp(-max(f-TH,0.)*K); vec2 gh = g*K*ex*S*.03; n = normalize(vec3(-gh.x, gh.y, 1.)); lp = vec3((sp-c)/S, 0.); }',
      '  float vz = clamp(n.z, 0., 1.); float rim = pow(1. - vz, 1.4);',
      '  float wob = n3(lp*3. + vec3(T*.12, -T*.08, T*.1));',
      '  vec3 col = irid(rim*1.3 + wob*.8 + T*.04 + n.x*.25);',
      '  vec3 H = normalize(normalize(vec3(-.4,.6,.7)) + vec3(0.,0.,1.)); float spec = pow(clamp(dot(n,H),0.,1.), 90.);',
      '  vec3 rgb; float al;',
      // тёмная тема: стекло на чёрном — светится край, середина почти прозрачная
      '  if (DARK > .5) { float k = .10 + 1.15*rim; rgb = col*k + spec*.9 + FL*col; al = clamp(.35 + rim*.9 + spec, 0., 1.); }',
      // светлая тема: пастельная заливка плёнкой, край насыщеннее
      '  else { vec3 past = mix(vec3(1.), col, .45 + .4*rim); rgb = past*(.92 + .08*vz) + spec*.6 + FL*col*.5; al = clamp(.62 + .38*rim, 0., 1.); }',
      '  al *= aa; gl_FragColor = vec4(min(rgb,1.)*al, al);',
      '}'].join('\n');
    function shd(t, src) { var o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) { try { console.warn(gl.getShaderInfoLog(o)); } catch (e) {} } return o; }
    var pr = gl.createProgram(); gl.attachShader(pr, shd(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, shd(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
    gl.useProgram(pr);
    var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,1,1]), gl.STATIC_DRAW);
    var ap = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(ap); gl.vertexAttribPointer(ap, 2, gl.FLOAT, false, 0, 0);
    var U = {}; ['R','P','N','DARK','T','BS','MO','RM','CU','FL'].forEach(function (k) { U[k] = gl.getUniformLocation(pr, k); });

    var W = 0, H = 0, S = 1, dpr = 1, ps = [], COUNT = 26;
    function rnd(a, b) { return a + Math.random() * (b - a); }
    function edgePoint() {
      var m = S * .08, side = Math.random() * 4 | 0;
      if (side === 0) return [rnd(m, W - m), rnd(m, H * .18)];
      if (side === 1) return [rnd(m, W - m), rnd(H * .82, H - m)];
      if (side === 2) return [rnd(m, W * .2), rnd(m, H - m)];
      return [rnd(W * .8, W - m), rnd(m, H - m)];
    }
    function size() {
      dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      var w = Math.round(el.clientWidth * dpr), h = Math.round(el.clientHeight * dpr);
      if (w === W && h === H) return;
      var first = !W; W = w; H = h; S = Math.min(W, H); cv.width = W; cv.height = H; gl.viewport(0, 0, W, H);
      if (first) for (var i = 0; i < COUNT; i++) {
        var e = edgePoint();
        ps.push({ x: e[0], y: e[1], vx: 0, vy: 0, r0: S * (Math.random() < .25 ? rnd(.04, .055) : rnd(.02, .035)), r: 0, home: e,
          ang: i * 2.39996, rad: Math.sqrt((i + .5) / COUNT), cap: 0, ph: Math.random() * 6.28 });
      }
    }
    // сценарий: капли у краёв 3 с → сборка 3 с → форма 13 с (5 фигур) → взрыв 1 с → капли 3 с
    var CYCLE = 23, tc = 0, burstDone = false, yaw = .6, bs = 0, fl = 0, pull = 0;
    function phase(t) {
      if (t < 3) return ['loose', t / 3]; if (t < 6) return ['gather', (t - 3) / 3]; if (t < 19) return ['form', (t - 6) / 13];
      if (t < 20) return ['burst', t - 19]; return ['loose', (t - 20) / 3];
    }
    var mx = -1e5, my = -1e5, on = false;
    function pt(e) { var r = el.getBoundingClientRect(); mx = (e.clientX - r.left) * dpr; my = (e.clientY - r.top) * dpr; on = true; }
    el.addEventListener('pointermove', pt); el.addEventListener('pointerdown', pt);
    el.addEventListener('pointerleave', function () { on = false; });
    function ss(a, b, x) { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }
    var arr = new Float32Array(MAX * 3), last = performance.now(), raf = 0, visible = true, T = 0;
    function draw(now) {
      raf = 0; size();
      var dt = Math.min(.033, (now - last) / 1000); last = now; var sp = reduce ? .4 : 1; T += dt * sp;
      tc = (tc + dt * sp) % CYCLE; var ph = phase(tc), cx = W / 2, cy = H / 2;
      // форма: проявляется на сборке, перед взрывом чуть «вздувается», на взрыве схлопывается со вспышкой
      var bsT = ph[0] === 'gather' ? ss(.4, 1, ph[1]) : ph[0] === 'form' ? 1 + .12 * ss(.93, 1, ph[1]) : 0;
      bs += (bsT - bs) * Math.min(1, dt * (ph[0] === 'burst' ? 18 : 5));
      fl += ((ph[0] === 'burst' && ph[1] < .25 ? 1.2 : 0) - fl) * Math.min(1, dt * 10);
      // перетекание между фигурами: держится на каждой, переход плавный
      var mo = 0; if (ph[0] === 'form') { var u = ph[1] * 5; var i0 = Math.min(4, Math.floor(u)), fr = u - i0; mo = Math.min(4, i0 + ss(.55, 1, fr)); }
      yaw += dt * sp * (ph[0] === 'form' ? .45 : .15);
      if (ph[0] !== 'burst') burstDone = false;
      if (ph[0] === 'loose' && ph[1] < .02 && tc > 10) ps.forEach(function (q) { q.home = edgePoint(); });
      var catchR = S * .2, holdR = S * .36;
      for (var i = 0; i < ps.length; i++) {
        var q = ps[i], tx, ty, k, rr = 1;
        if (ph[0] === 'loose') { tx = q.home[0] + Math.sin(T * .4 + q.ph) * S * .03; ty = q.home[1] + Math.cos(T * .33 + q.ph) * S * .03; k = 3; }
        else { var a = q.ang + yaw, rd = q.rad * S * .14; tx = cx + Math.cos(a) * rd; ty = cy + Math.sin(a) * rd; k = ph[0] === 'gather' ? 3 + 30 * ph[1] * ph[1] : 40;
          rr = ph[0] === 'gather' ? 1 - ss(.6, 1, ph[1]) : 0; }
        if (ph[0] === 'burst' && !burstDone) { var an = rnd(0, 6.283), dd = rnd(0, S * .12); q.x = cx + Math.cos(an) * dd; q.y = cy + Math.sin(an) * dd;
          var f = S * rnd(3.5, 6); q.vx = Math.cos(an) * f; q.vy = Math.sin(an) * f; q.home = edgePoint(); q.r = q.r0 * .3; }
        if (ph[0] === 'burst') { k = 0; rr = 1; }
        var cd = Math.hypot(q.x - mx, q.y - my);
        q.cap = on && ph[0] !== 'form' && (cd < catchR || (q.cap && cd < holdR)) ? 1 : 0;
        if (q.cap) { var ca = q.ang * 1.7 + now / 900, cr = S * .06 * Math.sqrt(q.rad); tx = mx + Math.cos(ca) * cr; ty = my + Math.sin(ca) * cr; k = 60; rr = 1; }
        if (k > 0) { var c = 1.7 * Math.sqrt(k); q.vx += ((tx - q.x) * k - c * q.vx) * dt; q.vy += ((ty - q.y) * k - c * q.vy) * dt; }
        else { q.vx *= Math.pow(.25, dt); q.vy *= Math.pow(.25, dt); }
        q.r += (q.r0 * rr - q.r) * Math.min(1, dt * 8);
        var m = q.r; if (q.x < m) { q.x = m; q.vx = Math.abs(q.vx) * .4; } if (q.x > W - m) { q.x = W - m; q.vx = -Math.abs(q.vx) * .4; }
        if (q.y < m) { q.y = m; q.vy = Math.abs(q.vy) * .4; } if (q.y > H - m) { q.y = H - m; q.vy = -Math.abs(q.vy) * .4; }
        q.x += q.vx * dt; q.y += q.vy * dt;
      }
      if (ph[0] === 'burst') burstDone = true;
      for (var j = 0; j < MAX; j++) { var o = ps[j]; if (o && o.r > .5) { arr[j*3] = o.x; arr[j*3+1] = o.y; arr[j*3+2] = o.r; } else { arr[j*3] = -1e5; arr[j*3+1] = -1e5; arr[j*3+2] = 0; } }
      // курсор у формы: тянет её край к себе
      var dc = Math.hypot(mx - cx, my - cy), near = on && ph[0] === 'form' ? Math.max(0, Math.min(1, 1 - (dc - S * .17) / (S * .28))) : 0;
      pull += (near - pull) * Math.min(1, dt * 5);
      var dl2 = dc || 1, reach = S * .12 + Math.min(Math.max(dc - S * .17, 0), S * .1) * pull;
      var ux = (mx - cx) / dl2 * reach, uy = -(my - cy) / dl2 * reach;
      var tl = .5 + .06 * Math.sin(T * .3), cY = Math.cos(yaw), sY = Math.sin(yaw), cX = Math.cos(tl), sX = Math.sin(tl);
      var RM = [cY, 0, -sY,  -sY * sX, cX, -cY * sX,  sY * cX, sX, cY * cX];
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(U.R, W, H); gl.uniform3fv(U.P, arr); gl.uniform1i(U.N, ps.length);
      gl.uniform1f(U.DARK, html.classList.contains('light-theme') ? 0 : 1); gl.uniform1f(U.T, T);
      gl.uniform1f(U.BS, bs); gl.uniform1f(U.MO, mo); gl.uniformMatrix3fv(U.RM, false, new Float32Array(RM));
      gl.uniform4f(U.CU, ux, uy, 0, pull); gl.uniform1f(U.FL, fl);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      el.classList.add('is-ready');
      loop();
    }
    function loop() { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(draw); }
    if (window.IntersectionObserver) new IntersectionObserver(function (es) { visible = es[0].isIntersecting; loop(); }).observe(el);
    document.addEventListener('visibilitychange', function () { last = performance.now(); loop(); });
    window.__mercury = { setT: function (t) { tc = t; } };
    loop();
  }

  /* ---------------- год-табло ----------------
     Цифры года прокручиваются, как на табло: каждая встаёт на место с трёх цифр раньше,
     слева направо с задержкой 45 мс. Десктоп — при наведении на строку,
     телефон — когда карточка появилась и когда проходит через середину экрана. */
  function ticker(el) {
    if (el._yr) return el._yr;
    var y = el.textContent.trim(), strip = '';
    for (var r = 0; r < 2; r++) for (var n = 0; n < 10; n++) strip += '<span>' + n + '</span>';
    el.setAttribute('aria-label', y);
    el.innerHTML = '<span class="yr" aria-hidden="true">' + y.split('').map(function (d, k) {
      return '<span class="yr__d"><span class="yr__s" data-d="' + d + '" style="transition-delay:' + k * 45 + 'ms">' + strip + '</span></span>';
    }).join('') + '</span>';
    el._yr = $$('.yr__s', el); place(el._yr, 0, false);
    return el._yr;
  }
  function place(strips, back, anim) {
    strips.forEach(function (s) { s.classList.toggle('is-instant', !anim); s.style.transform = 'translateY(' + (-(+s.getAttribute('data-d') + 10 - back) * 5) + '%)'; });
  }
  function roll(el) { if (reduce) return; var s = ticker(el); place(s, 3, false); el.offsetHeight; place(s, 0, true); }

  /* ---------------- «Избранные проекты» ---------------- */
  function projects() {
    var list = $('.projects__list'); if (!list) return;
    // обе раскладки готовятся сразу, какая из них работает — решает ширина окна (CSS),
    // поэтому после поворота телефона или смены ширины окна всё продолжает работать
    var rows = $$('.prow', list), desk = function () { return innerWidth >= 768; };
    rows.forEach(function (r) { ticker($('.prow__year', r)); });
    {
      // десктоп: строки целиком (линия + текст) въезжают слева, по очереди сверху вниз
      rows.forEach(function (r, i) { r.classList.add('prow--rv'); r.style.setProperty('--row-d', (0.14 + i * 0.22).toFixed(2) + 's'); });
      if (mouse) rows.forEach(function (r) { r.addEventListener('mouseenter', function () { if (desk()) roll($('.prow__year', r)); }); });
      watchTop(list, function () { list.classList.add('is-in'); });
      if (mouse) preview(rows);
    }
    {
      // телефон: карточки — линия прочерчивается, следом по очереди название, год, тип, обложки
      rows.forEach(function (r) {
        r.classList.add('prow--card');
        var parts = [$('.prow__name', r), $('.prow__year', r), $('.prow__type', r)].concat($$('.prow__pics img', r));
        parts.forEach(function (el, k) { el.classList.add('prow__it'); el.style.setProperty('--it-d', (0.14 + k * 0.14).toFixed(2) + 's'); });
        var yr = $('.prow__year', r);
        if (!reduce) place(ticker(yr), 3, false);
        watchTop(r, function () { r.classList.add('is-in'); setTimeout(function () { roll(yr); }, 140 + 120); });
      });
      // карточка в середине экрана — год прокручивается ещё раз
      var cur = null, tk = false;
      function focus() {
        tk = false;
        var c0 = innerHeight * 0.45, c1 = innerHeight * 0.55, hit = null;
        if (desk()) return;
        rows.some(function (r) { var b = r.getBoundingClientRect(); if (b.top < c1 && b.bottom > c0) { hit = r; return true; } });
        if (hit !== cur) { cur = hit; if (hit && hit.classList.contains('is-in')) roll($('.prow__year', hit)); }
      }
      addEventListener('scroll', function () { if (!tk) { tk = true; requestAnimationFrame(focus); } }, { passive: true });
    }
  }
  // запуск, когда верх элемента дошёл до 82% высоты экрана (после ухода прелоадера)
  function watchTop(el, fn) {
    if (reduce) return fn();
    var done = false;
    function check() { if (done || !html.classList.contains('is-ready')) return; if (el.getBoundingClientRect().top < innerHeight * 0.82) { done = true; removeEventListener('scroll', check); fn(); } }
    addEventListener('scroll', check, { passive: true });
    ready.push(function () { setTimeout(check, $('#preloader') ? HERO_DELAY + 300 : 0); });
  }

  /* превью обложки у курсора (десктоп): окошко следует за мышью с инерцией и наклоном,
     внутри лента обложек — при переходе на соседнюю строку она прокручивается */
  function preview(rows) {
    var root = document.createElement('div');
    root.className = 'pv'; root.setAttribute('aria-hidden', 'true');
    root.innerHTML = '<div class="pv__frame"><div class="pv__strip">' + rows.map(function (r) {
      return '<div class="pv__slide"><img alt="" decoding="async" data-src="' + $('.prow__link', r).getAttribute('data-cover') + '"></div>';
    }).join('') + '</div></div>';
    (document.getElementById('sos-page') || document.body).appendChild(root);   // в Тильде стили сайта действуют внутри блока #sos-page
    var strip = $('.pv__strip', root), slides = $$('.pv__slide', root), loaded = false;
    var x = 0, y = 0, tx = 0, ty = 0, vx = 0, open = false, cur = -1, hideT = 0, raf = 0;
    function setIndex(i) { if (i === cur) return; cur = i; strip.style.transform = 'translate3d(0,' + (-100 * i) + '%,0)'; slides.forEach(function (s, k) { s.classList.toggle('is-active', k === i); }); }
    function loadAll() { if (loaded) return; loaded = true; $$('img', root).forEach(function (im) { im.src = im.getAttribute('data-src'); }); }
    // обложки грузим заранее, когда список подходит к экрану, — при наведении окошко сразу с картинкой
    if ('IntersectionObserver' in window) { var io = new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); loadAll(); } }, { rootMargin: '600px 0px' }); io.observe(rows[0]); }
    function show(i) {
      clearTimeout(hideT); hideT = 0;
      loadAll();
      if (!open) { x = tx; y = ty; strip.style.transition = 'none'; setIndex(i); strip.offsetHeight; strip.style.transition = ''; open = true; root.classList.add('is-open'); loop(); }
      else setIndex(i);
    }
    function hide() { if (hideT) return; hideT = setTimeout(function () { hideT = 0; open = false; root.classList.remove('is-open'); }, 140); }
    function loop() {
      cancelAnimationFrame(raf);
      var last = performance.now();
      // физика как IndexList на khasiyev: разные оси, tilt от скорости, lerp независим от FPS
      function lerpK(k, dtMs) { return 1 - Math.pow(1 - k, 60 * Math.min(64, Math.max(0, dtMs)) / 1000); }
      (function step(now) {
        var dtMs = Math.min(64, Math.max(0, now - last)); last = now;
        if (reduce) { x = tx; y = ty; vx = 0; }
        else {
          var lx = x;
          x += (tx - x) * lerpK(0.16, dtMs);
          y += (ty - y) * lerpK(0.13, dtMs);
          var vel = (x - lx) * (1000 / 60) / Math.max(1, dtMs);
          vx += (vel - vx) * lerpK(0.2, dtMs);
        }
        var targetTilt = reduce ? 0 : clamp(0.55 * vx, -12, 12);
        root._tilt = (root._tilt || 0) + (targetTilt - (root._tilt || 0)) * (reduce ? 1 : lerpK(0.11, dtMs));
        root.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) rotate(' + root._tilt.toFixed(2) + 'deg)';
        var settled = Math.abs(tx - x) < .2 && Math.abs(ty - y) < .2 && Math.abs(root._tilt) < .05;
        if (open || !settled) raf = requestAnimationFrame(step);
      })(last);
    }
    // строка под курсором: полоса во всю ширину списка
    var pend = false;
    function check() {
      pend = false;
      var hit = -1;
      if (innerWidth < 768) { if (open) hide(); return; }
      rows.forEach(function (r, i) { var b = r.getBoundingClientRect(); if (ty >= b.top && ty < b.bottom && tx >= b.left - 16 && tx <= b.right + 16) hit = i; });
      if (hit >= 0) show(hit); else if (open) hide();
    }
    function sched() { if (!pend) { pend = true; requestAnimationFrame(check); } }
    addEventListener('mousemove', function (e) { tx = e.clientX; ty = e.clientY; sched(); }, { passive: true });
    addEventListener('scroll', sched, { passive: true });
    document.addEventListener('mouseleave', function () { if (open) hide(); });
  }

  /* ---------------- фото в «Экспериментах» ----------------
     С мышью — фото приближается при наведении (CSS). На телефоне — пока карточка
     в средней полосе экрана; в ряду из двух правое — позже левого. */
  function labZoom() {
    if (mouse || reduce || calm) return;
    var items = $$('.lab__it'), tk = false;
    function update() {
      tk = false;
      var c0 = innerHeight * 0.32, c1 = innerHeight * 0.68;
      items.forEach(function (it) {
        var b = it.getBoundingClientRect(), mid = b.top + b.height / 2;
        var left = items.some(function (o) { if (o === it) return false; var q = o.getBoundingClientRect(); return Math.abs(q.top - b.top) < 12 && q.left < b.left; });
        it.style.setProperty('--pj-delay', left ? '.22s' : '0s');
        it.classList.toggle('is-near', it.classList.contains('is-in') && mid > c0 && mid < c1);
      });
    }
    addEventListener('scroll', function () { if (!tk) { tk = true; requestAnimationFrame(update); } }, { passive: true });
  }

  /* ---------------- переход между страницами: «подлистывание» ----------------
     Уход: по ссылке на другую страницу сайта снизу наезжает лист цвета фона, страница чуть уходит вверх,
     затем переход. Приход: лист уезжает вверх, содержимое поднимается на место. Прелоадер в этом случае
     не показывается — он только при первом открытии сайта. Признак перехода — sessionStorage 'sos-pt',
     класс html.pt-in ставят заранее <head> страницы или загрузчик в Тильде. */
  var PT_KEY = 'sos-pt', PT_OUT = 520, CASE_OUT = 950, turning = html.classList.contains('pt-in'), caseIn = html.classList.contains('pt-case');
  try { sessionStorage.removeItem(PT_KEY); sessionStorage.removeItem('sos-pt-title'); sessionStorage.removeItem('sos-pt-label'); } catch (e) {}
  if (caseIn) turning = true;
  /* следующий кейс скачиваем заранее — когда кнопка внизу показалась на экране или на неё навели:
     к концу движения листа страница уже на месте, и переход идёт одним движением */
  var pre = {};
  function prefetchCase(a) {
    var page = a.getAttribute('data-turn-page'), sha = window.__sosSha, repo = window.__sosRepo;
    if (!page || pre[page]) return pre[page];
    try { var l = document.createElement('link'); l.rel = 'prefetch'; l.href = a.href; document.head.appendChild(l); } catch (e) {}
    if (!sha || !repo || !window.fetch) return (pre[page] = Promise.resolve());
    return (pre[page] = fetch('https://raw.githubusercontent.com/' + repo + '/' + sha + '/pages/' + page + '.html')
      .then(function (r) { if (!r.ok) throw r.status; return r.text(); })
      .then(function (t) { try { sessionStorage.setItem('sos-pre:' + page, JSON.stringify({ sha: sha, t: t })); } catch (e) {} })
      .catch(function () { pre[page] = null; }));
  }
  function watchCaseLinks() {
    var links = $$('a[data-turn-page]');
    links.forEach(function (a) {
      ['pointerenter', 'focus', 'touchstart'].forEach(function (ev) { a.addEventListener(ev, function () { prefetchCase(a); }, { passive: true }); });
    });
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); prefetchCase(e.target); } }); }, { rootMargin: '0px 0px 800px 0px' });
      links.forEach(function (a) { io.observe(a); });
    }
  }
  /* Переход между кейсами («следующий / предыдущий проект»): снизу подкладывается лист с названием
     следующего кейса и протягивается вверх, к его началу. Название на листе стоит там же, где на первом экране
     следующего кейса, — после перехода страница продолжает картинку, лист просто растворяется. */
  function caseTurn(a, href) {
    var t = document.createElement('div');
    t.className = 'case-turn'; t.setAttribute('aria-hidden', 'true');
    t.innerHTML = '<div class="case-turn__in"><p class="case-turn__k">' + (a.getAttribute('data-turn-label') || '') + '</p>' +
      '<p class="case-turn__title"></p></div>';
    t.querySelector('.case-turn__title').textContent = a.getAttribute('data-turn-title') || '';
    (document.getElementById('sos-page') || document.body).appendChild(t);
    html.classList.add('pt-case-out');
    requestAnimationFrame(function () { requestAnimationFrame(function () { t.classList.add('is-on'); }); });
    try { sessionStorage.setItem(PT_KEY, 'case'); sessionStorage.setItem('sos-pt-title', a.getAttribute('data-turn-title') || ''); sessionStorage.setItem('sos-pt-label', a.getAttribute('data-turn-label') || ''); } catch (_) {}
    // уходим, когда лист закрыл экран и следующая страница скачана (ждём её не дольше 1,5 с сверх движения)
    var p = prefetchCase(a) || Promise.resolve(), t0 = Date.now(), gone = false;
    function go() { if (!gone) { gone = true; location.href = href; } }
    setTimeout(function () { p.then(go, go); setTimeout(go, 1500); }, CASE_OUT);
  }
  function pageTurn() {
    if (caseIn) {
      // пришли с листом: он уже закрывает экран с названием проекта и продолжает движение вверх — одним жестом
      scrollTo(0, 0);
      requestAnimationFrame(function () { requestAnimationFrame(function () { html.classList.add('pt-go'); }); });
      setTimeout(function () { html.classList.remove('pt-case', 'pt-go'); html.style.removeProperty('--turn-title'); html.style.removeProperty('--turn-k'); }, 1200);
    } else if (turning) {
      requestAnimationFrame(function () { requestAnimationFrame(function () { html.classList.add('pt-go'); }); });
      setTimeout(function () { html.classList.remove('pt-in', 'pt-go'); }, 1300);
    }
    watchCaseLinks();
    // «Назад» на странице «Скоро здесь»: пришли с сайта — возвращаемся туда же (и на то же место), иначе — к проектам
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[data-back]');
      if (!a || e.button || e.metaKey || e.ctrlKey) return;
      var ref = null; try { ref = document.referrer && new URL(document.referrer); } catch (_) {}
      if (!ref || ref.origin !== location.origin || history.length < 2) return;
      e.preventDefault();
      if (reduce) return history.back();
      try { sessionStorage.setItem(PT_KEY, '1'); } catch (_) {}
      html.classList.add('pt-out');
      setTimeout(function () { history.back(); }, PT_OUT);
    });
    if (reduce) return;
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href]');
      if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if ((a.target && a.target !== '_self') || a.hasAttribute('download')) return;
      var u = new URL(a.getAttribute('href'), location.href);
      if (u.origin !== location.origin || (u.pathname === location.pathname && u.search === location.search)) return;
      e.preventDefault();
      if (a.hasAttribute('data-turn-title')) return caseTurn(a, u.href);
      try { sessionStorage.setItem(PT_KEY, '1'); } catch (_) {}
      html.classList.add('pt-out');
      setTimeout(function () { location.href = u.href; }, PT_OUT);
    });
    // вернулись кнопкой «Назад» из кеша браузера — убираем лист
    addEventListener('pageshow', function (e) { if (e.persisted) { html.classList.remove('pt-out', 'pt-case-out'); $$('.case-turn').forEach(function (x) { x.remove(); }); } });
  }

  /* ---------------- «книга» кейсов: переход между кейсами без перезагрузки ----------------
     Все опубликованные кейсы лежат в странице шаблонами (<template data-case>), показан один.
     По ссылке на другой кейс (a[data-case]) снизу подкладывается лист с его названием; когда лист закрыл экран,
     под ним меняется содержимое, адрес становится …#кейс (кнопки «Назад/Вперёд» работают), лист уезжает вверх.
     Картинки следующего кейса скачиваются заранее — когда ссылка на него подходит к экрану или на неё навели. */
  function book() {
    var bk = $('.cs-book'); if (!bk) return;
    var pg = $('.cs-book__page', bk), main = $('main'), busy = false, TURN = 850;
    var tpl = function (s) { return /^[\w-]+$/.test(s || '') && $('template[data-case="' + s + '"]', bk); };
    var cur = function () { return pg.getAttribute('data-case'); };
    var hostCase = function () { var t = $$('template', bk).filter(function (x) { return x.getAttribute('data-url') === bk.getAttribute('data-host'); })[0]; return t ? t.getAttribute('data-case') : bk.getAttribute('data-default'); };
    var caseOfUrl = function () { var st = history.state && history.state.sosCase; if (tpl(st)) return st; var s = decodeURIComponent(location.hash.slice(1)); return tpl(s) ? s : hostCase(); };
    function preload(s) {
      var t = tpl(s); if (!t || t.__pre) return; t.__pre = 1;
      $$('img', t.content).slice(0, 4).forEach(function (im) {
        var i = new Image(); if (im.getAttribute('sizes')) i.sizes = im.getAttribute('sizes');
        if (im.getAttribute('srcset')) i.srcset = im.getAttribute('srcset'); i.src = im.getAttribute('src');
      });
    }
    function mount(s, shown) {
      var t = tpl(s); pg.innerHTML = ''; pg.appendChild(t.content.cloneNode(true)); pg.setAttribute('data-case', s);
      document.title = t.getAttribute('data-title');
      [caseMore, fitSamples, reveal, video, phoneLoop].forEach(function (f) { try { f(pg); } catch (e) { try { console.error('Shape of Sense: book', e); } catch (_) {} } }); watch();
      // после листа первый экран уже показан — его блоки сразу на месте, без повторного появления
      if (window.__sosSyncFloat) window.__sosSyncFloat();
      if (shown) $$('.rv', pg).forEach(function (el) { if (el.getBoundingClientRect().top < innerHeight) el.classList.add('is-in'); });
    }
    function top() { html.style.scrollBehavior = 'auto'; try { scrollTo({ top: 0, left: 0, behavior: 'instant' }); } catch (e) { scrollTo(0, 0); } html.style.scrollBehavior = ''; }
    function go(s, push) {
      var t = tpl(s); if (!t || busy || s === cur()) return;
      if (push) history.pushState({ sosCase: s }, '', t.getAttribute('data-url'));
      if (reduce) { mount(s); top(); return; }
      busy = true; preload(s);
      // лист = сам новый кейс: его первый экран (с той же вёрсткой, что после перехода) въезжает снизу поверх текущего
      var sh = document.createElement('div');
      sh.className = 'bk-sheet'; sh.setAttribute('aria-hidden', 'true');
      var m2 = document.createElement('main'); m2.className = main.className;
      var p2 = document.createElement('div'); p2.className = 'cs-book__page'; p2.setAttribute('data-case', s);
      p2.appendChild(t.content.cloneNode(true)); m2.appendChild(p2); sh.appendChild(m2);
      (document.getElementById('sos-page') || document.body).appendChild(sh);
      try { caseMore(p2); fitSamples(p2); } catch (e) {}
      if (window.__sosRoll) window.__sosRoll(p2, s);
      html.classList.add('bk-out');
      sh.offsetHeight;
      requestAnimationFrame(function () { sh.classList.add('is-on'); });
      var done = false, fin = function () {
        if (done) return; done = true;
        // лист встал на место: настоящий кейс — под ним, в той же точке; лист убирается незаметно
        html.classList.add('bk-swap'); html.classList.remove('bk-out');
        mount(s, true); top();
        sh.remove();
        requestAnimationFrame(function () { requestAnimationFrame(function () { html.classList.remove('bk-swap'); busy = false; if (caseOfUrl() !== cur()) go(caseOfUrl(), false); }); });
      };
      sh.addEventListener('transitionend', function (e) { if (e.target === sh) fin(); });
      setTimeout(fin, TURN + 400);
    }
    var seen = [];
    function watch() {
      $$('a[data-case]', pg).forEach(function (a) {
        if (seen.indexOf(a) >= 0) return; seen.push(a);
        ['pointerenter', 'focus', 'touchstart'].forEach(function (ev) { a.addEventListener(ev, function () { preload(a.getAttribute('data-case')); }, { passive: true }); });
        if ('IntersectionObserver' in window) { var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { io.disconnect(); preload(a.getAttribute('data-case')); } }, { rootMargin: '0px 0px 1200px 0px' }); io.observe(a); }
      });
    }
    // ссылки на кейсы — до общего обработчика переходов (он перезагрузил бы страницу)
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[data-case]');
      if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !tpl(a.getAttribute('data-case'))) return;
      e.preventDefault(); e.stopImmediatePropagation();
      var cs = a.getAttribute('data-case');
      if (!busy && cs !== cur() && a.closest('.uma-project__pager')) pin(a);
      go(cs, true);
    }, true);
    addEventListener('popstate', function () { go(caseOfUrl(), false); });
    try { history.replaceState({ sosCase: cur() }, ''); } catch (e) {}
    // плавающая навигация: при прокрутке вверх или вниз внизу экрана появляются кнопки соседних проектов,
    // через 1,8 с покоя прячутся; не показываются на первом экране и когда видна своя навигация внизу кейса
    var fl = document.createElement('div'); fl.className = 'bk-float'; fl.setAttribute('aria-hidden', 'true');
    var flIn = document.createElement('div'); flIn.className = 'uma-project bk-float__in'; fl.appendChild(flIn);
    (document.getElementById('sos-page') || document.body).appendChild(fl);
    var pagerSeen = false, flT = 0, pio = null;
    // «чистая» инверсия, как на постере: под буквами фон переводится в чёрно-белый с жёстким порогом и инвертируется —
    // на светлом буквы чёрные, на тёмном белые, граница смены резкая. Буквы — вырез (clip-path) из SVG-текста
    // поверх слоя с backdrop-filter. Где браузер этого не умеет, остаётся простая разница цветов (mix-blend).
    var inkN = 0, inkOK = window.CSS && CSS.supports && (CSS.supports('backdrop-filter', 'invert(1)') || CSS.supports('-webkit-backdrop-filter', 'invert(1)'));
    function inkify(root) {
      if (!inkOK) return;
      fl.classList.add('is-ink');
      $$('a, .uma-project__count', root).forEach(function (el) {
        var box = el.getBoundingClientRect(); if (!box.width) return;
        var cs = getComputedStyle(el), id = 'bkx' + (++inkN), NS = 'http://www.w3.org/2000/svg';
        var svg = document.createElementNS(NS, 'svg'); svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.style.position = 'absolute';
        var cp = document.createElementNS(NS, 'clipPath'); cp.setAttribute('id', id); svg.appendChild(cp);
        var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), t;
        while ((t = walker.nextNode())) {
          if (!t.nodeValue.trim()) continue;
          var r = document.createRange(); r.selectNodeContents(t); var rr = r.getBoundingClientRect(), pcs = getComputedStyle(t.parentNode);
          var tx = document.createElementNS(NS, 'text'); tx.textContent = t.nodeValue;
          // правая кнопка выключена вправо: текст привязан к правому краю (у стрелки) и при наборе растёт влево
          if (el.classList.contains('is-next')) { tx.setAttribute('x', rr.right - box.left); tx.setAttribute('text-anchor', 'end'); } else tx.setAttribute('x', rr.left - box.left); tx.setAttribute('y', rr.top - box.top + rr.height / 2); tx.setAttribute('dominant-baseline', 'central');
          tx.setAttribute('style', 'font-family:' + pcs.fontFamily + ';font-size:' + pcs.fontSize + ';font-weight:' + pcs.fontWeight + ';letter-spacing:' + pcs.letterSpacing + ';font-variant-numeric:' + pcs.fontVariantNumeric + ';font-feature-settings:' + pcs.fontFeatureSettings);
          cp.appendChild(tx);
        }
        $$('svg', el).forEach(function (ic) {
          var ir = ic.getBoundingClientRect(), x = ir.left - box.left, y = ir.top - box.top, w = ir.width, h = ir.height, up = !el.classList.contains('is-next');
          var pth = document.createElementNS(NS, 'path');
          pth.setAttribute('d', up ? ('M' + (x + w / 2) + ' ' + y + 'L' + (x + w) + ' ' + (y + h) + 'L' + x + ' ' + (y + h) + 'Z') : ('M' + x + ' ' + y + 'L' + (x + w) + ' ' + y + 'L' + (x + w / 2) + ' ' + (y + h) + 'Z'));
          cp.appendChild(pth);
        });
        var lay = document.createElement('span'); lay.className = 'bk-ink'; lay.style.clipPath = 'url(#' + id + ')'; lay.style.webkitClipPath = 'url(#' + id + ')';
        el.appendChild(svg); el.appendChild(lay);
      });
    }
    function floatClone(src) {
      var c = src.cloneNode(true); c.classList.remove('rv', 'is-in'); c.removeAttribute('aria-label'); c.style.visibility = '';
      if (!soonMode) $$('a', c).forEach(function (x) { x.setAttribute('tabindex', '-1'); });
      var w = document.createElement('div'); w.className = 'bk-roll'; w.appendChild(c); return w;
    }
    var rolledFor = null, soonMode = false, footSeen = false;
    // на «Скоро здесь» панель видна постоянно, пока на экран не пришёл подвал сайта
    function soonShow() { if (soonMode) fl.classList.toggle('is-on', !footSeen || hold); }
    var ftEl = $('.ft');
    if (ftEl && 'IntersectionObserver' in window) new IntersectionObserver(function (es) { footSeen = es[0].isIntersecting; soonShow(); }, { rootMargin: '0px 0px -4px 0px' }).observe(ftEl);
    function observe(src) {
      if (pio) pio.disconnect(); pagerSeen = false;
      if (src && 'IntersectionObserver' in window) { pio = new IntersectionObserver(function (es) { pagerSeen = es[0].isIntersecting; dock(); }); pio.observe(src); }
    }
    function syncFloat() {
      var src = $('.uma-project__pager', pg); docked = false; fl.classList.remove('is-dock');
      if (src) src.classList.remove('rv', 'is-in');   // кнопки страницы без «появления»: при стыковке они уже на месте
      // «Скоро здесь»: своих кнопок на странице нет — панель с кнопками стоит внизу постоянно
      soonMode = !!$('.uma-project--soon', pg);
      fl.setAttribute('aria-hidden', soonMode ? 'false' : 'true');
      if (rolledFor && rolledFor === cur()) { rolledFor = null; observe(src); if (soonMode) { $$('a', flIn).forEach(function (x) { x.removeAttribute('tabindex'); }); fl.classList.add('is-on'); } return; }
      rolledFor = null; flIn.innerHTML = '';
      if (!src) return;
      var w = floatClone(src); flIn.appendChild(w); inkify(w);
      observe(src);
      soonShow();
    }
    // смена подписей при переходе: новый текст набирается слева направо, перед ним бежит один случайный знак
    var GLYPH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', DIG = '0123456789';
    function texts(root) {
      var els = $$('clipPath text', root);
      if (!els.length) { var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), t; while ((t = w.nextNode())) if (t.nodeValue.trim()) els.push(t); }
      return els;
    }
    function scramble(root, prev) {
      var els = texts(root);
      var items = els.map(function (e, j) { var v = e.nodeType === 3 ? e.nodeValue : e.textContent, host = e.nodeType === 3 ? e.parentNode : e;
        return { e: e, v: v, num: !!(host.closest && host.closest('.uma-project__count')), was: prev && prev[j] }; });
      var T = 560, t0 = performance.now(), last = 0;
      function pick(ch) { if (/\d/.test(ch)) return DIG[Math.random() * 10 | 0]; if (/[A-Za-zА-Яа-яЁё]/.test(ch)) return GLYPH[Math.random() * GLYPH.length | 0]; return ch; }
      function set(it, str) { if (it.e.nodeType === 3) it.e.nodeValue = str; else it.e.textContent = str; }
      (function step(now) {
        var k = Math.min(1, (now - t0) / T);
        if (now - last > 45 || k === 1) {
          last = now;
          items.forEach(function (it) {
            // счётчик: меняется только цифра, которая отличается, нули и «/06» стоят на месте
            if (it.num) { var o = ''; for (var q = 0; q < it.v.length; q++) o += (k >= 0.85 || (it.was && it.was[q] === it.v[q]) || !/\d/.test(it.v[q])) ? it.v[q] : pick(it.v[q]); set(it, k === 1 ? it.v : o); return; }
            // готовая часть + 1 «бегущий» знак на месте курсора, дальше пусто — без лишнего шума
            var n = it.v.length, r = Math.floor(k * (n + 1)), out = it.v.slice(0, Math.min(r, n));
            if (r < n) out += pick(it.v[r]);
            set(it, k === 1 ? it.v : out);
          });
        }
        if (k < 1) requestAnimationFrame(step);
      })(t0);
    }
    function roll(src, s) {
      if (!src) return;
      var prev = texts(flIn).map(function (e) { return e.nodeType === 3 ? e.nodeValue : e.textContent; });
      var w = floatClone(src); flIn.innerHTML = ''; flIn.appendChild(w); inkify(w); rolledFor = s;
      if (!reduce) scramble(w, prev);
    }
    // переход по кнопке соседнего проекта: кнопки не уезжают вместе со страницей — с места нажатия плавно встают
    // к нижнему краю экрана, пока новый кейс въезжает листом, и после перехода ещё видны (прячутся через 3 с покоя)
    var hold = false, holdT = 0, HOLD = 3000;
    function anchorTop(root) { var x = $('a', root); return x ? x.getBoundingClientRect().top : 0; }
    function pin(a) {
      var src = a.closest('.uma-project__pager'); if (!src) return;
      clearTimeout(flT); clearTimeout(holdT); hold = true;
      if (!fl.contains(a)) {
        var d = anchorTop(src) - anchorTop(flIn);
        fl.style.transition = 'none'; fl.style.transform = 'translate3d(0,' + d + 'px,0)'; fl.offsetHeight;
        src.style.visibility = 'hidden';
        requestAnimationFrame(function () { fl.style.transition = 'transform ' + TURN + 'ms var(--m-turn)'; fl.style.transform = ''; });
        setTimeout(function () { fl.style.transition = ''; }, TURN + 50);
      }
      fl.classList.add('is-hold', 'is-on');
    }
    function release(ms) {
      clearTimeout(holdT);
      holdT = setTimeout(function () { hold = false; fl.classList.remove('is-hold'); if (soonMode) soonShow(); else fl.classList.remove('is-on'); }, ms);
    }
    // «стыковка»: внизу кейса плавающие кнопки и кнопки страницы — один элемент. Пока кнопки страницы ниже
    // плавающих, видны только плавающие; как только кнопки страницы доехали до их места — плавающие исчезают,
    // а на том же месте остаются кнопки страницы и дальше едут вместе со страницей
    var docked = false;
    function realPager() { return $('.uma-project__pager', pg); }
    function paint() {
      var src = realPager(); if (!src || soonMode) return;
      src.style.visibility = (fl.classList.contains('is-on') && !docked) ? 'hidden' : '';
    }
    // пока кнопки страницы уже видны, но ещё ниже места панели, панель не прячется по таймеру —
    // иначе внизу мелькали бы то одни, то другие кнопки
    function approaching() { return pagerSeen && !docked && !soonMode; }
    function idleHide() { if (approaching()) return; fl.classList.remove('is-on'); }
    function dock() {
      var src = realPager(); if (!src || soonMode || hold || busy) return;
      var was = docked, ra = anchorTop(src), fa = anchorTop(flIn);
      // «кнопки страницы подошли» считаем сами по месту на экране: при быстрой прокрутке наблюдатель
      // не успевает сообщить о пересечении, и панель оставалась висеть в футере
      pagerSeen = ra < innerHeight + 240;
      // с запасом в 3 px в обратную сторону: дрожание прокрутки (тачпад, инерция) не переключает туда-обратно
      docked = pagerSeen && (was ? ra <= fa + 3 : ra <= fa + 0.5);
      if (docked && !was) { fl.classList.add('is-dock'); fl.classList.remove('is-on'); clearTimeout(flT); }
      if (!docked && was) { fl.classList.add('is-on'); requestAnimationFrame(function () { fl.classList.remove('is-dock'); }); }
      if (approaching() && scrollY > innerHeight * 0.6) { clearTimeout(flT); if (!fl.classList.contains('is-on')) { fl.classList.add('is-dock', 'is-on'); requestAnimationFrame(function () { fl.classList.remove('is-dock'); }); } }
      paint();
    }
    if ('MutationObserver' in window) new MutationObserver(paint).observe(fl, { attributes: true, attributeFilter: ['class'] });
    var lastY = scrollY, rafD = 0;
    addEventListener('scroll', function () {
      var y = scrollY, moved = Math.abs(y - lastY) > 4; lastY = y;
      if (busy) return;
      if (!moved) { if (!soonMode && !hold) dock(); return; }
      if (soonMode) return;
      // после перехода кнопки держатся на экране, но как только человек начал листать новый кейс —
      // панель живёт по обычным правилам (иначе в коротком кейсе она не «стыковалась» с кнопками внизу)
      if (hold) { hold = false; clearTimeout(holdT); fl.classList.remove('is-hold'); }
      dock();
      var show = (y > innerHeight * 0.6 || fl.classList.contains('is-on')) && !docked;
      fl.classList.toggle('is-on', show);
      clearTimeout(flT); if (show) flT = setTimeout(idleHide, 1800);
      // ещё одна проверка в следующем кадре и по остановке прокрутки: после быстрого пролистывания
      // панель обязательно встаёт на место, даже если последнее событие пришло с опозданием
      if (!rafD) rafD = requestAnimationFrame(function () { rafD = 0; if (!busy && !soonMode && !hold) dock(); });
    }, { passive: true });
    addEventListener('scrollend', function () { if (!busy && !soonMode && !hold) dock(); });
    fl.addEventListener('pointerenter', function () { clearTimeout(flT); clearTimeout(holdT); });
    fl.addEventListener('pointerleave', function () { if (soonMode) return; if (hold) { release(HOLD); return; } flT = setTimeout(idleHide, 1200); });
    syncFloat(); window.__sosSyncFloat = function () { if (!hold) fl.classList.remove('is-on'); syncFloat(); if (hold) release(HOLD); };
    window.__sosRoll = function (p2, s) { if (hold) roll($('.uma-project__pager', p2), s); };
    watch();
  }

  /* ---------------- кейс: лист наезжает на первый экран ----------------
     Первый экран закреплён (position: sticky); пока лист его закрывает, он чуть уменьшается и темнеет. */
  function caseSheet() {
    var intro = $('.cs-intro'), inner = intro && $('.cs-intro__in', intro);
    if (!inner || reduce) return;
    var tick = false;
    function upd() {
      tick = false;
      var h = intro.offsetHeight || 1, p = Math.min(1, Math.max(0, scrollY / h));
      inner.style.transform = 'translate3d(0,' + (p * -6) + '%,0) scale(' + (1 - p * .06) + ')';
      inner.style.opacity = String(1 - p * .75);
    }
    addEventListener('scroll', function () { if (!tick) { tick = true; requestAnimationFrame(upd); } }, { passive: true });
    addEventListener('resize', upd); upd();
  }

  /* ---------------- индикатор прокрутки ----------------
     Системный ползунок скрыт. Вместо него — линия в 1 px у правого края в цвет текста темы:
     вверху страницы её почти не видно, при прокрутке она растёт сверху вниз — на долю пролистанного.
     На телефоне видна только во время прокрутки. */
  function scrollbar() {
    var bar = document.createElement('div'); bar.className = 'sbar'; bar.setAttribute('aria-hidden', 'true');
    var th = document.createElement('i'); th.className = 'sbar__t'; bar.appendChild(th);
    (document.getElementById('sos-page') || document.body).appendChild(bar); html.classList.add('has-sbar');
    var de = document.documentElement, raf = 0, t = 0;
    function upd() {
      raf = 0;
      var vh = innerHeight, max = Math.max(de.scrollHeight, document.body.scrollHeight) - vh;
      var p = max > 4 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
      th.style.transform = 'scaleY(' + Math.max(p, 2 / vh) + ')';
    }
    function req() { if (!raf) raf = requestAnimationFrame(upd); }
    addEventListener('scroll', function () { req(); bar.classList.add('is-act'); clearTimeout(t); t = setTimeout(function () { bar.classList.remove('is-act'); }, 1200); }, { passive: true });
    addEventListener('resize', req);
    if (window.ResizeObserver) new ResizeObserver(req).observe(document.body);
    upd();
  }

  /* ---------------- телефон с длинной карточкой ----------------
     ROSI: шапка и крошки стоят, блоки под ними проявляются и едут.
     «ADD TO BAG» лежит на низу стекла весь цикл.
     Ход после decode() и при смене размера: высота блоков минус видимая
     область под шапкой, чтобы низ карточки — и её кнопка — встал под плашку. */
  function phoneLoop(root) {
    if (reduce) return;
    $$('.uma-phone.is-loop', root || document).forEach(function (phone) {
      if (phone.__loop) return;
      if (phone.classList.contains('is-cascade')) { phoneCascade(phone); return; }
      var img = $('.uma-phone__reel img', phone);
      var screen = $('.uma-phone__screen', phone);
      var bar = $('.uma-phone__bar', phone);
      var barImg = bar ? $('img', bar) : null;
      var top = $('.uma-phone__top', phone);
      if (!img || !screen || !top || (bar && !barImg)) return;
      var ownHead = phone.classList.contains('has-head');
      phone.__loop = 1;
      function place() {
        if (!phone.isConnected) return;
        var s = screen.getBoundingClientRect();
        var h = top.getBoundingClientRect();
        var b = bar ? bar.getBoundingClientRect() : { top: s.bottom };
        var built = barImg ? barImg.getBoundingClientRect().height : 0;
        if (s.height < 2 || h.height < 1 || (barImg && built < 1)) return;
        phone.style.setProperty('--chrome', h.height.toFixed(2) + 'px');
        if (!img.complete || !img.naturalHeight || img.offsetWidth < 2) return;
        var imgH = img.getBoundingClientRect().height;
        if (imgH < 2) return;
        var visible = b.top - h.bottom;
        var dist = imgH - visible - built - (ownHead ? 0 : h.height);
        if (dist < 1) return;
        var next = dist.toFixed(2) + 'px';
        var prev = parseFloat(phone.style.getPropertyValue('--scroll-distance'));
        if (phone.classList.contains('is-play') && Math.abs(prev - dist) < 0.5) return;
        phone.style.setProperty('--scroll-distance', next);
        if (!phone.classList.contains('is-play')) {
          requestAnimationFrame(function () {
            if (phone.isConnected) phone.classList.add('is-play');
          });
          return;
        }
        phone.classList.remove('is-play');
        void img.offsetWidth;
        phone.classList.add('is-play');
      }
      function arm(el) {
        var go = function () { if (el.naturalHeight) place(); };
        if (el.decode) el.decode().then(go, go);
        if (el.complete && el.naturalHeight) go();
        else el.addEventListener('load', go);
      }
      arm(img); if (barImg) arm(barImg);
      addEventListener('resize', place);
      if (window.ResizeObserver) {
        var ro = new ResizeObserver(place);
        ro.observe(screen); ro.observe(img); if (barImg) ro.observe(barImg);
      }
    });
  }

  function phoneCascade(phone) {
    var reel = $('.uma-phone__reel', phone);
    var screen = $('.uma-phone__screen', phone);
    var top = $('.uma-phone__top', phone);
    var head = top ? $('img', top) : null;
    var bar = $('.uma-phone__bar img', phone);
    var blocks = reel ? $$('img', reel) : [];
    if (!reel || !screen || !top || !head || !blocks.length) return;
    phone.__loop = 1;
    function place() {
      if (!phone.isConnected) return;
      if (!head.complete || !head.naturalHeight || head.offsetWidth < 2) return;
      if (bar && (!bar.complete || !bar.naturalHeight || bar.offsetWidth < 2)) return;
      for (var i = 0; i < blocks.length; i++) {
        var im = blocks[i];
        if (!im.complete || !im.naturalHeight || im.offsetWidth < 2) return;
      }
      var sH = screen.getBoundingClientRect().height;
      var hH = top.getBoundingClientRect().height;
      if (sH < 2 || hH < 1) return;
      phone.style.setProperty('--chrome', hH.toFixed(2) + 'px');
      var contentH = 0;
      for (var j = 0; j < blocks.length; j++) contentH += blocks[j].getBoundingClientRect().height;
      var visible = sH - hH;
      var dist = contentH - visible;
      if (dist < 0) dist = 0;
      var next = dist.toFixed(2) + 'px';
      var prev = parseFloat(phone.style.getPropertyValue('--scroll-distance'));
      if (phone.classList.contains('is-play') && Math.abs(prev - dist) < 0.5) return;
      phone.style.setProperty('--scroll-distance', next);
      if (!phone.classList.contains('is-play')) {
        requestAnimationFrame(function () {
          if (phone.isConnected) phone.classList.add('is-play');
        });
        return;
      }
      phone.classList.remove('is-play');
      void reel.offsetWidth;
      phone.classList.add('is-play');
    }
    function arm(el) {
      var go = function () { if (el.naturalHeight) place(); };
      if (el.decode) el.decode().then(go, go);
      if (el.complete && el.naturalHeight) go();
      else el.addEventListener('load', go);
    }
    blocks.forEach(arm);
    arm(head);
    if (bar) arm(bar);
    addEventListener('resize', place);
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(place);
      ro.observe(screen);
      ro.observe(reel);
      blocks.forEach(function (im) { ro.observe(im); });
      ro.observe(head);
      if (bar) ro.observe(bar);
    }
  }

  /* ---------------- запуск ---------------- */
  function init() {
    window.__umaBoot = 1;   // для страховки в <head>: скрипт запустился
    // каждая часть — в своём try: сбой одного эффекта (старый браузер, нет API) не должен останавливать остальные,
    // а главное — не должен оставить прелоадер на экране и скрытые блоки
    function safe(fn, name) { try { fn(); } catch (e) { try { console.error('Shape of Sense:', name, e); } catch (_) {} } }
    // если прелоадер не отработал — показываем страницу как есть
    function rescue() {
      var pl = $('#preloader'); if (pl) pl.classList.add('is-gone');
      html.classList.add('is-docked', 'hero-in', 'is-ready');
      var q = ready; ready = []; q.forEach(function (f) { safe(f, 'ready'); });
    }
    // пришли переходом с другой страницы сайта — без прелоадера
    if (turning) { var pl0 = $('#preloader'); if (pl0) pl0.parentNode.removeChild(pl0); }
    safe(pageTurn, 'pageTurn');
    safe(caseSheet, 'caseSheet');
    safe(book, 'book');
    safe(scrollbar, 'scrollbar');
    safe(function () {
      // пришли по ссылке с якорем (/#projects) переходом — сразу к разделу, под листом
      // (и ещё раз после загрузки: браузер сам прыгает к якорю и не учитывает шапку и сдвиг листа)
      if (turning && location.hash) {
        var t = document.getElementById(decodeURIComponent(location.hash.slice(1)));
        if (t) {
          var toHash = function () {
            var hd = $('.hd'), m = $('main'), ty = 0;
            try { ty = new DOMMatrix(getComputedStyle(m).transform).m42 || 0; } catch (e) {}
            var y = t.getBoundingClientRect().top + scrollY - ty - (parseFloat(getComputedStyle(t).scrollMarginTop) || (hd ? hd.offsetHeight : 0));
            html.style.scrollBehavior = 'auto'; scrollTo(0, Math.max(0, y)); html.style.scrollBehavior = '';
          };
          toHash(); addEventListener('load', function () { requestAnimationFrame(toHash); });
          return;
        }
      }
      // после любого обновления — с самого верха страницы (браузер не восстанавливает прокрутку)
      scrollTo(0, 0); addEventListener('load', function () { scrollTo(0, 0); });
      addEventListener('pageshow', function (e) { if (e.persisted) scrollTo(0, 0); });
    }, 'scroll');
    safe(theme, 'theme'); safe(trail, 'trail'); safe(gallery, 'gallery'); safe(aside, 'aside');   /* стеклянная форма — mercury(), пока отключена */
    safe(video, 'video'); addEventListener('load', function () { safe(video, 'video'); });   // страховка: содержимое могло появиться позже
    safe(function () { phoneLoop(); }, 'phoneLoop');
    safe(projects, 'projects'); safe(labZoom, 'labZoom'); safe(caseMore, 'caseMore'); safe(fitSamples, 'fitSamples'); safe(reveal, 'reveal');
    var go = function () {
      safe(fillInit, 'fillInit');
      try { preloader(); } catch (e) { try { console.error('Shape of Sense: preloader', e); } catch (_) {} rescue(); }
    };
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(go, go); else go();
    // совсем без шрифтов и без ответа — не держим экран дольше 10 секунд
    setTimeout(function () { if (!html.classList.contains('is-ready')) rescue(); }, 10000);
    // пересборка строк заголовков при смене ширины
    var lw = innerWidth, rt = 0;
    addEventListener('resize', function () {
      if (innerWidth === lw) return; lw = innerWidth;
      clearTimeout(rt); rt = setTimeout(function () { fills.forEach(build); }, 200);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
