# Lector Legal VE — leyes, gacetas y códigos

**Demo en línea:** https://mhidalgoc.github.io/lector-legal/

Página que convierte cualquier documento legal venezolano en un texto navegable:
detecta **títulos, capítulos, secciones y artículos**, cuenta el total, arma el
índice y ofrece un **buscador que muestra el artículo literal**.

No hay servidor ni cuenta: todo se procesa en el navegador y los documentos se
guardan en el almacenamiento local del equipo.

## Cómo abrirla

- **En línea:** https://mhidalgoc.github.io/lector-legal/
- **En local:** abre `index.html` con doble clic, o sirve la carpeta (recomendado
  para PDF y Word):

```powershell
python -m http.server 4173 --bind 127.0.0.1
```

y visita `http://127.0.0.1:4173/lector-legal/` desde la carpeta raíz, o
`http://127.0.0.1:4173/` si sirves esta misma carpeta.

## Qué hace

- **Carga** un PDF, un DOCX, un TXT, Markdown o HTML, o pega el texto directamente.
- **Índice automático** de títulos, capítulos, secciones, disposiciones y
  preámbulo, con el número de artículos de cada bloque.
- **Total de artículos** del documento y desglose por sección.
- **Lectura completa** con tipografía de documento, referencias internas
  («artículo 22») convertidas en enlaces.
- **Buscador propio**:
  - por número: `25`, `art 25`, `artículo 25 bis`, `artículo único`;
  - por texto: ignora mayúsculas y acentos y resalta cada coincidencia;
  - alcance: este documento o toda la biblioteca.
- **Ficha del artículo** con su ubicación (título → capítulo → sección), el texto
  literal, botón para copiarlo y navegación anterior/siguiente.
- **Diagnóstico**: números faltantes, duplicados por sección, artículos sin
  cuerpo y extensión del texto extraído.
- **Biblioteca local** con varios documentos, título editable, exportación del
  índice a JSON y borrado. **Cada archivo es un documento independiente**: no se
  mezclan sus artículos, índices ni búsquedas.
- **Pirámide de Kelsen**: ubica cada archivo subido en su nivel del ordenamiento
  (Constitución, leyes orgánicas y tratados, leyes y códigos, reglamentos y
  decretos, resoluciones y actos administrativos, otros). Muestra cuántos
  archivos hay en cada nivel y permite corregir la clasificación con un selector.
- **Análisis de casos**: crea un caso, escribe argumentos a favor y en contra y
  busca artículos candidatos en toda la biblioteca. Permite añadirlos a un
  informe, citarlos literalmente, anotar cómo se relacionan y exportarlo en
  Markdown o JSON.
- **Consultas generales**: expón un solo hecho y obtén todos los artículos
  relacionados, separados automáticamente en posibles argumentos a favor, en
  contra y neutros. Puedes corregir cada clasificación y exportar el panorama.
- Tema claro/oscuro, diseño adaptable a móvil y atajos de teclado
  (`/` busca, `Esc` vuelve, `Ctrl+O` abre un archivo).

## Pirámide de Kelsen

Entra desde **Pirámide de Kelsen** en la barra lateral o con el botón **Pirámide**
de la barra superior. La vista muestra:

- la pirámide con el número de archivos en cada nivel;
- el resumen por nivel (al tocar un nivel se filtran sus documentos);
- la lista de archivos de cada jerarquía, con su total de artículos y títulos;
- un selector **Nivel** en cada archivo para moverlo de nivel si la clasificación
  automática no coincide.

La clasificación se propone a partir del título, del nombre del archivo y de los
encabezados del texto. Por ejemplo, «Ley Orgánica…» va a leyes orgánicas,
«Código…» a leyes y códigos, «Decreto…» a reglamentos y decretos, y
«Resolución…» a actos administrativos. Si un PDF trae delante una portada de
Gaceta o una resolución que publica un código, el lector mira también los
encabezados internos y ubica el código en su nivel.

