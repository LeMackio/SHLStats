// Gives every page of the site a file of its own, so search engines and link previews (Messenger, Discord …) see its name, text and
// picture. Each file is the app's index.html with other tags in <head>; the app reads the address and draws the page as always.
// assemble-site.mjs calls this last. Also writes robots.txt, sitemap.xml, 404.html and the preview pictures (site/og).
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { logoArt } from './web/src/lib/logo.ts';
import { coverColor, pairFills, rimOf } from './web/src/lib/teams.ts';

const SITE = 'https://shlstats.net';
const { Resvg } = createRequire(new URL('./web/package.json', import.meta.url))('@resvg/resvg-js');
const FONT = fileURLToPath(new URL('./web/node_modules/@expo-google-fonts/space-grotesk/700Bold/SpaceGrotesk_700Bold.ttf', import.meta.url));

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const day = (s, o = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) => new Date(`${s.slice(0, 10)}T12:00:00Z`).toLocaleDateString('sv-SE', { timeZone: 'UTC', ...o });
const n = (x, one, many) => `${x} ${x === 1 ? one : many}`;

// ---------- Preview pictures, 1200 x 630 ----------
const W = 1200, H = 630;
const svgUri = (file) => `data:image/svg+xml;base64,${readFileSync(file).toString('base64')}`;
// on: the colour behind it. A crest that would sink into it gets a thin outline, as on the site
const rimFilter = (id, color) => `<filter id="${id}" x="-5%" y="-5%" width="110%" height="110%"><feMorphology in="SourceAlpha" operator="dilate" radius="2.5" result="grown"/><feFlood flood-color="${color}"/><feComposite in2="grown" operator="in" result="edge"/><feMerge><feMergeNode in="edge"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;
const RIMS = rimFilter('rim', '#fff') + rimFilter('rim-dark', '#000');
const crest = (code, cx, cy, size, on) => (existsSync(`site/data/logos/${code}.svg`) ? `<image href="${svgUri(`site/data/logos/${code}.svg`)}" x="${cx - size / 2}" y="${cy - size / 2}" width="${size}" height="${size}"${on && rimOf(code, on) ? ` filter="url(#${rimOf(code, on)})"` : ''}/>` : '');
const text = (s, x, y, size) => `<text x="${x}" y="${y}" font-size="${size}" fill="#fff" text-anchor="middle" letter-spacing="${-size * 0.03}">${esc(s)}</text>`;
// Drawn once: the same picture is taken from cache/og the next time
const used = new Set();
function picture(name, body) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="Space Grotesk" font-weight="700">${body.includes('#rim') ? RIMS : ''}${body}</svg>`;
  const key = `${createHash('sha1').update(svg).digest('hex').slice(0, 16)}.png`, file = `cache/og/${key}`;
  if (!existsSync(file)) writeFileSync(file, new Resvg(svg, { fitTo: { mode: 'width', value: W }, font: { fontFiles: [FONT], loadSystemFonts: false, defaultFontFamily: 'Space Grotesk' } }).render().asPng());
  used.add(key);
  cpSync(file, `site/og/${name}.png`);
  return `${SITE}/og/${name}.png?v=${key.slice(0, 8)}`; // a new score is a new address, so apps don't show the old picture
}
const homePicture = (codes) => picture('shlstats', `<rect width="${W}" height="${H}" fill="#0c0c0c"/><g transform="translate(300 45) scale(.624) translate(-19 -19)">${logoArt()}</g>${codes.map((c, i) => crest(c, 150 + (i % 7) * 150, 390 + Math.floor(i / 7) * 125, 92)).join('')}`);
const teamPicture = (t) => picture(`lag-${t.code}`, `<rect width="${W}" height="${H}" fill="${coverColor(t.code)}"/>${crest(t.code, 600, 255, 350, coverColor(t.code))}${text(t.name, 600, 540, 76)}`);
const matchPicture = (g, final) => picture(`match-${g.id}`, `<rect width="${W}" height="${H}" fill="${pairFills(g.home, g.away)[0]}"/>
  <path d="M660 0H1200V630H540Z" fill="${pairFills(g.home, g.away)[1]}"/>${crest(g.home, 260, 285, 290, pairFills(g.home, g.away)[0])}${crest(g.away, 940, 285, 290, pairFills(g.home, g.away)[1])}
  ${final ? text(`${g.hs}–${g.as}`, 600, 322, 104) : text(g.start.slice(11, 16), 600, 312, 82)}${text(day(g.start), 600, 560, 44)}`);

