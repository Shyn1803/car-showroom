import * as THREE from 'three';
import { CARS, CREDITS } from './data.js';
import { chapters as story } from './stories.js';
import { getLang, num, pick, t } from './i18n.js';
import { clamp } from './gl/core.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const dec = (v) => v.toLocaleString(getLang() === 'vi' ? 'de-DE' : 'en-US', { minimumFractionDigits: 1 });

export function createUI(on) {
  const ui = { car: 5 };
  // ------------------------------------------------ gear gate: the dot has to travel through neutral like a real lever
  const GX = [30, 62, 94], TOP = 20, MID = 56, BOT = 92, pos = (i) => [GX[i >> 1], i % 2 ? BOT : TOP];
  $('#gate').innerHTML = `<svg viewBox="0 0 124 112" aria-hidden="true"><path d="${GX.map((x) => `M${x} ${TOP + 11}V${BOT - 11}`).join('')}M${GX[0]} ${MID}H${GX[2]}"/><circle r="11.5"/></svg>${CARS.map((c, i) => `<button style="left:${pos(i)[0]}px;top:${pos(i)[1]}px" data-i="${i}"><span>${i + 1}</span></button>`).join('')}`;
  const dot = $('#gate circle'), gears = $$('#gate button'); let dx = pos(5)[0], dy = pos(5)[1], route = null;
  const put = () => dot.setAttribute('transform', `translate(${dx.toFixed(2)} ${dy.toFixed(2)})`); put();
  gears.forEach((b) => b.addEventListener('click', () => on.gear(+b.dataset.i)));
  ui.shift = (i, instant) => {
    const [x, y] = pos(i); gears.forEach((b) => b.setAttribute('aria-current', 'false'));
    if (instant) { dx = x; dy = y; route = null; put(); gears[i].setAttribute('aria-current', 'true'); return; }
    const pts = [[dx, dy]]; if (Math.abs(x - dx) > 0.5) { if (Math.abs(dy - MID) > 0.5) pts.push([dx, MID]); pts.push([x, MID]); } pts.push([x, y]);
    const len = pts.slice(1).map((p, k) => Math.hypot(p[0] - pts[k][0], p[1] - pts[k][1])); route = { pts, len, total: len.reduce((a, b) => a + b, 0) || 1, t: 0, i };
  };
  ui.tick = (dt) => {
    if (!route) return false; route.t = Math.min(1, route.t + dt / 0.44); const q = route.t, e = q < 0.5 ? 4 * q * q * q : 1 - (-2 * q + 2) ** 3 / 2; let d = e * route.total, k = 0;
    while (k < route.len.length - 1 && d > route.len[k]) d -= route.len[k++];
    const f = route.len[k] ? Math.min(1, d / route.len[k]) : 1, a = route.pts[k], b = route.pts[k + 1]; dx = a[0] + (b[0] - a[0]) * f; dy = a[1] + (b[1] - a[1]) * f; put();
    if (route.t >= 1) { gears[route.i].setAttribute('aria-current', 'true'); route = null; }
    return true;
  };

  // ------------------------------------------------ speedometer
  const arc = (a, r) => [60 + Math.sin(a * Math.PI / 180) * r, 60 - Math.cos(a * Math.PI / 180) * r]; let g = '';
  for (let i = 0; i <= 40; i++) { const a = -120 + i * 6, big = i % 5 === 0, [x, y] = arc(a, big ? 47 : 50), [X, Y] = arc(a, 54), hot = i >= 32; g += `<path d="M${x} ${y}L${X} ${Y}" stroke="${hot ? '#ff3b1f' : 'currentColor'}" stroke-width="${big ? 1.8 : 0.9}"/>`; if (big) { const [tx, ty] = arc(a, 39.5); g += `<text x="${tx}" y="${ty}">${i / 5}</text>`; } }
  $('#gauge').innerHTML = `<svg viewBox="0 0 120 120">${g}<g id="needle"><path d="M60 68V17" stroke="#ff3b1f" stroke-width="1.9"/></g><circle cx="60" cy="60" r="3.6" fill="currentColor"/><text class="v" x="60" y="87">0</text><text class="u" x="60" y="99">km/h</text></svg>`;
  const needle = $('#needle'), val = $('#gauge .v'); let shown = -1;
  $('#gauge').addEventListener('click', (e) => { const r = e.currentTarget.getBoundingClientRect(), a = e.detail === 0 ? 0 : Math.atan2(e.clientX - r.left - r.width / 2, -(e.clientY - r.top - r.height / 2)) * 180 / Math.PI; on.seek(clamp((a + 120) / 240)); });
  ui.gauge = (p) => { needle.style.transform = `rotate(${(-120 + p * 240).toFixed(2)}deg)`; const v = Math.round(p * 420); if (v !== shown) { shown = v; val.textContent = v; } };

  // ------------------------------------------------ chapters
  const line = (s, i, tag = 'span') => `<span class="ln"><${tag} style="--i:${i}">${esc(s)}</${tag}></span>`;
  const chapters = $('#chapters'); let els = [];
  const build = () => { // the words belong to the car on show
    const list = story(ui.car);
    chapters.innerHTML = list.map((c) => {
      const T = pick(c.title); let i = T.length;
      return `<section class="ch${c.wide ? ' wide' : ''}"><h2>${T.map((l, k) => line(l, k)).join('')}</h2><p>${line(pick(c.body), i++)}</p>${c.stats ? `<div class="stats">${c.stats.map((s, k) => `<div class="st${s.at && k === c.stats.length - 1 ? ' last' : ''}">${line(pick(s.v), s.at ? 0 : i, 'b')}${line(pick(s.l), s.at ? 1 : i++)}</div>`).join('')}</div>` : ''}${c.rev ? `<button class="revbtn"><span class="pedal" aria-hidden="true"><i></i><i></i><i></i><i></i></span>${esc(t('rev'))}</button>` : ''}</section>`;
    }).join('');
    els = $$('.ch', chapters).map((el, k) => ({ el, c: list[k], st: $$('.st', el), on: null }));
    const r = $('.revbtn'); r?.addEventListener('click', () => { r.classList.add('go'); setTimeout(() => r.classList.remove('go'), 420); on.rev(); });
  };
  const scrim = $('#scrim');
  ui.chapters = (p) => {
    let any = false;
    for (const x of els) {
      const v = p >= x.c.at[0] && p <= x.c.at[1], s = v ? 1 : p > x.c.at[1] ? 2 : 0; any ||= v;
      if (s !== x.on) { x.on = s; x.el.classList.toggle('on', s === 1); x.el.classList.toggle('gone', s === 2); x.el.inert = s !== 1; }
      if (x.st.length) x.st.forEach((e, k) => { const q = v && p >= (x.c.stats[k].at ?? 0); if (q !== e._in) { e._in = q; e.classList.toggle('in', q); } });
    }
    scrim.classList.toggle('on', any);
  };

  // ------------------------------------------------ slider texts
  ui.slide = (i, animate = true) => {
    if (i !== ui.car) { ui.car = i; build(); } const c = CARS[i]; $('#s-name').textContent = c.short; $('#s-tag').textContent = pick(c.tag);
    const S = [[num(c.hp), t('hp'), t('power')], [dec(c.sprint), 's', t('sprint')], [num(c.vmax), 'km/h', t('vmax')], [num(c.nm), 'Nm', t('torque')]];
    $('#s-stats').innerHTML = S.map(([v, u, l]) => `<div><dt>${l}</dt><dd>${v}<small>${u}</small></dd></div>`).join('');
    if (animate) for (const [k, el] of [$('#s-name'), $('#s-tag'), ...$('#s-stats').children].entries()) { el.classList.remove('swap'); void el.offsetWidth; el.style.animationDelay = `${180 + k * 55}ms`; el.classList.add('swap'); }
  };

  // The band the car may use on the first screen: under the header, above the tallest text any car has. Measured against the small
  // viewport, so the picture does not move when a phone hides its address bar.
  const small = document.createElement('i'); small.style.cssText = 'position:fixed;top:0;width:0;height:100svh;visibility:hidden'; document.body.append(small);
  ui.free = () => {
    const tag = $('#s-tag'), name = $('#s-name'), was = [tag.textContent, name.textContent], who = $('.who'), wide = innerWidth / innerHeight > 0.85; let y = Infinity;
    for (const c of CARS) { tag.textContent = pick(c.tag); name.textContent = c.short; y = Math.min(y, who.offsetTop); } [tag.textContent, name.textContent] = was;
    if (wide) y = Math.min(y, $('#gate').offsetTop, $('#s-stats').offsetTop);
    const h = small.offsetHeight || innerHeight, up = innerHeight - h; // talk, sheet, pick: where the words begin in the other acts
    return { top: wide ? 44 : 68, bottom: y - up - (wide ? 6 : 34), talk: h - 250, sheet: h - 316, pick: $('.pick').offsetTop - up };
  };

  // ------------------------------------------------ showroom labels: projected, clamped to the edges, never overlapping
  const box = $('#labels'), v = new THREE.Vector3(); let labels = [];
  ui.labels = (cars) => {
    box.innerHTML = ''; labels = cars.map((c) => { const d = CARS.find((k) => k.id === c.id), b = document.createElement('button'); b.innerHTML = `<b>${esc(d.name)}</b><span></span>`; b.addEventListener('click', () => on.open(c.id)); b.addEventListener('pointerenter', () => on.hover(c.id)); b.addEventListener('focus', () => on.hover(c.id)); if (c.s.below) b.classList.add('main'); box.append(b); return { c, b, d, w: 0, cls: '' }; });
    texts();
  };
  // the headline owns its corner: a label that drifts over it steps aside
  const head = { x: 0, w: 0, h: 0, y: 0 }, h2 = $('.pick h2');
  ui.measure = () => { const r = document.createRange(); r.selectNodeContents(h2); const w = r.getBoundingClientRect().width, a = h2.offsetHeight, p = h2.parentElement; head.x = p.offsetLeft; head.w = w; head.h = a + 30; head.y = p.offsetTop - 10; texts(); };
  const texts = () => labels.forEach((l) => { $('b', l.b).textContent = innerWidth <= 760 && innerWidth / innerHeight < 0.85 ? l.d.short : l.d.name; $('span', l.b).textContent = `${num(l.d.hp)} ${t('hp')}`; l.w = l.b.offsetWidth || 150; });
  ui.project = (core, hover) => {
    const W = core.width, H = core.height, m = 14, floor = Math.min(H, innerHeight), [lo, hi] = core.portrait ? [H * (0.415 - core.view.hall) + 30, H * (0.45 - core.view.hall) + 30] : [H * 0.36, H * 0.52], // on a phone: between the car at the back and the one in front
      used = [{ x: head.w / 2 + head.x, y: head.y, w: head.w, h: head.h }];
    const list = labels.map((l) => { v.copy(l.c.anchor); const dist = v.distanceTo(core.camera.position); v.project(core.camera); return { l, x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H, back: v.z > 1, dist, pr: (l.c.s.below ? 0 : 1) + (l.c.id === hover ? -2 : 0) + (document.activeElement === l.b ? -3 : 0) }; }).sort((a, b) => a.pr - b.pr || a.dist - b.dist);
    for (const o of list) {
      const { l } = o; if (!l.w) l.w = l.b.offsetWidth; const half = l.w / 2; let x = o.x, y = o.y, cls = '';
      if (o.back) x = W - x < W / 2 ? W + 999 : -999;
      if (x < half * 0.55) { x = m + half; cls = 'edge el'; } else if (x > W - half * 0.55) { x = W - m - half; cls = 'edge er'; } else x = clamp(x, m + half, W - m - half);
      const below = l.c.s.below && !cls, h = cls ? 30 : l.c.s.below || l.c.id === hover ? 72 : 54; y = cls ? clamp(y, lo, hi) : y; let top = below ? y : y - h; top = clamp(top, 60, floor - (below ? 74 : 60));
      const clash = () => used.some((r) => Math.abs(r.x - x) < (r.w + l.w) / 2 + 10 && Math.abs(r.y + r.h / 2 - top - h / 2) < (r.h + h) / 2 - (cls ? 4 : 22));
      let hit = clash(); if (hit && cls) { const t0 = top; for (const d of [-14, 14, -28, 28, -42, 42]) { top = t0 + d; hit = clash(); if (!hit) break; } }
      if (hit && document.activeElement === l.b) { top = used[0].y - h - 6; hit = false; } // never hide the label that holds focus: lift it above the headline
      if (!hit) used.push({ x, y: top, w: l.w, h });
      if (l.c.id === hover) cls += ' hot'; if (cls !== l.cls) { l.b.classList.remove('edge', 'el', 'er', 'hot'); cls.split(' ').filter(Boolean).forEach((k) => l.b.classList.add(k)); l.cls = cls; }
      l.b.style.opacity = hit ? 0 : 1; l.b.tabIndex = hit ? -1 : 0; l.b.style.pointerEvents = hit ? 'none' : ''; l.b.style.transform = `translate3d(${(x - half).toFixed(1)}px,${top.toFixed(1)}px,0)`;
    }
  };

  // ------------------------------------------------ spec sheet
  ui.sheet = (id) => {
    ui.sheetId = id; const el = $('#sheet'); if (!id) return; const held = el.contains(document.activeElement); const c = CARS.find((k) => k.id === id); let i = 2;
    const rows = [[t('power'), `${num(c.hp)} ${t('hp')}`], [t('sprint'), `${dec(c.sprint)} s`], [t('vmax'), `${num(c.vmax)} km/h`], [t('torque'), `${num(c.nm)} Nm`], [t('engine'), pick(c.engine)], [t('gearbox'), pick(c.gearbox)], [t('colour'), pick(c.colour)]];
    el.innerHTML = `<button id="back" style="--i:0"><svg viewBox="0 0 24 12"><path d="M7 1 1.5 6 7 11M2 6h22"/></svg>${esc(t('back'))}</button><h2 style="--i:1">${esc(c.name)}</h2>${rows.map(([a, b]) => `<div class="row" style="--i:${i++}"><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join('')}`;
    $('#back').addEventListener('click', () => on.open(null)); if (held) $('#back').focus({ preventScroll: true }); el.parentElement.style.setProperty('--sheet', `${el.offsetHeight}px`);
  };

  // Only the current act can be tabbed into; focus follows the visitor into a car and back to its label.
  const zones = [['#slider', 'slider'], ['#gauge', 'drive'], ['.pick', 'hall'], ['#labels', 'hall'], ['#sheet', 'car'], ['.step', 'car']].map(([q, a]) => [$(q), a]);
  const gate = (a) => zones.forEach(([el, z]) => { el.inert = z !== a; });
  gate(root.dataset.act); if (matchMedia('(hover: none)').matches) root.dataset.by = 'pointer';
  // focus is moved by script here, so the browser cannot tell mouse from keyboard: remember which one was used last
  addEventListener('pointerdown', () => { root.dataset.by = 'pointer'; }, true); addEventListener('keydown', () => { root.dataset.by = 'keys'; }, true);
  ui.act = (a) => {
    const was = root.dataset.act; if (was === a) return; root.dataset.act = a; gate(a);
    if (a === 'car') $('#back')?.focus({ preventScroll: true });
    else if (was === 'car' && a === 'hall') labels.find((l) => l.c.id === ui.sheetId)?.b.focus({ preventScroll: true });
  };
  ui.tone = (v) => { root.dataset.tone = v; };
  let inRoom = null; ui.room = (v) => { if (v !== inRoom) { inRoom = v; root.toggleAttribute('data-room', v); } };
  ui.sound = (v) => { $('#snd').setAttribute('aria-pressed', v); saySound(); };
  const saySound = () => { $('#snd span').textContent = t($('#snd').getAttribute('aria-pressed') === 'true' ? 'soundOn' : 'sound'); };
  ui.lang = () => {
    root.lang = getLang(); $$('[data-t]').forEach((e) => { e.textContent = t(e.dataset.t); }); saySound(); if (matchMedia('(hover: none)').matches) $('[data-t="pickBody"]').textContent = t('pickTouch'); $$('[data-aria]').forEach((e) => e.setAttribute('aria-label', t(e.dataset.aria))); $('#lng').setAttribute('aria-label', t('otherLabel'));
    gears.forEach((b, i) => b.setAttribute('aria-label', `${t('gear')} ${i + 1}: ${CARS[i].name}`)); build(); ui.slide(ui.car, false); ui.measure(); if (labels.length) texts(); if (ui.sheetId) ui.sheet(ui.sheetId);
  };
  $('#credits ul').innerHTML = CREDITS.map(([a, b, l, u, k]) => `<li><a href="${u}" target="_blank" rel="noopener">${esc(a)}</a><small>${esc(b)}, ${esc(l)}${k ? `, <span data-t="${k}"></span>` : ''}</small></li>`).join('');
  $('#prev').addEventListener('click', () => on.step(-1)); $('#next').addEventListener('click', () => on.step(1)); $('#hprev').addEventListener('click', () => on.car(-1)); $('#hnext').addEventListener('click', () => on.car(1));
  $('#lng').addEventListener('click', on.lang); $('#snd').addEventListener('click', () => ui.sound(on.sound())); $('#again').addEventListener('click', on.again); $('#cred').addEventListener('click', () => $('#credits').showModal()); $('[data-home]').addEventListener('click', (e) => { e.preventDefault(); on.again(); });
  const loader = $('#loader'), outp = $('output', loader); let pc = 0;
  ui.load = (f) => { pc = Math.max(pc, f); loader.style.setProperty('--p', pc); outp.textContent = Math.round(pc * 100); };
  ui.ready = () => loader.classList.add('done');
  // No 3D: say why, then give the same content as a plain page.
  ui.fail = (m) => {
    root.dataset.act = 'text'; loader.remove();
    $('main').innerHTML = `<div id="plain"><p class="msg" role="alert">${esc(m)}</p>${story(5).map((c) => `<section><h2>${pick(c.title).map(esc).join(' ')}</h2><p>${esc(pick(c.body))}</p></section>`).join('')}<h2>${esc(t('pick'))}</h2>${CARS.map((c) => `<section><h3>${esc(c.name)}</h3><p>${esc(pick(c.engine))}, ${num(c.hp)} ${esc(t('hp'))}, 0-100 km/h ${dec(c.sprint)} s, ${num(c.vmax)} km/h.</p></section>`).join('')}</div>`;
  };
  ui.lang();
  return ui;
}
