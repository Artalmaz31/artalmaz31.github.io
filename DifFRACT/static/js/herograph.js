// The opening figure: the attribution graph of one image-stream feature (reflection, layer 12) on "a mountain reflected
// in a still lake" at the four denoising steps, drawn by the explorer's rules (text stream left, image stream right, one
// row per layer, a text feature over the token it fires on most, an image feature where it fires, S-curve edges). The
// same drawing as the talk's title slide. A step button redraws the graph of that step: the vertices that stay glide to
// their new place, the edges grow from the lower layers up. Nothing moves until a step is pressed.

import { el, put } from "./util.js";

const FEATS = 70;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ease = (x) => x * x * (3 - 2 * x);
const key = (n) => `${n.k}/${n.s}/${n.l}/${n.f ?? ""}`;
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const f1 = (v) => v.toFixed(1);

function layout(g, box, fr = 0.5) {
  const tgt = g.nodes.find((n) => n.tgt), top = tgt.l;
  const rowH = box.h / (top + 2), gap = 12, inner = box.w - gap;
  const lane = { txt: [box.x, box.x + inner * fr], img: [box.x + inner * fr + gap, box.x + box.w] };
  const y = (l) => box.y + (top - l) * rowH + rowH / 2;
  const maxInf = Math.max(...g.nodes.filter((n) => n.k === "f" && !n.tgt).map((n) => n.inf), 1e-9);
  const scale = Math.min(1, rowH / 44) * (box.w < 520 ? 0.8 : 1);
  const radius = (n) => (n.tgt ? 10 : n.k !== "f" ? 6 : 3.5 + 6.5 * Math.sqrt(Math.min(1, n.inf / maxInf))) * scale;
  const cols = g.tokens.length + 1;
  const rows = new Map(), pos = new Map();
  g.nodes.forEach((n, i) => { const k = n.s + "|" + n.l; (rows.get(k) || rows.set(k, []).get(k)).push(i); });
  for (const [k, list] of rows) {
    const [s, l] = k.split("|"), [x0, x1] = lane[s], w = x1 - x0 - 16;
    const want = list.map((i) => {
      const n = g.nodes[i];
      const cx = s === "txt" ? x0 + 8 + (((n.k === "f" ? n.c : cols / 2 - 0.5) + 0.5) / cols) * w : x0 + 8 + (n.x ?? 0.5) * w;
      return { i, x: cx, r: radius(n) };
    }).sort((a, b) => a.x - b.x || g.nodes[b.i].inf - g.nodes[a.i].inf);
    const pad = 1.5, need = want.reduce((t, v) => t + 2 * v.r + pad, 0), f = need > w ? Math.max(0.35, w / need) : 1;
    want.forEach((v) => (v.r *= f));
    for (let pass = 0; pass < 2; pass++) {
      for (let j = 1; j < want.length; j++) { const d = want[j - 1].r + want[j].r + pad * f; if (want[j].x - want[j - 1].x < d) want[j].x = want[j - 1].x + d; }
      const last = want[want.length - 1], over = last.x + last.r - (x1 - 6);
      if (over > 0) {
        want.forEach((v) => (v.x -= over));
        for (let j = want.length - 2; j >= 0; j--) { const d = want[j].r + want[j + 1].r + pad * f; if (want[j + 1].x - want[j].x < d) want[j].x = want[j + 1].x - d; }
      }
    }
    want.forEach((v) => pos.set(v.i, { x: v.x, y: y(+l), r: v.r }));
  }
  const colX = (c) => lane.txt[0] + 8 + ((c + 0.5) / cols) * (lane.txt[1] - lane.txt[0] - 16);
  return { pos, lane, y, top, colX };
}