El nivel que corrijas a mano se guarda y no se sobrescribe. El botón
**Recalcular niveles** vuelve a clasificar los documentos automáticos y respeta
los que hayas corregido manualmente.

## Análisis de casos

Entra desde **Análisis de casos** en la barra lateral o con el botón **Casos**.
Cada caso guarda:

- título, área, tu posición y los hechos o la consulta;
- argumentos **a favor** y **en contra** (o lo que podría alegar la otra parte);
- palabras clave adicionales y documentos incluidos;
- los artículos seleccionados para el informe, con sus notas.

Al pulsar **Buscar artículos**, el lector extrae palabras clave de cada lado y
busca en el texto de todos los artículos de los documentos elegidos. Muestra dos
columnas de candidatos, con el texto resaltado y el documento de origen. Desde
ahí puedes añadir cada artículo al informe, verlo completo o moverlo al otro
lado.

El **Informe** cita cada artículo literalmente, permite escribir una nota y se
exporta en Markdown o JSON. Los casos se guardan en el almacenamiento local del
navegador.

La búsqueda es **por palabras clave**, no un razonamiento jurídico automático:
no decide qué artículo te favorece. Ese análisis lo haces tú o tu abogado. El
informe es apoyo de investigación y no constituye asesoría legal.

## Consultas generales

Es la versión de consulta abierta: no tienes que escribir argumentos de cada
lado. Entra desde **Consultas generales** en la barra lateral o con el botón
**Consulta** y:

1. Escribe un **hecho o pregunta**.
2. Añade, si quieres, **palabras clave** o frases entre comillas.
3. Elige los **documentos incluidos**.
4. Pulsa **Buscar en el marco legal**.

El lector extrae las palabras clave del hecho, busca en todos los artículos de
los documentos elegidos y muestra un panorama con:

- **A favor**: artículos con señales de derechos, garantías, protección,
  beneficios, exenciones, recursos o reparación.
- **En contra**: artículos con señales de obligaciones, requisitos, sanciones,
  prohibiciones, caducidad o responsabilidad.
- **Neutro**: artículos relacionados que no muestran una inclinación clara.

Puedes filtrar por cada grupo, **corregir la clasificación** de cualquier
artículo con los botones A favor / En contra / Neutro, abrir el artículo
completo y **exportar el panorama** en Markdown o JSON.

La clasificación es **automática y orientativa**: se basa en términos del texto,
no entiende el contexto del caso. Úsala como punto de partida y revísala con un
abogado.

## Formatos

| Formato | Cómo se lee | Requisito |
|---|---|---|
| `.txt`, `.md` | Texto plano | — |
| `.html`, `.htm` | Se extrae el texto visible | — |
| `.pdf` | pdf.js (Mozilla); si la página no tiene texto, OCR | Conexión la primera vez |
| `.docx` | Mammoth | Conexión la primera vez |
| `.png`, `.jpg`, `.jpeg`, `.webp`, `.bmp` | OCR en español | Conexión la primera vez |
| Pegar texto | Directo | — |

- Los **PDF escaneados** (una imagen por página) se detectan y la app ofrece
  aplicar **OCR**. También se puede entrar directo con **Subir escaneado (OCR)**.
- El OCR usa Tesseract.js y descarga el idioma español la primera vez (unos
  15 MB). Puede tardar según el número de páginas y la calidad del escaneo.
- Los `.doc` antiguos no se leen; hay que guardarlos como `.docx` o PDF.
- pdf.js, Mammoth y Tesseract.js se cargan desde un CDN solo cuando hacen falta.
  El texto del documento nunca sale del navegador.

## Validación de estructura

Cada documento tiene una pestaña **Diagnóstico** con una validación que revisa:

