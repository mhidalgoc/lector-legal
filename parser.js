/* Lector Legal VE — analizador de documentos legales
   Detecta títulos, capítulos, secciones y artículos, arma el índice y
   prepara la búsqueda. Sin dependencias: funciona en el navegador (script
   clásico) y en Node (pruebas). */

(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.LectorLegalParser = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
"use strict";

const PARSER_VERSION = "1.0.0";

/* ------------------------------------------------------------------ */
/* Utilidades de texto                                                 */
/* ------------------------------------------------------------------ */

function normalize(s) {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Normaliza conservando un mapa posición-normalizada → posición-original. */
function normalizeWithMap(s) {
  const src = String(s || "");
  let out = "";
  const map = [];
  for (let i = 0; i < src.length; i++) {
    const base = src[i].normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    for (const ch of base) {
      out += ch;
      map.push(i);
    }
  }
  return { text: out, map };
}

const ROMAN_VALID = /^M{0,4}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/;
const ROMAN_VALUE = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };

function romanToInt(s) {
  const t = String(s || "").toUpperCase();
  if (!t || !ROMAN_VALID.test(t)) return null;
  let total = 0;
  for (let i = 0; i < t.length; i++) {
    const v = ROMAN_VALUE[t[i]];
    const next = ROMAN_VALUE[t[i + 1]] || 0;
    total += v < next ? -v : v;
  }
  return total;
}

const ORDINALS = {
  primero: 1, primera: 1, segundo: 2, segunda: 2, tercero: 3, tercera: 3,
  cuarto: 4, cuarta: 4, quinto: 5, quinta: 5, sexto: 6, sexta: 6,
  septimo: 7, septima: 7, octavo: 8, octava: 8, noveno: 9, novena: 9,
  decimo: 10, decima: 10, undecimo: 11, undecima: 11,
  duodecimo: 12, duodecima: 12, decimoprimero: 11, decimoprimera: 11,
  decimosegundo: 12, decimosegunda: 12, unico: null, unica: null
};

function headingTokenValue(token) {
  const t = String(token || "").trim();
  if (!t) return null;
  const plain = normalize(t);
  if (!plain) return null;
  if (ROMAN_VALID.test(t.toUpperCase()) && /[IVXLCDM]/i.test(t)) {
    return { order: romanToInt(t), display: t.toUpperCase() };
  }
  if (/^\d{1,3}$/.test(t)) return { order: Number(t), display: t };
  if (plain === "unico" || plain === "unica") return { order: null, display: "ÚNICO", unique: true };
  const parts = plain.split(/\s+/);
  if (parts.length === 2) {
    const a = ORDINALS[parts[0]];
    const b = ORDINALS[parts[1]];
    if (a && b) return { order: a + b, display: t.toUpperCase() };
  }
  if (parts.length === 1 && ORDINALS[parts[0]]) {
    return { order: ORDINALS[parts[0]], display: t.toUpperCase() };
  }
  return null;
}

/** Limpia el texto que llega de un PDF o de un archivo de texto. */
function cleanDocumentText(raw) {
  if (typeof raw !== "string") return "";
  let text = raw.replace(/\r\n?/g, "\n");
  text = text.replace(/[\u0000\u00ad\u200b\u200c\u200d\ufeff]/g, "");
  text = text.replace(/\u00a0/g, " ");
  text = text.replace(/\u000c/g, "\n");
  // Une palabras partidas por guion al final de una línea.
  text = text.replace(/([a-záéíóúüñ])-\n([a-záéíóúüñ])/giu, "$1$2");

  let lines = text.split("\n");

  // Numeración de página suelta (1, 2, 3…) cuando hay muchas.
  const bareNumbers = lines.filter((l) => /^[ \t]*\d{1,4}[ \t]*$/.test(l)).length;
  const dropBareNumbers = bareNumbers >= 5;

  // Líneas repetidas: encabezados y pies de página de la Gaceta.
  const counts = new Map();
  for (const line of lines) {
    const t = line.trim();
    if (!t || t.length > 140) continue;
    counts.set(t, (counts.get(t) || 0) + 1);
  }
  const repeated = new Set();
  for (const [line, n] of counts) {
    if (n < 4) continue;
    const looksLikeRunningHead =
      /gaceta|p[áa]gina|www\.|https?:|rep[úu]blica bolivariana|a[ñn]o\s+[ivxlcdm\d]|n[°º]\s*\d/i.test(line);
    const shortAndPlain = n >= 6 && line.length < 100 && !/[.;:]$/.test(line) && line.split(/\s+/).length <= 14;
    if (looksLikeRunningHead || shortAndPlain) repeated.add(line);
  }

  const out = [];
  for (const line of lines) {
    const t = line.trim();
    if (dropBareNumbers && /^\d{1,4}$/.test(t)) continue;
    if (repeated.has(t)) continue;
    if (/^[ \t]*[_=~*·•.\-–—]{4,}[ \t]*$/.test(t)) continue;
    out.push(line.replace(/[ \t]+$/g, ""));
  }

  let clean = out.join("\n");
  clean = clean.replace(/\n{4,}/g, "\n\n\n");
  clean = clean.replace(/^\n+|\n+$/g, "");
  return clean;
}

/* ------------------------------------------------------------------ */
/* Detección de encabezados                                            */
/* ------------------------------------------------------------------ */

const RE_HEADING_START = /^[ \t]*(t[íi]tulo|cap[íi]tulo|secci[óo]n|parte|libro)\b(.*)$/iu;
const RE_DISPOSICIONES =
  /^[ \t]*(disposici[óo]n(?:es)?\s+(?:transitori[ao]s?|final(?:es)?|derogatori[ao]s?|generales?|complementarias?|adicionales?)|r[ée]gimen\s+(?:de\s+)?transitori[oa])\b(.*)$/iu;
const RE_PREAMBLE = /^[ \t]*(pre[áa]mbulo|exposici[óo]n\s+de\s+motivos|considerandos?)\b[ \t]*[.:]?[ \t]*(.*)$/iu;

const HEADING_LABEL = {
  titulo: "TÍTULO", capitulo: "CAPÍTULO", seccion: "SECCIÓN", parte: "PARTE", libro: "LIBRO"
};

function cleanRubric(s) {
  return String(s || "")
    .replace(/^[\s.:;,\-–—)\]]+/, "")
    .replace(/[\s.:;,\-–—]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function matchHeading(line) {
  const text = line.replace(/\s+$/, "");
  if (!text.trim() || text.trim().length > 220) return null;

  const disp = text.match(RE_DISPOSICIONES);
  if (disp) {
    return {
      kind: "disposicion",
      label: disp[1].toUpperCase(),
      title: cleanRubric(disp[2]),
      order: null,
      col: 0
    };
  }

  const pre = text.match(RE_PREAMBLE);
  if (pre) {
    return {
      kind: "preambulo",
      label: pre[1].toUpperCase(),
      title: cleanRubric(pre[2]),
      order: null,
      col: 0
    };
  }

  const m = text.match(RE_HEADING_START);
  if (!m) return null;
  const kind = normalize(m[1]);
  let rest = m[2].trim();
  let token = null;

  if (rest) {
    const tm = rest.match(/^([\p{Lu}]{1,24}(?:[ \t]+[\p{Lu}]{2,18})?|\d{1,3})(?![\p{L}])/u);
    if (tm) {
      const value = headingTokenValue(tm[1]);
      if (value) {
        token = { ...value, raw: tm[1] };
        rest = rest.slice(tm[0].length);
      }
    }
  }

  return {
    kind,
    label: HEADING_LABEL[kind] + (token ? " " + token.display : ""),
    title: cleanRubric(rest),
    order: token ? token.order : null,
    unique: !!(token && token.unique),
    col: 0
  };
}

/* ------------------------------------------------------------------ */
/* Detección de artículos                                              */
/* ------------------------------------------------------------------ */

const RE_ARTICLE =
  /(?:art[íifl1]culo|art\.)(?![\p{L}])[ \t]*(?:n[°ºo]\.?[ \t]*)?(\d{1,4})(?:[ \t]*(?:-|–)?[ \t]*(bis|ter|qu[aá]ter|quinquies|sexies|septies|octies))?/giu;

const RE_ARTICLE_UNICO = /art[íifl1]culo[ \t]+[úu]nico(?![\p{L}])/giu;

function hasArticleContext(line, index) {
  const before = line.slice(0, index);
  return (
    /^[ \t]*$/.test(before) ||
    /[.;:][ \t]*$/.test(before) ||
    /[ \t]{2,}$/.test(before) ||
    /[»”"')\]]$/.test(before)
  );
}

function matchArticles(line) {
  const found = [];

  RE_ARTICLE_UNICO.lastIndex = 0;
  let unique;
  while ((unique = RE_ARTICLE_UNICO.exec(line))) {
    if (!hasArticleContext(line, unique.index)) continue;
    found.push({
      col: unique.index,
      end: unique.index + unique[0].length,
      number: "Único",
      suffix: "",
      label: "Artículo Único"
    });
  }

  RE_ARTICLE.lastIndex = 0;
  let m;
  while ((m = RE_ARTICLE.exec(line))) {
    if (!hasArticleContext(line, m.index)) continue;

    const after = line.slice(m.index + m[0].length);
    if (/^[°ºª]/.test(after)) {
      /* «1º», «1°»: el ordinal pertenece al encabezado. */
    } else if (/^[\p{L}0-9]/u.test(after)) {
      continue;
    }

    const number = String(Number(m[1]));
    const suffix = m[2] ? m[2].toLowerCase() : "";
    found.push({
      col: m.index,
      end: m.index + m[0].length,
      number,
      suffix,
      label: `Artículo ${number}${suffix ? " " + suffix.toUpperCase() : ""}`
    });
  }

  return found.sort((a, b) => a.col - b.col);
}

/* ------------------------------------------------------------------ */
/* Jerarquía normativa (pirámide de Kelsen)                            */
/* ------------------------------------------------------------------ */

const HIERARCHY = [
  {
    id: 1,
    key: "constitucion",
    name: "Constitución",
    short: "Constitución",
    desc: "Norma suprema del ordenamiento jurídico."
  },
  {
    id: 2,
    key: "organica",
    name: "Leyes orgánicas y tratados",
    short: "Leyes orgánicas",
    desc: "Leyes orgánicas, leyes aprobatorias de tratados y convenios internacionales."
  },
  {
    id: 3,
    key: "ordinaria",
    name: "Leyes ordinarias y códigos",
    short: "Leyes y códigos",
    desc: "Leyes ordinarias, códigos y decretos con rango, valor y fuerza de ley."
  },
  {
    id: 4,
    key: "reglamento",
    name: "Reglamentos y decretos",
    short: "Reglamentos",
    desc: "Reglamentos, decretos y actos del Ejecutivo Nacional."
  },
  {
    id: 5,
    key: "resolucion",
    name: "Resoluciones y actos administrativos",
    short: "Resoluciones",
    desc: "Resoluciones, providencias, acuerdos, ordenanzas y circulares."
  },
  {
    id: 6,
    key: "otro",
    name: "Otros documentos",
    short: "Sin clasificar",
    desc: "Gacetas completas, compilaciones o textos que no encajan en un nivel."
  }
];

function tierFromLabel(label) {
  const s = normalize(label);
  if (!s) return null;

  if (/^constitucion\b/.test(s) || /\bconstitucion de la republica bolivariana\b/.test(s)) return 1;
  if (/^ley organica\b/.test(s) || /^ley aprobatoria\b/.test(s)) return 2;
  if (/^tratado\b/.test(s) || /^convenio\b/.test(s) || /^acuerdo internacional\b/.test(s)) return 2;
  if (/^decreto\b/.test(s)) {
    return /rango[^\n]*ley|decreto ley|decreto-ley|fuerza de ley/.test(s) ? 3 : 4;
  }
  if (/^reglamento\b/.test(s)) return 4;
  if (/^ley\b/.test(s)) return 3;
  if (/^codigo\b/.test(s)) return 3;
  if (/^(resolucion|providencia|acuerdo|ordenanza|circular|instruccion|notificacion)\b/.test(s)) return 5;
  return null;
}

const RE_TIER_HEADING =
  /^(constitucion|ley|codigo|decreto|reglamento|resolucion|providencia|acuerdo|ordenanza|estatuto|texto unico)\b/;

function looksLikeDocumentHeading(line) {
  const t = String(line || "").trim();
  if (t.length < 6 || t.length > 220) return false;
  if (/[.;]$/.test(t)) return false;
  if (!RE_TIER_HEADING.test(normalize(t))) return false;
  if (/^(articulo|capitulo|titulo|seccion)\b/.test(normalize(t))) return false;
  return true;
}

/** Ubica un documento en un nivel de la pirámide a partir de su título,
 *  su nombre de archivo y los encabezados de sus primeras líneas. */
function classifyDocument(title, text, source) {
  const titleTier = tierFromLabel(title);
  const sourceName = String(source || "")
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ");
  const sourceTier = tierFromLabel(sourceName);
  const direct = [titleTier, sourceTier].filter((tier) => tier !== null);

  // Un título o un nombre de archivo que identifique Constitución, ley, código,
  // reglamento o decreto manda sobre el resto.
  if (direct.length && Math.min(...direct) <= 4) return Math.min(...direct);

  // Si solo hay «Resolución» (o nada), se buscan encabezados propios del texto:
  // así un PDF que trae una portada de Gaceta o una resolución delante y luego
  // el CÓDIGO ORGÁNICO TRIBUTARIO se clasifica por el código.
  const lines = String(text || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 45);

  const headingTiers = [];
  for (const line of lines) {
    if (/^gaceta oficial/i.test(line)) continue;
    if (!looksLikeDocumentHeading(line)) continue;
    const tier = tierFromLabel(line);
    if (tier) headingTiers.push(tier);
  }

  if (headingTiers.length) return Math.min(...headingTiers);
  return direct.length ? Math.min(...direct) : 6;
}

/* ------------------------------------------------------------------ */
/* Parseo principal                                                    */
/* ------------------------------------------------------------------ */

const LEVELS = {
  parte: 1, libro: 2, titulo: 3, preambulo: 6, capitulo: 4, disposicion: 6, seccion: 5
};

function looksLikeHeadingTitle(s) {
  const t = String(s || "").trim();
  if (!t || t.length > 110) return false;
  if (/[.;:]/.test(t)) return false;
  if (/^art[íi]culo\b/i.test(t)) return false;
  if (/^\d+$/.test(t)) return false;
  const words = t.split(/\s+/);
  if (words.length > 14) return false;
  if (/^(?:de|del|la|las|el|los|y|e|o|u|en|con|por|para|que|su|sus|al|a)$/i.test(words[words.length - 1])) return false;
  return /[\p{L}]/u.test(t);
}

function tidyBody(s) {
  let t = String(s || "");
  t = t.replace(/\r/g, "");
  t = t.replace(/^[ \t]*\n+/, "");
  t = t.replace(/^[\s.:;,\-–—°º]+/, "");
  t = t.replace(/[ \t]+/g, " ");
  t = t.replace(/ ?\n ?/g, "\n");
  t = t.replace(/\n{3,}/g, "\n\n");
  t = t.replace(/^[\s]+|[\s]+$/g, "");
  return t;
}

function shortLabel(h) {
  if (!h) return "";
  return h.label + (h.title ? ` — ${h.title}` : "");
}

function parseDocument(raw, options = {}) {
  const text = cleanDocumentText(raw);
  const lineList = [];
  {
    let pos = 0;
    for (const line of text.split("\n")) {
      lineList.push({ text: line, start: pos });
      pos += line.length + 1;
    }
  }

  /* 1. Eventos (encabezados y artículos) en orden. */
  const events = [];
  for (let i = 0; i < lineList.length; i++) {
    const line = lineList[i];
    if (!line.text.trim()) continue;

    const head = matchHeading(line.text);
    if (head) {
      const previous = events[events.length - 1];
      const bareTitleBefore =
        previous &&
        previous.kind === "heading" &&
        ["titulo", "capitulo", "seccion", "parte", "libro"].includes(previous.sub) &&
        !previous.title &&
        previous.line === i - 1;
      // «TÍTULO I» + «DISPOSICIONES GENERALES»: la segunda línea es el
      // título del primero, no una sección independiente.
      if (head.kind === "disposicion" && bareTitleBefore) continue;

      events.push({
        kind: head.kind === "preambulo" ? "preambulo" : "heading",
        sub: head.kind,
        line: i,
        col: head.col,
        matchEnd: line.text.length,
        label: head.label,
        title: head.title,
        order: head.order,
        start: line.start
      });
      continue;
    }

    for (const art of matchArticles(line.text)) {
      events.push({
        kind: "article",
        line: i,
        col: art.col,
        matchEnd: art.end,
        number: art.number,
        suffix: art.suffix,
        label: art.label,
        start: line.start
      });
    }
  }

  /* 2. Bloques con su texto. */
  const blocks = [];
  for (let k = 0; k < events.length; k++) {
    const ev = events[k];
    const bodyStart = ev.start + ev.matchEnd;
    const next = events[k + 1];
    const endAbs = next ? next.start + next.col : text.length;
    let body = text.slice(Math.min(bodyStart, endAbs), endAbs);

    const block = {
      id: "b" + k,
      kind: ev.kind === "article" ? "article" : "heading",
      type: ev.kind === "article" ? "article" : ev.sub,
      label: ev.label,
      title: ev.title || "",
      line: ev.line + 1,
      start: ev.start + ev.col,
      end: endAbs
    };

    if (ev.kind === "article") {
      block.number = ev.number;
      block.suffix = ev.suffix;
      block.numValue = /^\d+$/.test(ev.number) ? Number(ev.number) : null;
    } else {
      block.order = ev.order ?? null;
      // Un título puede venir en la línea siguiente al encabezado.
      const canHaveRubric = ["titulo", "capitulo", "seccion", "parte", "libro"].includes(block.type);
      if (!block.title && canHaveRubric) {
        const parts = body.split("\n");
        const idx = parts.findIndex((l) => l.trim());
        if (idx >= 0) {
          const candidate = parts[idx].trim();
          if (looksLikeHeadingTitle(candidate)) {
            block.title = cleanRubric(candidate);
            parts[idx] = "";
            body = parts.join("\n");
          }
        }
      }
      if (block.label && block.title) block.fullLabel = `${block.label} — ${block.title}`;
      else block.fullLabel = block.label;
    }

    block.text = ev.kind === "article" ? tidyBody(body) : tidyBody(body);
    blocks.push(block);
  }

  /* 3. Jerarquía y rutas. */
  const root = {
    id: "root",
    type: "root",
    label: "Documento",
    title: "",
    shortLabel: "Inicio del documento",
    level: 0,
    children: [],
    articles: [],
    articleCount: 0
  };
  const stack = [{ level: 0, node: root }];
  const articles = [];
  const headings = [];

  for (const block of blocks) {
    if (block.kind === "article") {
      const ancestors = stack.slice(1).map((s) => s.node);
      block.ancestorIds = ancestors.map((n) => n.id);
      block.path = ancestors.map((n) => n.shortLabel);
      stack[stack.length - 1].node.articles.push(block);
      articles.push(block);
      continue;
    }

    const special = block.type === "disposicion" || block.type === "preambulo";
    if (special) stack.length = 1;
    const level = special ? 9 : LEVELS[block.type] ?? 4;
    while (stack.length > 1 && stack[stack.length - 1].level >= level) stack.pop();
    block.level = level;
    const node = {
      id: block.id,
      type: block.type,
      label: block.label,
      title: block.title,
      shortLabel: shortLabel(block),
      level,
      children: [],
      articles: [],
      articleCount: 0,
      block
    };
    block.ancestorIds = stack.slice(1).map((s) => s.node.id);
    stack[stack.length - 1].node.children.push(node);
    stack.push({ level, node });
    headings.push(block);
  }

  const countArticles = (node) => {
    let n = node.articles.length;
    for (const child of node.children) n += countArticles(child);
    node.articleCount = n;
    return n;
  };
  countArticles(root);

  /* 4. Estadísticas. */
  const stats = {
    chars: text.length,
    words: (text.match(/[\p{L}\p{N}]+/gu) || []).length,
    articles: articles.length,
    headings: headings.length,
    titles: headings.filter((h) => h.type === "titulo").length,
    chapters: headings.filter((h) => h.type === "capitulo").length,
    sections: headings.filter((h) => h.type === "seccion").length,
    disposiciones: headings.filter((h) => h.type === "disposicion").length,
    preambulos: headings.filter((h) => h.type === "preambulo").length
  };

  /* 5. Diagnóstico de numeración (por sección). */
  const issues = { duplicates: [], missing: [], outOfOrder: [], empty: [], numbering: [] };
  const groups = new Map();
  const groupKeyFor = (article) => {
    for (let i = article.ancestorIds.length - 1; i >= 0; i--) {
      const anc = blockById(headings, article.ancestorIds[i]);
      if (anc && (anc.type === "disposicion" || anc.type === "preambulo")) return anc.id;
    }
    return "root";
  };

  for (const art of articles) {
    const key = groupKeyFor(art);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(art);
    if (art.text.replace(/\s+/g, " ").length < 20) issues.empty.push(art);
  }

  for (const [group, list] of groups) {
    const seen = new Map();
    for (const art of list) {
      const key = `${art.number}${art.suffix ? "-" + art.suffix : ""}`;
      if (!seen.has(key)) seen.set(key, []);
      seen.get(key).push(art);
    }
    for (const [key, dupes] of seen) {
      if (dupes.length > 1) {
        issues.duplicates.push({
          number: key,
          group,
          articles: dupes
        });
      }
    }

    if (group === "root") {
      const numbers = [...new Set(list.filter((a) => a.numValue).map((a) => a.numValue))].sort((a, b) => a - b);
      if (numbers.length) {
        const present = new Set(numbers);
        const max = numbers[numbers.length - 1];
        const missing = [];
        for (let i = 1; i <= max; i++) if (!present.has(i)) missing.push(i);
        issues.missing = compressRanges(missing);
        issues.numbering = numbers;
      }
      let prev = 0;
      for (const art of list) {
        if (!art.numValue || art.suffix) continue;
        if (art.numValue < prev) {
          issues.outOfOrder.push({ article: art, previous: prev });
        }
        prev = art.numValue;
      }
    }
  }

  const title = options.title || detectTitle(text, "Documento sin título");

  return {
    version: PARSER_VERSION,
    title,
    text,
    blocks,
    articles,
    headings,
    outline: root,
    stats,
    issues,
    parsedAt: Date.now()
  };
}

function blockById(list, id) {
  for (const b of list) if (b.id === id) return b;
  return null;
}

function compressRanges(nums) {
  const out = [];
  let start = null;
  let prev = null;
  for (const n of nums) {
    if (start === null) {
      start = prev = n;
    } else if (n === prev + 1) {
      prev = n;
    } else {
      out.push(start === prev ? String(start) : `${start}–${prev}`);
      start = prev = n;
    }
  }
  if (start !== null) out.push(start === prev ? String(start) : `${start}–${prev}`);
  return out;
}

/* ------------------------------------------------------------------ */
/* Título del documento                                                */
/* ------------------------------------------------------------------ */

function detectTitle(text, fallback = "Documento sin título") {
  const lines = String(text || "").split("\n").slice(0, 80);
  const candidates = [];
  for (const line of lines) {
    const t = line.trim();
    if (t.length < 8 || t.length > 180) continue;
    if (/^gaceta oficial/i.test(t)) continue;
    if (!/^(ley|c[óo]digo|decreto|constituci[óo]n|reglamento|resoluci[óo]n|providencia|acuerdo|ordenanza|estatuto|texto\s+[úu]nico)/i.test(t)) continue;
    candidates.push(t);
  }
  if (!candidates.length) return fallback;

  // Si lo primero que parece título es una resolución (o un acto de menor
  // jerarquía) pero dentro del documento hay un encabezado de ley, código o
  // constitución, se usa ese encabezado: evita titular un código como si fuera
  // la resolución que lo publica.
  const firstRank = tierFromLabel(candidates[0]);
  if (firstRank && firstRank >= 5) {
    const stronger = candidates.find((candidate) => {
      const rank = tierFromLabel(candidate);
      return rank && rank < firstRank;
    });
    if (stronger) return toTitleCase(stronger.replace(/\s+/g, " "));
  }

  const best = candidates[0].replace(/\s+/g, " ");
  return toTitleCase(best);
}

function toTitleCase(s) {
  const small = new Set(["de", "del", "la", "las", "el", "los", "y", "e", "o", "u", "para", "por", "en", "a", "con", "sobre", "contra", "al"]);
  return String(s)
    .toLowerCase()
    .split(/\s+/)
    .map((w, i) => {
      if (i > 0 && small.has(w)) return w;
      if (/^[ivxlcdm]+$/.test(w) && /[ivxlcdm]/.test(w) && w.length <= 6) return w.toUpperCase();
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(" ");
}

/* ------------------------------------------------------------------ */
/* Búsqueda                                                            */
/* ------------------------------------------------------------------ */

function parseArticleNumberQuery(query) {
  const q = String(query || "").trim();
  if (!q) return null;
  const m = q.match(
    /^(?:art[íi]culos?|articulos?|art\.?)?\s*n?[°ºo]?\.?\s*(\d{1,4})(?:\s*[-–]?\s*(bis|ter|qu[aá]ter|quinquies|sexies|septies|octies))?\s*[°º]?\s*\.?$/iu
  );
  if (m) return { number: String(Number(m[1])), suffix: (m[2] || "").toLowerCase() };
  if (/^(?:art[íi]culo|articulo)\s+[úu]nico\.?$/iu.test(q) || /^[úu]nico\.?$/iu.test(q)) {
    return { number: "Único", suffix: "" };
  }
  return null;
}

const searchCache = new WeakMap();

function getNorm(analysis, article) {
  let map = searchCache.get(analysis);
  if (!map) {
    map = new Map();
    searchCache.set(analysis, map);
  }
  if (map.has(article.id)) return map.get(article.id);
  const value = normalize(article.text);
  map.set(article.id, value);
  return value;
}

function articleNumberLabel(article) {
  return article.label;
}

function runSearch(analysis, query, options = {}) {
  const q = String(query || "").trim();
  const limit = options.limit || 60;
  if (!q) return { query: q, kind: "empty", numberHits: [], textHits: [], total: 0 };

  const requested = parseArticleNumberQuery(q);
  if (requested) {
    const numberHits = [];
    for (const art of analysis.articles) {
      if (normalize(art.number) !== normalize(requested.number)) continue;
      if (requested.suffix && art.suffix !== requested.suffix) continue;
      numberHits.push({ article: art, exact: !requested.suffix || art.suffix === requested.suffix });
    }
    numberHits.sort((a, b) => {
      const sa = a.article.suffix === requested.suffix ? 0 : 1;
      const sb = b.article.suffix === requested.suffix ? 0 : 1;
      return sa - sb || (a.article.numValue || 0) - (b.article.numValue || 0);
    });

    if (numberHits.length) {
      return {
        query: q,
        kind: "number",
        requested,
        numberHits: numberHits.slice(0, limit),
        numberTotal: numberHits.length,
        textHits: [],
        total: numberHits.length
      };
    }

    // Sin artículo con ese número: se busca el número como texto.
    const fallback = textSearch(analysis, requested.number, limit);
    return {
      query: q,
      kind: "text",
      requested,
      numberHits: [],
      textHits: fallback.results,
      textTotal: fallback.total,
      total: fallback.total
    };
  }

  const found = textSearch(analysis, q, limit);
  return {
    query: q,
    kind: "text",
    numberHits: [],
    textHits: found.results,
    textTotal: found.total,
    total: found.total
  };
}

function textSearch(analysis, q, limit) {
  const normalizedQuery = normalize(q);
  const tokens = normalizedQuery.split(/\s+/).filter((t) => t.length > 0);
  if (!tokens.length) return { results: [], total: 0 };

  const phrase = normalizedQuery;
  const results = [];
  let total = 0;

  for (const article of analysis.articles) {
    const haystack = getNorm(analysis, article);
    if (!tokens.every((t) => haystack.includes(t))) continue;
    total += 1;

    const match = snippetFor(article.text, tokens, phrase);
    results.push({
      article,
      snippet: match.snippet,
      ranges: match.ranges,
      occurrences: match.occurrences,
      score:
        (haystack.includes(phrase) ? 100 : 0) +
        tokens.filter((t) => normalize(articleNumberLabel(article)).includes(t)).length * 20 +
        Math.min(match.occurrences, 10)
    });
  }

  results.sort((a, b) => b.score - a.score || (a.article.numValue || 0) - (b.article.numValue || 0));
  return { results: results.slice(0, limit), total };
}

function snippetFor(text, tokens, phrase, maxStart = 150, maxEnd = 240) {
  const { text: nt, map } = normalizeWithMap(text);
  const ranges = [];
  let occurrences = 0;
  for (const token of tokens) {
    let from = 0;
    let count = 0;
    while (count < 40) {
      const i = nt.indexOf(token, from);
      if (i === -1) break;
      ranges.push([map[i], map[i + token.length - 1] + 1]);
      occurrences += 1;
      from = i + token.length;
      count += 1;
    }
  }

  if (!ranges.length) {
    return {
      snippet: text.slice(0, 320),
      ranges: [],
      occurrences: 0
    };
  }

  ranges.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([r[0], r[1]]);
  }

  const first = merged[0][0];
  let s0 = Math.max(0, first - maxStart);
  let s1 = Math.min(text.length, first + maxEnd);
  // Ajuste a límites de palabra.
  while (s0 > 0 && !/\s/.test(text[s0 - 1])) s0 -= 1;
  while (s1 < text.length && !/\s/.test(text[s1])) s1 += 1;

  // Se reemplaza cada espacio por otro espacio (misma longitud) para que los
  // índices del resaltado sigan siendo válidos.
  const raw = text.slice(s0, s1).replace(/\s/g, " ");
  const lead = raw.length - raw.replace(/^ +/, "").length;
  const snippet = raw.trim();

  const localRanges = [];
  for (const [a, b] of merged) {
    if (b < s0 || a > s1) continue;
    localRanges.push([Math.max(0, a - s0 - lead), Math.min(snippet.length, b - s0 - lead)]);
  }

  const cleanRanges = localRanges
    .map(([a, b]) => [Math.max(0, a), Math.min(snippet.length, b)])
    .filter(([a, b]) => b > a);

  return { snippet, ranges: cleanRanges, occurrences };
}

/* ------------------------------------------------------------------ */
/* Exportación                                                         */
/* ------------------------------------------------------------------ */

function toExport(analysis, meta = {}) {
  return {
    formato: "lector-legal-ve",
    version: PARSER_VERSION,
    exportado: new Date().toISOString(),
    documento: {
      titulo: meta.title || analysis.title,
      fuente: meta.source || "",
      caracteres: analysis.stats.chars,
      palabras: analysis.stats.words
    },
    resumen: analysis.stats,
    estructura: serializeNode(analysis.outline),
    articulos: analysis.articles.map((a) => ({
      id: a.id,
      numero: a.number,
      sufijo: a.suffix || null,
      etiqueta: a.label,
      ubicacion: a.path,
      linea: a.line,
      texto: a.text
    }))
  };
}

function serializeNode(node) {
  return {
    tipo: node.type,
    etiqueta: node.label,
    titulo: node.title || "",
    articulos: node.articleCount,
    hijos: node.children.map(serializeNode)
  };
}

return {
  PARSER_VERSION,
  HIERARCHY,
  classifyDocument,
  normalize,
  normalizeWithMap,
  romanToInt,
  cleanDocumentText,
  parseDocument,
  detectTitle,
  parseArticleNumberQuery,
  runSearch,
  toExport
};
});