// the first t of the explorer's edge from p to q
function curve(p, q, t = 1) {
  const my = (p.y + q.y) / 2, P0 = [p.x, p.y], P1 = [p.x, my], P2 = [q.x, my], P3 = [q.x, q.y];
  if (t >= 1) return { d: `M${f1(p.x)},${f1(p.y)} C${f1(p.x)},${f1(my)} ${f1(q.x)},${f1(my)} ${f1(q.x)},${f1(q.y)}`, head: P3 };
  const a = lerp(P0, P1, t), b = lerp(P1, P2, t), c = lerp(P2, P3, t), d = lerp(a, b, t), e = lerp(b, c, t), f = lerp(d, e, t);
  const s = (v) => f1(v[0]) + "," + f1(v[1]);
  return { d: `M${s(P0)} C${s(a)} ${s(d)} ${s(f)}`, head: f };
}
const width = (w, maxW) => 0.6 + 3.4 * Math.sqrt(Math.abs(w) / maxW);
const alpha = (w, maxW) => 0.12 + 0.6 * Math.sqrt(Math.abs(w) / maxW);

function dot(n, p, o = 1, grow = 0) {
  if (n.k === "i") return `<rect x="${f1(p.x - p.r)}" y="${f1(p.y - p.r)}" width="${f1(2 * p.r)}" height="${f1(2 * p.r)}" rx="2" fill="#fff" stroke="var(--ink-2)" stroke-width="1.2" opacity="${o.toFixed(2)}"/>`;
  const st = n.tgt ? `stroke="var(--ink)" stroke-width="2.4"` : `stroke="#fff" stroke-width="1"`;
  return `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${(p.r * (1 + grow)).toFixed(2)}" fill="var(--${n.s})" ${st} opacity="${o.toFixed(2)}"/>`;
}

