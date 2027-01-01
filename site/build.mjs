// Shape of Sense · сборка статического сайта без Тильды и без зависимостей.
// Запуск: node site/build.mjs  →  папка site/dist (её и заливать на хостинг).
// Тексты берутся из content/*.json, стили — site/styles, картинки — img/ и site/assets/.
import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

/* Если на устройстве включено «Уменьшение движения» (айфон: Настройки → Универсальный доступ → Движение):
   'soft' — спокойный режим: прелоадер, проявления, галерея есть, но без смещений и полётов (по умолчанию);
   'full' — настройку не учитывать, анимации как у всех;
   'off'  — движение выключено полностью. */
const MOTION_REDUCED = 'full';   // решение 2026-11-11: анимации одинаковые на всех устройствах

import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'site/dist');
const j = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const site = j('content/site.json');
const home = j('content/home.json');
// главная из админки: многострочные поля — одной строкой с переносами, якоря разделов — постоянные
{
  const L = (v) => (Array.isArray(v) ? v : String(v || '').split('\n'));
  home.hero.title = L(home.hero.title);
  home.hero.lead = Array.isArray(home.hero.lead) ? home.hero.lead : String(home.hero.lead || '').split(/\n\s*\n/).map(L);
  for (const k of ['lab', 'about', 'cta']) home[k].title = L(home[k].title);
  for (const s of home.services.items) s.text = L(s.text);
  for (const it of home.projects.items) if (!it.mobile) it.mobile = [it.mobile1, it.mobile2].filter(Boolean);
  Object.assign(home.projects, { anchor: 'projects' }); Object.assign(home.about, { anchor: 'about' }); Object.assign(home.cta, { anchor: 'contacts' });
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// логотип: название капсом, все слова одной плотности
const logo = '<b>' + esc(site.brand.toUpperCase()) + '</b>';
// типографика: короткие предлоги, союзы и местоимения не остаются в конце строки (неразрывный пробел
// после них), слова через дефис не рвутся. Применяется ко всем текстам при сборке — без скрипта на странице.
const GLUE = ['в','во','с','со','из','изо','к','ко','о','об','обо','от','ото','до','по','под','подо','про','на','за','над','надо',
  'через','сквозь','у','при','пред','предо','перед','передо','а','и','но','да','или','не','ни','бы','же','вы','мы','ты','он','она',
  'они','оно','я','то','все','что','кто','мой','свой','для','без','безо','ради','около','возле','вокруг','после','кроме','среди',
  'между','как','чем','ли','это','их','его','её','ее','наш','ваш','&amp;'];
const GLUE_RE = new RegExp('(^|[\\s(«"„>]|&nbsp;)(' + GLUE.join('|') + ') ', 'giu');
const typo = (s) => {
  let t = esc(s), prev;
  do { prev = t; t = t.replace(GLUE_RE, '$1$2&nbsp;'); } while (t !== prev);       // цепочки вроде «и в»
  t = t.replace(/([\p{L}\d]+(?:-[\p{L}\d]+)+)/gu, '<span class="nw">$1</span>');   // интернет-магазин, Санкт-Петербург
  t = t.replace(/ (—|–)/g, '&nbsp;$1');   // тире не начинает строку — остаётся в конце предыдущей
  return t;
};
const lines = (a) => (Array.isArray(a) ? a : [a]).map(typo).join('<br>');
const href = (h) => esc(String(h).replace('{email}', site.contacts.email));
// Адаптивные картинки: к каждому большому фото есть несколько ширин (tools/optimize-images.py делает их в img/opt,
// у картинок галереи — готовые -1200/-2400 в img/gallery). Браузер сам берёт ту, что нужна экрану, —
// телефон не качает 2400-пиксельный кадр.
const OPT = readdirSync(join(ROOT, 'img/opt'));
const variants = (src) => {
  let dir, stem;
  const g = src.match(/^(img\/[\w\/.-]+)\/(.+)-(\d+)\.webp$/);
  const t = src.match(/^site\/assets\/tilda\/(.+)\.(?:jpe?g|png)$/i);
  const u = src.match(/^(img\/[\w\/.-]+)\/([^\/]+?)\.(?:jpe?g|png|webp|avif|gif|tiff?)$/i);   // загруженный исходник: версии лежат рядом
  if (g) { dir = g[1]; stem = g[2]; } else if (t) { dir = 'img/opt'; stem = t[1]; } else if (u) { dir = u[1]; stem = u[2]; } else return null;
  const list = (dir === 'img/opt' ? OPT : readdirSync(join(ROOT, dir)))
    .map((f) => f.match(new RegExp('^' + stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '-(\\d+)\\.webp$')))
    .filter(Boolean).map((m) => ({ w: +m[1], path: `${dir}/${m[0]}` })).sort((a, b) => a.w - b.w);
  return list.length > 1 ? list : null;
};
const img = (src, alt = '', cls = '', eager = false, sizes = '100vw') => {
  const v = variants(src);
  const set = v ? ` srcset="${v.map((x) => `${esc(x.path)} ${x.w}w`).join(', ')}" sizes="${sizes}"` : '';
  const main = v ? (v.find((x) => x.w >= 960) || v[v.length - 1]).path : src;
  return `<img class="${cls}" src="${esc(main)}"${set} alt="${esc(alt)}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">`;
};
/* Рамка iPad Pro 13" (portrait). Один файл на десктопе и на телефоне.
   В сборке для Тильды tools/tilda-embed.mjs подменяет путь на
   https://cdn.jsdelivr.net/gh/UlyanaNechipor/uma_studio@<commit>/<path>
   Локальный site/dist отдаёт тот же относительный путь. */
const IPAD_FRAME = 'img/apple-ipadpro13-spacegrey-portrait.png';
function ipadMock(inner, extra = '') {
  return `<div class="ipad-mockup${extra}">` +
    `<div class="ipad-mockup__screen">${inner}</div>` +
    `<img class="ipad-mockup__frame" src="${esc(IPAD_FRAME)}" alt="" width="2960" height="1908" loading="lazy" decoding="async" draggable="false">` +
    `</div>`;
}
// подпись работы в «Лаборатории»: на телефоне — номер, название и тег («Название. Тег» делится по первой точке)
const LAB_M_ORDER = ['a1', 'd2', 'a2', 'c1', 'b', 'c2', 'd1'];
const labCap = (x) => {
  const i = String(x.cap).indexOf('. '), name = i < 0 ? x.cap : x.cap.slice(0, i), tag = i < 0 ? '' : x.cap.slice(i + 2);
  const n = LAB_M_ORDER.indexOf(x.d) + 1;
  return `<span class="lab__n">${n ? String(n).padStart(2, '0') : ''}</span><span class="lab__name">${typo(name)}</span>${tag ? `<span class="lab__dot">. </span><span class="lab__tag">${typo(tag)}</span>` : ''}`;
};
const btn = (b, kind = 'light') =>
  `<a class="btn btn--${kind}" href="${href(b.href)}">${esc(b.label)}</a>`;

// home — адрес главной: '' на самой главной (ссылки #раздел), '/' на страницах кейсов (ссылки /#раздел)
const headerHtml = (home = '') => `
<header class="hd">
  <canvas class="hd__trail" aria-hidden="true"></canvas>
  <a class="hd__logo" href="${home || './'}" aria-label="${esc(site.brand)} — на главную">${logo}</a>
  <nav class="hd__nav" aria-label="Разделы">
    ${site.nav.map((n) => `<a class="hd__link" href="${home}#${n.id}">${esc(n.label)}</a>`).join('\n    ')}
  </nav>
  <button class="hd__theme" type="button" aria-label="Светлая тема" data-theme-toggle>
    <span class="hd__ic" aria-hidden="true">
      <svg class="hd__moon" viewBox="0 0 24 24"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
      <svg class="hd__sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>
    </span>
  </button>
</header>`;

const h = home;
const hero = `
<section class="hero grid" aria-label="О студии">
  <p class="hero__lead ty-small" data-intro>${[].concat(h.hero.lead).map((sn) => [].concat(sn).map(typo).join(' <br class="hero__lb">')).join(' <br>')}</p>
  <h1 class="hero__title ty-h1" data-intro data-fill="load">${[].concat(h.hero.title).map(typo).join(' <br class="hero__br">')}</h1>
  <div class="hero__gallery hg" data-gallery aria-roledescription="галерея" aria-label="Проекты студии">
    <div class="hg__frame"><div class="hg__strip">
      ${h.hero.gallery.map((g, i) => `<figure class="hg__slide${i ? '' : ' is-active'}">${img(g.src, g.title, '', i === 0, '(min-width: 768px) 64vw, 100vw')}</figure>`).join('\n      ')}
    </div></div>
    <button type="button" class="hg__pause" aria-label="Пауза" aria-pressed="false">
      <svg class="hg__ic hg__ic--pause" viewBox="0 0 16 16" aria-hidden="true"><rect x="4" y="3" width="2" height="10" rx=".5"/><rect x="10" y="3" width="2" height="10" rx=".5"/></svg>
      <svg class="hg__ic hg__ic--play" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3.2v9.6c0 .4.4.6.7.4l7.4-4.8a.5.5 0 0 0 0-.8L5.7 2.8c-.3-.2-.7 0-.7.4z"/></svg>
    </button>
  </div>
  <div class="hero__aside" aria-hidden="true"><canvas class="hero__cv"></canvas></div>
</section>`;

const soon = j('content/soon.json');
/* ---------------- «книга» кейсов ----------------
   Опубликованные кейсы (у проекта на главной есть адрес) живут на одной странице — странице Роси.
   Переход между ними — без перезагрузки: лист подкладывается снизу, под ним меняется содержимое, адрес — #кейс.
   Ссылки на кейсы ведут на /project_page_rosi#<кейс>; старые адреса кейсов в Тильде тоже открывают эту книгу. */
// в книге — все проекты из «Избранных»; опубликованный (есть адрес и файл кейса) показывает кейс, остальные — «Скоро здесь»
const BOOK = h.projects.items.filter((p) => p.slug);
const isPub = (p) => !!(p.url && existsSync(join(ROOT, 'projects', p.slug + '.json')));
const BOOK_HOST = '/project_page';
const HOST_SLUG = (BOOK.find((p) => p.url === BOOK_HOST) || BOOK.find(isPub) || BOOK[0] || {}).slug;
const inBook = (slug) => BOOK.some((p) => p.slug === slug);
const bookUrl = (slug) => (slug === HOST_SLUG ? BOOK_HOST : BOOK_HOST + '#' + slug);
const projects = `
<section class="projects grid" id="${h.projects.anchor}">
  <p class="projects__label ty-small ty-grey">${typo(h.projects.label)}</p>
  <h2 class="projects__title ty-h2" data-fill>${typo(h.projects.title)}</h2>
  <ul class="projects__list">
    ${h.projects.items.map((p) => `<li class="prow">
      <a class="prow__link" href="${esc(inBook(p.slug) ? bookUrl(p.slug) : (p.url || soon.url))}" data-cover="${esc(p.cover)}">
        <span class="prow__name ty-name">${esc(p.name)}</span>
        <span class="prow__type ty-small ty-grey">${typo(p.type)}</span>
        <span class="prow__year ty-small ty-grey">${esc(p.year)}</span>
        <span class="prow__pics">${p.mobile.map((m) => img(m, '')).join('')}</span>
      </a>
    </li>`).join('\n    ')}
  </ul>
</section>`;

const lab = `
<section class="lab grid" aria-labelledby="lab-title">
  <h2 class="lab__title ty-h2" id="lab-title" data-fill>${lines(h.lab.title)}</h2>
  <p class="lab__lead ty-small ty-grey">${typo(h.lab.lead)}</p>
  <div class="lab__grid">
    ${[['a1', 'a2'], ['b'], ['c2', 'c1'], ['d1', 'd2']].map((col) => `<div class="lab__col">${col.map((k) => h.lab.images.find((x) => x.d === k)).map((x) => `
      <figure class="lab__it lab__it--${x.d} lab__it--m-${x.m}" style="--h:${x.h}">
        <div class="lab__ph">${img(x.src, '', '', false, x.m === 'wide' ? '(min-width: 768px) 25vw, 100vw' : '(min-width: 768px) 25vw, 50vw')}</div>
        <figcaption class="lab__cap ty-small ty-grey">${labCap(x)}</figcaption>
      </figure>`).join('')}
    </div>`).join('\n    ')}
  </div>
</section>`;

const about = `
<section class="about grid" id="${h.about.anchor}">
  <p class="about__label ty-small ty-grey">${typo(h.about.label)}</p>
  <h2 class="about__title ty-h2" data-fill>${lines(h.about.title)}</h2>
  <div class="about__photos">${h.about.photos.map((p) => img(p, '', '', false, '(min-width: 768px) 25vw, 50vw')).join('')}</div>
  <p class="about__lead ty-small ty-grey">${typo(h.about.lead)}</p>
  <div class="about__act">${btn(h.about.cta)}<a class="ty-small mail" href="mailto:${esc(site.contacts.email)}">${esc(site.contacts.email)}</a></div>
</section>`;

const services = `
<section class="services grid" aria-label="Услуги">
  ${h.services.items.map((s) => `<div class="svc">
    <h3 class="svc__title ty-small">${typo(s.title)}</h3>
    <p class="svc__text ty-small ty-grey">${s.text.map(typo).join('<br>')}</p>
  </div>`).join('\n  ')}
</section>`;

const cta = `
<section class="cta grid" id="${h.cta.anchor}">
  ${img(h.cta.image, '', 'cta__img', false, '(min-width: 768px) 24vw, 100vw')}
  <h2 class="cta__title ty-h2">${lines(h.cta.title)}</h2>
  <div class="cta__act">${btn(h.cta.primary)}${btn(h.cta.secondary, 'grey')}<a class="ty-small mail" href="mailto:${esc(site.contacts.email)}">${esc(site.contacts.email)}</a></div>
</section>`;

const c = site.contacts;
const footerHtml = (home = '') => `
<footer class="ft grid">
  <p class="ft__logo">${logo}</p>
  <p class="ft__made ty-small ty-grey">Made by ${esc(site.brand.toUpperCase())} ©${esc(site.footer.year)}</p>
  <nav class="ft__col" aria-label="Компания"><h2 class="ft__h">Компания</h2>
    ${site.nav.map((n) => `<a href="${home}#${n.id}">${esc(n.label)}</a>`).join('')}
    ${c.privacy ? `<a href="${esc(c.privacy)}">Политика конфиденциальности</a>` : '<span>Политика конфиденциальности</span>'}
  </nav>
  <div class="ft__col"><h2 class="ft__h">Контакты</h2>
    <span>${typo(c.city)}</span>
    <a href="mailto:${esc(c.email)}">Почта</a>
    ${c.telegram ? `<a href="${esc(c.telegram)}">Телеграм</a>` : '<span>Телеграм</span>'}
    <a href="tel:${esc(c.phone.replace(/[^\d+]/g, ''))}">${esc(c.phone)}</a>
  </div>

  <!-- телефон: ведомость в две колонки и знак SHAPE (of Sense) во всю ширину -->
  <div class="ftm">
    <p class="ftm__lock" aria-label="${esc(site.brand)}"><span class="ftm__shape" data-fit-w>SHAPE</span><span class="ftm__sense" data-fit-w="0.79">(of Sense)</span></p>
    <!-- первая строка: правовая информация | город; дальше — подпись серым, значение со 2-й колонки -->
    <div class="ftm__row is-head">${c.privacy ? `<a class="ftm__k" href="${esc(c.privacy)}">Правовая информация</a>` : '<span class="ftm__k">Правовая информация</span>'}<span class="ftm__v"><span class="ftm__city">г.&nbsp;${esc(c.city)}</span></span></div>
    <div class="ftm__row"><span class="ftm__k">Телефон</span><span class="ftm__v"><a href="tel:${esc(c.phone.replace(/[^\d+]/g, ''))}">${esc(c.phone)}</a></span></div>
    <div class="ftm__row"><span class="ftm__k">Почта</span><span class="ftm__v"><a href="mailto:${esc(c.email)}">${esc(c.email).replace('@', '@<wbr>')}</a></span></div>
    ${c.telegram ? `<div class="ftm__row"><span class="ftm__k">Телеграм</span><span class="ftm__v"><a href="${esc(c.telegram)}">${esc(c.telegram.replace(/\/+$/, '').split('/').pop())}</a></span></div>` : ''}
    ${c.instagram ? `<div class="ftm__row"><span class="ftm__k">Инстаграм</span><span class="ftm__v"><a href="${esc(c.instagram)}">${esc(c.instagram.replace(/\/+$/, '').split('/').pop())}</a></span></div>` : ''}
    <p class="ftm__meta"><span>Made by ${esc(site.brand)}</span><span>©${esc(site.footer.year)}</span></p>
  </div>
</footer>`;

const diag = readFileSync(join(ROOT, 'site/scripts/diag.js'), 'utf8');
/* Мета для поиска и соцсетей. path — адрес страницы без ведущей косой черты: по нему
   считаются canonical и og:url. Собирается только в автономной версии сайта: в Тильде свои
   canonical и og, и два набора в одной странице спорили бы друг с другом. */
const SITE_URL = (site.url || '').replace(/\/+$/, '');
const abs = (u) => (!u ? '' : /^https?:/.test(u) ? u : SITE_URL + '/' + String(u).replace(/^\/+/, ''));
const seoHead = ({ title, desc, path = '', image, jsonLd }) => {
  const url = abs(path);
  const img = abs(image || site.seo.ogImage);
  return [
    desc ? `<meta name="description" content="${esc(desc)}">` : '',
    url ? `<link rel="canonical" href="${esc(url)}">` : '',
    `<meta property="og:site_name" content="${esc(site.brand)}">`,
    `<meta property="og:locale" content="ru_RU">`,
    `<meta property="og:type" content="${path ? 'article' : 'website'}">`,
    `<meta property="og:title" content="${esc(title)}">`,
    desc ? `<meta property="og:description" content="${esc(desc)}">` : '',
    url ? `<meta property="og:url" content="${esc(url)}">` : '',
    img ? `<meta property="og:image" content="${esc(img)}">` : '',
    img ? `<meta property="og:image:width" content="1200">` : '',
    img ? `<meta property="og:image:height" content="630">` : '',
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${esc(title)}">`,
    desc ? `<meta name="twitter:description" content="${esc(desc)}">` : '',
    img ? `<meta name="twitter:image" content="${esc(img)}">` : '',
    jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>` : ''
  ].filter(Boolean).join('\n');
};

// каркас страницы: общий для главной и кейсов
const page = ({ title, css = [], main, home = '', fonts = '', desc = '', path = '', image = '', jsonLd = null }) => `<!doctype html>
<html lang="${site.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
${seoHead({ title, desc, path, image, jsonLd })}
<meta name="theme-color" content="${site.themes.dark.bg}">
<link rel="preload" href="site/assets/fonts/manrope-var.woff" as="font" type="font/woff" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Lora:ital@1&family=Forum&display=swap">
${[].concat(fonts).filter(Boolean).map((f) => `<link rel="stylesheet" href="${esc(f)}">\n`).join('')}<link rel="stylesheet" href="styles/tokens.css">
<link rel="stylesheet" href="styles/base.css">
${css.map((f) => `<link rel="stylesheet" href="styles/${f}.css">`).join('\n')}
<link rel="stylesheet" href="styles/motion.css">
<script>${diag}</script>
<script>if('scrollRestoration' in history)history.scrollRestoration='manual';try{if(localStorage.getItem('uma-theme')==='light')document.documentElement.classList.add('light-theme')}catch(e){}document.documentElement.classList.add('js');try{var pt=sessionStorage.getItem('sos-pt');if(pt)document.documentElement.classList.add(pt==='case'?'pt-case':'pt-in')}catch(e){}try{if(matchMedia('(prefers-reduced-motion: reduce)').matches&&'${MOTION_REDUCED}'!=='full')document.documentElement.classList.add('${MOTION_REDUCED}'==='off'?'rm-off':'rm')}catch(e){}setTimeout(function(){var h=document.documentElement;if(!window.__umaBoot||!h.classList.contains('is-ready'))h.classList.remove('js')},12000)</script>\n<noscript><style>.pl{display:none!important}</style></noscript>
</head>
<body>
${home ? '' : `<div class="pl" id="preloader" aria-hidden="true">
  <div class="pl__logo"><span class="pl__base">${logo}</span><span class="pl__ink">${logo}</span></div>
</div>`}
<canvas id="trail" aria-hidden="true"></canvas>
<canvas id="wipe" aria-hidden="true"></canvas>
${headerHtml(home)}
<main>
${main}
</main>
${footerHtml(home)}
<script src="scripts/site.js" defer></script>
</body>
</html>`;

const orgLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization', name: site.brand, url: SITE_URL + '/',
      email: site.contacts.email, telephone: site.contacts.phone,
      address: { '@type': 'PostalAddress', addressLocality: site.contacts.city, addressCountry: 'RU' },
      sameAs: [site.contacts.telegram, site.contacts.instagram].filter(Boolean)
    },
    { '@type': 'WebSite', name: site.brand, url: SITE_URL + '/', inLanguage: site.lang }
  ]
};
const html = page({ title: site.seo.title || site.brand, css: ['home'], desc: site.seo.description,
  path: '', image: site.seo.ogImage, jsonLd: orgLd,
  main: [hero, projects, lab, about, services, cta].join('\n') });

/* ---------------- страницы кейсов: projects/<slug>.json → <slug>.html ----------------
   Та же вёрстка, что собирает js/project-page.js в версии на Зеро-блоках, только готовым HTML.
   Картинка раздела: src (готовый файл из img/) или name → img/projects/<slug>/<name>-1200|2400.webp.
   Пока файла нет — плашка с подписью, что здесь будет. */
// абзац: строка; "" — пустая строка; { "h": "подзаголовок", "t": "текст" } — пункт с подзаголовком
const para = (t) => (t === '' ? '<p class="uma-project__spacer" aria-hidden="true"></p>'
  : typeof t === 'object' ? `<p class="uma-project__item"><span class="uma-project__sub">${typo(t.h)}</span>${String(t.t || '').split('\n').map(typo).join('<br>')}</p>`
  : `<p>${String(t).split('\n').map(typo).join('<br>')}</p>`);
// цвет текста на плашке палитры: тёмный на светлом, светлый на тёмном
const inkFor = (hex) => { const n = parseInt(hex.replace('#', ''), 16), r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#1a1514' : '#f2efea'; };
const pad2 = (n) => String(n).padStart(2, '0');
const arrowSvg = '<svg viewBox="0 0 10 8" aria-hidden="true"><path d="M5 0 10 8H0Z"/></svg>';   // маленький треугольник с острыми углами
const isClip = (src) => /\.mp4$/i.test(src || '');
/* Ролик вместо кадра: без панели плеера, без звука, по кругу.
   Адрес ставит video() в site.js — так же, как у обложки Black Sable. */
function mediaClip(src, alt, eager) {
  const lw = lightSrc(src);
  return `<video data-video muted loop playsinline autoplay disablepictureinpicture tabindex="-1"` +
    ` preload="${eager ? 'auto' : 'none'}"` +
    ` data-src="${esc(src)}"${lw ? ` data-src-webm="${esc(lw)}"` : ''}` +
    `${alt ? ` aria-label="${esc(alt)}"` : ''}></video>`;
}
function projectFigure(slug, im, cls = '', sizes = '(max-width: 1920px) 97vw, 1856px') {
  if (!im) return '';
  // clear — картинка с прозрачным фоном: на телефоне лежит на плашке; mscroll — на телефоне картинка шире экрана в N раз и листается вбок
  const c = 'uma-project__figure' + (cls ? ' ' + cls : '') + (im.clear ? ' is-clear' : '') + (im.mscroll ? ' is-scroll' : '') + (im.panel ? ' is-panel' + (im.panel === 'top' ? ' is-panel-top' : '') : '');   // panel — плашка и на десктопе (top — картинка уходит под нижний край)
  let src = im.src, w = im.w, hh = im.h;
  if (!src) {
    const base = `img/projects/${slug}/${im.name}`;
    if (existsSync(join(ROOT, base + '-1200.webp'))) src = base + '-1200.webp';
  }
  // своя картинка для телефона (m: {name, w, h}) — другая раскладка, тот же смысл
  const m = im.m && (im.m.src || existsSync(join(ROOT, `img/projects/${slug}/${im.m.name}-1200.webp`))) ? im.m : null;
  const vars = [];
  if (w && hh) vars.push(`--ar:${w} / ${hh}`);
  const mw = m ? m.w : w, mh = m ? m.h : hh;
  if (im.mscroll && mw && mh) vars.push(`--ar-m:${+(mw / im.mscroll).toFixed(2)} / ${mh}`, `--ms:${im.mscroll}`, `--ar-s:${mw} / ${mh}`);
  else if (m) vars.push(`--ar-m:${m.w} / ${m.h}`);
  const ratio = vars.length ? ` style="${vars.join(';')}"` : '';
  const cap = im.cap ? `<figcaption class="uma-project__cap">${typo(im.cap)}</figcaption>` : '';
  if (!src) return `<figure class="${c} is-empty"${ratio}${im.cap ? '' : ` data-label="${esc(im.alt)}"`}>${cap}</figure>`;
  if (isClip(src)) return `<figure class="${c}"${ratio}>${mediaClip(src, im.alt, /uma-project__cover/.test(c))}${cap}</figure>`;
  let pic = img(src, im.alt, '', /uma-project__cover/.test(c), sizes);
  if (m) {
    const v = variants(m.src || `img/projects/${slug}/${m.name}-1200.webp`) || [{ path: m.src, w: m.w }];
    pic = `<picture><source media="(max-width: 767px)" srcset="${v.map((x) => `${esc(x.path)} ${x.w}w`).join(', ')}" sizes="100vw">${pic}</picture>`;
  }
  if (im.dark) {   // два варианта: светлая тема — основной, тёмная — свой; показывается тот, что под тему сайта
    let dp = img(im.dark.src, im.alt, 'tv-d', false, sizes);
    if (im.dark.m) { const v = variants(im.dark.m) || [{ path: im.dark.m, w: 1200 }];
      dp = `<picture class="tv-d"><source media="(max-width: 767px)" srcset="${v.map((x) => `${esc(x.path)} ${x.w}w`).join(', ')}" sizes="100vw">${dp}</picture>`; }
    pic = pic.replace(/^<picture>/, '<picture class="tv-l">').replace(/^<img class="/, '<img class="tv-l ');
    return `<figure class="${c}"${ratio}>${pic}${dp}${cap}</figure>`;
  }
  // экран планшета: тот же PNG-корпус, что у блока screens (класс .uma-project__desk задаёт долю плашки)
  if (im.frame || /\bis-frame\b/.test(c)) pic = ipadMock(pic, im.frame ? ' uma-project__desk' : '');
  return `<figure class="${c}"${ratio}>${pic}${cap}</figure>`;
}
/* Живой мокап: рамка телефона, внутри — снимок экрана.
   loop — длинная карточка. Каскад ROSI: шапка и крошки стоят, блоки
   (галерея, описание, низ) проявляются и едут. Ход считает phoneLoop.
   Картинки без loading=lazy, адрес с ?v= по содержимому, как у остальных кадров. */
function phoneStill(src, alt, cls) {
  return `<img class="${cls}" src="${esc(src)}" alt="${esc(alt)}" decoding="async">`;
}
function phoneMock(slug, sc, label = '') {
  if (!sc) return '';
  const screenImg = () => img(sc.src, sc.alt, '', false, '(max-width: 767px) 56vw, 20vw');
  const btns = ['is-l b1', 'is-l b2', 'is-l b3', 'is-r b4'].map((c) => `<span class="uma-phone__btn ${c}"></span>`).join('');
  let phoneCls = 'uma-phone', data = '', inner;
  if (sc.loop && sc.headSrc && sc.blocks && sc.blocks.length) {
    phoneCls += ' is-loop is-cascade';
    inner = `<div class="uma-phone__reel">${sc.blocks.map((src) => phoneStill(src, '', 'uma-phone__block')).join('')}</div>` +
      `<div class="uma-phone__top" aria-hidden="true">${phoneStill(sc.headSrc, '', '')}</div>` +
      `<div class="uma-phone__veil" aria-hidden="true"></div>` +
      (sc.bar ? `<div class="uma-phone__bar" aria-hidden="true">${phoneStill(sc.bar, '', '')}</div>` : '');
  } else if (sc.loop && sc.src && sc.w && sc.h) {
    const head = sc.head || 0;
    phoneCls += ' is-loop';
    data = ` style="--iw:${sc.w};--head:${head}${sc.dur ? `;--dur:${sc.dur}s` : ''}"`;
    // headImage без blocks — шапка отдельной картинкой над лентой (у ленты своей шапки нет)
    if (sc.headTop) phoneCls += ' has-head';
    inner = `<div class="uma-phone__reel">${screenImg()}</div>` +
      `<div class="uma-phone__top" aria-hidden="true">${img(sc.headTop || sc.src, '', '', false, '(max-width: 767px) 56vw, 20vw')}</div>` +
      (sc.bar ? `<div class="uma-phone__bar" aria-hidden="true">${img(sc.bar, '', '', false, '(max-width: 767px) 56vw, 20vw')}</div>` : '');
  } else {
    inner = sc.video
      ? `<video data-video muted loop playsinline autoplay preload="none"${sc.poster ? ` poster="${esc(sc.poster)}"` : ''}` +
        ` data-src="${esc(sc.video)}"${lightSrc(sc.video) ? ` data-src-webm="${esc(lightSrc(sc.video))}"` : ''}` +
        `${sc.alt ? ` aria-label="${esc(sc.alt)}"` : ''}></video>`
      : screenImg();
  }
  const island = '<span class="uma-phone__island"></span>';
  /* Каскад: стекло, плашка и шапка в одном слое, который режется по внутреннему радиусу.
     Иначе прямоугольный фон плашки рисуется поверх скругления корпуса. */
  const screenInner = phoneCls.includes('is-cascade')
    ? `<div class="uma-phone__glass">${inner}${island}</div>`
    : `${inner}${island}`;
  return `<div class="${phoneCls}"${data}>${btns}<div class="uma-phone__screen">${screenInner}</div>` +
    (label ? `<p class="uma-phone__cap">${typo(label)}</p>` : '') + '</div>';
}
// «Подробнее»: на телефоне длинный текст свёрнут, кнопка раскрывает его (на десктопе кнопки нет, текст целиком)
// текст кейса на телефоне виден целиком: сворачивания под «+» на сайте больше нет
const turnAttr = (x, label) => (x.slug && inBook(x.slug) ? `data-case="${esc(x.slug)}" data-turn-title="${esc(x.title)}" data-turn-label="${esc(label)}"` : x.url && x.url !== '#' && x.url !== soon.url ? `data-turn-title="${esc(x.title)}" data-turn-label="${esc(label)}" data-turn-page="${esc(x.title.toLowerCase().replace(/\s+/g, '-'))}"` : '');
/* Видео-обложка кейса: во всю ширину экрана, без звука, по кругу.
   Файл подгружается, только когда блок подходит к экрану (см. video() в site.js), до этого виден постер. */
// путь к лёгкой версии ролика, если она собрана рядом (tools/video.py)
function lightSrc(u) {
  if (!u) return '';
  const w = String(u).replace(/\.mp4$/, '.webm');
  return w !== u && existsSync(join(ROOT, w)) ? w : '';
}
function projectVideo(v) {
  if (!v || !v.src) return '';
  const ratio = v.w && v.h ? ` style="aspect-ratio:${v.w} / ${v.h}"` : '';
  // лёгкая версия VP9 рядом с mp4 (её делает tools/video.py): весит примерно вдвое меньше,
  // подставляется скриптом, если браузер её понимает
  const lw = lightSrc(v.src), lm = lightSrc(v.mobile);
  return `<figure class="uma-project__video${v.mobile ? ' has-m' : ''}"${ratio}>` +
    // ролик-обложка стоит на первом экране, поэтому грузится сразу вместе со страницей
    `<video data-video muted loop playsinline autoplay preload="auto"${v.poster ? ` poster="${esc(v.poster)}"` : ''}` +
    ` data-src="${esc(v.src)}"${v.mobile ? ` data-src-m="${esc(v.mobile)}"` : ''}` +
    `${lw ? ` data-src-webm="${esc(lw)}"` : ''}${lm ? ` data-src-m-webm="${esc(lm)}"` : ''}` +
    `${v.mobilePoster ? ` data-poster-m="${esc(v.mobilePoster)}"` : ''}` +
    `${v.alt ? ` aria-label="${esc(v.alt)}"` : ''}></video></figure>`;
}
function projectPage(d) {
  const s = d.slug;
  const coverHero = !!(d.cover && d.cover.hero && !d.video);
  let m = `<article class="uma-project${d.video ? ' is-video' : ''}${coverHero ? ' is-cover-hero' : ''}${d.heads === 'right' ? ' is-heads-right' : ''}" aria-labelledby="uma-project-title">`;
  if (d.video) m += projectVideo(d.video);
  // обложка перед заголовком: название проекта всегда под cover (не над ним)
  if (d.cover && !d.video) m += projectFigure(s, { src: d.cover.src, name: d.cover.image, w: d.cover.w, h: d.cover.h, alt: d.cover.alt, m: d.cover.m }, 'uma-project__cover');
  m += `<header class="uma-project__top"><div class="uma-project__left"><h1 class="uma-project__title" id="uma-project-title">${esc(d.title)}</h1>` +
    (d.back && d.heads !== 'right' ? `<a class="uma-project__back" href="${esc(d.back.url)}">${esc(d.back.label)}</a>` : '') + '</div><div class="uma-project__meta">' +
    (d.meta || []).map((g) => `<dl class="uma-project__meta-group"><dt>${esc(g.title)}</dt>${g.items.map((i) => `<dd>${typo(i)}</dd>`).join('')}</dl>`).join('') +
    '</div></header>';
  if (d.intro) m += `<section class="uma-project__intro"><div class="uma-project__lead">${d.intro.lead.map(para).join('')}</div><div class="uma-project__cols">` +
    // одна колонка текста во вступлении (вторая пустая) — встаёт по правилу одиночного текста: с 10-й или 11-й колонки
    (d.intro.columns.filter((c) => c.length).length === 1
      ? d.intro.columns.filter((c) => c.length).map((col) => `<div class="uma-project__col is-single at-${d.intro.at || 10}">${col.map(para).join('')}</div>`).join('')
      : d.intro.columns.map((col) => `<div class="uma-project__col">${col.map(para).join('')}</div>`).join('')) + '</div>' +
    '</section>';
  const total = (d.sections || []).filter((x) => x.title).length; let num = 0;
  for (const sec of d.sections || []) {
    // две картинки рядом, без заголовка и текста
    // пара — половина ширины: не качаем полноэкранный 2400/3600w (иначе reveal на Kara Fox и др. подвисает)
    if (sec.layout === 'pair') { m += `<section class="uma-project__pair${sec.gap ? ' is-gap' : ''}">${(sec.images || []).map((im) => projectFigure(s, im, '', '(max-width: 767px) 100vw, (max-width: 1920px) 48vw, 928px')).join('')}</section>`; continue; }
    // кадр во всю ширину контента (span — на сколько колонок из 12, по умолчанию на все)
    if (sec.layout === 'shot') {
      const st = [sec.crop ? `--crop:${sec.crop}` : '', sec.cropM ? `--crop-m:${sec.cropM}` : '',
        sec.span ? `--span:${sec.span}` : '', sec.from ? `--from:${sec.from}` : ''].filter(Boolean);
      m += `<section class="uma-project__shot"${st.length ? ` style="${st.join(';')}"` : ''}>${projectFigure(s, sec.image)}</section>`; continue;
    }
    // ряд кадров: два или три в строку
    if (sec.layout === 'row') {
      const card = (im) => {
        if (!im.num && !im.title && !im.text) return projectFigure(s, im);
        // У ROSI в «Наша роль» нет фото. Пустую рамку не рисуем — у Black Sable
        // и Kara Fox в этой ленте остаются только карточки с кадром.
        const fig = im.src || s !== 'rosi' ? projectFigure(s, im) : '';
        return `<article class="uma-project__card">${fig}` +
          `<p class="uma-project__card-h">${im.num ? `<span class="uma-project__card-n">${esc(im.num)}</span>` : ''}` +
          `<span class="uma-project__card-t">${typo(im.title || '')}</span></p>` +
          (im.text ? `<p class="uma-project__card-x">${typo(im.text)}</p>` : '') + '</article>';
      };
      // at-7 = лента «Наша роль»: общий компонент .uma-project__roles (scroll-snap), без кейс-стилей
      const roles = +sec.at === 7 ? ' uma-project__roles' : '';
      m += `<section class="uma-project__row${roles}${sec.at ? ' at-' + sec.at : ''}" style="--n:${sec.images.length}">` +
        sec.images.map(card).join('') + '</section>'; continue;
    }
    // живой мокап: внутри телефона прокручивается макет, рядом кадр кампейна
    if (sec.layout === 'mockup') {
      m += `<section class="uma-project__mock is-${sec.side}"><div class="uma-project__cell">` +
        phoneMock(s, sec.screen, sec.label) + '</div>' + projectFigure(s, sec.image) + '</section>'; continue;
    }
    // два экрана десктопной версии рядом
    if (sec.layout === 'showcase') {
      const frame = (im, i) => {
        const inner = im.video
          ? `<video data-video muted loop playsinline autoplay preload="none"` +
            `${im.poster ? ` poster="${esc(im.poster)}"` : ''} data-src="${esc(im.video)}"${im.alt ? ` aria-label="${esc(im.alt)}"` : ''}></video>`
          : img(im.src, im.alt, '', false, '(max-width: 767px) 40vw, 24vw');
        return `<figure class="uma-project__figure is-frame is-s${i + 1}">${ipadMock(inner)}</figure>`;
      };
      m += '<section class="uma-project__show">' + sec.screens.map(frame).join('') +
        sec.phones.map((sc, i) => phoneMock(s, sc).replace('class="uma-phone"', `class="uma-phone is-p${i + 1}"`)).join('') +
        '</section>'; continue;
    }
    if (sec.layout === 'screens') {
      m += `<section class="uma-project__screens">` + sec.images.map((im) => (im.video
        ? `<figure class="uma-project__figure is-frame">` +
          ipadMock(`<video data-video muted loop playsinline autoplay preload="none"${im.poster ? ` poster="${esc(im.poster)}"` : ''}` +
          ` data-src="${esc(im.video)}"${lightSrc(im.video) ? ` data-src-webm="${esc(lightSrc(im.video))}"` : ''}` +
          `${im.alt ? ` aria-label="${esc(im.alt)}"` : ''}></video>`) + `</figure>`
        : projectFigure(s, im, im.baked ? 'is-baked' : 'is-frame'))).join('') + '</section>'; continue;
    }
    // телефоны в ряд на подложке (мобилка и десктоп — одна тройка)
    if (sec.layout === 'phones') {
      m += `<section class="uma-project__phones" style="--n:${(sec.screens || []).length}">${(sec.screens || []).map((sc) => phoneMock(s, sc)).join('')}</section>`;
      continue;
    }
    // ролик внутри кейса
    if (sec.layout === 'clip') {
      const st = [sec.crop ? `--crop:${sec.crop}` : '', sec.cropM ? `--crop-m:${sec.cropM}` : ''].filter(Boolean);
      m += `<section class="uma-project__clip"${st.length ? ` style="${st.join(';')}"` : ''}>${projectVideo(sec.video)}</section>`; continue;
    }
    const gap = sec.gap ? ` style="--up-pgap:${sec.gap}px"` : '';
    num++;
    // на телефоне: у шрифтов описания собраны под образцами в один текст (вместе с текстом раздела) и свёрнуты под «Подробнее»;
    // mobileText — подпись, которая есть только на телефоне
    const fontsM = sec.fonts && sec.fonts.some((f) => !f.sample);
    const mText = fontsM ? [].concat(...(sec.columns || []), ...sec.fonts.filter((f) => !f.sample).map((f) => [{ h: f.label || f.name, t: f.text || '' }]))
      : (!sec.columns && sec.mobileText ? sec.mobileText : null);
    const cls = 'uma-project__section' + (sec.palette ? ' is-palette' : '') + (fontsM ? ' is-fonts' : '');
    m += `<section class="${cls}"><div class="uma-project__head"><h2 class="uma-project__h2">${typo(sec.title)}</h2>` +
      (!sec.columns ? '' : sec.layout === 'split'
        ? `<div class="uma-project__cols${fontsM ? ' is-d-only' : ''}"${gap}>${sec.columns.map((col) => `<div class="uma-project__col">${col.map(para).join('')}</div>`).join('')}</div>`
        : `<div class="uma-project__aside at-${sec.at || 10}${fontsM ? ' is-d-only' : ''}"${gap}>${sec.columns[0].map(para).join('')}</div>`) +   // at: 10 — средний текст, 11 — мало текста
      (mText ? `<div class="uma-project__aside is-m-only">${mText.map(para).join('')}</div>` : '') +
      '</div>';
    // палитра: плашки с HEX и «Aa»
    // палитра: у цветов с названием — квадрат в рамке: (01), название, HEX (рамка держит светлые цвета на светлой теме)
    if (sec.palette && sec.palette.some((c) => c.name)) m += `<ul class="uma-project__palette is-framed" style="--n:${sec.palette.length}${sec.paletteFont ? `;font-family:'${esc(sec.paletteFont)}',var(--f-sans)` : ''}">` +
      sec.palette.map((c, i) => `<li><span class="uma-project__sw" style="background:${esc(c.hex)};color:${esc(c.ink || inkFor(c.hex))}"><span>(${pad2(i + 1)})</span><b>${esc(c.name)}</b><span>HEX ${esc(c.hex.toUpperCase())}</span></span></li>`).join('') + '</ul>';
    else if (sec.palette) m += `<ul class="uma-project__palette${sec.palette.length === 3 ? ' is-3' : ''}" style="--n:${sec.palette.length}${sec.paletteFont ? `;font-family:'${esc(sec.paletteFont)}',var(--f-sans)` : ''}">` + sec.palette.map((c) => { const hex = c.hex || c;
      return `<li style="background:${esc(hex)};color:${esc(c.ink || inkFor(hex))}"><span class="uma-project__hex"><b>HEX</b> ${esc(hex.toUpperCase())}</span><span class="uma-project__aa" aria-hidden="true">Aa</span></li>`; }).join('') + '</ul>';
    // шрифты: название крупно самим шрифтом, справа — роль и описание
    // образец «Aa Bb Cc» во всю ширину своим шрифтом и цветом, над ним — название
    if (sec.fonts) m += '<div class="uma-project__fonts">' + sec.fonts.map((f) => f.sample
      ? `<div class="uma-project__font is-sample"><p class="uma-project__font-name">${esc(f.name)}</p><p class="uma-project__sample" aria-hidden="true" style="font-family:'${esc(f.family || f.name)}',${f.serif ? 'Georgia,serif' : 'Arial,sans-serif'};font-weight:${+f.weight || 400}${f.color ? ';color:' + esc(f.color) : ''}">${f.sample.split(' ').map((x) => `<span>${esc(x)}</span>`).join('')}</p></div>`
      : `<div class="uma-project__font"><p class="uma-project__font-name is-m-only">${esc(f.name)}</p><p class="uma-project__sample-m is-m-only" aria-hidden="true" style="font-family:'${esc(f.family || f.name)}',${f.serif ? 'Georgia,serif' : 'Arial,sans-serif'}${f.weight ? ';font-weight:' + +f.weight : ''}${f.color ? ';color:' + esc(f.color) : ''}">Aa Bb Cc</p><p class="uma-project__specimen" style="font-family:'${esc(f.family || f.name)}',${f.serif ? 'Georgia,serif' : 'Arial,sans-serif'}${f.weight ? ';font-weight:' + +f.weight : ''}${f.color ? ';color:' + esc(f.color) : ''}${f.size ? ';--fs:' + +f.size : ''}">${esc(f.name)}</p>` +
      `<div class="uma-project__font-info"><p class="uma-project__sub">${typo(f.label || '')}</p><p>${typo(f.text || '')}</p></div></div>`).join('') + '</div>';
    // цифры проекта: крупное значение кеглем H2 и подпись — по 3 колонки сетки, сверху линия
    if (sec.facts) m += '<ul class="uma-project__facts">' + sec.facts.map((f) => `<li><b class="uma-project__fact-v">${typo(f.value)}</b><span class="uma-project__fact-l">${typo(f.label || '')}</span></li>`).join('') + '</ul>';
    m += projectFigure(s, sec.image) + projectFigure(s, sec.after) + '</section>';
  }
  const p = d.pagination;
  for (const x of p ? [p.prev, p.next] : []) if (x && (!x.url || x.url === '#')) x.url = soon.url;   // кейса ещё нет — «Скоро здесь»
  if (p) m += '<nav class="uma-project__pager" aria-label="Другие проекты">' +
    (p.prev ? `<a class="is-prev" href="${esc(p.prev.url)}" rel="prev" ${turnAttr(p.prev, 'Предыдущий проект')}>${arrowSvg}${esc(p.prev.title)}</a>` : '<span></span>') +
    `<div class="uma-project__count" aria-label="Проект ${p.index} из ${p.total}">${pad2(p.index)}/<span>${pad2(p.total)}</span></div>` +
    (p.next ? `<a class="is-next" href="${esc(p.next.url)}" rel="next" ${turnAttr(p.next, 'Следующий проект')}>${esc(p.next.title)}${arrowSvg}</a>` : '<span></span>') + '</nav>';
  return m + '</article>';
}
/* ---------------- кейс, версия 2: «Индекс» + наезжающий лист (как у Locomotive) ----------------
   Первый экран кейса закреплён; лист с обложкой и содержимым наезжает на него при прокрутке.
   Всё стоит на сетке главной: поле | 568 | 190 | 186 | остаток — линии A «Проекты», B «О нас», C «Контакты». */

/* ---------------- кейс из админки → внутренняя структура ----------------
   Файл кейса (projects/<slug>.json) хранит только содержание: тексты одним полем, картинки путями,
   раскладку — выбором из дизайн-системы. Пропорции и прозрачность картинок берутся из img/meta.json
   (его пишет tools/images.py), соседние кейсы и «назад к проектам» — из порядка проектов на главной.
   Текст в поле: строка — абзац, пустая строка — пустая строка, «## Подзаголовок» — пункт с подзаголовком. */
const META = existsSync(join(ROOT, 'img/meta.json')) ? j('img/meta.json') : {};
const clean = (p) => String(p || '').replace(/^\/+/, '');
function textCol(str) {
  const out = []; let item = null;
  for (const line of String(str || '').replace(/\r/g, '').split('\n')) {
    if (/^##\s+/.test(line)) { item = { h: line.replace(/^##\s+/, ''), t: '' }; out.push(item); continue; }
    if (item && line.trim()) { item.t += (item.t ? '\n' : '') + line; continue; }
    item = null; out.push(line.trim() ? line : '');
  }
  while (out.length && out[out.length - 1] === '') out.pop();
  while (out.length && out[0] === '') out.shift();
  return out;
}
// экран мокапа: ролик (video + poster) или картинка
function screenOf(o) {
  if (!o) return null;
  if (o.video) return { video: clean(o.video), poster: o.poster ? clean(o.poster) : '', alt: o.alt || '' };
  const r = imgOf(o);
  if (r && o.loop) {
    r.loop = true;
    if (o.headImage && Array.isArray(o.blocks) && o.blocks.length) {
      r.headSrc = clean(o.headImage);
      r.blocks = o.blocks.map(clean);
      if (o.bar) r.bar = clean(o.bar);
    } else {
      r.head = +o.head || 0;
      if (o.headImage) r.headTop = clean(o.headImage);
      if (+o.duration) r.dur = +o.duration;
      if (o.bar) r.bar = clean(o.bar);
    }
  }
  return r;
}
function imgOf(o) {
  // кадра ещё нет, но место под него известно: пустая рамка с подписью (правило дизайн-системы)
  if (o && !o.image && o.alt) return { src: '', alt: o.alt, cap: o.caption || '', num: o.num || '', title: o.title || '', text: o.text || '', w: +o.w || undefined, h: +o.h || undefined };
  if (!o || !o.image) return null;
  const src = clean(o.image), mt = META[src] || {};
  const r = { src, w: mt.w || +o.w || undefined, h: mt.h || +o.h || undefined, alt: o.alt || '', clear: !!mt.alpha };
  if (o.mobile) { const ms = clean(o.mobile), mm = META[ms] || {}; r.m = { src: ms, w: mm.w, h: mm.h }; }
  if (o.image_dark) r.dark = { src: clean(o.image_dark), m: o.mobile_dark ? clean(o.mobile_dark) : null };   // вариант для тёмной темы (напр. светлая рамка телефона)
  if (o.plate && o.plate !== 'none') r.panel = o.plate;
  if (+o.scroll) r.mscroll = +o.scroll;
  if (o.caption) r.cap = o.caption;
  if (o.num) r.num = o.num;
  if (o.title) r.title = o.title;
  if (o.text) r.text = o.text;
  // frame — экран внутри PNG-рамки iPad (.ipad-mockup); в паре — на плашке is-clear
  if (o.frame) { r.frame = true; r.clear = true; }
  // frame: false — рамка уже нарисована в файле, второй корпус поверх не кладём
  if (o.frame === false) r.baked = true;
  return r;
}
function loadProject(file) {
  const v = j('projects/' + file), slug = file.replace(/\.json$/, '');
  if (v.slug) return v;                                    // старый формат
  const lines = (t) => String(t || '').split('\n').map((x) => x.trim()).filter(Boolean);
  const d = { slug, title: v.title, seo: v.seo || null, fonts: v.fonts || '', heads: v.heads || '', back: { label: 'Назад к проектам', url: '/#projects' } };
  d.meta = [{ title: 'Проект', items: lines(v.project) }, { title: 'Задачи', items: lines(v.tasks) }].filter((g) => g.items.length);
  // обложка: либо файл, либо пустая плашка (alt + w/h) — как у кадров в разделах;
  // hero — во весь первый экран (как ролик-обложка)
  if (v.cover) { const c = imgOf(v.cover); if (c) d.cover = { src: c.src || '', w: c.w, h: c.h, alt: c.alt, m: c.m, hero: !!v.cover.hero }; }
  if (v.video && v.video.src) d.video = v.video;
  const it = v.intro || {};
  d.intro = { lead: lines(v.lead), columns: [textCol(it.text), textCol(it.text2)], at: +it.at || undefined };
  d.sections = (v.sections || []).map((x) => {
    if (x.type === 'pair') return { layout: 'pair', gap: !!x.gap, images: [imgOf(x.left), imgOf(x.right)].filter(Boolean) };
    // кадр во всю ширину контента: пропорция задаётся полем crop ("2 / 1"), картинка обрезается по центру
    if (x.type === 'shot') return { layout: 'shot', image: imgOf(x.image), crop: x.crop || '', cropM: x.crop_mobile || '',
      span: +x.span || 0, from: +x.from || 0 };
    // ряд из двух или трёх кадров
    if (x.type === 'row') return { layout: 'row', at: +x.at || 0, images: (x.images || []).map(imgOf).filter(Boolean) };
    // живой мокап: телефон с макетом, который прокручивается, и кадр рядом
    if (x.type === 'mockup') return { layout: 'mockup', side: x.side === 'right' ? 'right' : 'left',
      screen: screenOf(x.screen), image: imgOf(x.image), label: x.label || '' };
    // два экрана десктопной версии рядом
    // витрина: два экрана десктопа слева и два телефона справа со сбивкой, всё на подложке
    if (x.type === 'showcase') return { layout: 'showcase',
      screens: (x.screens || []).map((i) => (i && i.video
        ? { video: clean(i.video), poster: i.poster ? clean(i.poster) : '', alt: i.alt || '' } : imgOf(i))).filter(Boolean),
      phones: (x.phones || []).map(screenOf).filter(Boolean) };
    if (x.type === 'screens') return { layout: 'screens', images: (x.images || []).map((i) => (i && i.video
      ? { video: clean(i.video), poster: i.poster ? clean(i.poster) : '', alt: i.alt || '', w: +i.w || 0, h: +i.h || 0 }
      : imgOf(i))).filter(Boolean) };
    // телефоны в ряд на светлой подложке
    if (x.type === 'phones') return { layout: 'phones', screens: (x.screens || []).map(screenOf).filter(Boolean) };
    // ролик внутри кейса (не обложка)
    if (x.type === 'clip') return { layout: 'clip', video: x.video, label: x.label || '', crop: x.crop || '', cropM: x.crop_mobile || '' };
    const cols = [x.text, x.text2].filter((t) => String(t || '').trim()).map(textCol);
    const sec = { title: x.title };
    if (cols.length) { sec.columns = cols; sec.layout = cols.length > 1 ? 'split' : 'side'; sec.at = +x.at || 10; }
    if (+x.para_gap) sec.gap = +x.para_gap;
    if (String(x.mobile_text || '').trim()) sec.mobileText = textCol(x.mobile_text);
    if (x.type === 'palette') { sec.palette = x.colors || []; if (x.font) sec.paletteFont = x.font; }
    if (x.type === 'fonts') sec.fonts = x.fonts || [];
    if (x.type === 'facts') sec.facts = (x.items || []).filter((f) => f && f.value);
    sec.image = imgOf(x.image); sec.after = imgOf(x.image_after);
    return sec;
  });
  // соседние кейсы — по порядку проектов на главной (по кругу)
  const list = home.projects.items, i = list.findIndex((p) => p.slug === slug || String(p.url || '').endsWith(slug.replace(/-/g, '_')));
  if (i >= 0) {
    const at = (k) => { const p = list[(k + list.length) % list.length]; return { title: p.name, slug: p.slug, url: p.slug && inBook(p.slug) ? bookUrl(p.slug) : (p.url || '#') }; };
    d.pagination = { index: i + 1, total: list.length, prev: at(i - 1), next: at(i + 1) };
  }
  return d;
}
const allProjects = () => readdirSync(join(ROOT, 'projects')).filter((f) => f.endsWith('.json')).map(loadProject);
function csFig(slug, im, cls = '') {
  if (!im) return '';
  let src = im.src;
  if (!src) { const b = `img/projects/${slug}/${im.name || im.image}`; if (existsSync(join(ROOT, b + '-1200.webp'))) src = b + '-1200.webp'; }
  const ratio = im.w && im.h ? ` style="aspect-ratio:${im.w} / ${im.h}"` : '';
  if (!src) return `<figure class="cs-fig is-empty ${cls}"${ratio} data-label="${esc(im.alt)}"></figure>`;
  if (isClip(src)) return `<figure class="cs-fig ${cls}"${ratio}>${mediaClip(src, im.alt, cls.includes('cs-cover'))}</figure>`;
  return `<figure class="cs-fig ${cls}"${ratio}>${img(src, im.alt, '', cls.includes('cs-cover'), '(max-width: 1920px) 97vw, 1856px')}</figure>`;
}
function caseV2(d) {
  const s = d.slug, p = d.pagination || {};
  const kv = (str) => { const m = String(str).match(/^([^:]{2,20}):\s*(.+)$/); return m ? [m[1], m[2]] : [null, str]; };
  const proj = (d.meta || []).find((g) => /проект/i.test(g.title)) || { items: [] };
  const tasks = (d.meta || []).find((g) => /задач/i.test(g.title)) || { items: [] };
  const facts = proj.items.map(kv);
  const client = facts.find((f) => /клиент/i.test(f[0] || '')), year = facts.find((f) => /год/i.test(f[0] || ''));
  const field = facts.find((f) => !f[0]);
  const cell = (label, val) => `<div class="cs-cell"><p class="cs-k">${esc(label)}</p><p class="cs-v">${val}</p></div>`;
  let m = `<article class="cs" aria-labelledby="cs-title">`;
  // первый экран кейса
  m += `<header class="cs-intro"><div class="cs-intro__in">` +
    `<div class="cs-intro__meta">` +
      `<div class="cs-cell cs-cell--back"><a class="cs-back" href="${esc((d.back && d.back.url) || '/#projects')}">Все проекты</a>` +
        (p.index ? `<p class="cs-k cs-count">${pad2(p.index)} / ${pad2(p.total)}</p>` : '') + `</div>` +
      cell('Клиент', esc(client ? client[1] : d.title)) +
      cell('Год', esc(year ? year[1] : '')) +
      cell('Сфера', esc(field ? field[1] : '')) +
      `<div class="cs-cell cs-cell--tasks"><p class="cs-k">Задачи</p><ul class="cs-tasks">${tasks.items.map((t) => `<li>${typo(t)}</li>`).join('')}</ul></div>` +
    `</div>` +
    `<h1 class="cs-title" id="cs-title">${esc(d.title)}</h1>` +
  `</div></header>`;
  // лист
  m += `<div class="cs-sheet">`;
  if (d.cover) m += csFig(s, { src: d.cover.src, name: d.cover.image, w: d.cover.w, h: d.cover.h, alt: d.cover.alt }, 'cs-cover');
  if (d.intro) m += `<section class="cs-about"><p class="cs-statement">${d.intro.lead.map(typo).join(' ')}</p>` +
    d.intro.columns.map((col, i) => `<div class="cs-text cs-text--${i ? 'c' : 'a'}">${col.map(para).join('')}</div>`).join('') + `</section>`;
  let n = 0;
  const titled = (d.sections || []).filter((x) => x.title).length;
  for (const sec of d.sections || []) {
    if (sec.layout === 'pair') { m += `<section class="cs-pair">${(sec.images || []).map((im) => csFig(s, im)).join('')}</section>`; continue; }
    n++;
    const cols = sec.columns || [];
    const text = !cols.length ? '' : sec.layout === 'split'
      ? cols.map((col, i) => `<div class="cs-text cs-text--${i ? 'c' : 'a'}">${col.map(para).join('')}</div>`).join('')
      : `<div class="cs-text cs-text--b">${cols[0].map(para).join('')}</div>`;
    m += `<section class="cs-sec"><div class="cs-sec__head"><p class="cs-num">${pad2(n)} / ${pad2(titled)}</p><h2 class="cs-h2">${typo(sec.title)}</h2>${text}</div>`;
    if (sec.palette) m += '<ul class="cs-palette">' + sec.palette.map((c) => { const hex = c.hex || c;
      return `<li style="background:${esc(hex)};color:${esc(c.ink || inkFor(hex))}"><span><b>HEX</b> ${esc(hex.toUpperCase())}</span><span class="cs-aa" aria-hidden="true">Aa</span></li>`; }).join('') + '</ul>';
    if (sec.fonts) m += '<div class="cs-fonts">' + sec.fonts.map((f) =>
      `<div class="cs-font"><p class="cs-specimen" style="font-family:'${esc(f.family || f.name)}',${f.serif ? 'Georgia,serif' : 'Arial,sans-serif'}">${esc(f.name)}</p>` +
      `<div class="cs-text cs-text--c"><p class="uma-project__item"><span class="uma-project__sub">${typo(f.label || '')}</span>${typo(f.text || '')}</p></div></div>`).join('') + '</div>';
    m += csFig(s, sec.image) + csFig(s, sec.after) + `</section>`;
  }
  // следующий проект
  if (p.next) {
    const nd = allProjects().find((x) => p.next.url && p.next.url.endsWith(x.slug));
    const thumb = nd && nd.cover ? csFig(nd.slug, { src: nd.cover.src, name: nd.cover.image, w: nd.cover.w, h: nd.cover.h, alt: nd.cover.alt }, 'cs-next__img') : '';
    m += `<a class="cs-next" href="${esc(p.next.url)}" ${turnAttr(p.next, 'Следующий проект')}><p class="cs-k">Следующий проект${p.index ? ` · ${pad2(p.index % p.total + 1)} / ${pad2(p.total)}` : ''}</p>` +
      `<p class="cs-next__name">${esc(p.next.title)}<span class="cs-next__arr" aria-hidden="true">→</span></p>${thumb}</a>`;
  }
  return m + `</div></article>`;
}

const pages = { 'index.html': html };
// книга: все опубликованные кейсы в шаблонах; показан один, скрипт ниже выбирает его по адресу (#кейс) или по странице Тильды
const bookCases = BOOK.filter(isPub).map((p) => loadProject(p.slug + '.json'));
// «Скоро здесь» внутри книги: та же страница, но с навигацией по проектам
function soonCase(it) {
  const list = BOOK, i = list.indexOf(it), at = (k) => { const p = list[(k + list.length) % list.length]; return { title: p.name, slug: p.slug, url: bookUrl(p.slug) }; };
  const pv = at(i - 1), nx = at(i + 1);
  return `<article class="uma-project uma-project--soon"><section class="soon">
  <div class="soon__head">
    <h1 class="soon__title">${typo(soon.title)}</h1>
    <p class="soon__text">${[].concat(Array.isArray(soon.text) ? soon.text : String(soon.text).split("\n")).map(typo).join('<br class="soon__lb"> ')}</p>
    <a class="soon__back" href="/#projects">${esc(soon.back)}</a>
  </div>
  <p class="soon__mark" aria-hidden="true"><span class="soon__shape">SHAPE</span> <span class="soon__of">(of&nbsp;Sense)</span></p>
</section><nav class="uma-project__pager" aria-label="Другие проекты">` +
    `<a class="is-prev" href="${esc(pv.url)}" rel="prev" ${turnAttr(pv, 'Предыдущий проект')}>${arrowSvg}${esc(pv.title)}</a>` +
    `<div class="uma-project__count" aria-label="Проект ${i + 1} из ${list.length}">${pad2(i + 1)}/<span>${pad2(list.length)}</span></div>` +
    `<a class="is-next" href="${esc(nx.url)}" rel="next" ${turnAttr(nx, 'Следующий проект')}>${esc(nx.title)}${arrowSvg}</a></nav></article>`;
}
const bookEntry = (p) => { const d = isPub(p) ? bookCases.find((x) => x.slug === p.slug) : null;
  return `<template data-case="${esc(p.slug)}" data-url="${esc(bookUrl(p.slug))}" data-name="${esc(d ? d.title : p.name)}" data-title="${esc((d ? d.title : p.name + ' — ' + soon.title) + ' — ' + site.brand)}">${d ? projectPage(d) : soonCase(p)}</template>`; };
const bookBoot = `(function(){var b=document.querySelector('.cs-book');if(!b)return;var m=document.getElementById('sos-page'),q=function(s){return /^[\\w-]+$/.test(s||'')&&b.querySelector('template[data-case="'+s+'"]')};
var s=decodeURIComponent(location.hash.slice(1));if(!q(s))s=m&&m.getAttribute('data-page');if(!q(s))s=b.getAttribute('data-default');
var t=q(s),pg=b.querySelector('.cs-book__page');pg.appendChild(t.content.cloneNode(true));pg.setAttribute('data-case',s);document.title=t.getAttribute('data-title')})();`;
/* Мета страницы кейса: заголовок и описание берутся из его JSON, адрес — из имени файла.
   Разметка CreativeWork говорит поиску, что это работа студии, а не статья. */
const caseSeo = (d) => {
  const seo = d.seo || {};
  const title = seo.title ? seo.title + ' — ' + site.brand : d.title + ' — ' + site.brand;
  const path = d.slug + '.html';
  return {
    title, desc: seo.description || '', path, image: seo.ogImage || '',
    jsonLd: {
      '@context': 'https://schema.org', '@type': 'CreativeWork',
      name: d.title, headline: seo.title || d.title, description: seo.description || '',
      url: SITE_URL + '/' + path, inLanguage: site.lang,
      author: { '@type': 'Organization', name: site.brand, url: SITE_URL + '/' },
      publisher: { '@type': 'Organization', name: site.brand, url: SITE_URL + '/' }
    }
  };
};

/* Книга кейсов: мета берутся у того кейса, который открыт по умолчанию, — для поиска
   и соцсетей это и есть содержимое страницы. */
const bookSeo = (def, file) => {
  const d = bookCases.find((x) => x.slug === def);
  if (!d) return { title: ((BOOK.find((p) => p.slug === def) || BOOK[0]).name) + ' — ' + site.brand };
  return { ...caseSeo(d), path: file };
};
const bookPage = (def, file = def + '.html') => page({ ...bookSeo(def, file), css: ['project', 'soon'], home: '/',
  fonts: [...new Set(bookCases.map((d) => d.fonts).filter(Boolean)), 'https://fonts.googleapis.com/css2?family=PT+Serif:ital,wght@1,700&display=swap'],
  main: `<div class="cs-book" data-host="${esc(BOOK_HOST)}" data-default="${esc(def)}">` +
    BOOK.map(bookEntry).join('\n') +
    `<div class="cs-book__page"></div></div><script>${bookBoot}</script>` });
// страница-«книга» в Тильде: /project_page с блоком data-page="project" (или "rosi" — тоже книга)
if (BOOK.length) pages['project.html'] = bookPage(HOST_SLUG, 'project.html');
for (const f of readdirSync(join(ROOT, 'projects')).filter((f) => f.endsWith('.json'))) {
  const d = loadProject(f);
  if (inBook(d.slug) && !isPub(BOOK.find((p) => p.slug === d.slug))) { pages[d.slug + '.html'] = bookPage(d.slug); 
    // кейс ещё не опубликован: страница в «книге» показывает «Скоро здесь», а <slug>-case.html — предпросмотр самого кейса
    pages[d.slug + '-case.html'] = page({ ...caseSeo(d), css: ['project'], main: projectPage(d), home: '/', fonts: d.fonts || '' });
    continue; }
  pages[d.slug + '.html'] = inBook(d.slug) ? bookPage(d.slug) : page({ ...caseSeo(d), css: ['project'], main: projectPage(d), home: '/', fonts: d.fonts || '' });
  // предпросмотр новой раскладки кейса: <slug>-v2.html
  pages[d.slug + '-v2.html'] = page({ ...caseSeo(d), title: d.title + ' — ' + site.brand, css: ['case'], main: caseV2(d), home: '/', fonts: d.fonts || '' });
}

/* ---------------- «Скоро здесь»: для проектов, у которых ещё нет страницы ---------------- */
pages['soon.html'] = page({ title: soon.title + ' — ' + site.brand, css: ['soon'], home: '/',
  fonts: 'https://fonts.googleapis.com/css2?family=PT+Serif:ital,wght@1,700&display=swap',
  main: `<section class="soon">
  <div class="soon__head">
    <h1 class="soon__title">${typo(soon.title)}</h1>
    <p class="soon__text">${[].concat(Array.isArray(soon.text) ? soon.text : String(soon.text).split("\n")).map(typo).join('<br class="soon__lb"> ')}</p>
    <a class="soon__back" href="/#projects" data-back>${esc(soon.back)}</a>
  </div>
  <p class="soon__mark" aria-hidden="true"><span class="soon__shape">SHAPE</span> <span class="soon__of">(of&nbsp;Sense)</span></p>
</section>` });

if (existsSync(OUT)) rmSync(OUT, { recursive: true });
mkdirSync(OUT, { recursive: true });
cpSync(join(ROOT, 'site/styles'), join(OUT, 'styles'), { recursive: true });
// стили кейса — общий файл с версией на Зеро-блоках (css/project-page.css) + поправки статичной версии
writeFileSync(join(OUT, 'styles/project.css'), readFileSync(join(ROOT, 'css/project-page.css'), 'utf8') + '\n' + readFileSync(join(ROOT, 'site/styles/project-static.css'), 'utf8'));
rmSync(join(OUT, 'styles/project-static.css'));
cpSync(join(ROOT, 'site/scripts'), join(OUT, 'scripts'), { recursive: true });
cpSync(join(ROOT, 'img'), join(OUT, 'img'), { recursive: true });
cpSync(join(ROOT, 'site/assets/fonts'), join(OUT, 'site/assets/fonts'), { recursive: true });
// исходные картинки Тильды — только те, у которых нет лёгких версий
for (const m of new Set(Object.values(pages).join('').match(/site\/assets\/tilda\/[^"?\s,]+/g) || [])) { mkdirSync(dirname(join(OUT, m)), { recursive: true }); cpSync(join(ROOT, m), join(OUT, m)); }

// Версия по содержимому: к каждому адресу файла в html дописывается ?v=<хеш>. Файл изменился — адрес новый,
// и браузер (в том числе Safari на iPhone) не может подставить старую копию из кеша к новой странице.
// Файл не менялся — адрес тот же, и он берётся из кеша без запроса.
const hashes = new Map();
const vOf = (p) => {
  if (!hashes.has(p)) hashes.set(p, existsSync(join(OUT, p)) ? createHash('sha1').update(readFileSync(join(OUT, p))).digest('hex').slice(0, 8) : '');
  return hashes.get(p);
};
const version = (html) => html
  .replace(/\b(src|href|poster|data-cover|data-src|data-src-m|data-src-webm|data-src-m-webm|data-poster-m)="((?:styles|scripts|img|site\/assets\/tilda)\/[^"?#]+)"/g, (m, a, p) => (vOf(p) ? `${a}="${p}?v=${vOf(p)}"` : m))
  .replace(/srcset="([^"]+)"/g, (m, list) => 'srcset="' + list.split(', ').map((e) => {
    const bits = e.split(' '); const w = bits.pop(); const p = bits.join(' ');
    return vOf(p) ? `${p}?v=${vOf(p)} ${w}` : e;
  }).join(', ') + '"');
for (const [f, h] of Object.entries(pages)) writeFileSync(join(OUT, f), version(h));
const versioned = version(html);

// Заголовки кеша для хостинга (Netlify / Cloudflare Pages читают этот файл сами; для других — см. README):
// любая HTML-страница (главная и кейсы) — no-cache; файлы с ?v= — на год.
writeFileSync(join(OUT, '_headers'), `/
  Cache-Control: no-cache
/*.html
  Cache-Control: no-cache
/styles/*
  Cache-Control: public, max-age=31536000, immutable
/scripts/*
  Cache-Control: public, max-age=31536000, immutable
/img/*
  Cache-Control: public, max-age=31536000, immutable
/site/assets/tilda/*
  Cache-Control: public, max-age=31536000, immutable
/site/assets/fonts/*
  Cache-Control: public, max-age=604800
`);
/* Карта сайта и правила обхода. Пути — как у автономной версии; после переезда
   на свой хостинг они совпадут с настоящими адресами страниц. */
const today = new Date().toISOString().slice(0, 10);
const inSitemap = ['index.html', ...BOOK.filter(isPub).map((p) => p.slug + '.html')];
writeFileSync(join(OUT, 'sitemap.xml'),
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  inSitemap.map((f) => {
    const loc = SITE_URL + '/' + (f === 'index.html' ? '' : f);
    return `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${today}</lastmod>\n` +
      `    <changefreq>monthly</changefreq>\n    <priority>${f === 'index.html' ? '1.0' : '0.8'}</priority>\n  </url>`;
  }).join('\n') + '\n</urlset>\n');
writeFileSync(join(OUT, 'robots.txt'),
  `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`);

console.log('site/dist готов:', Object.keys(pages).join(', '), '·', versioned.length, 'байт главной, версий файлов:', [...hashes.values()].filter(Boolean).length);
