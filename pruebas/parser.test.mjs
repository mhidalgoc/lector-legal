/* Pruebas del analizador — ejecutar con:  node pruebas/parser.test.mjs */
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const {
  parseDocument,
  cleanDocumentText,
  detectTitle,
  parseArticleNumberQuery,
  runSearch,
  normalize,
  classifyDocument,
  HIERARCHY
} = require("../parser.js");

const samplePath = fileURLToPath(new URL("../ejemplos/ley-demostracion.txt", import.meta.url));
const raw = await readFile(samplePath, "utf8");

let pass = 0;
function test(name, fn) {
  try {
    fn();
    pass += 1;
    console.log(`  ✓ ${name}`);
  } catch (error) {
    console.error(`  ✗ ${name}`);
    console.error(`    ${error.message}`);
    process.exitCode = 1;
  }
}

const clean = cleanDocumentText(raw);
const doc = parseDocument(raw);

console.log("\nLector Legal — pruebas del analizador\n");

test("limpia encabezados de Gaceta y números de página", () => {
  const page =
    "GACETA OFICIAL DE LA REPÚBLICA BOLIVARIANA DE VENEZUELA\n" +
    "Año CL — N° 6.999\n\n" +
    "LEY DE PRUEBA\n\nArtículo 1. Texto del artículo.\n\n12\n";
  const cleaned = cleanDocumentText(page.repeat(5));
  assert.equal(cleaned.includes("GACETA OFICIAL DE LA REPÚBLICA"), false);
  assert.equal(cleaned.split("\n").some((l) => l.trim() === "12"), false);
  assert.ok(cleaned.includes("Artículo 1. Texto del artículo."));
});

test("detecta el título del documento", () => {
  assert.match(doc.title, /^Ley Orgánica/i);
});

test("cuenta 30 artículos", () => {
  assert.equal(doc.stats.articles, 30, `artículos detectados: ${doc.stats.articles}`);
});

test("detecta 3 títulos", () => {
  assert.equal(doc.stats.titles, 3, `títulos: ${doc.stats.titles}`);
});

test("detecta capítulos, secciones y disposiciones", () => {
  assert.equal(doc.stats.chapters, 5);
  assert.equal(doc.stats.sections, 2);
  assert.equal(doc.stats.disposiciones, 2);
});

test("primer artículo conserva su texto literal", () => {
  const a = doc.articles.find((x) => x.number === "1" && (x.path || []).join(" ").includes("TÍTULO I"));
  assert.ok(a);
  assert.match(a.text, /^Objeto\./);
  assert.match(a.text, /patrimonio cultural/);
});

test("los artículos dentro de las disposiciones no se mezclan", () => {
  const transitorias = doc.articles.filter((a) => (a.path || []).includes("DISPOSICIONES TRANSITORIAS"));
  assert.equal(transitorias.length, 3);
});

test("las rutas usan títulos y capítulos", () => {
  const a = doc.articles.find((x) => x.number === "6");
  assert.deepEqual(a.path, [
    "TÍTULO I — DISPOSICIONES FUNDAMENTALES",
    "CAPÍTULO II — DE LAS AUTORIDADES COMPETENTES",
    "SECCIÓN PRIMERA — DEL CONSEJO NACIONAL"
  ]);
});

test("el diagnóstico separa duplicados por sección", () => {
  assert.equal(doc.issues.duplicates.length, 0, JSON.stringify(doc.issues.duplicates.map((d) => d.number)));
});

test("no hay artículos vacíos", () => {
  assert.equal(doc.issues.empty.length, 0);
});

test("interpreta consultas por número", () => {
  assert.deepEqual(parseArticleNumberQuery("25"), { number: "25", suffix: "" });
  assert.deepEqual(parseArticleNumberQuery("Artículo 7"), { number: "7", suffix: "" });
  assert.deepEqual(parseArticleNumberQuery("art. 12 bis"), { number: "12", suffix: "bis" });
  assert.deepEqual(parseArticleNumberQuery("artículo 1º"), { number: "1", suffix: "" });
  assert.deepEqual(parseArticleNumberQuery("artículo 3°"), { number: "3", suffix: "" });
  assert.equal(parseArticleNumberQuery("patrimonio cultural"), null);
});

test("búsqueda por número devuelve el artículo exacto", () => {
  const res = runSearch(doc, "artículo 21");
  assert.equal(res.kind, "number");
  assert.equal(res.numberHits[0].article.number, "21");
  assert.match(res.numberHits[0].article.text, /infracciones administrativas/i);
});

test("búsqueda por texto ignora acentos y mayúsculas", () => {
  const res = runSearch(doc, "EXPORTACION");
  assert.ok(res.total >= 1);
  const hit = res.textHits.find((h) => h.article.number === "16" || h.article.number === "21");
  assert.ok(hit, "debe encontrar artículos que hablan de exportación");
  assert.ok(hit.ranges.length > 0);
});

test("la búsqueda resalta la palabra dentro del extracto", () => {
  const res = runSearch(doc, "reincidencia");
  const hit = res.textHits[0];
  const marked = hit.snippet.slice(hit.ranges[0][0], hit.ranges[0][1]);
  assert.equal(normalize(marked), "reincidencia");
});

test("número inexistente cae a búsqueda de texto sin romper", () => {
  const res = runSearch(doc, "9999");
  assert.equal(res.kind, "text");
  assert.equal(res.total, 0);
});