export function mountHeroGraph(root, data, { onOpen } = {}) {
  const G = data.graphs;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const host = el("div.hg-plot");
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("role", "img");
  host.append(svg);
  const thumb = el("img", { src: G[0].image, alt: "", width: 96, height: 96, decoding: "async" });
  const ring = el("span.hg-ring");
  const buttons = G.map((g, k) => el("button", { type: "button", "aria-pressed": k === 0 ? "true" : "false", onclick: () => go(k) }, `step ${g.step}`));
  const open = el("button.btn.small.ghost", { type: "button", onclick: () => onOpen && onOpen(G[cur].id) }, "Open in the explorer");
  put(root,
    el("div.hg-head",
      el("span.hg-thumb", thumb, ring),
      el("div.hg-meta",
        el("p.hg-model", "FLUX.1 [schnell], image-stream feature ", el("i.f", "reflection"), ", layer 12"),
        el("p.hg-prompt", el("q.prompt", data.prompt)),
        el("div.hg-steps", { role: "group", "aria-label": "Denoising step" }, buttons)),
      open),
    host,
    el("ul.legend.hg-legend",
      el("li", el("span.dot.txt"), "text feature"), el("li", el("span.dot.img"), "image feature"),
      el("li", el("span.ln.pos"), "excites"), el("li", el("span.ln.neg"), "inhibits"), el("li", el("span.sq"), "input embedding")));

  let W = 0, H = 0, BOX, S = [], cur = 0, t0 = 0, raf = 0;
  const relayout = () => {
    W = Math.round(host.clientWidth);
    if (!W) return;
    const small = W < 560;
    BOX = { x: small ? 24 : 34, y: 12, w: W - (small ? 24 : 34), h: clamp(Math.round(W * 0.52), 250, 430) };
    H = BOX.y + BOX.h + (small ? 96 : 112);
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.setAttribute("width", W);
    svg.setAttribute("height", H);
    S = G.map((g) => ({ g, L: layout(g, BOX), keys: new Map(g.nodes.map((n, i) => [key(n), i])) }));
    draw(cur, cur, 99);
  };

  function frame(g, L, small) {
    let s = "";
    const bottom = BOX.y + BOX.h;
    s += `<rect x="${f1(L.lane.txt[0])}" y="${BOX.y - 6}" width="${f1(L.lane.txt[1] - L.lane.txt[0])}" height="${BOX.h + 12}" rx="10" fill="var(--txt-wash)"/>`;
    s += `<rect x="${f1(L.lane.img[0])}" y="${BOX.y - 6}" width="${f1(L.lane.img[1] - L.lane.img[0])}" height="${BOX.h + 12}" rx="10" fill="var(--img-wash)"/>`;
    // the names of the lanes: at their top, or at their foot where the target's name would cover them
    const ly = small ? BOX.y + BOX.h - 2 : BOX.y + 12;
    s += `<text x="${f1(L.lane.txt[0] + 8)}" y="${ly}" font-size="${small ? 11 : 13.5}" font-weight="600" fill="var(--txt-ink)">text stream</text>`;
    s += `<text x="${f1(L.lane.img[0] + 8)}" y="${ly}" font-size="${small ? 11 : 13.5}" font-weight="600" fill="var(--img-ink)">image stream</text>`;
    const fs = small ? 10 : 11.5;
    for (let l = L.top; l >= -1; l--) if (l === L.top || l <= 0 || l % 3 === 0) s += `<text x="${BOX.x - 6}" y="${f1(L.y(l) + 4)}" text-anchor="end" font-size="${fs}" fill="var(--muted)">${l < 0 ? "in" : "L" + l}</text>`;
    const tf = small ? 10.5 : 12.5;
    g.tokens.forEach((t, c) => {
      if (!t) return;
      s += `<text transform="translate(${f1(L.colX(c))},${bottom + 14}) rotate(-38)" text-anchor="end" font-size="${tf}" fill="var(--ink-2)">${t}</text>`;
    });
    s += `<text x="${f1((L.lane.img[0] + L.lane.img[1]) / 2)}" y="${bottom + 22}" text-anchor="middle" font-size="${tf}" fill="var(--ink-2)">left ← where it fires → right</text>`;
    return s;
  }

  function draw(k, prev, tau) {
    if (!S.length) return;
    const cur_ = S[k], old = S[prev], g = cur_.g, L = cur_.L, small = W < 560;
    const fade = ease(clamp(tau / 0.55));
    let o = frame(g, L, small);
    if (tau < 0.35 && prev !== k) {
      const f = 1 - clamp(tau / 0.35);
      for (const [a, b, w] of old.g.edges) o += `<path d="${curve(old.L.pos.get(a), old.L.pos.get(b)).d}" fill="none" stroke="var(--${w >= 0 ? "pos" : "neg"})" stroke-width="${width(w, old.g.maxW).toFixed(2)}" opacity="${(alpha(w, old.g.maxW) * f).toFixed(2)}"/>`;
    }
    const top = L.top + 1;
    for (const [a, b, w] of g.edges) {
      const A = g.nodes[a], ts = prev === k ? 0 : 0.4 + ((A.l + 1) / top) * 1.0, p = prev === k ? 1 : clamp((tau - ts) / 0.55);
      if (p <= 0) continue;
      const cv = curve(L.pos.get(a), L.pos.get(b), ease(p)), col = `var(--${w >= 0 ? "pos" : "neg"})`;
      o += `<path d="${cv.d}" fill="none" stroke="${col}" stroke-width="${width(w, g.maxW).toFixed(2)}" opacity="${alpha(w, g.maxW).toFixed(2)}"/>`;
      if (p < 1) o += `<circle cx="${f1(cv.head[0])}" cy="${f1(cv.head[1])}" r="2.4" fill="${col}"/>`;
    }
    if (fade < 1 && prev !== k) for (const [kk, i] of old.keys) if (!cur_.keys.has(kk)) o += dot(old.g.nodes[i], old.L.pos.get(i), 1 - fade);
    const order = g.nodes.map((n, i) => i).sort((a, b) => g.nodes[a].inf - g.nodes[b].inf);
    for (const i of order) {
      const n = g.nodes[i], p = L.pos.get(i), was = old.keys.get(key(n));
      if (n.tgt) continue;
      const bump = n.k === "f" && prev !== k ? 0.4 * Math.exp(-Math.pow((tau - 0.4 - ((n.l + 1) / top) - 0.1) / 0.16, 2)) : 0;
      if (was !== undefined && fade < 1 && prev !== k) { const q = old.L.pos.get(was); o += dot(n, { x: q.x + (p.x - q.x) * fade, y: p.y, r: q.r + (p.r - q.r) * fade }, 1, bump); }
      else o += dot(n, p, prev !== k && was === undefined ? fade : 1, bump);
    }
    const ti = g.nodes.findIndex((n) => n.tgt), tp = L.pos.get(ti), tq = old.L.pos.get(old.g.nodes.findIndex((n) => n.tgt));
    const tx = tq.x + (tp.x - tq.x) * fade;
    o += dot(g.nodes[ti], { x: tx, y: tp.y, r: tp.r });
    const left = tx > (L.lane.img[0] + L.lane.img[1]) / 2;
    o += `<text class="f" x="${f1(tx + (left ? -16 : 16))}" y="${f1(tp.y + 6)}" text-anchor="${left ? "end" : "start"}" font-size="${small ? 16 : 19}" fill="var(--ink)" paint-order="stroke" stroke="var(--img-wash)" stroke-width="4">reflection</text>`;
    // where the attribution comes from: text on the left, image on the right, like the lanes
    const sh = old.g.img_share + (g.img_share - old.g.img_share) * ease(clamp(tau / 1.3));
    const BX = BOX.x, BW = BOX.w, BH = small ? 22 : 26, BY = H - BH - 2, wt = BW * (1 - sh);
    o += `<text x="${BX}" y="${BY - 7}" font-size="${small ? 11.5 : 13.5}" fill="var(--muted)">share of this graph’s attribution</text>`;
    o += `<defs><clipPath id="hg-bar"><rect x="${BX}" y="${BY}" width="${BW}" height="${BH}" rx="7"/></clipPath></defs>`;
    o += `<g clip-path="url(#hg-bar)"><rect x="${BX}" y="${BY}" width="${f1(wt)}" height="${BH}" fill="var(--txt)"/><rect x="${f1(BX + wt)}" y="${BY}" width="${f1(BW - wt)}" height="${BH}" fill="var(--img)"/></g>`;
    const pi = Math.round(sh * 100), pt = 100 - pi, ty = BY + BH / 2 + 5;
    if (wt > 84) o += `<text x="${BX + 10}" y="${ty}" font-size="${small ? 12.5 : 14.5}" font-weight="600" fill="#fff">text ${pt}%</text>`;
    if (BW - wt > 96) o += `<text x="${BX + BW - 10}" y="${ty}" text-anchor="end" font-size="${small ? 12.5 : 14.5}" font-weight="600" fill="#fff">image ${pi}%</text>`;
    svg.innerHTML = o;
  }

  const DUR = 2.0;
  function go(k) {
    if (k === cur && !raf) return;
    const prevK = cur;
    cur = k;
    buttons.forEach((b, j) => b.setAttribute("aria-pressed", j === k ? "true" : "false"));
    thumb.src = G[k].image;
    placeRing(k);
    svg.setAttribute("aria-label", label(k));
    cancelAnimationFrame(raf);
    raf = 0;
    if (reduce) return draw(k, k, 99);
    t0 = performance.now();
    const tick = (now) => {
      const tau = (now - t0) / 1000;
      draw(k, prevK, tau);
      raf = tau < DUR ? requestAnimationFrame(tick) : 0;
    };
    raf = requestAnimationFrame(tick);
  }
  const label = (k) => `The attribution graph of reflection at step ${G[k].step}: ${Math.round(100 * (1 - G[k].img_share))}% of its attribution comes from the text stream, ${Math.round(100 * G[k].img_share)}% from the image stream.`;
  const placeRing = (k) => { ring.style.left = `${((G[k].pos[0] + 0.5) / 32) * 100}%`; ring.style.top = `${((G[k].pos[1] + 0.5) / 32) * 100}%`; };
  placeRing(0);
  svg.setAttribute("aria-label", label(0));
  G.forEach((g) => { const im = new Image(); im.src = g.image; });
  new ResizeObserver(() => { if (Math.round(host.clientWidth) !== W) relayout(); }).observe(host);
  relayout();
}
