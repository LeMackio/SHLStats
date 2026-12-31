// Why a player is missing from a line-up, and for how long. Nobody publishes a list, so it is put together from
//   - the squads at the World Juniors (Wikipedia),
//   - the current suspensions (shl.se/disciplinarenden),
//   - what the clubs and the SHL write: injury updates, match previews and line-ups.
// The articles are only read for players who missed their team's latest game, and only those published after the player's own last
// game, so an old injury never shows. What can't be tied to one player with certainty is left out: no reason beats a wrong one.

const MONTHS = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const NUMS = { en: 1, ett: 1, två: 2, tre: 3, fyra: 4, fem: 5, sex: 6, sju: 7, åtta: 8, nio: 9, tio: 10, elva: 11, tolv: 12 };
const NUM = `(\\d{1,2}|${Object.keys(NUMS).join('|')})`;
const num = (s) => NUMS[s.toLowerCase()] ?? Number(s);
const L = '\\p{L}';
const word = (s) => new RegExp(`(?<!${L})(?:${s})(?!${L})`, 'iu');
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const day = (d, plus = 0) => new Date(Date.parse(d.slice(0, 10)) + plus * 864e5).toISOString().slice(0, 10);

export const KEYWORDS = /skad|sjuk|avstäng|opere|JVM|junior-VM|dag[- ](?:till|för)[- ]dag|rehab|spelbar|överkropp|underkropp|frånvar|privata skäl/i;

// [what to look for, Swedish, English], the exact places before "upper body" and "lower body"
const PARTS = [
  ['knä(?:t|et|skada\\w*|operation\\w*)?', 'Knäskada', 'Knee injury'], ['hand(?:en|skada\\w*|led\\w*)', 'Handskada', 'Hand injury'], ['axel(?:n|skada\\w*)|axlar(?:na)?', 'Axelskada', 'Shoulder injury'],
  ['fot(?:en|skada\\w*|led\\w*)', 'Fotskada', 'Foot injury'], ['ljumsk\\w*', 'Ljumskskada', 'Groin injury'], ['rygg(?:en|skada\\w*|problem)', 'Ryggskada', 'Back injury'], ['hjärnskakning\\w*', 'Hjärnskakning', 'Concussion'],
  ['nacke\\w*|nackskada\\w*', 'Nackskada', 'Neck injury'], ['huvudet|huvudskada\\w*', 'Huvudskada', 'Head injury'], ['ansikt\\w*|käk\\w*', 'Ansiktsskada', 'Facial injury'], ['finger\\w*|tumme\\w*', 'Fingerskada', 'Finger injury'],
  ['revben\\w*', 'Revbensskada', 'Rib injury'], ['armen|armbåge\\w*|armskada\\w*', 'Armskada', 'Arm injury'], ['lår(?:et|skada\\w*)|vad(?:en|skada\\w*)|benet|benskada\\w*|benbrott', 'Benskada', 'Leg injury'], ['höft\\w*', 'Höftskada', 'Hip injury'],
  ['överkropp\\w*', 'Överkroppsskada', 'Upper-body injury'], ['underkropp\\w*', 'Underkroppsskada', 'Lower-body injury'],
].map(([re, sv, en]) => [word(re), sv, en]);

const INJURED = new RegExp(`skadelist|skadesid|skadeläget|skada(?:d|de|des|n|ts)?(?!${L})|(?:knä|hand|fot|axel|rygg|lår|överkropps|underkropps|förslitnings|skär|muskel|ljumsk)skad|skadekänning|skadesmäll|sjukstuga|opere|rehab|läkkött|hjärnskakning`, 'iu');
const SICK = word('sjuk|sjukdom|magsjuka?|influensan?|förkyld');
const PRIVATE = /(?:privata|personliga|familjära) skäl|pappaledig|föräldraledig/i;
const BANNED = word('avstängd');
const WELL = /återställd|comeback|åter tillgänglig|redo för spel|skadefri|friskförklar|tillbaka i (?:full träning|spel|laget|lineup)|är tillbaka/i;
const PAST = /i somras|kunde (?:han )?inte börja|inledningen av säsongen|hade då missat|förra (?:säsongen|året|vintern)|i fjol|ifjol|karriären|(?:säsongen|under|sedan|år) 20\d\d|utan att vara|aldrig .{0,20}skad/i;