test("detecta referencias cruzadas por número", () => {
  const nums = doc.articles.map((a) => a.number);
  assert.ok(nums.includes("10"));
  assert.ok(nums.includes("25"));
});

test("un título seguido de «DISPOSICIONES GENERALES» no se separa", () => {
  const d = parseDocument("TÍTULO I\nDISPOSICIONES GENERALES\n\nArtículo 1. Texto.\n");
  assert.equal(d.headings.length, 1);
  assert.equal(d.headings[0].type, "titulo");
  assert.equal(d.headings[0].title, "DISPOSICIONES GENERALES");
  assert.equal(d.articles.length, 1);
  assert.equal(d.articles[0].path[0], "TÍTULO I — DISPOSICIONES GENERALES");
});

test("las referencias internas se pueden resolver a un artículo", () => {
  const refs = doc.articles.filter((a) => /art[íi]culo\s+22/i.test(a.text));
  assert.ok(refs.length >= 1);
});

test("reconoce «Artículo Único»", () => {
  const d = parseDocument("DECRETO N° 1\n\nArtículo Único. Se crea el registro especial.\n");
  assert.equal(d.articles.length, 1);
  assert.equal(d.articles[0].number, "Único");
  assert.equal(d.articles[0].text, "Se crea el registro especial.");
  const res = runSearch(d, "artículo único");
  assert.equal(res.kind, "number");
  assert.equal(res.numberHits[0].article.number, "Único");
});

test("limpia el ordinal del encabezado («1º», «1°») en el cuerpo", () => {
  const d = parseDocument("Artículo 1º. Texto literal.\n\nArtículo 2°.- Otro texto.\n");
  assert.equal(d.articles[0].text, "Texto literal.");
  assert.equal(d.articles[1].text, "Otro texto.");
});

test("reconoce encabezados con errores típicos de OCR", () => {
  const d = parseDocument("Artfculo 1. Texto uno.\n\nARTICULO 2. Texto dos.\n\nArtlculo 3. Texto tres.\n\nArtículo Único. Caso especial.\n");
  assert.equal(d.articles.length, 4);
  assert.equal(d.articles[0].text, "Texto uno.");
  assert.equal(d.articles[1].text, "Texto dos.");
});

test("detecta duplicados y números faltantes", () => {
  const d = parseDocument(
    "TÍTULO I\n\nArtículo 1. Uno.\nArtículo 2. Dos.\nArtículo 4. Cuatro.\nArtículo 4. Otra vez.\n\n" +
      "DISPOSICIONES TRANSITORIAS\nArtículo 1. Transitorio.\n"
  );
  assert.equal(d.articles.length, 5);
  assert.equal(d.issues.duplicates.length, 1);
  assert.deepEqual(d.issues.missing, ["3"]);
});

test("clasifica los documentos en la pirámide de Kelsen", () => {
  assert.equal(HIERARCHY.length, 6);
  assert.equal(classifyDocument("Constitución de la República Bolivariana de Venezuela", ""), 1);
  assert.equal(classifyDocument("Ley Orgánica del Trabajo", ""), 2);
  assert.equal(classifyDocument("Ley Orgánica de Ejemplo", ""), 2);
  assert.equal(classifyDocument("Ley de Protección del Patrimonio", ""), 3);
  assert.equal(classifyDocument("Código Civil", ""), 3);
  assert.equal(classifyDocument("Decreto con Rango, Valor y Fuerza de Ley", ""), 3);
  assert.equal(classifyDocument("Decreto N° 1.234", ""), 4);
  assert.equal(classifyDocument("Reglamento de la Ley Orgánica del Trabajo", ""), 4);
  assert.equal(classifyDocument("Resolución 042-2026", ""), 5);
  assert.equal(classifyDocument("Providencia administrativa", ""), 5);
  assert.equal(classifyDocument("Gaceta Oficial extraordinaria", ""), 6);
  assert.equal(classifyDocument("documento.pdf", "GACETA OFICIAL\n\nLEY ORGÁNICA DEL TRABAJO\n\nArtículo 1."), 2);
});

test("un código no cae en resoluciones por una portada o resolución previa", () => {
  const cot =
    "GACETA OFICIAL DE LA REPÚBLICA BOLIVARIANA DE VENEZUELA\n" +
    "AÑO CXLVI — N° 6.507\n\n" +
    "RESOLUCIÓN N° 042-2020\n\n" +
    "CÓDIGO ORGÁNICO TRIBUTARIO\n\n" +
    "Artículo 1. Este Código rige las relaciones jurídicas tributarias.\n";

  assert.equal(classifyDocument("Resolución N° 042-2020", cot, "codigo-organico-tributario-2020.pdf"), 3);
  assert.equal(classifyDocument("Resolución N° 042-2020", cot, "documento.pdf"), 3);
  assert.equal(classifyDocument("resolucion-042.pdf", "RESOLUCIÓN N° 042\n\nArtículo 1. Se designa al ciudadano.", ""), 5);
  assert.equal(classifyDocument("Reglamento de la Ley Orgánica del Trabajo", "REGLAMENTO DE LA LEY ORGÁNICA DEL TRABAJO\n\nLEY ORGÁNICA DEL TRABAJO\n\nArtículo 1."), 4);
  assert.equal(detectTitle(cot, ""), "Código Orgánico Tributario");
});

console.log(`\n${pass} pruebas correctas${process.exitCode ? " — hay fallos" : ""}\n`);