- si se extrajo texto suficiente;
- cuántos artículos se detectaron;
- si hay títulos, capítulos o secciones;
- si hay números de artículo duplicados;
- si hay artículos sin cuerpo;
- si la codificación del texto está dañada.

El resultado se resume como **Bien estructurado**, **Estructura parcial** o
**Sin estructura reconocible**. Si algo falla, aparece un aviso en el documento
con accesos a **Reintentar con OCR**, **Pegar texto** o **Ver validación**.

## Cómo reconoce la estructura

- Encabezados: `TÍTULO I`, `CAPÍTULO SEGUNDO`, `SECCIÓN PRIMERA`,
  `PARTE`, `LIBRO`, `DISPOSICIONES TRANSITORIAS/FINALES/DEROGATORIAS`,
  `EXPOSICIÓN DE MOTIVOS`, `PREÁMBULO`.
- Artículos: `Artículo 1.`, `ARTÍCULO 1°`, `Art. 1`, `Artículo 5 bis`,
  `Artículo 12 ter`, `Artículo Único`.
- Un título puede estar en la línea siguiente al encabezado
  (`CAPÍTULO I` + `DISPOSICIONES GENERALES`).
- Antes de analizar se limpian encabezados y pies de página repetidos de la
  Gaceta, la numeración de página suelta y las palabras partidas con guion.
- Si un PDF trae el texto con la codificación rota (`ArtÃ culo`), se intenta
  reparar automáticamente.

## Privacidad

Los documentos se guardan en **IndexedDB** del navegador (con respaldo en
`localStorage` si IndexedDB no está disponible). No se suben a ningún servidor.
Al borrar un documento desde la biblioteca se elimina también su copia local.

## Pruebas

El analizador tiene pruebas propias, sin dependencias:

```powershell
node pruebas/parser.test.mjs
```

Cubren detección de artículos, títulos y disposiciones, numeración `bis` y
`Único`, limpia de encabezados de Gaceta, diagnóstico de faltantes/duplicados,
búsqueda por número, búsqueda sin acentos y resaltado.

## Estructura

```
lector-legal/
├── index.html                 interfaz
├── styles.css                 tema oscuro/claro y diseño adaptable
├── app.js                     biblioteca, carga de archivos, búsqueda, vistas
├── parser.js                  analizador legal (sin dependencias)
├── ejemplos/
│   ├── ley-demostracion.txt   documento de prueba
│   ├── ley-demostracion.pdf   misma ley en PDF
│   ├── ley-demostracion.docx  misma ley en Word
│   └── ley-demostracion.js    texto incrustado para el botón «Ver ejemplo»
└── pruebas/
    └── parser.test.mjs        pruebas del analizador
```

## Límites conocidos

- El **análisis de casos** busca por coincidencia de palabras, no interpreta la
  norma ni sustituye a un abogado. Sirve para localizar artículos y armar un
  informe; la estrategia jurídica es tuya o de tu representante.
- En las **consultas generales**, la separación entre a favor y en contra es una
  heurística por términos (derechos/beneficios frente a obligaciones/sanciones).
  Puede equivocarse; corrige la clasificación y verifica el texto.
- El **OCR** depende de la calidad del escaneo: puede confundir tildes o
  números. Revisa la validación y el texto antes de citar.
- Un PDF con cientos de páginas escaneadas puede tardar bastante en OCR; la app
  muestra el progreso y permite cancelar entre páginas.
- Una **Gaceta completa con varias leyes** se analiza como un solo documento. El
  índice y la búsqueda siguen funcionando, pero conviene separar cada ley en su
  propio archivo para un conteo exacto. Si la subes completa, puedes moverla a
  «Otros documentos» en la pirámide.
- La detección es por patrones: un texto que nombre «artículo 5» al inicio de
  una línea puede contarse como artículo. El diagnóstico ayuda a detectarlo.
- La app no reemplaza la publicación oficial: para citar, verifica siempre
  contra la Gaceta Oficial o el texto vigente.