/** How long, from a piece of text: { sv, en, to } where `to` is the day it stops being true. rel: counted from the article's day. */
function timeOf(s, date) {
  let m;
  const months = (n) => n * 31, off = `(?:borta|missa\\w*|frånvar\\w*|ur spel|tar?|vila\\w*|bort)`;
  if ((m = s.match(new RegExp(`${off}[^.]{0,30}?(?:ett par|några|någon|nån|flera) (veck(?:a|or)|månad(?:er)?)(?!${L})`, 'iu'))) && !/varit borta|senaste/i.test(m[0])) {
    const w = /^v/i.test(m[1]);
    return { sv: `några ${w ? 'veckor' : 'månader'}`, en: `a few ${w ? 'weeks' : 'months'}`, to: day(date, w ? 28 : 93), rel: 1 };
  }
  if (/(?:resten av|över för) (?:den här )?säsongen|säsongen är över/i.test(s)) { const y = Number(date.slice(0, 4)) + (date.slice(5, 7) >= '07' ? 1 : 0); return { sv: 'resten av säsongen', en: 'rest of the season', to: `${y}-06-01` }; }
  if ((m = s.match(new RegExp(`(?<!${L})${NUM}\\s?(?:-|–|till|eller)\\s?${NUM} (veckor|månader)`, 'iu')))) {
    const [a, b, w] = [num(m[1]), num(m[2]), /^v/i.test(m[3])];
    if (b > a) return { sv: `${a}–${b} ${w ? 'veckor' : 'månader'}`, en: `${a}–${b} ${w ? 'weeks' : 'months'}`, to: day(date, w ? b * 7 : months(b)), rel: 1 };
  }
  if ((m = s.match(new RegExp(`${off}[^.]{0,30}?(?<!senaste )(?<!${L})${NUM} (veck(?:a|or)|månad(?:er)?)(?!${L})(?! sedan)`, 'iu'))) && !/varit borta/i.test(m[0])) {
    const n = num(m[1]), w = /^v/i.test(m[2]);
    return { sv: `${n} ${w ? (n > 1 ? 'veckor' : 'vecka') : n > 1 ? 'månader' : 'månad'}`, en: `${n} ${w ? 'week' : 'month'}${n > 1 ? 's' : ''}`, to: day(date, w ? n * 7 : months(n)), rel: 1 };
  }
  if ((m = s.match(new RegExp(`${off}[^.]{0,30}?(?:till|förrän)(?: och med| i| efter)?( början av| mitten av| slutet av)? (${MONTHS.join('|')})(?!${L})`, 'iu')))) {
    const i = MONTHS.indexOf(m[2].toLowerCase()), y = Number(date.slice(0, 4)) + (i + 1 < Number(date.slice(5, 7)) ? 1 : 0), w = (m[1] || '').trim().toLowerCase();
    return { sv: `till ${w ? w + ' ' : ''}${MONTHS[i]}`, en: `until ${{ 'början av': 'early ', 'mitten av': 'mid-', 'slutet av': 'late ' }[w] || ''}${MONTHS_EN[i]}`, to: day(`${y}-${String(i + 1).padStart(2, '0')}-01`, 27) };
  }
  if (/dag[- ](?:till|för)[- ]dag/i.test(s)) return { sv: 'dag till dag', en: 'day to day', to: day(date, 14) };
  if ((m = s.match(/(?:början|inledningen) av (20\d\d|det nya året|nästa år)/i))) { const y = Number(m[1]) || Number(date.slice(0, 4)) + (date.slice(5, 7) > '06' ? 1 : 0); return { sv: `åter i början av ${y}`, en: `back in early ${y}`, to: `${y}-02-01` }; }
  if ((m = s.match(new RegExp(`(?:spel|tillbaka|comeback|redo)[^.]{0,30}?(?:in i|under|i) (${MONTHS.join('|')})(?!${L})`, 'iu')))) {
    const i = MONTHS.indexOf(m[1].toLowerCase()), y = Number(date.slice(0, 4)) + (i + 1 < Number(date.slice(5, 7)) ? 1 : 0);
    return { sv: `åter i ${MONTHS[i]}`, en: `back in ${MONTHS_EN[i]}`, to: day(`${y}-${String(i + 1).padStart(2, '0')}-01`, 30) };
  }
  if (/efter (?:årsskiftet|nyår)/i.test(s)) return { sv: 'åter efter nyår', en: 'back after New Year', to: `${Number(date.slice(0, 4)) + 1}-01-20` };
  if (/obestämd tid/i.test(s)) return { sv: 'obestämd tid', en: 'indefinitely', to: day(date, 45) };
  if (/(?:en längre tid|borta länge|långtidsskad)/i.test(s)) return { sv: 'en längre tid', en: 'long term', to: day(date, 60) };
  return null;
}