// ---------- The pages ----------
export function writePages() {
  const core = JSON.parse(readFileSync('site/data/core.json', 'utf8')), { bios } = JSON.parse(readFileSync('site/data/players.json', 'utf8'));
  const html = readFileSync('site/index.html', 'utf8'), name = (c) => core.teams[c]?.name || c, season = core.cur.replace('-', '/');
  mkdirSync('cache/og', { recursive: true }); mkdirSync('site/og', { recursive: true });
  const home = homePicture(core.currentTeams), index = [];

  // tabs share the page's tags and point to it as the original, so a search engine lists the page once
  const write = (path, { title, desc, img = home, big = true, tabs = [], list = true }) => {
    const url = `${SITE}${path === '/' ? '/' : `${path}/`}`, full = title ? `${title} · SHLstats` : 'SHLstats: SHL-statistik, tabell och odds';
    const tags = `<title>${esc(full)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<meta property="og:site_name" content="SHLstats">
<meta property="og:type" content="website">
<meta property="og:locale" content="sv_SE">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${esc(title || 'SHLstats')}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(img)}">${big ? `\n<meta property="og:image:width" content="${W}">\n<meta property="og:image:height" content="${H}">` : ''}
<meta name="twitter:card" content="${big ? 'summary_large_image' : 'summary'}">`;
    // Functions as replacements: a "$" in a name must not mean anything
    const out = html.replace(/<title>[^]*?<\/title>\s*<meta name="description"[^>]*>/, () => tags)
      .replace('<div id="root"></div>', () => `<div id="root"></div>\n<noscript><h1>${esc(title || 'SHLstats')}</h1><p>${esc(desc)}</p></noscript>`);
    if (!out.includes('og:title')) throw new Error('web/index.html has no <title> followed by a description to replace');
    for (const p of [path, ...tabs.map((t) => `${path}/${t}`)]) {
      mkdirSync(`site${p}`, { recursive: true });
      writeFileSync(`site${p === '/' ? '' : p}/index.html`, out);
    }
    if (list) index.push(url);
  };

  // Addresses without a file of their own still open in the app
  writeFileSync('site/404.html', html);
  write('/', { desc: `Allt om SHL ${season}: tabell, slutspelsodds, liveresultat, matcher, målvideor, spelar- och lagstatistik.` });
  write('/matcher', { title: 'Matcher', desc: `SHL:s spelschema och resultat ${season}, dag för dag.` });
  write('/statistik', { title: 'Statistik', desc: `Poängliga, målvakter, backar och juniorer i SHL ${season}.` });
  write('/tabell', { title: 'Tabell', desc: `SHL-tabellen ${season} med poäng, målskillnad och avancerad statistik.` });
  write('/tabell/odds', { title: 'Slutspelsodds', desc: `Lagens chans att nå slutspel och vinna SM-guld ${season}, simulerad efter varje omgång.` });
  write('/media', { title: 'Media', desc: 'Målvideor och höjdpunkter från SHL.', tabs: ['dag', 'sasong', 'lag'] });
  write('/nexus', { title: 'Nexus', desc: `Skottkartor, förväntade mål (xG) och dueller mellan lagen i SHL ${season}.`, tabs: ['lag', 'duell', 'modellen'] });

  for (const [i, s] of core.standings.entries()) {
    const t = core.teams[s.code];
    write(`/lag/${s.code}`, { title: t.name, img: teamPicture(t), tabs: ['schema', 'trupp', 'media', 'historik'],
      desc: `Plats ${i + 1} i SHL ${season} med ${s.pts} poäng på ${n(s.gp, 'match', 'matcher')}. Matcher, trupp, statistik och historia.` });
  }
  const dates = new Set();
  for (const g of core.games) {
    const final = g.state === 'post-game', d = day(g.start);
    dates.add(g.start.slice(0, 10));
    write(`/match/${g.id}`, { title: `${name(g.home)} – ${name(g.away)}${final ? ` ${g.hs}–${g.as}` : ''}`, img: matchPicture(g, final),
      tabs: ['spelare', 'skott', 'moten', 'video', 'uppstallning'],
      desc: final ? `${d}${g.arena ? `, ${g.arena}` : ''}. Mål, videor, skott och spelarstatistik.` : `${d} kl. ${g.start.slice(11, 16)}${g.arena ? `, ${g.arena}` : ''}. Odds, form och uppställningar.` });
  }
  for (const d of dates) write(`/matcher/${d}`, { title: `Matcher ${day(d, { day: 'numeric', month: 'long', year: 'numeric' })}`, desc: 'Dagens matcher i SHL med resultat och tider.', list: false });

  const { skaters, goalies } = core.seasons[core.cur], now = new Map([...skaters, ...goalies].map((p) => [p.id, p]));
  for (const id of new Set([...Object.keys(bios), ...now.keys()])) {
    const p = now.get(id), b = p || bios[id], photo = core.headshots[id]?.[1];
    if (!/^[\w-]+$/.test(id) || !b?.name) continue;
    const line = !p ? 'Karriär och statistik i SHL.' : p.pos === 'GK' ? `${n(p.gpi, 'match', 'matcher')}, ${String(p.svp).replace('.', ',')} % räddade skott och ${n(p.so, 'nolla', 'nollor')} i SHL ${season}.`
      : `${n(p.g, 'mål', 'mål')} och ${n(p.a, 'assist', 'assist')} på ${n(p.gp, 'match', 'matcher')} i SHL ${season}.`;
    write(`/spelare/${id}`, { title: b.name, desc: `${b.team ? `${name(b.team)}. ` : ''}${line}`, ...(photo ? { img: photo, big: false } : {}), tabs: p ? ['karriar', 'matchlogg', 'mal'] : [], list: !!p });
  }
  for (const a of core.news) write(`/nyheter/${a.id}`, { title: a.title, desc: a.intro || 'Nyheter från SHL.', ...(a.img ? { img: a.img, big: false } : {}), list: false });

  for (const f of readdirSync('cache/og')) if (!used.has(f)) rmSync(`cache/og/${f}`);
  writeFileSync('site/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${index.map((u) => `<url><loc>${esc(u)}</loc></url>`).join('\n')}\n</urlset>\n`);
  writeFileSync('site/robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
  return index.length;
}