/** The article's own text, one paragraph a line, without the page around it */
export function articleText(html) {
  const plain = html.replace(/<(script|style|nav|header|footer)\b[\s\S]*?<\/\1>/gi, '').replace(/<\/(p|li|h\d|div)>|<br[^>]*>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x([\da-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&([aouAOU])uml;/g, (_, c) => ({ a: 'ä', o: 'ö', u: 'ü', A: 'Ä', O: 'Ö', U: 'Ü' })[c]).replace(/&aring;/g, 'å').replace(/&Aring;/g, 'Å').replace(/&eacute;/g, 'é').replace(/&ndash;/g, '–');
  const lines = plain.replace(/[ \t\u00a0]+/g, ' ').replace(/\s*\n\s*/g, '\n').replace(/\n(?=[a-zåäö(])/g, ' ');
  const from = lines.indexOf('Publicerad:'), to = lines.indexOf('\nSenaste nytt', Math.max(0, from));
  return lines.slice(Math.max(0, from), to > 0 ? to : undefined);
}

/** Everything one article says about one player: { why, part, op, time } , { well: true } or null */
export function readArticle(text, date, p, squad, own, title = '') {
  if (!text.includes(p.name)) return null;
  const sur = (x) => x.name.split(' ').slice(1).join(' ');
  // By surname only in the club's own articles, and only when nobody else in the squad has it
  const names = squad.map((x) => ({ x, re: `${esc(x.name)}${own && squad.filter((y) => sur(y) === sur(x)).length === 1 ? `|${esc(sur(x))}` : ''}` }));
  const found = {}, about = title.includes(sur(p)); // an article about this player: "he" is him all the way through
  const add = (s, rest = s) => {
    if (PAST.test(s)) return;
    if (WELL.test(rest) && !INJURED.test(rest.replace(/efter (?:en |sin )?(?:tidigare )?skada\w*/i, ''))) { if (!found.why) found.well = true; return; }
    const why = PRIVATE.test(s) ? 'privat' : BANNED.test(s) ? 'avstängd' : /JVM|junior-VM/.test(s) ? 'jvm' : INJURED.test(s) || (/borta|spelbar/i.test(rest) && timeOf(rest, date)) || PARTS.slice(-2).some(([re]) => re.test(rest)) ? 'skada' : SICK.test(s) ? 'sjuk' : null;
    if (why && !found.why) found.why = why;
    if (found.why !== 'skada' && found.why !== 'sjuk') return;
    const part = PARTS.find(([re]) => re.test(rest));
    if (part && !found.part) found.part = [part[1], part[2]];
    if (/opere(?:ra|ras|rats|rades)(?!\p{L})|operation/iu.test(rest)) found.op = 1;
    const time = timeOf(rest, date);
    if (time && !found.time) found.time = time;
  };

  // A club's list of who is out: "#7 Marcus HardegårdÖverkropp"
  const list = text.match(new RegExp(`${esc(p.name)} ?[-–:(]? ?(Överkropp|Underkropp|Sjuk|JVM|Avstängd|Privata skäl|Långtidsskadad|Skadad|skadad|avstängd|sjuk)`));
  if (list) add(list[1], list[1]);
  // A section of its own: the name alone on a line, and the text under it until the next name
  const lines = text.split('\n'), at = lines.findIndex((l) => l.trim().replace(/[:.]$/, '') === p.name);
  if (at >= 0) {
    const rest = lines.slice(at + 1), end = rest.findIndex((l) => l.length < 60 && squad.some((x) => l.includes(x.name)));
    const part = rest.slice(0, end < 0 ? 4 : end).join(' ');
    if (part.length < 900 && (INJURED.test(part) || /borta|spelbar|i spel/i.test(part)) && /skad|rehab/i.test(text)) { add(`skada ${part}`, part); }
  }

  const sentences = text.split(/\n|(?<=[.!?]) (?=[–\p{Lu}])/u);
  sentences.forEach((full, i) => {
    for (const s of full.split(/(?<!\p{L})(?:medan|men)(?!\p{L})|,? och där /iu)) {
      const hits = names.flatMap(({ x, re }) => [...s.matchAll(new RegExp(`(?<!${L})(?:${re})(?!${L})`, 'gu'))].map((m) => ({ x, a: m.index, b: m.index + m[0].length }))).sort((a, b) => a.a - b.a);
      const k = hits.findIndex((h) => h.x === p);
      if (k < 0) continue;
      // Names in a row ("A, B och forwarden C") share what is said about them
      const joined = (g, h) => new RegExp(`^(?:,|och|samt|även|backen|forwarden|centern|målvakten|kaptenen|\\p{L}*(?:trion|duon)|\\s)*$`, 'iu').test(s.slice(g.b, h.a));
      let f = k, l = k;
      while (f > 0 && joined(hits[f - 1], hits[f])) f--;
      while (l < hits.length - 1 && joined(hits[l], hits[l + 1])) l++;
      const before = s.slice(f ? hits[f - 1].b : 0, hits[f].a), after = s.slice(hits[l].b, hits[l + 1]?.a);
      if (/ersätt\w*(?! av)|i stället för/i.test(after.slice(0, 40)) || /ersätts av/i.test(before)) continue; // the one who comes in
      // What was said before the name only counts when it leads up to it: "på skadelistan finns …", "skadade …"
      const lead = !f && /skadelist|skadesid|skadad[ea]? (?:\p{L}+ )?$|skada på (?:\p{L}+ )?$|utan (?:skadade )?|avstängde |frånvaro/iu.test(before) ? before : '';
      // … and the sentences after it as long as they say "han"
      let more = '';
      let gap = about ? 2 : 1; // sentences without "han" to look past, as long as they name nobody else
      if (f === l && l === hits.length - 1) for (const n of sentences.slice(i + 1, i + 4)) {
        if (squad.some((x) => word(esc(sur(x))).test(n))) break;
        if (/(?<!\p{L})(?:han|honom|skadan)(?!\p{L})/iu.test(n)) more += ` ${n}`; else if (!gap-- || /\p{Lu}\p{Ll}+ \p{Lu}\p{Ll}+/u.test(n)) break;
      }
      const rest = after + more;
      if (lead || KEYWORDS.test(rest) || WELL.test(rest) || timeOf(rest, date)) add(`${lead} ${rest}`, rest);
    }
  });
  return found.why || found.well ? found : null;
}

/** The latest word on a player. articles: newest first, all published after the player's last game */
export function reasonFor(p, squad, articles, today) {
  let out = null;
  for (const a of articles) {
    const r = readArticle(a.text, a.date, p, squad, a.code !== 'SHL', a.title);
    if (!r) continue;
    if (r.well && !r.why) break;
    if (!out) out = { why: r.why, date: a.date.slice(0, 10), url: a.url };
    if (r.why !== out.why) continue;
    if (r.part && (!out.part || /kropps/.test(out.part[0]))) out.part = r.part;
    if (r.op) out.op = 1;
    if (r.time && !out.told) out.told = r.time.to;
    if (r.time && !out.time && r.time.to >= today) out.time = { ...r.time, date: a.date.slice(0, 10) };
  }
  // Old news with nothing said about how long: they may be fit again and just not picked
  if (out && !out.time && (out.date < day(today, -40) || (out.date < day(today, -14) && out.told < day(today, -7)))) return null;
  return out;
}

const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ø/g, 'o').replace(/æ/g, 'ae').toLowerCase();
/** Is the player in the World Juniors squads? wiki: the source of Wikipedia's page of rosters */
export function juniorSquad(wiki) {
  const rows = wiki.split('\n').filter((l) => l.startsWith('|')).map(plain);
  return (name) => { const t = plain(name).split(/[\s-]+/); return rows.some((r) => t.every((x) => new RegExp(`(^|[^a-z])${esc(x)}([^a-z]|$)`).test(r))); };
}

/** The suspensions running now: [{ name, until }] */
export function suspensions(html, names) {
  const t = articleText(html), a = t.search(/AKTUELLA AVSTÄNGNINGAR/i), b = t.search(/Tidigare disciplinärenden/i);
  if (a < 0) return [];
  const now = t.slice(a, b > a ? b : undefined).replace(/\n/g, ' '), out = [];
  for (const m of now.matchAll(new RegExp(`t\\.?o\\.?m\\.? (?:den )?(\\d{1,2}) (${MONTHS.join('|')}) (20\\d\\d)`, 'gi'))) {
    const head = now.slice(0, m.index), name = names.map((n) => [head.lastIndexOf(n), n]).sort((x, y) => y[0] - x[0])[0];
    if (name?.[0] >= 0) out.push({ name: name[1], until: `${m[3]}-${String(MONTHS.indexOf(m[2].toLowerCase()) + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}` });
  }
  return out;
}

const short = (d) => { const [, m, n] = d.split('-').map(Number); return [`${n} ${MONTHS[m - 1].slice(0, 3)}`, `${n} ${MONTHS_EN[m - 1].slice(0, 3)}`]; };
/** What the site shows: why and how long in both languages, with the article it comes from. back: out until now, available again */
export const shown = {
  injury: (o) => ({ r: o.why === 'sjuk' ? ['Sjuk', 'Ill'] : o.why === 'privat' ? ['Privata skäl', 'Personal reasons'] : o.part || (o.op ? ['Opererad', 'Had surgery'] : ['Skadad', 'Injured']),
    ...(o.time && { t: o.time.rel ? [`${o.time.sv} från ${short(o.time.date)[0]}`, `${o.time.en} from ${short(o.time.date)[1]}`] : [o.time.sv, o.time.en] }), d: o.date, url: o.url }),
  juniors: (until) => ({ r: ['JVM', 'World Juniors'], t: [`till ${short(until)[0]}`, `until ${short(until)[1]}`], jvm: 1 }),
  ban: (until) => ({ r: ['Avstängd', 'Suspended'], t: [`till och med ${short(until)[0]}`, `through ${short(until)[1]}`] }),
};
