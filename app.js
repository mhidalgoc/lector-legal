/* Lector Legal VE — interfaz, biblioteca local y búsqueda. */
(function () {
  "use strict";

  const P = window.LectorLegalParser;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const STORE_KEY = "ll-docs";
  const LAST_KEY = "ll-last";
  const THEME_KEY = "ll-theme";
  const CASES_KEY = "ll-cases";
  const QUERIES_KEY = "ll-queries";
  const TIER_VERSION = 2;

  const state = {
    docs: [],
    activeId: null,
    analysis: null,
    view: "welcome",
    tab: "indice",
    query: "",
    scope: "doc",
    results: null,
    articleId: null,
    returnTo: "doc",
    hierTier: null,
    cases: [],
    activeCaseId: null,
    caseTab: "datos",
    caseResults: null,
    queries: [],
    activeQueryId: null,
    queryFilter: "todos",
    queryResults: null
  };

  const analyses = new Map();
  const caseResultsCache = new Map();
  const queryResultsCache = new Map();
  let storageMode = "idb";
  let searchTimer = 0;
  let loadingDepth = 0;
  let hydrating = false;
  let forceOcr = false;
  let ocrCancelled = false;
  let pendingScan = null;
  let caseSaveTimer = 0;
  let querySaveTimer = 0;

  const el = {
    sidebar: $("#sidebar"),
    scrim: $("#scrim"),
    docList: $("#doc-list"),
    docCount: $("#doc-count"),
    tree: $("#tree"),
    stage: $("#stage"),
    topbarTitle: $("#topbar-title"),
    topbarMeta: $("#topbar-meta"),
    searchWrap: $("#searchbar-wrap"),
    searchInput: $("#q"),
    clearSearch: $("#clear-search"),
    scope: $("#scope"),
    file: $("#file"),
    loading: $("#loading"),
    loadingText: $("#loading-text"),
    toast: $("#toast"),
    pasteDialog: $("#paste-dialog"),
    pasteTitle: $("#paste-title"),
    pasteText: $("#paste-text"),
    ocrDialog: $("#ocr-dialog"),
    ocrDetail: $("#ocr-detail"),
    ocrSkip: $("#ocr-skip"),
    loadingCancel: $("#loading-cancel"),
    themeBtn: $("#btn-theme"),
    menuBtn: $("#btn-menu")
  };

  const ICON = {
    search:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.4-3.4"/></svg>',
    upload:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M4 15v3.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15"/></svg>',
    book:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v18H6.5A2.5 2.5 0 0 0 4 23V5.5Z" transform="translate(0 -1)"/><path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20"/></svg>',
    scale:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18"/><path d="M7 21h10"/><path d="M5 6h14"/><path d="M5 6 2 13h6L5 6Z"/><path d="M19 6l-3 7h6l-3-7Z"/></svg>',
    copy:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg>',
    arrowLeft:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><path d="m11 18-6-6 6-6"/></svg>',
    arrowRight:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>',
    sun:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/></svg>',
    moon:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z"/></svg>',
    close:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    chevron:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>',
    hierarchy:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M12 3 21 21H3L12 3Z"/><path d="M8 13h8M9.7 17h4.6"/></svg>',
    cases:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7.5" width="18" height="12.5" rx="2.5"/><path d="M9 7.5V6a3 3 0 0 1 6 0v1.5"/><path d="M3 12.5h18"/><path d="M10 12.5h4"/></svg>'
  };

  /* ------------------------------------------------------------------ */
  /* Arranque                                                            */
  /* ------------------------------------------------------------------ */

  init();

  async function init() {
    applyTheme(storageGet(THEME_KEY) === "light" ? "light" : "dark");
    bindEvents();

    try {
      await openDb();
    } catch (error) {
      storageMode = "local";
    }

    try {
      state.docs = await allDocs();
    } catch (error) {
      state.docs = [];
      toast("No se pudo abrir la biblioteca local.", "error");
    }
    state.docs.sort((a, b) => b.addedAt - a.addedAt);
    const reclassified = ensureTiers();
    state.cases = loadCases();
    state.queries = loadQueries();

    const last = storageGet(LAST_KEY);
    const target = state.docs.find((d) => d.id === last) || state.docs[0];
    renderSidebar();
    renderTopbar();

    if (target) {
      await activate(target.id);
    } else {
      state.view = "welcome";
      renderStage();
      renderSearchbar();
    }

    if (reclassified) {
      toast(
        `Se actualizó la clasificación de ${reclassified} ${reclassified === 1 ? "documento" : "documentos"} en la pirámide.`,
        "info",
        6500
      );
    }
  }

  /* ------------------------------------------------------------------ */
  /* Almacenamiento                                                      */
  /* ------------------------------------------------------------------ */

  let dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!("indexedDB" in window)) {
        reject(new Error("Sin IndexedDB"));
        return;
      }
      const request = indexedDB.open("lector-legal", 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains("documentos")) {
          db.createObjectStore("documentos", { keyPath: "id" });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return dbPromise;
  }

  async function idbAll() {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("documentos", "readonly");
      const request = tx.objectStore("documentos").getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  }

  async function idbPut(doc) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("documentos", "readwrite");
      tx.objectStore("documentos").put(doc);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function idbDel(id) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("documentos", "readwrite");
      tx.objectStore("documentos").delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  function localDocs() {
    try {
      return JSON.parse(localStorage.getItem(STORE_KEY) || "[]");
    } catch (error) {
      return [];
    }
  }

  async function allDocs() {
    if (storageMode === "idb") return idbAll();
    return localDocs();
  }

  async function putDoc(doc) {
    if (storageMode === "idb") return idbPut(doc);
    const list = localDocs().filter((d) => d.id !== doc.id);
    list.unshift(doc);
    localStorage.setItem(STORE_KEY, JSON.stringify(list));
  }

  async function delDoc(id) {
    if (storageMode === "idb") return idbDel(id);
    localStorage.setItem(STORE_KEY, JSON.stringify(localDocs().filter((d) => d.id !== id)));
  }

  /* ------------------------------------------------------------------ */
  /* Eventos                                                             */
  /* ------------------------------------------------------------------ */

  function bindEvents() {
    document.addEventListener("click", onClick);

    el.file.addEventListener("change", async () => {
      const file = el.file.files && el.file.files[0];
      const useOcr = forceOcr;
      forceOcr = false;
      el.file.value = "";
      if (file) await importFile(file, { ocr: useOcr });
    });

    el.loadingCancel.addEventListener("click", () => {
      ocrCancelled = true;
      el.loadingCancel.disabled = true;
      setLoadingText("Cancelando OCR… espera a que termine la página actual.");
    });

    el.ocrDialog.addEventListener("close", () => {
      if (!el.ocrDialog.open) pendingScan = null;
    });

    el.searchInput.addEventListener("input", () => {
      const has = Boolean(el.searchInput.value);
      el.clearSearch.classList.toggle("is-visible", has);
      clearTimeout(searchTimer);
      searchTimer = setTimeout(performSearch, 140);
    });

    el.searchInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        clearTimeout(searchTimer);
        performSearch();
      }
    });

    el.scope.addEventListener("change", () => {
      state.scope = el.scope.value;
      if (el.searchInput.value.trim()) performSearch();
    });

    el.clearSearch.addEventListener("click", () => {
      el.searchInput.value = "";
      el.clearSearch.classList.remove("is-visible");
      state.query = "";
      state.results = null;
      state.view = state.analysis ? "doc" : "welcome";
      renderStage();
      el.searchInput.focus();
    });

    el.themeBtn.addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
      applyTheme(next);
    });

    el.menuBtn.addEventListener("click", () => toggleSidebar());
    el.scrim.addEventListener("click", () => toggleSidebar(false));

    $("#btn-open").addEventListener("click", () => el.file.click());
    $("#btn-open-top").addEventListener("click", () => el.file.click());

    document.addEventListener("keydown", (event) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "");
      if (event.key === "/" && !typing) {
        event.preventDefault();
        if (!el.searchWrap.hidden) el.searchInput.focus();
      }
      if ((event.key === "Enter" || event.key === " ") && event.target?.matches?.('[role="button"][data-action]')) {
        event.preventDefault();
        event.target.click();
      }
      if (event.key === "Escape") {
        if (state.view === "search") {
          el.searchInput.value = "";
          state.query = "";
          state.view = state.analysis ? "doc" : "welcome";
          renderStage();
          el.searchInput.blur();
        } else if (state.view === "article") {
          backFromArticle();
        } else if (state.view === "hierarchy" && state.analysis) {
          state.view = "doc";
          renderTopbar();
          renderSearchbar();
          renderStage();
        } else if (state.view === "cases") {
          if (state.activeCaseId) {
            backToCases();
          } else if (state.analysis) {
            state.view = "doc";
            renderTopbar();
            renderSearchbar();
            renderStage();
          }
        } else if (state.view === "queries") {
          if (state.activeQueryId) {
            backToQueries();
          } else if (state.analysis) {
            state.view = "doc";
            renderTopbar();
            renderSearchbar();
            renderStage();
          }
        }
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "o") {
        event.preventDefault();
        forceOcr = false;
        el.file.click();
      }
    });

    // Arrastrar y soltar en cualquier parte.
    let dragDepth = 0;
    document.addEventListener("dragenter", (event) => {
      if (!event.dataTransfer || !Array.from(event.dataTransfer.types).includes("Files")) return;
      dragDepth += 1;
      document.body.classList.add("is-dragging");
    });
    document.addEventListener("dragleave", () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (!dragDepth) document.body.classList.remove("is-dragging");
    });
    document.addEventListener("dragover", (event) => {
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
      event.preventDefault();
    });
    document.addEventListener("drop", async (event) => {
      event.preventDefault();
      dragDepth = 0;
      document.body.classList.remove("is-dragging");
      const files = event.dataTransfer?.files;
      if (files && files[0]) await importFile(files[0]);
    });

    // Diálogo para pegar texto.
    $("#paste-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const text = el.pasteText.value.trim();
      if (text.length < 40) {
        toast("El texto es demasiado corto.", "error");
        return;
      }
      el.pasteDialog.close();
      el.pasteText.value = "";
      await importText({
        text,
        source: "Texto pegado",
        format: "texto",
        title: el.pasteTitle.value.trim() || ""
      });
    });
    $("#paste-cancel").addEventListener("click", () => el.pasteDialog.close());

    window.addEventListener("beforeunload", () => {
      saveCases();
      saveQueries();
    });

    document.addEventListener("change", (event) => {
      const tierSelect = event.target.closest('[data-action="set-tier"]');
      if (tierSelect) {
        setDocTier(tierSelect.dataset.id, Number(tierSelect.value));
        return;
      }

      const docBox = event.target.closest("[data-case-doc]");
      if (docBox) {
        toggleCaseDocument(docBox.dataset.caseDoc, docBox.checked);
        return;
      }

      const queryDoc = event.target.closest("[data-query-doc]");
      if (queryDoc) {
        toggleQueryDocument(queryDoc.dataset.queryDoc, queryDoc.checked);
        return;
      }

      const field = event.target.closest("[data-case-field]");
      if (field) updateCaseField(field);

      const queryField = event.target.closest("[data-query-field]");
      if (queryField) updateQueryField(queryField);
    });

    document.addEventListener("input", (event) => {
      const field = event.target.closest("[data-case-field]");
      if (field && field.tagName !== "SELECT") {
        updateCaseField(field);
        return;
      }
      const note = event.target.closest("[data-case-note]");
      if (note) updateCaseNote(note);
      const queryField = event.target.closest("[data-query-field]");
      if (queryField && queryField.tagName !== "SELECT") updateQueryField(queryField);
    });

    document.addEventListener(
      "blur",
      (event) => {
        if (event.target.closest("[data-case-field], [data-case-note]")) saveCases();
        if (event.target.closest("[data-query-field]")) saveQueries();
      },
      true
    );
  }

  function updateCaseField(field) {
    const item = activeCase();
    if (!item) return;
    const key = field.dataset.caseField;
    if (!(key in item)) return;
    item[key] = field.value;
    item.updatedAt = Date.now();

    if (key === "sideA" || key === "sideB" || key === "extraKeywords") {
      invalidateCaseResults(item);
    }
    if (key === "title") {
      const topbar = document.getElementById("topbar-title");
      if (topbar) topbar.textContent = item.title || "Caso sin título";
    }

    scheduleCaseSave();
  }

  function updateCaseNote(note) {
    const item = activeCase();
    if (!item) return;
    const key = note.dataset.caseNote;
    const selection = item.selections[key];
    if (!selection) return;
    selection.note = note.value;
    item.updatedAt = Date.now();
    scheduleCaseSave();
  }

  function toggleCaseDocument(docId, checked) {
    const item = activeCase();
    if (!item) return;
    if (checked) {
      if (!item.docIds.includes(docId)) item.docIds.push(docId);
    } else {
      item.docIds = item.docIds.filter((id) => id !== docId);
    }
    item.updatedAt = Date.now();
    invalidateCaseResults(item);
    const count = document.querySelector("[data-case-doc-count]");
    if (count) {
      const included = state.docs.filter((doc) => item.docIds.includes(doc.id)).length;
      count.textContent = `${fmt(included)} de ${fmt(state.docs.length)}`;
    }
    scheduleCaseSave();
  }

  function updateQueryField(field) {
    const item = activeQuery();
    if (!item) return;
    const key = field.dataset.queryField;
    if (!(key in item)) return;
    item[key] = field.value;
    item.updatedAt = Date.now();

    if (key === "fact" || key === "extraKeywords") {
      invalidateQueryResults(item);
      showQueryStaleNotice();
    }
    if (key === "title") {
      const topbar = document.getElementById("topbar-title");
      if (topbar) topbar.textContent = item.title || "Consulta sin título";
    }

    scheduleQuerySave();
  }

  function toggleQueryDocument(docId, checked) {
    const item = activeQuery();
    if (!item) return;
    if (checked) {
      if (!item.docIds.includes(docId)) item.docIds.push(docId);
    } else {
      item.docIds = item.docIds.filter((id) => id !== docId);
    }
    item.updatedAt = Date.now();
    invalidateQueryResults(item);
    showQueryStaleNotice();
    const count = document.querySelector("[data-query-doc-count]");
    if (count) {
      const included = state.docs.filter((doc) => item.docIds.includes(doc.id)).length;
      count.textContent = `${fmt(included)} de ${fmt(state.docs.length)}`;
    }
    scheduleQuerySave();
  }

  function showQueryStaleNotice() {
    const container = document.getElementById("query-results");
    if (!container) return;
    container.innerHTML = `<div class="empty-panel query-empty">
      <h2>Los datos cambiaron</h2>
      <p>Vuelve a buscar para actualizar el panorama con el hecho y los documentos actuales.</p>
      <button type="button" class="btn btn-primary" data-action="run-query">Buscar de nuevo</button>
    </div>`;
  }

  function onClick(event) {
    const trigger = event.target.closest("[data-action]");
    if (!trigger) return;
    if (trigger.tagName === "A") event.preventDefault();
    const action = trigger.dataset.action;
    const id = trigger.dataset.id;

    switch (action) {
      case "open-file":
        forceOcr = false;
        el.file.click();
        break;
      case "open-file-ocr":
        forceOcr = true;
        el.file.click();
        break;
      case "ocr-apply":
        applyOcr();
        break;
      case "ocr-skip":
        continueWithoutOcr();
        break;
      case "ocr-cancel":
        pendingScan = null;
        if (el.ocrDialog.open) el.ocrDialog.close();
        break;
      case "open-paste":
        el.pasteDialog.showModal();
        setTimeout(() => el.pasteText.focus(), 30);
        break;
      case "load-sample":
        loadSample();
        break;
      case "open-hierarchy":
        openHierarchy();
        break;
      case "filter-tier":
        filterTier(trigger.dataset.tier);
        break;
      case "reclassify-tiers":
        reclassifyTiers();
        break;
      case "open-cases":
        openCases();
        break;
      case "open-queries":
        openQueries();
        break;
      case "new-query":
        newQuery();
        break;
      case "open-query":
        openQuery(id);
        break;
      case "back-to-queries":
        backToQueries();
        break;
      case "delete-query":
        deleteQuery(id || state.activeQueryId);
        break;
      case "run-query":
        runQuery();
        break;
      case "query-filter":
        state.queryFilter = trigger.dataset.filter;
        renderStage();
        break;
      case "query-classify":
        setQuerySide(trigger.dataset.key, trigger.dataset.side);
        break;
      case "export-query-md":
        exportQuery("md");
        break;
      case "export-query-json":
        exportQuery("json");
        break;
      case "query-docs-all":
        setQueryDocs(true);
        break;
      case "query-docs-none":
        setQueryDocs(false);
        break;
      case "new-case":
        newCase();
        break;
      case "open-case":
        openCase(id);
        break;
      case "back-to-cases":
        backToCases();
        break;
      case "delete-case":
        deleteCase(id || state.activeCaseId);
        break;
      case "case-tab":
        state.caseTab = trigger.dataset.tab;
        renderStage();
        break;
      case "analyze-case":
        analyzeCase();
        break;
      case "case-use":
        toggleCaseSelection(trigger.dataset.doc, trigger.dataset.art, trigger.dataset.side);
        break;
      case "case-remove":
        removeCaseSelection(trigger.dataset.key);
        break;
      case "case-view-article":
        openArticle(trigger.dataset.art, { docId: trigger.dataset.doc });
        break;
      case "case-docs-all":
        setCaseDocs(true);
        break;
      case "case-docs-none":
        setCaseDocs(false);
        break;
      case "export-case-md":
        exportCase("md");
        break;
      case "export-case-json":
        exportCase("json");
        break;
      case "open-doc":
        if (id && (id !== state.activeId || state.view === "hierarchy")) activate(id);
        break;
      case "toggle-sidebar":
        toggleSidebar();
        break;
      case "tab":
        state.tab = trigger.dataset.tab;
        state.view = "doc";
        renderStage();
        break;
      case "rename-doc":
        renameDoc();
        break;
      case "export-doc":
        exportDoc();
        break;
      case "remove-doc":
        removeDoc(id || state.activeId);
        break;
      case "jump-heading":
        jumpToBlock(id);
        break;
      case "open-article":
        openArticle(id, { docId: trigger.dataset.doc });
        break;
      case "focus-article":
        openArticle(id);
        break;
      case "back":
        backFromArticle();
        break;
      case "prev-article":
        stepArticle(-1);
        break;
      case "next-article":
        stepArticle(1);
        break;
      case "copy-article":
        copyArticle();
        break;
      case "read-in-doc":
        if (state.articleId) jumpToBlock(state.articleId);
        break;
      case "search-all":
        state.scope = "all";
        el.scope.value = "all";
        performSearch();
        break;
      case "clear-filters":
        el.searchInput.value = "";
        el.clearSearch.classList.remove("is-visible");
        state.query = "";
        state.view = "doc";
        renderStage();
        break;
      default:
        break;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Documentos                                                          */
  /* ------------------------------------------------------------------ */

  async function importFile(file, options = {}) {
    const name = file.name || "documento";
    const ext = (name.split(".").pop() || "").toLowerCase();
    const wantsOcr = Boolean(options.ocr);
    const isImage = IMAGE_EXT.includes(ext);

    if (!/\.(txt|md|markdown|pdf|docx|html?|text|png|jpe?g|webp|bmp)$/i.test(name)) {
      toast("Formato no reconocido. Se intentará leer como texto plano.", "info");
    }

    if (wantsOcr) ocrCancelled = false;
    showLoading(wantsOcr ? `Preparando OCR de ${name}…` : `Leyendo ${name}…`, wantsOcr);

    try {
      const extracted = await extractText(file, ext, { ocr: wantsOcr });

      if (wantsOcr && ocrCancelled) {
        throw new Error("OCR cancelado por el usuario.");
      }

      if (!wantsOcr && extracted.needsOcr) {
        hideLoading();
        askForOcr({ file, ext, name, extracted });
        return;
      }

      const text = String(extracted.text || "").trim();
      if (text.length < 40) {
        throw new Error(
          wantsOcr
            ? "El OCR no pudo extraer texto suficiente. Prueba con un escaneo más nítido o pega el texto."
            : ext === "pdf"
              ? "El PDF no contiene texto seleccionable (puede ser un escaneo). Aplica OCR o pega el texto."
              : isImage
                ? "La imagen necesita OCR para extraer el texto."
                : "No se pudo extraer texto suficiente del archivo."
        );
      }

      hideLoading();
      await importText({
        text,
        source: name,
        format: extracted.format || ext,
        title: defaultTitle(text, name),
        ocr: Boolean(extracted.ocrApplied),
        pages: extracted.totalPages || null
      });
    } catch (error) {
      hideLoading();
      if (/cancelado/i.test(error.message || "")) {
        toast("OCR cancelado. No se agregó el documento.", "info");
      } else {
        toast(error.message || "No se pudo leer el archivo.", "error", 8000);
      }
    }
  }

  function askForOcr({ file, ext, name, extracted }) {
    pendingScan = { file, ext, name, extracted };
    const pages = Number(extracted.totalPages) || 1;
    const scanned = (extracted.scannedPages || []).length || pages;
    const hasText = String(extracted.text || "").trim().length >= 200;
    el.ocrSkip.hidden = !hasText;

    if (ext === "pdf") {
      el.ocrDetail.textContent = `Se revisaron ${pages} ${pages === 1 ? "página" : "páginas"} y ${scanned} no ${scanned === 1 ? "tiene" : "tienen"} texto seleccionable. El OCR las convertirá en texto para poder detectar títulos y artículos.`;
    } else {
      el.ocrDetail.textContent = "El archivo es una imagen. El OCR intentará extraer el texto para poder analizarlo.";
    }
    el.ocrDialog.showModal();
  }

  async function applyOcr() {
    const pending = pendingScan;
    pendingScan = null;
    if (el.ocrDialog.open) el.ocrDialog.close();
    if (!pending) return;
    await importFile(pending.file, { ocr: true });
  }

  async function continueWithoutOcr() {
    const pending = pendingScan;
    pendingScan = null;
    if (el.ocrDialog.open) el.ocrDialog.close();
    if (!pending) return;

    const text = String(pending.extracted?.text || "").trim();
    if (text.length < 40) {
      toast("No hay suficiente texto sin OCR. Aplica OCR o pega el texto.", "error");
      return;
    }

    await importText({
      text,
      source: pending.name,
      format: pending.extracted?.format || pending.ext,
      title: defaultTitle(text, pending.name)
    });
  }

  async function importText({ text, source, format, title, ocr = false, pages = null }) {
    const doc = {
      id: typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `d${Date.now()}${Math.random().toString(16).slice(2)}`,
      title: title || defaultTitle(text, source),
      source: source || "Texto pegado",
      format: format || "texto",
      text,
      addedAt: Date.now(),
      chars: text.length,
      ocr: Boolean(ocr),
      pages: pages || null,
      tier: P.classifyDocument(title || "", text, source),
      tierSource: "auto",
      tierVersion: TIER_VERSION
    };

    showLoading("Analizando el documento…");
    await nextFrame();
    let parsed;
    try {
      parsed = P.parseDocument(doc.text, { title: doc.title });
    } catch (error) {
      hideLoading();
      toast("El documento no se pudo analizar: " + error.message, "error", 7000);
      return;
    }

    doc.title = parsed.title || doc.title;
    doc.tier = P.classifyDocument(doc.title, doc.text, doc.source);
    doc.tierVersion = TIER_VERSION;
    doc.stats = {
      articles: parsed.stats.articles,
      titles: parsed.stats.titles,
      chapters: parsed.stats.chapters,
      sections: parsed.stats.sections
    };

    try {
      await putDoc(doc);
    } catch (error) {
      hideLoading();
      toast("No hay espacio para guardar el documento en este navegador.", "error", 8000);
      return;
    }

    analyses.set(doc.id, parsed);
    state.docs.unshift(doc);
    state.activeId = null;
    caseResultsCache.clear();
    queryResultsCache.clear();
    state.caseResults = null;
    state.queryResults = null;
    hideLoading();

    await activate(doc.id, { parsed });

    if (parsed.stats.articles === 0) {
      toast("El texto se cargó, pero no se detectaron artículos. Revisa el diagnóstico.", "info", 8000);
    } else {
      toast(`Listo: ${parsed.stats.articles.toLocaleString("es-VE")} artículos detectados.`, "ok");
    }
  }

  function defaultTitle(text, filename) {
    const detected = P.detectTitle(text, "");
    if (detected) return detected;
    const base = String(filename || "").replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
    return base || "Documento sin título";
  }

  /* ------------------------------------------------------------------ */
  /* Jerarquía normativa                                                 */
  /* ------------------------------------------------------------------ */

  function tierInfo(id) {
    return P.HIERARCHY.find((tier) => tier.id === Number(id)) || P.HIERARCHY[P.HIERARCHY.length - 1];
  }

  function tierIdOf(doc) {
    const id = Number(doc?.tier);
    return id >= 1 && id <= P.HIERARCHY.length ? id : P.HIERARCHY.length;
  }

  function tierOptions(selected, shortLabels = false) {
    return P.HIERARCHY.map(
      (tier) => `<option value="${tier.id}"${tier.id === Number(selected) ? " selected" : ""}>${esc(shortLabels ? tier.short : tier.name)}</option>`
    ).join("");
  }

  function ensureTiers() {
    let changed = 0;
    for (const doc of state.docs) {
      const valid = Number(doc.tier) >= 1 && Number(doc.tier) <= P.HIERARCHY.length;
      const oldClassifier = Number(doc.tierVersion) !== TIER_VERSION && doc.tierSource !== "manual";

      if (!valid || oldClassifier) {
        const next = P.classifyDocument(doc.title, doc.text, doc.source);
        if (next !== doc.tier) changed += 1;
        doc.tier = next;
        doc.tierVersion = TIER_VERSION;
        if (!doc.tierSource) doc.tierSource = "auto";
        putDoc(doc).catch(() => {
          /* se reclasificará la próxima vez */
        });
      } else if (Number(doc.tierVersion) !== TIER_VERSION) {
        doc.tierVersion = TIER_VERSION;
        putDoc(doc).catch(() => {});
      }
    }
    return changed;
  }

  function reclassifyTiers() {
    let changed = 0;
    let manual = 0;
    for (const doc of state.docs) {
      if (doc.tierSource === "manual") {
        manual += 1;
        continue;
      }
      const next = P.classifyDocument(doc.title, doc.text, doc.source);
      if (next !== doc.tier) changed += 1;
      doc.tier = next;
      doc.tierVersion = TIER_VERSION;
      putDoc(doc).catch(() => toast("No se pudo guardar un nivel.", "error"));
    }
    renderSidebar();
    renderTopbar();
    renderStage();
    const detail = manual ? ` Se respetaron ${manual} ${manual === 1 ? "nivel corregido a mano" : "niveles corregidos a mano"}.` : "";
    toast(
      changed ? `Se actualizaron ${changed} ${changed === 1 ? "documento" : "documentos"}.${detail}` : `No hubo cambios de nivel.${detail}`,
      "ok",
      6000
    );
  }

  function setDocTier(id, tier) {
    const doc = state.docs.find((d) => d.id === id);
    const value = Number(tier);
    if (!doc || !(value >= 1 && value <= P.HIERARCHY.length) || doc.tier === value) return;

    doc.tier = value;
    doc.tierSource = "manual";
    doc.tierVersion = TIER_VERSION;
    putDoc(doc).catch(() => toast("No se pudo guardar el nivel del documento.", "error"));
    renderSidebar();
    renderTopbar();
    renderStage();
    toast(`«${doc.title}» quedó en ${tierInfo(value).name}.`, "ok");
  }

  function openHierarchy() {
    state.view = "hierarchy";
    state.hierTier = null;
    renderSidebar();
    renderTopbar();
    renderSearchbar();
    renderStage();
    toggleSidebar(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
    hydrateStats();
  }

  async function hydrateStats() {
    if (hydrating) return;
    const pending = state.docs.filter((doc) => !doc.stats);
    if (!pending.length) return;

    hydrating = true;
    showLoading("Calculando totales de la biblioteca…");
    await nextFrame();

    for (const doc of pending) {
      const analysis = analyses.get(doc.id);
      if (analysis) {
        saveStats(doc, analysis);
        continue;
      }
      setLoadingText(`Analizando ${doc.title}…`);
      await nextFrame();
      try {
        const parsed = P.parseDocument(doc.text, { title: doc.title });
        analyses.set(doc.id, parsed);
        saveStats(doc, parsed);
      } catch (error) {
        /* Se mostrará el tamaño del archivo en lugar de los totales. */
      }
    }

    hideLoading();
    hydrating = false;
    renderSidebar();
    if (state.view === "hierarchy") {
      renderTopbar();
      renderStage();
    }
  }

  function saveStats(doc, analysis) {
    doc.stats = {
      articles: analysis.stats.articles,
      titles: analysis.stats.titles,
      chapters: analysis.stats.chapters,
      sections: analysis.stats.sections
    };
    putDoc(doc).catch(() => {});
  }

  function filterTier(value) {
    const tier = Number(value);
    state.hierTier = state.hierTier === tier ? null : tier;
    renderStage();
  }

  /* ------------------------------------------------------------------ */
  /* Análisis de casos                                                   */
  /* ------------------------------------------------------------------ */

  const CASE_STOPWORDS = new Set(
    (
      "para como este esta estos estas entre cuando donde porque aunque sobre tambien desde hasta contra durante " +
      "todo toda todos todas otro otra otros otras mismo misma mismos mismas cada cual cuales quien quienes " +
      "tiene tienen tener hace hacen hacer sido siendo estar estoy estas esta estamos estan estaba estaban " +
      "ser son era eran fue fueron sera seran seria serian haber habia hay han hemos he has " +
      "debe deben deberia deberian puede pueden podria podrian podria querer quiere " +
      "ante bajo tras mediante conforme segun establece establecen senala senalan dispone disponen " +
      "articulo articulos ley leyes codigo codigos decreto decretos constitucion constitucional reglamento " +
      "reglamentos resolucion resoluciones providencia providencias norma normas disposicion disposiciones " +
      "presente mismo hecho hechos caso casos parte partes derecho derechos juridico juridica juridicos juridicas " +
      "solo solamente ademas cualquier cualesquiera dicho dicha dichos dichas tal tales asi entonces " +
      "porque pues pero sino tambien tampoco "
    )
      .split(/\s+/)
      .filter(Boolean)
  );

  function loadCases() {
    try {
      const list = JSON.parse(localStorage.getItem(CASES_KEY) || "[]");
      if (!Array.isArray(list)) return [];
      return list.map(normalizeStoredCase).filter(Boolean);
    } catch (error) {
      return [];
    }
  }

  function normalizeStoredCase(value) {
    if (!value || typeof value !== "object") return null;
    return {
      id: value.id || newCaseId(),
      title: value.title || "Caso sin título",
      area: value.area || "Otro",
      position: value.position || "",
      facts: value.facts || "",
      sideA: value.sideA || "",
      sideB: value.sideB || "",
      extraKeywords: value.extraKeywords || "",
      docIds: Array.isArray(value.docIds) ? value.docIds : [],
      selections: value.selections && typeof value.selections === "object" ? value.selections : {},
      createdAt: value.createdAt || Date.now(),
      updatedAt: value.updatedAt || value.createdAt || Date.now()
    };
  }

  function newCaseId() {
    return typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `c${Date.now()}${Math.random().toString(16).slice(2)}`;
  }

  function saveCases() {
    clearTimeout(caseSaveTimer);
    try {
      localStorage.setItem(CASES_KEY, JSON.stringify(state.cases));
    } catch (error) {
      toast("No se pudieron guardar los casos en este navegador.", "error");
    }
  }

  function scheduleCaseSave() {
    clearTimeout(caseSaveTimer);
    caseSaveTimer = setTimeout(saveCases, 450);
  }

  function activeCase() {
    return state.cases.find((item) => item.id === state.activeCaseId) || null;
  }

  function caseSelectionCount(item) {
    return Object.keys(item.selections || {}).length;
  }

  function openCases() {
    state.view = "cases";
    if (!state.cases.length) state.activeCaseId = null;
    renderSidebar();
    renderTopbar();
    renderSearchbar();
    renderStage();
    toggleSidebar(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function newCase() {
    const item = {
      id: newCaseId(),
      title: "Caso sin título",
      area: "Otro",
      position: "",
      facts: "",
      sideA: "",
      sideB: "",
      extraKeywords: "",
      docIds: state.docs.map((doc) => doc.id),
      selections: {},
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    state.cases.unshift(item);
    state.activeCaseId = item.id;
    state.caseTab = "datos";
    state.caseResults = null;
    caseResultsCache.delete(item.id);
    saveCases();
    renderSidebar();
    renderTopbar();
    renderSearchbar();
    renderStage();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openCase(id) {
    const item = state.cases.find((entry) => entry.id === id);
    if (!item) return;
    state.activeCaseId = id;
    state.caseTab = "datos";
    state.caseResults = caseResultsCache.get(id) || null;
    state.view = "cases";
    renderTopbar();
    renderSearchbar();
    renderStage();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function backToCases() {
    state.activeCaseId = null;
    state.caseResults = null;
    state.view = "cases";
    renderTopbar();
    renderStage();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function deleteCase(id) {
    const item = state.cases.find((entry) => entry.id === id);
    if (!item) return;
    if (!window.confirm(`¿Eliminar el caso «${item.title}»?\n\nTambién se borrarán sus notas y el informe guardado.`)) return;
    state.cases = state.cases.filter((entry) => entry.id !== id);
    caseResultsCache.delete(id);
    if (state.activeCaseId === id) {
      state.activeCaseId = null;
      state.caseResults = null;
    }
    saveCases();
    renderSidebar();
    renderTopbar();
    renderStage();
    toast("Caso eliminado.", "info");
  }

  function setCaseDocs(all) {
    const item = activeCase();
    if (!item) return;
    item.docIds = all ? state.docs.map((doc) => doc.id) : [];
    item.updatedAt = Date.now();
    invalidateCaseResults(item);
    saveCases();
    renderStage();
  }

  function invalidateCaseResults(item) {
    caseResultsCache.delete(item.id);
    if (state.activeCaseId === item.id) state.caseResults = null;
  }

  function extractCaseKeywords(text, extra) {
    const source = `${text || ""}`;
    const phrases = [];

    for (const match of source.matchAll(/["“”«»]([^"“”«»]{4,90})["“”«»]/g)) {
      const phrase = P.normalize(match[1]).replace(/[^a-z0-9]+/g, " ").trim();
      if (phrase.length >= 4) phrases.push(phrase);
    }

    const words = P.normalize(source).match(/[a-z0-9]{4,}/g) || [];
    const frequency = new Map();
    for (const word of words) {
      if (CASE_STOPWORDS.has(word) || /^\d+$/.test(word)) continue;
      frequency.set(word, (frequency.get(word) || 0) + 1);
    }

    const top = [...frequency.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 14)
      .map(([word]) => word);

    const manual = String(extra || "")
      .split(/[,;]+/)
      .map((term) => P.normalize(term).trim())
      .filter((term) => term.length >= 3);

    return [...new Set([...phrases, ...manual, ...top])].slice(0, 20);
  }

  function countOccurrences(haystack, needle) {
    if (!needle) return 0;
    let count = 0;
    let from = 0;
    while (count < 25) {
      const index = haystack.indexOf(needle, from);
      if (index === -1) break;
      count += 1;
      from = index + needle.length;
    }
    return count;
  }

  function searchCaseSide(docs, keywords, limit = 30) {
    const results = [];

    for (const doc of docs) {
      const analysis = analyses.get(doc.id);
      if (!analysis) continue;
      if (!analysis._caseNorm) analysis._caseNorm = new Map();

      for (const article of analysis.articles) {
        let normalized = analysis._caseNorm.get(article.id);
        if (normalized === undefined) {
          normalized = P.normalize(article.text);
          analysis._caseNorm.set(article.id, normalized);
        }

        let matched = 0;
        let occurrences = 0;
        for (const keyword of keywords) {
          const count = countOccurrences(normalized, keyword);
          if (count) {
            matched += 1;
            occurrences += count;
          }
        }
        if (!matched) continue;

        const location = P.normalize(`${article.label} ${(article.path || []).join(" ")}`);
        let inLocation = 0;
        for (const keyword of keywords) {
          if (location.includes(keyword)) inLocation += 1;
        }

        results.push({
          docId: doc.id,
          docTitle: doc.title,
          article,
          matched,
          occurrences,
          score: matched * 10 + Math.min(occurrences, 20) + inLocation * 2
        });
      }
    }

    results.sort((a, b) => b.score - a.score || (a.article.numValue || 0) - (b.article.numValue || 0));
    return results.slice(0, limit).map((result) => ({
      ...result,
      snippet: caseSnippet(result.article.text, keywords)
    }));
  }

  function caseSnippet(text, keywords) {
    const { text: normalized, map } = P.normalizeWithMap(text);
    let first = -1;
    const ranges = [];

    for (const keyword of keywords) {
      let from = 0;
      while (ranges.length < 80) {
        const index = normalized.indexOf(keyword, from);
        if (index === -1) break;
        ranges.push([map[index], map[index + keyword.length - 1] + 1]);
        if (first === -1 || index < first) first = index;
        from = index + keyword.length;
      }
    }

    if (first === -1) {
      const plain = text.slice(0, 280);
      return { html: esc(plain), text: plain };
    }

    let start = Math.max(0, map[first] - 120);
    let end = Math.min(text.length, map[first] + 230);
    while (start > 0 && !/\s/.test(text[start - 1])) start -= 1;
    while (end < text.length && !/\s/.test(text[end])) end += 1;

    const raw = text.slice(start, end).replace(/\s/g, " ");
    const lead = raw.length - raw.replace(/^ +/, "").length;
    const snippet = raw.trim();
    const local = [];

    for (const [from, to] of ranges) {
      const a = from - start - lead;
      const b = to - start - lead;
      if (b > 0 && a < snippet.length) local.push([Math.max(0, a), Math.min(snippet.length, b)]);
    }

    local.sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const range of local) {
      const last = merged[merged.length - 1];
      if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
      else merged.push(range);
    }

    return { html: markHtml(snippet, merged), text: snippet };
  }

  async function analyzeCase() {
    const item = activeCase();
    if (!item) return;

    const docs = state.docs.filter((doc) => item.docIds.includes(doc.id));
    if (!docs.length) {
      toast("Selecciona al menos un documento para analizar el caso.", "error");
      return;
    }

    const keywordsA = extractCaseKeywords(item.sideA, item.extraKeywords);
    const keywordsB = extractCaseKeywords(item.sideB, item.extraKeywords);
    if (!keywordsA.length && !keywordsB.length) {
      toast("Escribe los argumentos o palabras clave de cada lado.", "error");
      return;
    }

    showLoading("Buscando artículos para el caso…");
    await nextFrame();

    try {
      for (const doc of docs) {
        if (analyses.has(doc.id)) continue;
        setLoadingText(`Analizando ${doc.title}…`);
        await nextFrame();
        analyses.set(doc.id, P.parseDocument(doc.text, { title: doc.title }));
      }
    } catch (error) {
      hideLoading();
      toast("No se pudo analizar un documento de la biblioteca.", "error");
      return;
    }

    const resultsA = keywordsA.length ? searchCaseSide(docs, keywordsA) : [];
    const resultsB = keywordsB.length ? searchCaseSide(docs, keywordsB) : [];

    const payload = {
      caseId: item.id,
      keywordsA,
      keywordsB,
      a: resultsA,
      b: resultsB,
      at: Date.now()
    };
    state.caseResults = payload;
    caseResultsCache.set(item.id, payload);
    state.caseTab = "resultados";
    hideLoading();
    renderTopbar();
    renderStage();
    window.scrollTo({ top: 0, behavior: "smooth" });
    toast(`${resultsA.length + resultsB.length} artículos candidatos encontrados.`, "ok");
  }

  function toggleCaseSelection(docId, articleId, side) {
    const item = activeCase();
    if (!item) return;
    const doc = state.docs.find((entry) => entry.id === docId);
    const analysis = analyses.get(docId);
    const article = analysis?.articles.find((entry) => entry.id === articleId);
    if (!doc || !article) return;

    const key = `${docId}:${articleId}`;
    const existing = item.selections[key];

    if (existing && existing.side === side) {
      delete item.selections[key];
      toast("Artículo quitado del informe.", "info");
    } else if (existing) {
      existing.side = side;
      toast("Artículo movido al otro lado del informe.", "info");
    } else {
      item.selections[key] = {
        docId,
        articleId,
        docTitle: doc.title,
        label: article.label,
        number: article.number,
        suffix: article.suffix || "",
        path: (article.path || []).slice(),
        text: article.text,
        side,
        note: ""
      };
      toast("Artículo añadido al informe.", "ok");
    }

    item.updatedAt = Date.now();
    saveCases();
    renderStage();
  }

  function removeCaseSelection(key) {
    const item = activeCase();
    if (!item || !item.selections[key]) return;
    delete item.selections[key];
    item.updatedAt = Date.now();
    saveCases();
    renderStage();
    toast("Artículo quitado del informe.", "info");
  }

  function caseReportItems(item) {
    return Object.entries(item.selections || {}).map(([key, value]) => ({ key, ...value }));
  }

  function exportCase(format) {
    const item = activeCase();
    if (!item) return;
    const base = slug(item.title || "caso");
    if (format === "json") {
      const payload = {
        formato: "lector-legal-caso",
        exportado: new Date().toISOString(),
        caso: {
          titulo: item.title,
          area: item.area,
          posicion: item.position,
          hechos: item.facts,
          argumentosAFavor: item.sideA,
          argumentosEnContra: item.sideB,
          palabrasClaveAdicionales: item.extraKeywords
        },
        articulos: caseReportItems(item).map((entry) => ({
          lado: entry.side === "a" ? "a favor" : "en contra",
          documento: entry.docTitle,
          articulo: entry.label,
          ubicacion: entry.path,
          texto: entry.text,
          nota: entry.note
        })),
        aviso: "Apoyo de investigación; no constituye asesoría legal."
      };
      download(`${base}-analisis.json`, JSON.stringify(payload, null, 2), "application/json");
    } else {
      download(`${base}-analisis.md`, caseMarkdown(item), "text/markdown");
    }
    toast("Informe exportado.", "ok");
  }

  function caseMarkdown(item) {
    const lines = [];
    lines.push(`# ${item.title || "Caso sin título"}`);
    lines.push("");
    lines.push(`**Área:** ${item.area || "No indicada"}  `);
    lines.push(`**Mi posición:** ${item.position || "No indicada"}  `);
    lines.push(`**Actualizado:** ${dateLabel(item.updatedAt)}`);
    lines.push("");
    lines.push("## Hechos y consulta");
    lines.push("");
    lines.push(item.facts || "_Sin describir._");
    lines.push("");
    lines.push("## Argumentos planteados");
    lines.push("");
    lines.push("### A favor");
    lines.push("");
    lines.push(item.sideA || "_Sin argumentos._");
    lines.push("");
    lines.push("### En contra");
    lines.push("");
    lines.push(item.sideB || "_Sin argumentos._");
    lines.push("");

    const items = caseReportItems(item);
    const sections = [
      ["a", "Artículos a favor"],
      ["b", "Artículos en contra"]
    ];

    for (const [side, title] of sections) {
      lines.push(`## ${title}`);
      lines.push("");
      const selected = items.filter((entry) => entry.side === side);
      if (!selected.length) {
        lines.push("_Sin artículos seleccionados._");
        lines.push("");
        continue;
      }
      for (const entry of selected) {
        lines.push(`### ${entry.docTitle} — ${entry.label}`);
        if (entry.path?.length) lines.push(`_${entry.path.join(" / ")}_`);
        lines.push("");
        lines.push(
          entry.text
            .split("\n")
            .map((line) => `> ${line}`)
            .join("\n")
        );
        lines.push("");
        if (entry.note) {
          lines.push(`**Nota:** ${entry.note}`);
          lines.push("");
        }
      }
    }

    lines.push("---");
    lines.push(
      "Este informe es apoyo de investigación y no constituye asesoría legal. Verifica la vigencia de las normas en la Gaceta Oficial y consulta a un abogado."
    );
    return lines.join("\n");
  }

  function literalHtml(text) {
    const blocks = String(text || "")
      .split(/\n{2,}/)
      .map((block) => block.trim())
      .filter(Boolean);
    if (!blocks.length) return '<p class="muted">(Sin texto extraído)</p>';
    return blocks.map((block) => `<p>${esc(block).replace(/\n/g, "<br>")}</p>`).join("");
  }

  /* ------------------------------------------------------------------ */
  /* Consultas generales                                                 */
  /* ------------------------------------------------------------------ */

  const QUERY_FAVORABLE = [
    "derech", "garant", "protecc", "proteg", "conserv", "difus", "foment", "incentiv", "cooper",
    "reconoc", "benefici", "exenc", "exoner", "recurso", "nulidad", "indemniz", "prestacion",
    "libertad", "debido proceso", "defens", "tutel", "ampar", "subvencion", "ayud", "bonific",
    "estabil", "reintegr", "devoluc", "reparac", "resarc", "compens", "priorid", "preferen",
    "dispens", "reducc", "irretroactiv", "legalidad", "igualdad", "particip", "consult",
    "informacion", "acces", "transparen", "interes superior", "buena fe"
  ];

  const QUERY_ADVERSE = [
    "sancion", "mult", "prohib", "responsab", "oblig", "requisit", "caducid", "prescrip",
    "pena", "privac", "limit", "excepc", "perdid", "revocator", "clausur", "paraliz", "despid",
    "detenc", "arrest", "confisc", "comiso", "decomis", "inhabilit", "suspens", "terminac",
    "rescis", "incumpl", "infracc", "delit", "falta", "embarg", "ejecuc", "cobr", "recarg",
    "interes moratorio", "solidarid", "apremi", "extinc", "deber", "dano", "danio", "perjuic",
    "afectac", "deterior", "destruc"
  ];

  function loadQueries() {
    try {
      const list = JSON.parse(localStorage.getItem(QUERIES_KEY) || "[]");
      if (!Array.isArray(list)) return [];
      return list.map(normalizeStoredQuery).filter(Boolean);
    } catch (error) {
      return [];
    }
  }

  function normalizeStoredQuery(value) {
    if (!value || typeof value !== "object") return null;
    return {
      id: value.id || newQueryId(),
      title: value.title || "Consulta sin título",
      area: value.area || "Otro",
      fact: value.fact || "",
      extraKeywords: value.extraKeywords || "",
      docIds: Array.isArray(value.docIds) ? value.docIds : [],
      overrides: value.overrides && typeof value.overrides === "object" ? value.overrides : {},
      createdAt: value.createdAt || Date.now(),
      updatedAt: value.updatedAt || value.createdAt || Date.now()
    };
  }

  function newQueryId() {
    return typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `q${Date.now()}${Math.random().toString(16).slice(2)}`;
  }

  function saveQueries() {
    clearTimeout(querySaveTimer);
    try {
      localStorage.setItem(QUERIES_KEY, JSON.stringify(state.queries));
    } catch (error) {
      toast("No se pudieron guardar las consultas en este navegador.", "error");
    }
  }

  function scheduleQuerySave() {
    clearTimeout(querySaveTimer);
    querySaveTimer = setTimeout(saveQueries, 450);
  }

  function activeQuery() {
    return state.queries.find((item) => item.id === state.activeQueryId) || null;
  }

  function openQueries() {
    state.view = "queries";
    if (!state.queries.length) state.activeQueryId = null;
    renderSidebar();
    renderTopbar();
    renderSearchbar();
    renderStage();
    toggleSidebar(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function newQuery() {
    const item = {
      id: newQueryId(),
      title: "Consulta sin título",
      area: "Otro",
      fact: "",
      extraKeywords: "",
      docIds: state.docs.map((doc) => doc.id),
      overrides: {},
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    state.queries.unshift(item);
    state.activeQueryId = item.id;
    state.queryResults = null;
    state.queryFilter = "todos";
    queryResultsCache.delete(item.id);
    saveQueries();
    renderSidebar();
    renderTopbar();
    renderSearchbar();
    renderStage();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openQuery(id) {
    const item = state.queries.find((entry) => entry.id === id);
    if (!item) return;
    state.activeQueryId = id;
    state.queryFilter = "todos";
    state.queryResults = queryResultsCache.get(id) || null;
    state.view = "queries";
    renderTopbar();
    renderSearchbar();
    renderStage();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function backToQueries() {
    state.activeQueryId = null;
    state.queryResults = null;
    state.view = "queries";
    renderTopbar();
    renderStage();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function deleteQuery(id) {
    const item = state.queries.find((entry) => entry.id === id);
    if (!item) return;
    if (!window.confirm(`¿Eliminar la consulta «${item.title}»?`)) return;
    state.queries = state.queries.filter((entry) => entry.id !== id);
    queryResultsCache.delete(id);
    if (state.activeQueryId === id) {
      state.activeQueryId = null;
      state.queryResults = null;
    }
    saveQueries();
    renderSidebar();
    renderTopbar();
    renderStage();
    toast("Consulta eliminada.", "info");
  }

  function setQueryDocs(all) {
    const item = activeQuery();
    if (!item) return;
    item.docIds = all ? state.docs.map((doc) => doc.id) : [];
    item.updatedAt = Date.now();
    invalidateQueryResults(item);
    saveQueries();
    renderStage();
  }

  function invalidateQueryResults(item) {
    queryResultsCache.delete(item.id);
    if (state.activeQueryId === item.id) state.queryResults = null;
  }

  function countQueryTerms(normalized, terms) {
    let total = 0;
    for (const term of terms) total += countOccurrences(normalized, term);
    return total;
  }

  function classifyQueryArticle(article, override) {
    if (override === "a" || override === "b" || override === "n") {
      return { side: override, manual: true, favorable: 0, adverse: 0 };
    }
    const normalized = P.normalize(article.text);
    const favorable = countQueryTerms(normalized, QUERY_FAVORABLE);
    const adverse = countQueryTerms(normalized, QUERY_ADVERSE);
    let side = "n";
    if (favorable >= 2 && favorable > adverse) side = "a";
    else if (adverse >= 2 && adverse > favorable) side = "b";
    return { side, manual: false, favorable, adverse };
  }

  async function runQuery() {
    const item = activeQuery();
    if (!item) return;

    const keywords = extractCaseKeywords(item.fact, item.extraKeywords);
    if (!keywords.length) {
      toast("Escribe el hecho o la consulta para buscar artículos.", "error");
      return;
    }

    const docs = state.docs.filter((doc) => item.docIds.includes(doc.id));
    if (!docs.length) {
      toast("Selecciona al menos un documento.", "error");
      return;
    }

    if (!item.title || item.title === "Consulta sin título") {
      item.title = truncate(item.fact, 80) || "Consulta sin título";
    }
    item.updatedAt = Date.now();

    showLoading("Buscando artículos relacionados…");
    await nextFrame();

    try {
      for (const doc of docs) {
        if (analyses.has(doc.id)) continue;
        setLoadingText(`Analizando ${doc.title}…`);
        await nextFrame();
        analyses.set(doc.id, P.parseDocument(doc.text, { title: doc.title }));
      }
    } catch (error) {
      hideLoading();
      toast("No se pudo analizar un documento de la biblioteca.", "error");
      return;
    }

    const raw = searchCaseSide(docs, keywords, 150);
    const results = raw.map((result) => {
      const key = `${result.docId}:${result.article.id}`;
      return {
        ...result,
        key,
        classification: classifyQueryArticle(result.article, item.overrides[key])
      };
    });

    state.queryResults = { queryId: item.id, keywords, results, at: Date.now() };
    state.queryFilter = "todos";
    queryResultsCache.set(item.id, state.queryResults);
    saveQueries();

    hideLoading();
    renderTopbar();
    renderStage();
    setTimeout(() => {
      document.querySelector(".query-results")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
    toast(`${results.length} artículos relacionados encontrados.`, "ok");
  }

  function setQuerySide(key, side) {
    const item = activeQuery();
    const payload = state.queryResults;
    if (!item || !payload || payload.queryId !== item.id) return;
    const result = payload.results.find((entry) => entry.key === key);
    if (!result) return;

    if (item.overrides[key] === side) delete item.overrides[key];
    else item.overrides[key] = side;

    result.classification = classifyQueryArticle(result.article, item.overrides[key]);
    item.updatedAt = Date.now();
    saveQueries();
    renderStage();
  }

  function queryCounts(results) {
    const counts = { all: results.length, a: 0, b: 0, n: 0 };
    for (const result of results) counts[result.classification.side] += 1;
    return counts;
  }

  function queryMarkdown(item) {
    const payload = state.queryResults && state.queryResults.queryId === item.id ? state.queryResults : null;
    const results = payload ? payload.results : [];
    const counts = queryCounts(results);
    const lines = [];

    lines.push(`# Consulta general: ${item.title || "Sin título"}`);
    lines.push("");
    lines.push(`**Área:** ${item.area || "No indicada"}  `);
    lines.push(`**Actualizado:** ${dateLabel(item.updatedAt)}`);
    lines.push("");
    lines.push("## Hecho o consulta");
    lines.push("");
    lines.push(item.fact || "_Sin describir._");
    lines.push("");
    if (payload?.keywords?.length) {
      lines.push("**Palabras clave:** " + payload.keywords.join(", "));
      lines.push("");
    }
    lines.push(
      `**Panorama:** ${counts.all} artículos relacionados — ${counts.a} posibles a favor, ${counts.b} posibles en contra, ${counts.n} neutros.`
    );
    lines.push("");

    const sections = [
      ["a", "Posibles argumentos a favor"],
      ["b", "Posibles argumentos en contra"],
      ["n", "Artículos neutros o de contexto"]
    ];

    for (const [side, title] of sections) {
      const selected = results.filter((result) => result.classification.side === side);
      lines.push(`## ${title}`);
      lines.push("");
      if (!selected.length) {
        lines.push("_Sin artículos en esta categoría._");
        lines.push("");
        continue;
      }
      for (const result of selected) {
        lines.push(`### ${result.docTitle} — ${result.article.label}`);
        if (result.article.path?.length) lines.push(`_${result.article.path.join(" / ")}_`);
        lines.push("");
        lines.push(
          result.article.text
            .split("\n")
            .map((line) => `> ${line}`)
            .join("\n")
        );
        lines.push("");
        lines.push(
          result.classification.manual
            ? "_Clasificación corregida manualmente._"
            : `_Clasificación automática: ${result.classification.favorable} señales favorables y ${result.classification.adverse} adversas._`
        );
        lines.push("");
      }
    }

    lines.push("---");
    lines.push(
      "Panorama generado por coincidencias de palabras clave y clasificación automática. No es asesoría legal: revisa el texto y consulta a un abogado."
    );
    return lines.join("\n");
  }

  function exportQuery(format) {
    const item = activeQuery();
    if (!item) return;
    const payload = state.queryResults && state.queryResults.queryId === item.id ? state.queryResults : null;
    if (!payload || !payload.results.length) {
      toast("Primero busca artículos para esta consulta.", "error");
      return;
    }
    const base = slug(item.title || "consulta");

    if (format === "json") {
      const data = {
        formato: "lector-legal-consulta",
        exportado: new Date().toISOString(),
        consulta: {
          titulo: item.title,
          area: item.area,
          hecho: item.fact,
          palabrasClave: payload.keywords
        },
        articulos: payload.results.map((result) => ({
          lado: result.classification.side === "a" ? "a favor" : result.classification.side === "b" ? "en contra" : "neutro",
          clasificacionManual: result.classification.manual,
          documento: result.docTitle,
          articulo: result.article.label,
          ubicacion: result.article.path,
          texto: result.article.text
        })),
        aviso: "Panorama de investigación; no constituye asesoría legal."
      };
      download(`${base}-consulta.json`, JSON.stringify(data, null, 2), "application/json");
    } else {
      download(`${base}-consulta.md`, queryMarkdown(item), "text/markdown");
    }
    toast("Panorama exportado.", "ok");
  }

  async function activate(id, options = {}) {
    const doc = state.docs.find((d) => d.id === id);
    if (!doc) return;

    state.activeId = id;
    storageSet(LAST_KEY, id);

    let analysis = options.parsed || analyses.get(id);
    if (!analysis) {
      showLoading("Analizando el documento…");
      await nextFrame();
      try {
        analysis = P.parseDocument(doc.text, { title: doc.title });
        analyses.set(id, analysis);
      } catch (error) {
        hideLoading();
        toast("No se pudo analizar el documento.", "error");
        return;
      }
      hideLoading();
    }

    state.analysis = analysis;
    if (!doc.stats) {
      doc.stats = {
        articles: analysis.stats.articles,
        titles: analysis.stats.titles,
        chapters: analysis.stats.chapters,
        sections: analysis.stats.sections
      };
      putDoc(doc).catch(() => {});
    }
    if (!options.quiet) {
      state.view = "doc";
      state.tab = "indice";
      state.query = "";
      state.articleId = null;
      state.results = null;
      if (el.searchInput) {
        el.searchInput.value = "";
        el.clearSearch.classList.remove("is-visible");
      }
    }

    if (el.scope) el.scope.value = state.scope;
    renderSidebar();
    renderTopbar();
    renderSearchbar();
    renderStage();
    toggleSidebar(false);
  }

  async function removeDoc(id) {
    if (!id) return;
    const doc = state.docs.find((d) => d.id === id);
    if (!doc) return;
    const ok = window.confirm(`¿Quitar «${doc.title}» de la biblioteca?\n\nEl archivo original no se modifica.`);
    if (!ok) return;

    try {
      await delDoc(id);
    } catch (error) {
      toast("No se pudo eliminar el documento.", "error");
      return;
    }

    state.docs = state.docs.filter((d) => d.id !== id);
    analyses.delete(id);
    caseResultsCache.clear();
    queryResultsCache.clear();
    state.caseResults = null;
    state.queryResults = null;
    const wasActive = state.activeId === id;
    const stayInHierarchy = state.view === "hierarchy";

    if (wasActive) {
      state.activeId = null;
      state.analysis = null;
      state.articleId = null;
      state.query = "";
      state.results = null;
      if (el.searchInput) el.searchInput.value = "";
    }

    if (stayInHierarchy) {
      renderSidebar();
      renderTopbar();
      renderSearchbar();
      renderStage();
    } else if (wasActive) {
      const next = state.docs[0];
      if (next) {
        await activate(next.id);
      } else {
        state.view = "welcome";
        renderSidebar();
        renderTopbar();
        renderSearchbar();
        renderStage();
      }
    } else {
      renderSidebar();
    }
    toast("Documento quitado de la biblioteca.", "info");
  }

  function renameDoc() {
    if (!state.analysis) return;
    const doc = state.docs.find((d) => d.id === state.activeId);
    if (!doc) return;
    const value = window.prompt("Título del documento", doc.title);
    if (value === null) return;
    const title = value.trim();
    if (!title) return;
    doc.title = title;
    state.analysis.title = title;
    putDoc(doc).catch(() => toast("No se pudo guardar el título.", "error"));
    renderSidebar();
    renderTopbar();
    renderStage();
  }

  function exportDoc() {
    if (!state.analysis) return;
    const doc = state.docs.find((d) => d.id === state.activeId);
    const payload = P.toExport(state.analysis, {
      title: doc?.title || state.analysis.title,
      source: doc?.source || ""
    });
    const filename = slug(doc?.title || "documento") + "-indice.json";
    download(filename, JSON.stringify(payload, null, 2), "application/json");
    toast("Índice exportado en JSON.", "ok");
  }

  /* ------------------------------------------------------------------ */
  /* Lectura de archivos                                                 */
  /* ------------------------------------------------------------------ */

  const IMAGE_EXT = ["png", "jpg", "jpeg", "webp", "bmp"];

  async function extractText(file, ext, options = {}) {
    if (ext === "pdf") return extractPdf(file, options);
    if (IMAGE_EXT.includes(ext)) return extractImage(file, options);
    if (ext === "docx") return { text: await extractDocx(file), format: "docx", totalPages: null, scannedPages: [], ocrApplied: false };
    if (ext === "html" || ext === "htm") {
      const raw = await file.text();
      const parsed = new DOMParser().parseFromString(raw, "text/html");
      return {
        text: parsed.body?.innerText || parsed.body?.textContent || raw,
        format: "html",
        totalPages: null,
        scannedPages: [],
        ocrApplied: false
      };
    }
    return { text: await file.text(), format: ext || "txt", totalPages: null, scannedPages: [], ocrApplied: false };
  }

  const CDN = {
    pdfjs: [
      "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs",
      "https://unpkg.com/pdfjs-dist@4.10.38/build/pdf.min.mjs"
    ],
    mammoth: [
      "https://cdn.jsdelivr.net/npm/mammoth@1.9.0/mammoth.browser.min.js",
      "https://unpkg.com/mammoth@1.9.0/mammoth.browser.min.js"
    ],
    tesseract: [
      "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js",
      "https://unpkg.com/tesseract.js@5.1.1/dist/tesseract.min.js"
    ]
  };

  let pdfjsPromise = null;

  async function loadPdfJs() {
    if (!pdfjsPromise) {
      pdfjsPromise = (async () => {
        let lastError = null;
        for (const url of CDN.pdfjs) {
          try {
            const module = await import(/* webpackIgnore: true */ url);
            module.GlobalWorkerOptions.workerSrc = url.replace("pdf.min.mjs", "pdf.worker.min.mjs");
            return module;
          } catch (error) {
            lastError = error;
          }
        }
        throw new Error("No se pudo cargar el lector de PDF. Revisa la conexión o pega el texto del documento.", { cause: lastError });
      })();
    }
    return pdfjsPromise;
  }

  async function extractPdf(file, options = {}) {
    const pdfjs = await loadPdfJs();
    const data = await file.arrayBuffer();
    let pdf;
    try {
      pdf = await pdfjs.getDocument({ data }).promise;
    } catch (error) {
      throw new Error("No se pudo abrir el PDF. Puede estar protegido, cifrado o dañado.");
    }

    const pages = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      setLoadingText(`Revisando página ${pageNumber} de ${pdf.numPages}…`);
      await nextFrame();
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const text = itemsToText(content.items);
      pages.push({
        number: pageNumber,
        text,
        needsOcr: countReadable(text) < 40
      });
    }

    const scanned = pages.filter((page) => page.needsOcr).map((page) => page.number);
    const result = {
      format: "pdf",
      totalPages: pdf.numPages,
      scannedPages: scanned,
      ocrApplied: false,
      needsOcr: scanned.length > 0,
      text: pages.map((page) => page.text).join("\n\n")
    };

    if (!options.ocr || !scanned.length) {
      await pdf.destroy?.();
      return result;
    }

    const worker = await createOcrWorker("OCR");
    try {
      for (let index = 0; index < scanned.length; index++) {
        if (ocrCancelled) throw new Error("OCR cancelado por el usuario.");
        const pageNumber = scanned[index];
        setLoadingText(`Aplicando OCR: página ${pageNumber} (${index + 1} de ${scanned.length})…`);
        await nextFrame();

        const page = await pdf.getPage(pageNumber);
        const viewport = page.getViewport({ scale: 2 });
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const context = canvas.getContext("2d", { willReadFrequently: true });
        await withTimeout(
          page.render({ canvasContext: context, viewport }).promise,
          60000,
          "La página tardó demasiado en prepararse para OCR."
        );

        const blob = await canvasToBlob(canvas);
        const recognized = await withTimeout(
          worker.recognize(blob),
          180000,
          "El OCR tardó demasiado en esta página. Prueba con un escaneo más nítido o divide el PDF."
        );
        const pageData = pages.find((item) => item.number === pageNumber);
        if (pageData) {
          pageData.text = recognized.data.text || "";
          pageData.needsOcr = false;
        }

        canvas.width = 0;
        canvas.height = 0;
      }
    } finally {
      await worker.terminate().catch(() => {});
      await pdf.destroy?.();
    }

    result.text = pages.map((page) => page.text).join("\n\n");
    result.ocrApplied = true;
    result.needsOcr = false;
    return result;
  }

  function countReadable(text) {
    return (String(text || "").match(/[\p{L}\p{N}]/gu) || []).length;
  }

  async function extractImage(file, options = {}) {
    if (!options.ocr) {
      return {
        format: "imagen",
        text: "",
        totalPages: 1,
        scannedPages: [1],
        needsOcr: true,
        ocrApplied: false
      };
    }

    const worker = await createOcrWorker("OCR de imagen");
    try {
      const recognized = await withTimeout(
        worker.recognize(file),
        180000,
        "El OCR tardó demasiado con esta imagen. Prueba con un archivo más nítido."
      );
      return {
        format: "imagen",
        text: recognized.data.text || "",
        totalPages: 1,
        scannedPages: [1],
        needsOcr: false,
        ocrApplied: true
      };
    } finally {
      await worker.terminate().catch(() => {});
    }
  }

  let tesseractPromise = null;

  async function loadTesseract() {
    if (window.Tesseract) return window.Tesseract;
    if (!tesseractPromise) {
      tesseractPromise = (async () => {
        let lastError = null;
        for (const url of CDN.tesseract) {
          try {
            await loadScript(url);
            if (window.Tesseract) return window.Tesseract;
          } catch (error) {
            lastError = error;
          }
        }
        throw new Error("No se pudo cargar el OCR. Revisa la conexión a internet o pega el texto.", { cause: lastError });
      })();
    }
    return tesseractPromise;
  }

  async function createOcrWorker(prefix, pageLabel = "") {
    const Tesseract = await loadTesseract();
    if (ocrCancelled) throw new Error("OCR cancelado por el usuario.");

    const statusNames = {
      "loading tesseract core": "cargando motor OCR",
      "initializing tesseract": "iniciando OCR",
      "loading language traineddata": "descargando idioma español",
      "initializing api": "preparando el idioma",
      "recognizing text": "reconociendo texto"
    };

    const worker = await withTimeout(
      Tesseract.createWorker("spa", 1, {
        langPath: "https://tessdata.projectnaptha.com/4.0.0",
        logger: (message) => {
          if (ocrCancelled) return;
          if (!message || !message.status) return;
          const label = statusNames[message.status] || message.status;
          const percent = message.status === "recognizing text" ? ` ${Math.round((message.progress || 0) * 100)}%` : "";
          setLoadingText(`${prefix}${pageLabel ? " · " + pageLabel : ""} · ${label}${percent}`);
        }
      }),
      180000,
      "El OCR no terminó de cargar. La primera vez descarga el idioma español; revisa la conexión e intenta de nuevo."
    );

    if (ocrCancelled) {
      await worker.terminate().catch(() => {});
      throw new Error("OCR cancelado por el usuario.");
    }
    return worker;
  }

  function canvasToBlob(canvas) {
    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("No se pudo preparar la página para OCR."))),
        "image/png"
      );
    });
  }

  function withTimeout(promise, milliseconds, message) {
    let timer = 0;
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(message)), milliseconds);
    });
    return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
  }

  function itemsToText(items) {
    const rows = new Map();
    for (const item of items) {
      if (!item.str) continue;
      const y = Math.round((item.transform?.[5] || 0) * 2) / 2;
      if (!rows.has(y)) rows.set(y, []);
      rows.get(y).push(item);
    }
    const ys = [...rows.keys()].sort((a, b) => b - a);
    const lines = [];
    let previousY = null;

    for (const y of ys) {
      // Un salto vertical grande separa párrafos, no solo renglones.
      if (previousY !== null && previousY - y > 24) lines.push("");
      previousY = y;

      const row = rows.get(y).sort((a, b) => (a.transform?.[4] || 0) - (b.transform?.[4] || 0));
      let line = "";
      let previousEnd = null;

      for (const item of row) {
        const x = item.transform?.[4] || 0;
        const width = Number(item.width) || 0;
        const value = item.str;
        if (!line) {
          line = value;
        } else {
          const gap = x - previousEnd;
          const needsSpace = gap > 1.2 && !/^[.,;:)\]]/.test(value) && !/\s$/.test(line);
          line += (needsSpace ? " " : "") + value;
        }
        previousEnd = x + width;
      }

      line = line.replace(/\s+/g, " ").trim();
      if (line) lines.push(line);
    }

    return repairMojibake(lines.join("\n"));
  }

  /* Algunos PDF (por ejemplo los generados con Chrome) guardan el texto como
     bytes UTF-8 leídos como Latin-1: «ArtÃ culo» en lugar de «Artículo».
     Se intenta revertir línea por línea, sin tocar el texto que ya está bien. */
  function repairMojibake(text) {
    if (!/[ÃÂâ]/.test(text) && !text.includes("\u0000")) return text;
    return text
      .split("\n")
      .map((line) => {
        const clean = line.replace(/\u0000/g, "");
        if (!/[ÃÂâ]/.test(clean)) return clean;
        const bytes = new Uint8Array(clean.length);
        for (let i = 0; i < clean.length; i++) {
          const code = clean.charCodeAt(i);
          if (code > 255) return clean;
          bytes[i] = code;
        }
        try {
          return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
        } catch (error) {
          return clean;
        }
      })
      .join("\n");
  }

  let mammothPromise = null;

  async function loadMammoth() {
    if (window.mammoth) return window.mammoth;
    if (!mammothPromise) {
      mammothPromise = (async () => {
        let lastError = null;
        for (const url of CDN.mammoth) {
          try {
            await loadScript(url);
            if (window.mammoth) return window.mammoth;
          } catch (error) {
            lastError = error;
          }
        }
        throw new Error("No se pudo cargar el lector de Word. Revisa la conexión o pega el texto.", { cause: lastError });
      })();
    }
    return mammothPromise;
  }

  async function extractDocx(file) {
    const mammoth = await loadMammoth();
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer });
    return result.value;
  }

  function loadScript(url) {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = url;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("No se pudo cargar " + url));
      document.head.appendChild(script);
    });
  }

  async function loadSample() {
    const existing = state.docs.find((d) => d.source === "ejemplos/ley-demostracion.txt");
    if (existing) {
      await activate(existing.id);
      toast("Ya tienes el documento de ejemplo en la biblioteca.", "info");
      return;
    }

    let text = window.LEY_DEMO || "";
    if (!text) {
      try {
        const response = await fetch("ejemplos/ley-demostracion.txt");
        if (response.ok) text = await response.text();
      } catch (error) {
        /* file:// bloquea fetch; queda el mensaje de abajo. */
      }
    }
    if (!text) {
      toast("No se pudo cargar el ejemplo. Arrastra ejemplos/ley-demostracion.txt a la página.", "error", 8000);
      return;
    }

    await importText({
      text,
      source: "ejemplos/ley-demostracion.txt",
      format: "txt",
      title: "Ley Orgánica de Ejemplo para el Lector Legal"
    });
  }

  /* ------------------------------------------------------------------ */
  /* Búsqueda                                                            */
  /* ------------------------------------------------------------------ */

  function performSearch() {
    const query = el.searchInput.value.trim();
    state.query = query;

    if (!query) {
      state.results = null;
      state.view = state.analysis ? "doc" : "welcome";
      renderStage();
      return;
    }
    if (!state.analysis && state.docs.length === 0) return;

    const groups = [];
    let total = 0;

    if (state.scope === "doc" && state.analysis) {
      const result = P.runSearch(state.analysis, query);
      total = result.total;
      groups.push({
        docId: state.activeId,
        docTitle: state.analysis.title,
        result
      });
    } else {
      for (const doc of state.docs) {
        let analysis = analyses.get(doc.id);
        if (!analysis) {
          try {
            analysis = P.parseDocument(doc.text, { title: doc.title });
            analyses.set(doc.id, analysis);
          } catch (error) {
            continue;
          }
        }
        const result = P.runSearch(analysis, query, { limit: 25 });
        if (result.total > 0) {
          total += result.total;
          groups.push({ docId: doc.id, docTitle: doc.title, result });
        }
      }
    }

    state.results = {
      query,
      scope: state.scope,
      groups,
      total,
      at: Date.now()
    };
    state.view = "search";
    renderStage();
  }

  /* ------------------------------------------------------------------ */
  /* Navegación de artículos                                             */
  /* ------------------------------------------------------------------ */

  async function openArticle(id, options = {}) {
    const entryView = state.view;
    let fromSearch = entryView === "search";
    const fromCases = entryView === "cases";
    const fromQueries = entryView === "queries";

    if (options.docId && options.docId !== state.activeId) {
      const saved = {
        query: state.query,
        results: state.results,
        scope: state.scope,
        input: el.searchInput.value
      };
      const savedCaseId = state.activeCaseId;
      const savedCaseTab = state.caseTab;
      const savedQueryId = state.activeQueryId;
      const savedQueryFilter = state.queryFilter;

      await activate(options.docId);

      state.activeCaseId = savedCaseId;
      state.caseTab = savedCaseTab;
      state.activeQueryId = savedQueryId;
      state.queryFilter = savedQueryFilter;
      if (fromSearch && saved.results) {
        state.query = saved.query;
        state.results = saved.results;
        state.scope = saved.scope;
        el.scope.value = saved.scope;
        el.searchInput.value = saved.input;
        el.clearSearch.classList.add("is-visible");
        state.view = "search";
        fromSearch = true;
      } else if (fromCases) {
        state.view = "cases";
      } else if (fromQueries) {
        state.view = "queries";
      }
    }

    if (!state.analysis) return;
    const article = state.analysis.articles.find((a) => a.id === id);
    if (!article) return;
    if (state.view !== "article") {
      state.returnTo = fromCases ? "cases" : fromQueries ? "queries" : fromSearch ? "search" : state.view;
    }
    state.articleId = id;
    state.view = "article";
    renderStage();
    window.scrollTo({ top: 0, behavior: options.instant ? "auto" : "smooth" });
  }

  function backFromArticle() {
    state.articleId = null;
    if (state.returnTo === "search" && state.results) {
      state.view = "search";
    } else if (state.returnTo === "cases") {
      state.view = "cases";
    } else if (state.returnTo === "queries") {
      state.view = "queries";
    } else {
      state.view = "doc";
    }
    renderTopbar();
    renderSearchbar();
    renderStage();
  }

  function stepArticle(delta) {
    if (!state.analysis || !state.articleId) return;
    const list = state.analysis.articles;
    const index = list.findIndex((a) => a.id === state.articleId);
    if (index < 0) return;
    const next = list[index + delta];
    if (!next) {
      toast(delta > 0 ? "Este es el último artículo." : "Este es el primer artículo.", "info");
      return;
    }
    // Conserva la posición de lectura relativa.
    state.articleId = next.id;
    state.view = "article";
    renderStage();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function jumpToBlock(id) {
    if (!state.analysis) return;
    state.view = "doc";
    state.tab = "lectura";
    renderStage();
    await nextFrame();
    const target = document.getElementById("blk-" + id) || document.getElementById("art-" + id);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
      target.classList.add("is-flash");
      setTimeout(() => target.classList.remove("is-flash"), 1600);
    }
  }

  async function copyArticle() {
    if (!state.analysis || !state.articleId) return;
    const article = state.analysis.articles.find((a) => a.id === state.articleId);
    if (!article) return;
    const text = `${article.label}\n\n${article.text}`;
    try {
      await navigator.clipboard.writeText(text);
      toast("Artículo copiado al portapapeles.", "ok");
    } catch (error) {
      const area = document.createElement("textarea");
      area.value = text;
      document.body.appendChild(area);
      area.select();
      try {
        document.execCommand("copy");
        toast("Artículo copiado al portapapeles.", "ok");
      } catch (fallbackError) {
        toast("No se pudo copiar el texto.", "error");
      }
      area.remove();
    }
  }

  /* ------------------------------------------------------------------ */
  /* Render                                                              */
  /* ------------------------------------------------------------------ */

  function renderSidebar() {
    el.docCount.textContent = String(state.docs.length);

    const hierCount = $("#hier-count");
    if (hierCount) hierCount.textContent = String(state.docs.length);
    const navHierarchy = $("#nav-hierarchy");
    if (navHierarchy) navHierarchy.classList.toggle("is-active", state.view === "hierarchy");

    const caseCount = $("#case-count");
    if (caseCount) caseCount.textContent = String(state.cases.length);
    const navCases = $("#nav-cases");
    if (navCases) navCases.classList.toggle("is-active", state.view === "cases");

    const queryCount = $("#query-count");
    if (queryCount) queryCount.textContent = String(state.queries.length);
    const navQueries = $("#nav-queries");
    if (navQueries) navQueries.classList.toggle("is-active", state.view === "queries");

    if (!state.docs.length) {
      el.docList.innerHTML = '<li class="doc-empty">Aún no hay documentos.</li>';
    } else {
      el.docList.innerHTML = state.docs
        .map((doc) => {
          const analysis = analyses.get(doc.id);
          const tier = tierInfo(tierIdOf(doc));
          const stats = analysis?.stats || doc.stats;
          const meta = stats
            ? `${tier.short} · ${fmt(stats.articles)} artículos`
            : `${tier.short} · ${formatLabel(doc.format)} · ${fmtBytes(doc.chars || doc.text.length)}`;
          return `<li class="doc-item${doc.id === state.activeId ? " is-active" : ""}">
            <button type="button" class="doc-open" data-action="open-doc" data-id="${doc.id}">
              <span class="doc-name"><span class="doc-tier-dot tone-${tier.id}" aria-hidden="true"></span><span class="doc-title-text">${esc(doc.title)}</span></span>
              <span class="doc-meta">${esc(meta)}</span>
            </button>
            <button type="button" class="doc-remove" data-action="remove-doc" data-id="${doc.id}" aria-label="Quitar ${escAttr(doc.title)}" title="Quitar de la biblioteca">${ICON.close}</button>
          </li>`;
        })
        .join("");
    }

    if (!state.analysis) {
      el.tree.innerHTML = '<p class="side-empty">Carga un documento para ver su estructura.</p>';
      return;
    }

    const treeNodes = state.analysis.outline.children;
    el.tree.innerHTML = treeNodes.length
      ? `<ul class="tree-root">${treeNodes.map((node) => treeNodeHtml(node)).join("")}</ul>`
      : '<p class="side-empty">No se detectaron títulos ni capítulos.</p>';
  }

  function treeNodeHtml(node) {
    const children = node.children.length
      ? `<ul class="tree-children">${node.children.map((child) => treeNodeHtml(child)).join("")}</ul>`
      : "";
    return `<li>
      <button type="button" class="tree-node" data-action="jump-heading" data-id="${node.id}" title="Ir a ${escAttr(node.shortLabel)}">
        <span class="tree-dot" aria-hidden="true"></span>
        <span class="tree-text">
          <span class="tree-label">${esc(node.label)}</span>
          ${node.title ? `<span class="tree-title">${esc(node.title)}</span>` : ""}
        </span>
        <span class="tree-count">${node.articleCount}</span>
      </button>
      ${children}
    </li>`;
  }

  function renderTopbar() {
    if (state.view === "queries") {
      const item = activeQuery();
      const payload = state.queryResults && item && state.queryResults.queryId === item.id ? state.queryResults : null;
      el.topbarTitle.textContent = item ? item.title || "Consulta sin título" : "Consultas generales";
      el.topbarMeta.textContent = item
        ? payload
          ? `${fmt(payload.results.length)} artículos relacionados · ${item.area || "Otro"}`
          : `${item.area || "Otro"} · ${fmt(item.docIds.length)} documentos incluidos`
        : `${fmt(state.queries.length)} ${state.queries.length === 1 ? "consulta guardada" : "consultas guardadas"} · ${fmt(state.docs.length)} documentos`;
    } else if (state.view === "cases") {
      const item = activeCase();
      el.topbarTitle.textContent = item ? item.title || "Caso sin título" : "Análisis de casos";
      el.topbarMeta.textContent = item
        ? `${item.area || "Otro"} · ${caseSelectionCount(item)} artículos en el informe`
        : `${fmt(state.cases.length)} ${state.cases.length === 1 ? "caso guardado" : "casos guardados"} · ${fmt(state.docs.length)} documentos`;
    } else if (state.view === "hierarchy") {
      const occupied = new Set(state.docs.map((doc) => tierIdOf(doc))).size;
      el.topbarTitle.textContent = "Pirámide de Kelsen";
      el.topbarMeta.textContent = `${fmt(state.docs.length)} ${state.docs.length === 1 ? "documento" : "documentos"} · ${fmt(occupied)} ${occupied === 1 ? "nivel ocupado" : "niveles ocupados"}`;
    } else if (state.analysis) {
      el.topbarTitle.textContent = state.analysis.title;
      el.topbarMeta.textContent = `${fmt(state.analysis.stats.articles)} artículos · ${fmt(state.analysis.stats.titles)} títulos · ${fmt(state.analysis.stats.chapters)} capítulos`;
    } else {
      el.topbarTitle.textContent = "Lector Legal";
      el.topbarMeta.textContent = "Leyes, gacetas y códigos";
    }

    el.themeBtn.innerHTML = document.documentElement.dataset.theme === "light" ? ICON.moon : ICON.sun;
    el.themeBtn.setAttribute("aria-label", document.documentElement.dataset.theme === "light" ? "Activar tema oscuro" : "Activar tema claro");
  }

  function renderSearchbar() {
    const visible = Boolean(state.analysis) && state.view !== "hierarchy" && state.view !== "cases" && state.view !== "queries";
    el.searchWrap.hidden = !visible;
    if (!visible) return;
    el.scope.value = state.scope;
  }

  function renderStage() {
    if (state.view === "queries") {
      el.stage.innerHTML = queriesHtml();
      return;
    }
    if (state.view === "cases") {
      el.stage.innerHTML = casesHtml();
      return;
    }
    if (state.view === "hierarchy") {
      el.stage.innerHTML = hierarchyHtml();
      return;
    }
    if (state.view === "welcome" || !state.analysis) {
      el.stage.innerHTML = welcomeHtml();
      return;
    }
    if (state.view === "search") {
      el.stage.innerHTML = resultsHtml();
      return;
    }
    if (state.view === "article") {
      el.stage.innerHTML = articleFocusHtml();
      return;
    }
    el.stage.innerHTML = documentHtml();
  }

  /* ------------------------------ Jerarquía ------------------------- */

  function hierarchyHtml() {
    const counts = new Map(P.HIERARCHY.map((tier) => [tier.id, 0]));
    for (const doc of state.docs) {
      const id = tierIdOf(doc);
      counts.set(id, (counts.get(id) || 0) + 1);
    }
    const occupied = [...counts.values()].filter((n) => n > 0).length;
    const filtered = state.hierTier ? tierInfo(state.hierTier) : null;

    const groups = state.docs.length
      ? P.HIERARCHY.filter((tier) => (filtered ? tier.id === filtered.id : (counts.get(tier.id) || 0) > 0))
          .map((tier) => tierGroupHtml(tier, counts.get(tier.id) || 0))
          .join("")
      : "";

    const empty =
      !state.docs.length
        ? `<div class="empty-panel hierarch-empty">
            <h2>La pirámide está vacía</h2>
            <p>Sube tu primera ley, gaceta o código. Cada archivo se guardará por separado y se ubicará automáticamente en el nivel que le corresponde.</p>
            <div class="empty-actions">
              <button type="button" class="btn btn-primary" data-action="open-file">${ICON.upload}<span>Cargar documento</span></button>
              <button type="button" class="btn btn-ghost" data-action="open-paste">Pegar texto</button>
            </div>
          </div>`
        : filtered && !groups
          ? `<div class="empty-panel hierarch-empty">
              <h2>Sin archivos en este nivel</h2>
              <p>No tienes documentos clasificados como <strong>${esc(filtered.name)}</strong>. Puedes subir uno o cambiar el nivel de un archivo existente.</p>
              <div class="empty-actions">
                <button type="button" class="btn btn-primary" data-action="open-file">Cargar documento</button>
                <button type="button" class="btn btn-ghost" data-action="filter-tier" data-tier="${filtered.id}">Ver todos los niveles</button>
              </div>
            </div>`
          : "";

    return `<section class="hier">
      <header class="hier-head">
        <div class="hier-head-copy">
          <p class="eyebrow">Ordenamiento jurídico</p>
          <h1>Pirámide de Kelsen</h1>
          <p class="hier-lead">Cada archivo que subes queda como un documento independiente y se ubica en su nivel. Toca un nivel para ver solo esa jerarquía; con el selector de cada archivo puedes corregir la clasificación.</p>
        </div>
        <div class="hier-head-actions">
          <button type="button" class="btn btn-primary" data-action="open-file">${ICON.upload}<span>Cargar documento</span></button>
          <span class="hier-total">${fmt(state.docs.length)} ${state.docs.length === 1 ? "archivo" : "archivos"} · ${fmt(occupied)} de ${P.HIERARCHY.length} niveles</span>
        </div>
      </header>

      <div class="hier-layout">
        <div class="pyramid-panel">
          <div class="pyramid" role="list" aria-label="Niveles de la pirámide de Kelsen">
            ${P.HIERARCHY.map((tier, index) => {
              const count = counts.get(tier.id) || 0;
              const active = state.hierTier === tier.id;
              return `<button type="button" role="listitem" class="tier tone-${tier.id}${active ? " is-active" : ""}" style="--w:${46 + index * 10}%" data-action="filter-tier" data-tier="${tier.id}" aria-pressed="${active}">
                <span class="tier-name">${esc(tier.short)}</span>
                <span class="tier-count">${count ? `${fmt(count)} ${count === 1 ? "archivo" : "archivos"}` : "vacío"}</span>
              </button>`;
            }).join("")}
          </div>
          <p class="pyramid-foot">Vértice: la Constitución. Base: resoluciones y actos administrativos.</p>
        </div>

        <aside class="hier-side">
          <div class="hier-side-head">
            <p class="eyebrow">${filtered ? "Nivel seleccionado" : "Resumen"}</p>
            <h2>${filtered ? esc(filtered.name) : "Todos los niveles"}</h2>
            <p>${filtered ? esc(filtered.desc) : "Así se distribuyen los archivos que has subido."}</p>
          </div>
          <ul class="legend">
            ${P.HIERARCHY.map((tier) => {
              const count = counts.get(tier.id) || 0;
              const active = state.hierTier === tier.id;
              return `<li>
                <button type="button" class="legend-row${active ? " is-active" : ""}" data-action="filter-tier" data-tier="${tier.id}">
                  <span class="dot tone-${tier.id}" aria-hidden="true"></span>
                  <span class="legend-name">${esc(tier.short)}</span>
                  <span class="legend-count">${fmt(count)}</span>
                </button>
              </li>`;
            }).join("")}
          </ul>
          ${filtered ? `<button type="button" class="btn btn-quiet btn-sm" data-action="filter-tier" data-tier="${filtered.id}">Ver todos los niveles</button>` : ""}
          <button type="button" class="btn btn-quiet btn-sm" data-action="reclassify-tiers">Recalcular niveles</button>
          <p class="hier-note">La clasificación se propone a partir del título, el nombre del archivo y los encabezados del texto. Es editable y se guarda en tu biblioteca.</p>
        </aside>
      </div>

      <div class="hier-groups">${groups}${empty}</div>
    </section>`;
  }

  function tierGroupHtml(tier, total) {
    const docs = state.docs
      .filter((doc) => tierIdOf(doc) === tier.id)
      .sort((a, b) => b.addedAt - a.addedAt);

    return `<section class="hier-group">
      <header class="hier-group-head">
        <span class="dot tone-${tier.id}" aria-hidden="true"></span>
        <div class="hier-group-copy">
          <h2>${esc(tier.name)}</h2>
          <p>${esc(tier.desc)}</p>
        </div>
        <span class="hier-group-count">${fmt(total)} ${total === 1 ? "archivo" : "archivos"}</span>
      </header>
      ${docs.length ? `<div class="hier-docs">${docs.map((doc) => hierDocHtml(doc)).join("")}</div>` : '<p class="hier-group-empty">Sin archivos en este nivel.</p>'}
    </section>`;
  }

  function hierDocHtml(doc) {
    const analysis = analyses.get(doc.id);
    const tier = tierInfo(tierIdOf(doc));
    const active = doc.id === state.activeId;
    const stats = analysis?.stats || doc.stats;
    const meta = stats
      ? `${plural(stats.articles, "artículo", "artículos")} · ${plural(stats.titles, "título", "títulos")}`
      : `${formatLabel(doc.format)} · ${fmtBytes(doc.chars || doc.text.length)}`;
    const source = doc.source && doc.source !== doc.title ? doc.source : "";

    return `<article class="hier-doc${active ? " is-active" : ""}">
      <span class="hier-doc-dot tone-${tier.id}" aria-hidden="true"></span>
      <button type="button" class="hier-doc-main" data-action="open-doc" data-id="${doc.id}">
        <span class="hier-doc-title">${esc(doc.title)}${active ? '<span class="hier-doc-active">activo</span>' : ""}</span>
        <span class="hier-doc-meta">${esc(meta)}</span>
        ${source ? `<span class="hier-doc-source">${esc(source)}</span>` : ""}
      </button>
      <label class="tier-picker">
        <span class="tier-picker-label">Nivel</span>
        <select data-action="set-tier" data-id="${doc.id}" aria-label="Nivel jerárquico de ${escAttr(doc.title)}">${tierOptions(tier.id)}</select>
      </label>
      <button type="button" class="icon-btn hier-doc-remove" data-action="remove-doc" data-id="${doc.id}" aria-label="Quitar ${escAttr(doc.title)}" title="Quitar de la biblioteca">${ICON.close}</button>
    </article>`;
  }

  /* ------------------------------ Casos ----------------------------- */

  function casesHtml() {
    if (!state.cases.length) return casesEmptyHtml();
    const item = activeCase();
    if (!item) return caseListHtml();
    return caseEditorHtml(item);
  }

  function casesEmptyHtml() {
    return `<section class="cases">
      <header class="cases-head">
        <div class="cases-head-copy">
          <p class="eyebrow">Apoyo de investigación</p>
          <h1>Análisis de casos</h1>
          <p class="cases-lead">Plantea un caso y busca artículos para los dos lados: los que apoyan tu posición y los que podrían usarse en contra. Cada artículo se cita literalmente y puedes armar un informe.</p>
        </div>
        <div class="cases-head-actions">
          <button type="button" class="btn btn-quiet" data-action="open-queries">Consulta general</button>
          <button type="button" class="btn btn-primary" data-action="new-case">${ICON.cases}<span>Nuevo caso</span></button>
        </div>
      </header>

      <div class="empty-panel">
        <h2>Aún no tienes casos</h2>
        <p>Crea un caso, escribe tus argumentos y los de la otra parte, y el lector buscará los artículos relacionados en todos tus documentos. Luego podrás seleccionar los que quieras llevar al informe.</p>
        <div class="empty-actions">
          <button type="button" class="btn btn-primary" data-action="new-case">Crear primer caso</button>
          <button type="button" class="btn btn-ghost" data-action="open-file">Cargar documento</button>
        </div>
      </div>

      <p class="case-disclaimer-foot">Este análisis es apoyo de investigación y no constituye asesoría legal. Verifica la vigencia de las normas y consulta a un abogado.</p>
    </section>`;
  }

  function caseListHtml() {
    const sorted = [...state.cases].sort((a, b) => b.updatedAt - a.updatedAt);
    return `<section class="cases">
      <header class="cases-head">
        <div class="cases-head-copy">
          <p class="eyebrow">Apoyo de investigación</p>
          <h1>Análisis de casos</h1>
          <p class="cases-lead">Cada caso guarda tus argumentos, los artículos seleccionados y las notas del informe.</p>
        </div>
        <div class="cases-head-actions">
          <button type="button" class="btn btn-quiet" data-action="open-queries">Consulta general</button>
          <button type="button" class="btn btn-primary" data-action="new-case">${ICON.cases}<span>Nuevo caso</span></button>
        </div>
      </header>

      <div class="case-grid">
        ${sorted
          .map(
            (item) => `<article class="case-card">
              <button type="button" class="case-card-main" data-action="open-case" data-id="${item.id}">
                <span class="case-card-area">${esc(item.area || "Otro")}</span>
                <h2>${esc(item.title || "Caso sin título")}</h2>
                <p>${esc(truncate(item.position || item.facts || "Sin descripción.", 160))}</p>
                <span class="case-card-meta">${caseSelectionCount(item)} artículos en el informe · ${esc(dateLabel(item.updatedAt))}</span>
              </button>
              <button type="button" class="case-card-del" data-action="delete-case" data-id="${item.id}" aria-label="Eliminar ${escAttr(item.title || "caso")}" title="Eliminar caso">${ICON.close}</button>
            </article>`
          )
          .join("")}
      </div>

      <p class="case-disclaimer-foot">Este análisis es apoyo de investigación y no constituye asesoría legal. Verifica la vigencia de las normas y consulta a un abogado.</p>
    </section>`;
  }

  function caseEditorHtml(item) {
    const selected = caseSelectionCount(item);
    const tabs = [
      ["datos", "Datos del caso"],
      ["resultados", "Resultados"],
      ["informe", `Informe (${selected})`]
    ];

    let body = "";
    if (state.caseTab === "resultados") body = caseResultsHtml(item);
    else if (state.caseTab === "informe") body = caseReportHtml(item);
    else body = caseDataHtml(item);

    return `<section class="case-editor">
      <div class="case-top">
        <button type="button" class="btn btn-quiet btn-sm" data-action="back-to-cases">${ICON.arrowLeft}<span>Casos</span></button>
        <div class="case-top-actions">
          <button type="button" class="btn btn-quiet btn-sm" data-action="export-case-md">Exportar informe</button>
          <button type="button" class="btn btn-quiet btn-sm btn-danger" data-action="delete-case" data-id="${item.id}">Eliminar</button>
          <button type="button" class="btn btn-primary btn-sm" data-action="analyze-case">Analizar caso</button>
        </div>
      </div>

      <header class="case-head">
        <p class="eyebrow">${esc(item.area || "Otro")} · ${esc(dateLabel(item.updatedAt))}</p>
        <input class="case-title-input" data-case-field="title" value="${escAttr(item.title || "")}" aria-label="Título del caso" placeholder="Caso sin título">
        <p class="case-sub">${selected} ${selected === 1 ? "artículo" : "artículos"} en el informe · ${fmt(state.docs.length)} documentos en la biblioteca</p>
      </header>

      <nav class="tabs case-tabs" aria-label="Secciones del caso">
        ${tabs
          .map(
            ([value, label]) =>
              `<button type="button" class="tab${state.caseTab === value ? " is-active" : ""}" data-action="case-tab" data-tab="${value}" aria-pressed="${state.caseTab === value}">${label}</button>`
          )
          .join("")}
      </nav>

      <div class="case-body">${body}</div>
      <p class="case-disclaimer-foot">Este análisis es apoyo de investigación y no constituye asesoría legal. Verifica la vigencia de las normas y consulta a un abogado.</p>
    </section>`;
  }

  function caseDataHtml(item) {
    const included = state.docs.filter((doc) => item.docIds.includes(doc.id)).length;
    return `<div class="case-form">
      <div class="case-form-grid">
        <label class="case-field">
          <span>Área</span>
          <select data-case-field="area">${caseAreaOptions(item.area)}</select>
        </label>
        <label class="case-field">
          <span>Mi posición</span>
          <input type="text" data-case-field="position" value="${escAttr(item.position || "")}" placeholder="Demandado, demandante, trabajador, patrono…">
        </label>
        <label class="case-field case-field-wide">
          <span>Hechos y consulta</span>
          <textarea rows="7" data-case-field="facts" placeholder="Qué pasó, fechas, actos, qué quieres lograr…">${esc(item.facts || "")}</textarea>
        </label>
      </div>

      <div class="case-sides">
        <label class="case-side side-a">
          <span class="case-side-head"><span class="case-side-tag">A favor</span><strong>Argumentos a mi favor</strong></span>
          <textarea rows="7" data-case-field="sideA" placeholder="Ej.: no hubo notificación previa; operó la prescripción; la competencia corresponde al tribunal contencioso…">${esc(item.sideA || "")}</textarea>
          <small>Hechos, conceptos o frases entre comillas. El buscador extrae las palabras clave.</small>
        </label>
        <label class="case-side side-b">
          <span class="case-side-head"><span class="case-side-tag">En contra</span><strong>Argumentos de la otra parte</strong></span>
          <textarea rows="7" data-case-field="sideB" placeholder="Ej.: el acto fue notificado válidamente; no se agotó la vía administrativa; la acción está caducada…">${esc(item.sideB || "")}</textarea>
          <small>Lo que podría alegar la otra parte. Así ves los artículos que podrían usarse contra ti.</small>
        </label>
      </div>

      <label class="case-field">
        <span>Palabras clave adicionales (opcional)</span>
        <input type="text" data-case-field="extraKeywords" value="${escAttr(item.extraKeywords || "")}" placeholder="prescripción, notificación, competencia, caducidad…">
      </label>

      <div class="case-docs-block">
        <header class="case-docs-head">
          <span>Documentos incluidos</span>
          <span data-case-doc-count>${fmt(included)} de ${fmt(state.docs.length)}</span>
        </header>
        ${
          state.docs.length
            ? `<div class="case-docs">
                ${state.docs
                  .map(
                    (doc) => `<label class="case-doc">
                      <input type="checkbox" data-case-doc="${doc.id}" ${item.docIds.includes(doc.id) ? "checked" : ""}>
                      <span>${esc(doc.title)}</span>
                    </label>`
                  )
                  .join("")}
              </div>
              <div class="case-doc-actions">
                <button type="button" class="btn btn-quiet btn-sm" data-action="case-docs-all">Todos</button>
                <button type="button" class="btn btn-quiet btn-sm" data-action="case-docs-none">Ninguno</button>
              </div>`
            : `<p class="case-note">No hay documentos en la biblioteca. <button type="button" class="linklike" data-action="open-file">Carga uno</button> para buscar artículos.</p>`
        }
      </div>

      <div class="case-form-foot">
        <p class="case-note">El análisis busca por palabras clave en el texto de los artículos; no decide por ti qué artículo favorece a quién. Eso lo valoras tú o tu abogado.</p>
        <button type="button" class="btn btn-primary" data-action="analyze-case">Buscar artículos</button>
      </div>
    </div>`;
  }

  function caseResultsHtml(item) {
    const results = state.caseResults && state.caseResults.caseId === item.id ? state.caseResults : null;
    if (!results) {
      return `<div class="empty-panel">
        <h2>Analiza el caso</h2>
        <p>Escribe los argumentos de cada lado en <strong>Datos del caso</strong> y pulsa <strong>Buscar artículos</strong>. También puedes lanzar el análisis ahora si ya están escritos.</p>
        <div class="empty-actions">
          <button type="button" class="btn btn-primary" data-action="analyze-case">Analizar ahora</button>
          <button type="button" class="btn btn-ghost" data-action="case-tab" data-tab="datos">Ir a los datos</button>
        </div>
      </div>`;
    }

    const total = results.a.length + results.b.length;
    return `<div class="case-results">
      <header class="case-results-head">
        <div>
          <p class="eyebrow">Resultados</p>
          <h2>${fmt(total)} ${total === 1 ? "artículo candidato" : "artículos candidatos"}</h2>
          <p>Ordenados por número de palabras clave encontradas. Revisa el texto literal antes de usar cada artículo.</p>
        </div>
        <button type="button" class="btn btn-quiet btn-sm" data-action="analyze-case">Reanalizar</button>
      </header>

      <div class="case-columns">
        ${caseResultColumn("a", "A favor de mi posición", results.keywordsA, results.a, item)}
        ${caseResultColumn("b", "En contra / otra parte", results.keywordsB, results.b, item)}
      </div>
    </div>`;
  }

  function caseResultColumn(side, title, keywords, hits, item) {
    return `<section class="case-col side-${side}">
      <header class="case-col-head">
        <span class="case-side-tag">${side === "a" ? "A favor" : "En contra"}</span>
        <h2>${esc(title)}</h2>
        <p>${fmt(hits.length)} ${hits.length === 1 ? "artículo" : "artículos"}</p>
        ${
          keywords.length
            ? `<div class="case-keywords">${keywords.map((keyword) => `<span class="case-kw">${esc(keyword)}</span>`).join("")}</div>`
            : '<p class="case-note">No indicaste argumentos para este lado.</p>'
        }
      </header>
      <div class="case-hits">
        ${
          hits.length
            ? hits.map((hit) => caseHitHtml(hit, side, item)).join("")
            : '<p class="case-note">Sin coincidencias con estas palabras.</p>'
        }
      </div>
    </section>`;
  }

  function caseHitHtml(hit, side, item) {
    const key = `${hit.docId}:${hit.article.id}`;
    const existing = item.selections[key];
    let label = "Añadir al informe";
    if (existing) label = existing.side === side ? "Quitar del informe" : "Mover a este lado";
    const path = (hit.article.path || []).slice(-2).join(" · ");

    return `<article class="case-hit${existing ? " is-selected" : ""}">
      <div class="case-hit-top">
        <span class="result-badge">${esc(hit.article.label)}</span>
        <span class="case-hit-doc">${esc(hit.docTitle)}</span>
      </div>
      ${path ? `<p class="case-hit-path">${esc(path)}</p>` : ""}
      <p class="case-hit-text">${hit.snippet.html}</p>
      <div class="case-hit-actions">
        <button type="button" class="btn btn-quiet btn-sm" data-action="case-use" data-side="${side}" data-doc="${hit.docId}" data-art="${hit.article.id}">${label}</button>
        <button type="button" class="btn btn-quiet btn-sm" data-action="case-view-article" data-doc="${hit.docId}" data-art="${hit.article.id}">Ver artículo</button>
      </div>
    </article>`;
  }

  function caseReportHtml(item) {
    const items = caseReportItems(item);
    const a = items.filter((entry) => entry.side === "a");
    const b = items.filter((entry) => entry.side === "b");

    return `<div class="case-report">
      <header class="case-report-head">
        <div>
          <p class="eyebrow">Informe</p>
          <h2>${fmt(items.length)} ${items.length === 1 ? "artículo seleccionado" : "artículos seleccionados"}</h2>
          <p>Agrega una nota a cada artículo para explicar cómo se conecta con los hechos. Luego exporta el informe.</p>
        </div>
        <div class="case-report-actions">
          <button type="button" class="btn btn-quiet btn-sm" data-action="export-case-md">Exportar Markdown</button>
          <button type="button" class="btn btn-quiet btn-sm" data-action="export-case-json">Exportar JSON</button>
        </div>
      </header>

      ${
        items.length
          ? `${caseReportSection("a", "A favor de mi posición", a)}${caseReportSection("b", "En contra / otra parte", b)}`
          : `<div class="empty-panel">
              <h2>El informe está vacío</h2>
              <p>Ve a <strong>Resultados</strong>, revisa los artículos candidatos y añade los que quieras usar. Aquí podrás citarlos y anotar cómo se relacionan con el caso.</p>
              <button type="button" class="btn btn-primary" data-action="case-tab" data-tab="resultados">Ver resultados</button>
            </div>`
      }
    </div>`;
  }

  function caseReportSection(side, title, items) {
    return `<section class="report-section side-${side}">
      <header class="report-section-head">
        <span class="case-side-tag">${side === "a" ? "A favor" : "En contra"}</span>
        <h2>${esc(title)}</h2>
        <span class="report-count">${fmt(items.length)}</span>
      </header>
      ${
        items.length
          ? `<div class="report-items">${items.map((entry) => caseReportItemHtml(entry)).join("")}</div>`
          : '<p class="case-note">Sin artículos seleccionados en este lado.</p>'
      }
    </section>`;
  }

  function caseReportItemHtml(entry) {
    return `<article class="report-item">
      <header class="report-item-head">
        <div class="report-item-title">
          <span class="result-badge">${esc(entry.label)}</span>
          <strong>${esc(entry.docTitle)}</strong>
        </div>
        <div class="report-item-actions">
          <button type="button" class="mini" data-action="case-view-article" data-doc="${entry.docId}" data-art="${entry.articleId}">Ver artículo</button>
          <button type="button" class="mini" data-action="case-remove" data-key="${escAttr(entry.key)}">Quitar</button>
        </div>
      </header>
      ${entry.path?.length ? `<p class="report-item-path">${esc(entry.path.join(" · "))}</p>` : ""}
      <div class="report-literal">${literalHtml(entry.text)}</div>
      <label class="report-note">
        <span>Nota para el informe</span>
        <textarea rows="2" data-case-note="${escAttr(entry.key)}" placeholder="Cómo se conecta este artículo con los hechos o la pretensión…">${esc(entry.note || "")}</textarea>
      </label>
    </article>`;
  }

  function caseAreaOptions(selected) {
    const areas = ["Penal", "Laboral", "Tributario", "Civil", "Mercantil", "Administrativo", "Constitucional", "Familia", "Otro"];
    return areas
      .map((area) => `<option value="${area}"${area === selected ? " selected" : ""}>${area}</option>`)
      .join("");
  }

  function truncate(text, max) {
    const value = String(text || "").replace(/\s+/g, " ").trim();
    return value.length > max ? value.slice(0, max).replace(/\s+\S*$/, "") + "…" : value;
  }

  /* ------------------------------ Consultas ------------------------- */

  function queriesHtml() {
    if (!state.queries.length) return queriesEmptyHtml();
    const item = activeQuery();
    if (!item) return queryListHtml();
    return queryEditorHtml(item);
  }

  function queriesEmptyHtml() {
    return `<section class="cases">
      <header class="cases-head">
        <div class="cases-head-copy">
          <p class="eyebrow">Consulta abierta</p>
          <h1>Consultas generales</h1>
          <p class="cases-lead">Expón un hecho y el lector buscará todos los artículos relacionados. Los separa en posibles argumentos a favor, en contra y neutros para que veas el panorama completo.</p>
        </div>
        <div class="cases-head-actions">
          <button type="button" class="btn btn-quiet" data-action="open-cases">Análisis de casos</button>
          <button type="button" class="btn btn-primary" data-action="new-query">${ICON.search}<span>Nueva consulta</span></button>
        </div>
      </header>

      <div class="empty-panel">
        <h2>Aún no tienes consultas</h2>
        <p>Escribe un hecho, una situación o una pregunta. No hace falta plantear argumentos de cada lado: la consulta busca todos los artículos posibles y te muestra las dos direcciones.</p>
        <div class="empty-actions">
          <button type="button" class="btn btn-primary" data-action="new-query">Crear primera consulta</button>
          <button type="button" class="btn btn-ghost" data-action="open-file">Cargar documento</button>
        </div>
      </div>

      <p class="case-disclaimer-foot">La clasificación a favor o en contra es automática y orientativa; no constituye asesoría legal. Revisa el texto y consulta a un abogado.</p>
    </section>`;
  }

  function queryListHtml() {
    const sorted = [...state.queries].sort((a, b) => b.updatedAt - a.updatedAt);
    return `<section class="cases">
      <header class="cases-head">
        <div class="cases-head-copy">
          <p class="eyebrow">Consulta abierta</p>
          <h1>Consultas generales</h1>
          <p class="cases-lead">Cada consulta guarda el hecho, las palabras clave, los documentos incluidos y tus correcciones de clasificación.</p>
        </div>
        <div class="cases-head-actions">
          <button type="button" class="btn btn-quiet" data-action="open-cases">Análisis de casos</button>
          <button type="button" class="btn btn-primary" data-action="new-query">${ICON.search}<span>Nueva consulta</span></button>
        </div>
      </header>

      <div class="case-grid">
        ${sorted
          .map(
            (item) => `<article class="case-card">
              <button type="button" class="case-card-main" data-action="open-query" data-id="${item.id}">
                <span class="case-card-area">Consulta general · ${esc(item.area || "Otro")}</span>
                <h2>${esc(item.title || "Consulta sin título")}</h2>
                <p>${esc(truncate(item.fact || "Sin hecho descrito.", 160))}</p>
                <span class="case-card-meta">${fmt(item.docIds.filter((id) => state.docs.some((doc) => doc.id === id)).length)} documentos · ${esc(dateLabel(item.updatedAt))}</span>
              </button>
              <button type="button" class="case-card-del" data-action="delete-query" data-id="${item.id}" aria-label="Eliminar ${escAttr(item.title || "consulta")}" title="Eliminar consulta">${ICON.close}</button>
            </article>`
          )
          .join("")}
      </div>

      <p class="case-disclaimer-foot">La clasificación a favor o en contra es automática y orientativa; no constituye asesoría legal. Revisa el texto y consulta a un abogado.</p>
    </section>`;
  }

  function queryEditorHtml(item) {
    const payload = state.queryResults && state.queryResults.queryId === item.id ? state.queryResults : null;
    const counts = payload ? queryCounts(payload.results) : null;
    const included = state.docs.filter((doc) => item.docIds.includes(doc.id)).length;

    return `<section class="case-editor query-editor">
      <div class="case-top">
        <button type="button" class="btn btn-quiet btn-sm" data-action="back-to-queries">${ICON.arrowLeft}<span>Consultas</span></button>
        <div class="case-top-actions">
          ${payload ? '<button type="button" class="btn btn-quiet btn-sm" data-action="export-query-md">Exportar panorama</button><button type="button" class="btn btn-quiet btn-sm" data-action="export-query-json">JSON</button>' : ""}
          <button type="button" class="btn btn-quiet btn-sm btn-danger" data-action="delete-query" data-id="${item.id}">Eliminar</button>
          <button type="button" class="btn btn-primary btn-sm" data-action="run-query">Buscar artículos</button>
        </div>
      </div>

      <header class="case-head">
        <p class="eyebrow">Consulta general · ${esc(item.area || "Otro")} · ${esc(dateLabel(item.updatedAt))}</p>
        <input class="case-title-input" data-query-field="title" value="${escAttr(item.title || "")}" aria-label="Título de la consulta" placeholder="Consulta sin título">
        <p class="case-sub">${
          counts
            ? `${fmt(counts.all)} relacionados · ${fmt(counts.a)} a favor · ${fmt(counts.b)} en contra · ${fmt(counts.n)} neutros`
            : "Escribe un hecho y busca todos los artículos posibles."
        }</p>
      </header>

      <div class="case-form">
        <div class="case-form-grid">
          <label class="case-field">
            <span>Área</span>
            <select data-query-field="area">${caseAreaOptions(item.area)}</select>
          </label>
          <label class="case-field">
            <span>Palabras clave adicionales (opcional)</span>
            <input type="text" data-query-field="extraKeywords" value="${escAttr(item.extraKeywords || "")}" placeholder="prescripción, notificación, competencia…">
          </label>
          <label class="case-field case-field-wide">
            <span>Hecho o consulta</span>
            <textarea rows="6" data-query-field="fact" placeholder="Ej.: Me despidieron sin notificación previa y sin pago de prestaciones. ¿Qué artículos podrían aplicarse a favor y en contra?">${esc(item.fact || "")}</textarea>
          </label>
        </div>

        <p class="case-note query-tip">No hace falta escribir argumentos de cada lado. Describe el hecho con tus palabras y, si quieres, añade conceptos jurídicos o frases entre comillas.</p>

        <div class="case-docs-block">
          <header class="case-docs-head">
            <span>Documentos incluidos</span>
            <span data-query-doc-count>${fmt(included)} de ${fmt(state.docs.length)}</span>
          </header>
          ${
            state.docs.length
              ? `<div class="case-docs">
                  ${state.docs
                    .map(
                      (doc) => `<label class="case-doc">
                        <input type="checkbox" data-query-doc="${doc.id}" ${item.docIds.includes(doc.id) ? "checked" : ""}>
                        <span>${esc(doc.title)}</span>
                      </label>`
                    )
                    .join("")}
                </div>
                <div class="case-doc-actions">
                  <button type="button" class="btn btn-quiet btn-sm" data-action="query-docs-all">Todos</button>
                  <button type="button" class="btn btn-quiet btn-sm" data-action="query-docs-none">Ninguno</button>
                </div>`
              : `<p class="case-note">No hay documentos en la biblioteca. <button type="button" class="linklike" data-action="open-file">Carga uno</button> para buscar artículos.</p>`
          }
        </div>

        <div class="case-form-foot">
          <p class="case-note">La búsqueda es por palabras clave y solo dentro de los documentos que marques. Revisa cada artículo antes de usarlo.</p>
          <button type="button" class="btn btn-primary" data-action="run-query">Buscar en el marco legal</button>
        </div>
      </div>

      <div id="query-results">${queryResultsHtml(item)}</div>
      <p class="case-disclaimer-foot">La clasificación a favor o en contra es automática y orientativa; no constituye asesoría legal. Revisa el texto y consulta a un abogado.</p>
    </section>`;
  }

  function queryResultsHtml(item) {
    const payload = state.queryResults && state.queryResults.queryId === item.id ? state.queryResults : null;
    if (!payload) {
      return `<div class="empty-panel query-empty">
        <h2>Aún no has consultado</h2>
        <p>Escribe el hecho arriba y pulsa <strong>Buscar en el marco legal</strong>. Verás los artículos relacionados separados en posibles argumentos a favor, en contra y neutros.</p>
      </div>`;
    }

    const counts = queryCounts(payload.results);
    const filter = state.queryFilter;
    const filtered = filter === "todos" ? payload.results : payload.results.filter((result) => result.classification.side === filter);
    const filters = [
      ["todos", "Todos", counts.all],
      ["a", "A favor", counts.a],
      ["b", "En contra", counts.b],
      ["n", "Neutro", counts.n]
    ];

    return `<div class="query-results">
      <header class="query-summary">
        <div>
          <p class="eyebrow">Panorama</p>
          <h2>${fmt(counts.all)} artículos relacionados</h2>
          <p>Clasificación automática por términos. Puedes corregir cada resultado con los botones.</p>
        </div>
        <div class="query-stats">
          <div class="query-stat"><strong>${fmt(counts.all)}</strong><span>total</span></div>
          <div class="query-stat side-a"><strong>${fmt(counts.a)}</strong><span>a favor</span></div>
          <div class="query-stat side-b"><strong>${fmt(counts.b)}</strong><span>en contra</span></div>
          <div class="query-stat side-n"><strong>${fmt(counts.n)}</strong><span>neutros</span></div>
        </div>
      </header>

      <div class="query-filter-bar" role="group" aria-label="Filtrar resultados">
        ${filters
          .map(
            ([value, label, count]) =>
              `<button type="button" class="query-filter${filter === value ? " is-active" : ""}" data-action="query-filter" data-filter="${value}">${label} <span>${fmt(count)}</span></button>`
          )
          .join("")}
      </div>

      ${payload.keywords.length ? `<div class="case-keywords query-keywords">${payload.keywords.map((keyword) => `<span class="case-kw">${esc(keyword)}</span>`).join("")}</div>` : ""}

      <div class="query-list">
        ${
          filtered.length
            ? filtered.map((result) => queryResultCard(result)).join("")
            : '<p class="case-note">No hay artículos en este filtro.</p>'
        }
      </div>

      ${payload.results.length >= 150 ? '<p class="case-note">Se muestran los 150 artículos más relevantes. Añade palabras clave para afinar la búsqueda.</p>' : ""}
    </div>`;
  }

  function queryResultCard(result) {
    const classification = result.classification;
    const sideLabel = classification.side === "a" ? "A favor" : classification.side === "b" ? "En contra" : "Neutro";
    const path = (result.article.path || []).slice(-2).join(" · ");
    const reason = classification.manual
      ? "Clasificación corregida por ti"
      : `Automático: ${classification.favorable} señales favorables / ${classification.adverse} adversas`;

    const choices = [
      ["a", "A favor"],
      ["b", "En contra"],
      ["n", "Neutro"]
    ];

    return `<article class="query-hit side-${classification.side}">
      <div class="query-hit-top">
        <span class="result-badge">${esc(result.article.label)}</span>
        <span class="case-hit-doc">${esc(result.docTitle)}</span>
        <span class="query-side-badge side-${classification.side}">${sideLabel}${classification.manual ? " · manual" : ""}</span>
      </div>
      ${path ? `<p class="case-hit-path">${esc(path)}</p>` : ""}
      <p class="case-hit-text">${result.snippet.html}</p>
      <footer class="query-hit-foot">
        <span class="query-why">${esc(reason)}</span>
        <div class="query-hit-actions">
          ${choices
            .map(
              ([side, label]) =>
                `<button type="button" class="query-choice side-${side}${classification.side === side ? " is-active" : ""}" data-action="query-classify" data-side="${side}" data-key="${escAttr(result.key)}" title="Marcar como ${label.toLowerCase()}">${label}</button>`
            )
            .join("")}
          <button type="button" class="btn btn-quiet btn-sm" data-action="case-view-article" data-doc="${result.docId}" data-art="${result.article.id}">Ver artículo</button>
        </div>
      </footer>
    </article>`;
  }

  /* ------------------------------ Bienvenida ------------------------ */

  function welcomeHtml() {
    return `<section class="welcome">
      <div class="hero">
        <p class="eyebrow">Lector de leyes, gacetas y códigos</p>
        <h1>Todo el marco legal venezolano, <span class="hero-accent">legible y buscable</span>.</h1>
        <p class="hero-lead">Sube un PDF, un DOCX o un texto y el lector detecta al instante los títulos, capítulos, secciones y artículos. Consulta el total de artículos y busca cualquiera para leer su texto literal.</p>
        <div class="hero-actions">
          <button type="button" class="btn btn-primary" data-action="open-file">${ICON.upload}<span>Elegir archivo</span></button>
          <button type="button" class="btn btn-ghost" data-action="open-file-ocr">Subir escaneado (OCR)</button>
          <button type="button" class="btn btn-quiet" data-action="open-paste">Pegar texto</button>
          <button type="button" class="btn btn-quiet" data-action="load-sample">Ver ejemplo</button>
        </div>
        <p class="hero-note">Todo se procesa en tu navegador. Ningún documento se sube a internet.</p>
      </div>

      <div class="dropzone" id="dropzone" role="button" tabindex="0" data-action="open-file" aria-label="Cargar un documento">
        <div class="drop-icon">${ICON.book}</div>
        <p class="drop-title">Arrastra aquí tu documento</p>
        <p class="drop-sub">o haz clic para elegirlo</p>
        <div class="formats">
          <span>PDF</span><span>DOCX</span><span>TXT</span><span>Markdown</span><span>HTML</span><span>JPG/PNG</span>
        </div>
        <p class="drop-foot">Los PDF escaneados y las imágenes se pueden leer con OCR.</p>
      </div>

      <ul class="features">
        <li class="feature">
          <span class="feature-num">01</span>
          <h2>Índice automático</h2>
          <p>Reconoce títulos, capítulos, secciones y artículos, incluso con numeración en romanos o «bis».</p>
        </li>
        <li class="feature">
          <span class="feature-num">02</span>
          <h2>Búsqueda literal</h2>
          <p>Escribe «25», «artículo 25 bis» o una palabra: verás el artículo completo, sin resúmenes.</p>
        </li>
        <li class="feature">
          <span class="feature-num">03</span>
          <h2>Biblioteca y jerarquía</h2>
          <p>Cada archivo se guarda aparte y se ubica en la pirámide de Kelsen. Puedes abrirlo, compararlo y corregir su nivel.</p>
        </li>
        <li class="feature">
          <span class="feature-num">04</span>
          <h2>Casos y consultas</h2>
          <p>Plantea un caso con dos lados o una consulta abierta; obtén artículos candidatos, citas literales e informes exportables.</p>
        </li>
      </ul>

      <section class="requirements">
        <div class="req-head">
          <p class="eyebrow">Antes de subir</p>
          <h2>Qué necesita un archivo para estructurarse bien</h2>
          <p>El lector trabaja con el texto y los encabezados que trae el archivo. Estas son las condiciones para que el índice salga completo.</p>
        </div>
        <ul class="req-list">
          <li>
            <span class="req-num">01</span>
            <div>
              <strong>Texto legible</strong>
              <p>PDF con texto seleccionable, DOCX, TXT, Markdown o HTML. Si el PDF es un escaneo o subes una imagen, el lector ofrece OCR en español.</p>
            </div>
          </li>
          <li>
            <span class="req-num">02</span>
            <div>
              <strong>Encabezados de estructura</strong>
              <p>Títulos, capítulos, secciones o disposiciones claramente separados: «TÍTULO I», «CAPÍTULO II», «SECCIÓN PRIMERA», «DISPOSICIONES TRANSITORIAS».</p>
            </div>
          </li>
          <li>
            <span class="req-num">03</span>
            <div>
              <strong>Artículos numerados</strong>
              <p>Líneas que empiecen con «Artículo 1.», «ARTÍCULO 2°», «Art. 5» o «Artículo Único». Se aceptan sufijos como «bis» y «ter».</p>
            </div>
          </li>
          <li>
            <span class="req-num">04</span>
            <div>
              <strong>Validación automática</strong>
              <p>Al terminar, la pestaña <strong>Diagnóstico</strong> indica si el archivo quedó bien estructurado y qué corregir si falta algo.</p>
            </div>
          </li>
        </ul>
        <div class="req-foot">
          <span>Formatos: PDF · DOCX · TXT · MD · HTML · JPG · PNG</span>
          <span>No se leen .doc antiguos, archivos cifrados ni escaneos sin OCR.</span>
        </div>
      </section>

      <p class="welcome-foot">Consejo: si abres la carpeta con <code>python -m http.server 4173</code>, el ejemplo y los PDF se cargan más rápido.</p>
    </section>`;
  }

  /* ------------------------------ Documento ------------------------- */

  function documentHtml() {
    const analysis = state.analysis;
    const doc = state.docs.find((d) => d.id === state.activeId);
    const stats = analysis.stats;
    const report = structureReport(analysis);
    const tabs = [
      ["indice", "Índice"],
      ["lectura", "Lectura"],
      ["diagnostico", "Diagnóstico"]
    ];

    let body = "";
    if (state.tab === "lectura") body = readingHtml(analysis);
    else if (state.tab === "diagnostico") body = diagnosticsHtml(analysis);
    else body = indexHtml(analysis);

    return `<section class="doc">
      <header class="doc-header">
        <div class="doc-heading-block">
          <p class="eyebrow">${esc(formatLabel(doc?.format || "texto"))}${doc?.ocr ? " · OCR" : ""} · ${fmtBytes(doc?.chars || analysis.text.length)} · ${esc(dateLabel(doc?.addedAt))}</p>
          <h1>${esc(analysis.title)}</h1>
          <div class="doc-meta-row">
            <p class="doc-source">${esc(doc?.source || "Documento local")}</p>
            <label class="tier-chip tone-${tierIdOf(doc)}">
              <span class="dot" aria-hidden="true"></span>
              <select data-action="set-tier" data-id="${doc?.id || ""}" aria-label="Nivel jerárquico del documento">${tierOptions(tierIdOf(doc), true)}</select>
            </label>
          </div>
        </div>
        <div class="doc-actions">
          <button type="button" class="btn btn-quiet btn-sm" data-action="open-hierarchy">${ICON.hierarchy}<span>Pirámide</span></button>
          <button type="button" class="btn btn-quiet btn-sm" data-action="rename-doc">Renombrar</button>
          <button type="button" class="btn btn-quiet btn-sm" data-action="export-doc">Exportar índice</button>
          <button type="button" class="btn btn-quiet btn-sm btn-danger" data-action="remove-doc">Eliminar</button>
        </div>
      </header>

      ${qualityBanner(report, doc)}

      <div class="stat-strip">
        ${statCard(stats.articles, "artículos", "primary")}
        ${statCard(stats.titles, "títulos")}
        ${statCard(stats.chapters, "capítulos")}
        ${statCard(stats.sections, "secciones")}
        ${statCard(stats.disposiciones, "disposiciones")}
        ${statCard(fmt(stats.words), "palabras")}
      </div>

      <nav class="tabs" aria-label="Vistas del documento">
        ${tabs
          .map(
            ([value, label]) =>
              `<button type="button" class="tab${state.tab === value ? " is-active" : ""}" data-action="tab" data-tab="${value}" aria-pressed="${state.tab === value}">${label}</button>`
          )
          .join("")}
      </nav>

      <div class="tab-body">${body}</div>
    </section>`;
  }

  function statCard(value, label, tone = "") {
    return `<div class="stat${tone ? " stat-" + tone : ""}"><strong>${typeof value === "number" ? fmt(value) : value}</strong><span>${label}</span></div>`;
  }

  function indexHtml(analysis) {
    if (!analysis.articles.length) {
      return `<div class="empty-panel">
        <h2>No se detectaron artículos</h2>
        <p>El texto se cargó, pero no aparecen líneas como «Artículo 1.», «ARTÍCULO 2°» o «Artículo Único». Puede ser una exposición de motivos, un índice o un PDF sin texto seleccionable.</p>
        <div class="empty-actions">
          <button type="button" class="btn btn-primary" data-action="tab" data-tab="lectura">Ver el texto completo</button>
          <button type="button" class="btn btn-ghost" data-action="tab" data-tab="diagnostico">Revisar el diagnóstico</button>
        </div>
      </div>`;
    }

    const root = analysis.outline;
    const openAll = analysis.stats.articles <= 200;
    const leadingArticles = root.articles.length
      ? `<div class="outline-leading">
          <p class="outline-kicker">Antes del primer título</p>
          <div class="chips">${root.articles.map(articleChip).join("")}</div>
        </div>`
      : "";

    const sections = root.children
      .map((node) => outlineNode(node, 0, openAll))
      .join("");

    return `<div class="index">
      <div class="index-head">
        <p>${fmt(analysis.stats.articles)} artículos organizados en ${fmt(analysis.stats.titles)} títulos, ${fmt(analysis.stats.chapters)} capítulos y ${fmt(analysis.stats.sections)} secciones. Toca un número para leer el artículo.</p>
        <button type="button" class="btn btn-quiet btn-sm" data-action="export-doc">Descargar índice</button>
      </div>
      ${leadingArticles}
      <div class="outline">${sections || '<p class="muted">Sin títulos detectados; usa la pestaña Lectura.</p>'}</div>
    </div>`;
  }

  function outlineNode(node, depth, openAll) {
    const open = openAll
      ? node.articleCount > 0
      : depth === 0 && node.articleCount > 0 && node.articleCount <= 150;
    const chips = node.articles.length
      ? `<div class="chips">${node.articles.map(articleChip).join("")}</div>`
      : "";
    const children = node.children.map((child) => outlineNode(child, depth + 1, openAll)).join("");

    return `<details class="outline-section type-${node.type}"${open ? " open" : ""}>
      <summary>
        <span class="outline-caret" aria-hidden="true">${ICON.chevron}</span>
        <span class="outline-text">
          <span class="outline-kicker">${esc(node.label)}</span>
          ${node.title ? `<span class="outline-title">${esc(node.title)}</span>` : ""}
        </span>
        <span class="outline-count">${fmt(node.articleCount)} ${node.articleCount === 1 ? "artículo" : "artículos"}</span>
      </summary>
      <div class="outline-body">
        ${chips}
        ${children}
      </div>
    </details>`;
  }

  function articleChip(article) {
    return `<button type="button" class="chip" data-action="open-article" data-id="${article.id}" title="Leer ${escAttr(article.label)}">
      <span class="chip-num">${esc(article.number)}${article.suffix ? " " + esc(article.suffix) : ""}</span>
    </button>`;
  }

  function readingHtml(analysis) {
    const html = analysis.blocks.map((block) => {
      if (block.kind === "article") return readingArticle(block, analysis);
      return readingHeading(block, analysis);
    });

    return `<div class="reader">
      <div class="reader-tools">
        <span>Texto completo del documento</span>
        <button type="button" class="btn btn-quiet btn-sm" data-action="tab" data-tab="indice">Volver al índice</button>
      </div>
      ${html.join("")}
      <p class="reader-end">Fin del documento.</p>
    </div>`;
  }

  function readingHeading(block, analysis) {
    const isPreamble = block.type === "preambulo";
    return `<section class="doc-heading type-${block.type}${isPreamble ? " is-preamble" : ""}" id="blk-${block.id}">
      <p class="doc-kicker">${esc(block.label)}</p>
      ${block.title ? `<h2>${esc(block.title)}</h2>` : ""}
      ${block.text ? `<div class="doc-prose">${proseHtml(block.text, analysis, null)}</div>` : ""}
    </section>`;
  }

  function readingArticle(article, analysis) {
    return `<article class="doc-article" id="art-${article.id}">
      <header class="doc-article-head">
        <h3>${esc(article.label)}</h3>
        <button type="button" class="mini" data-action="focus-article" data-id="${article.id}">Ver solo este artículo</button>
      </header>
      <div class="doc-article-text">${article.text ? proseHtml(article.text, analysis, article) : '<p class="muted">(Sin texto extraído)</p>'}</div>
    </article>`;
  }

  /* ------------------------------ Artículo -------------------------- */

  function articleFocusHtml() {
    const analysis = state.analysis;
    const article = analysis.articles.find((a) => a.id === state.articleId);
    if (!article) {
      return `<div class="empty-panel"><h2>Artículo no encontrado</h2><p>Vuelve al índice y elige otro artículo.</p></div>`;
    }
    const index = analysis.articles.indexOf(article);
    const hasPrev = index > 0;
    const hasNext = index < analysis.articles.length - 1;
    const doc = state.docs.find((d) => d.id === state.activeId);

    return `<section class="focus">
      <div class="focus-top">
        <button type="button" class="btn btn-quiet btn-sm" data-action="back">${ICON.arrowLeft}<span>Volver</span></button>
        <div class="focus-steps">
          <button type="button" class="btn btn-quiet btn-sm" data-action="prev-article" ${hasPrev ? "" : "disabled"} title="Artículo anterior">${ICON.arrowLeft}</button>
          <span class="focus-position">${fmt(index + 1)} de ${fmt(analysis.articles.length)}</span>
          <button type="button" class="btn btn-quiet btn-sm" data-action="next-article" ${hasNext ? "" : "disabled"} title="Artículo siguiente">${ICON.arrowRight}</button>
        </div>
      </div>

      <p class="eyebrow">${esc(doc?.title || analysis.title)}</p>
      <nav class="crumbs" aria-label="Ubicación del artículo">
        ${(article.path.length ? article.path : ["Documento"]).map((part) => `<span>${esc(part)}</span>`).join("")}
      </nav>

      <header class="focus-head">
        <h1>${esc(article.label)}</h1>
        <p class="focus-loc">Línea ${fmt(article.line)} del documento · ${fmt(wordCount(article.text))} palabras</p>
      </header>

      <div class="literal" id="literal">
        ${article.text ? proseHtml(article.text, analysis, article) : '<p class="muted">(Este artículo no tiene texto extraído. Puede estar derogado o el documento presenta el encabezado sin cuerpo).</p>'}
      </div>

      <div class="focus-actions">
        <button type="button" class="btn btn-primary" data-action="copy-article">${ICON.copy}<span>Copiar artículo</span></button>
        <button type="button" class="btn btn-ghost" data-action="read-in-doc">Ver en el texto completo</button>
        <button type="button" class="btn btn-quiet" data-action="export-doc">Exportar JSON</button>
      </div>

      <p class="focus-note">Texto extraído automáticamente del archivo cargado. Para citar, verifica siempre contra la Gaceta Oficial o el texto oficial vigente.</p>
    </section>`;
  }

  /* ------------------------------ Resultados ------------------------ */

  function resultsHtml() {
    const results = state.results;
    if (!results) return "";

    const hasHits = results.total > 0;
    const scopeNote =
      results.scope === "all"
        ? `en toda la biblioteca (${fmt(state.docs.length)} documentos)`
        : "en este documento";

    let body = "";
    if (!hasHits) {
      body = `<div class="empty-panel">
        <h2>Sin coincidencias</h2>
        <p>No se encontraron artículos para <strong>«${esc(results.query)}»</strong> ${scopeNote}.</p>
        <ul class="tips">
          <li>Para un artículo concreto escribe solo el número: <button type="button" class="linklike" data-action="clear-filters">25</button> o <em>artículo 25 bis</em>.</li>
          <li>La búsqueda ignora mayúsculas y acentos, pero no corrige errores de escritura.</li>
          <li>Si el documento no muestra artículos en el índice, revisa el <strong>Diagnóstico</strong>.</li>
        </ul>
        <div class="empty-actions">
          ${results.scope === "doc" && state.docs.length > 1 ? '<button type="button" class="btn btn-primary" data-action="search-all">Buscar en toda la biblioteca</button>' : ""}
          <button type="button" class="btn btn-ghost" data-action="clear-filters">Limpiar búsqueda</button>
        </div>
      </div>`;
    } else {
      body = results.groups.map((group) => groupHtml(group, results)).join("");
    }

    return `<section class="results">
      <header class="results-head">
        <div>
          <p class="eyebrow">Búsqueda ${esc(scopeNote)}</p>
          <h1>${hasHits ? `${fmt(results.total)} ${results.total === 1 ? "artículo" : "artículos"} con «${esc(results.query)}»` : `Sin resultados para «${esc(results.query)}»`}</h1>
        </div>
        <button type="button" class="btn btn-quiet btn-sm" data-action="clear-filters">Limpiar</button>
      </header>
      <div class="result-groups">${body}</div>
    </section>`;
  }

  function groupHtml(group, results) {
    const result = group.result;
    const showDoc = results.scope === "all";
    const items = [];

    if (result.kind === "number") {
      for (const hit of result.numberHits) {
        items.push(resultCard(hit.article, {
          docId: group.docId,
          showDoc,
          docTitle: group.docTitle,
          badge: hit.article.label,
          text: firstParagraph(hit.article.text),
          meta: `Coincidencia exacta por número`
        }));
      }
    } else {
      for (const hit of result.textHits) {
        items.push(resultCard(hit.article, {
          docId: group.docId,
          showDoc,
          docTitle: group.docTitle,
          badge: hit.article.label,
          html: markHtml(hit.snippet, hit.ranges),
          meta: `${fmt(hit.occurrences)} ${hit.occurrences === 1 ? "coincidencia" : "coincidencias"}`
        }));
      }
    }

    return `<div class="result-group">
      ${showDoc ? `<h2 class="result-doc">${esc(group.docTitle)} <span>${fmt(result.total)}</span></h2>` : ""}
      <div class="result-list">${items.join("")}</div>
    </div>`;
  }

  function resultCard(article, options) {
    const body = options.html || esc(options.text || "");
    const location = article.path.slice(-2).join(" · ") || "Artículo suelto";
    return `<button type="button" class="result" data-action="open-article" data-id="${article.id}" data-doc="${options.docId}">
      <span class="result-top">
        <span class="result-badge">${esc(options.badge)}</span>
        <span class="result-loc">${esc(location)}</span>
        <span class="result-meta">${esc(options.meta || "")}</span>
      </span>
      <span class="result-text">${body}</span>
    </button>`;
  }

  /* ------------------------------ Diagnóstico ----------------------- */

  function structureReport(analysis) {
    const text = analysis?.text || "";
    const letters = countReadable(text);
    const articles = analysis?.stats.articles || 0;
    const headings = analysis?.stats.headings || 0;
    const titles = analysis?.stats.titles || 0;
    const chapters = analysis?.stats.chapters || 0;
    const sections = analysis?.stats.sections || 0;
    const duplicates = analysis?.issues.duplicates.length || 0;
    const empty = analysis?.issues.empty.length || 0;
    const mojibake = /Ã|Â|�/.test(text);

    const checks = [
      {
        ok: letters >= 80,
        label: "Texto extraído",
        detail: letters >= 80 ? `${fmt(letters)} caracteres legibles` : "Muy poco texto: puede ser un escaneo sin OCR."
      },
      {
        ok: articles > 0,
        label: "Artículos detectados",
        detail: articles > 0 ? plural(articles, "artículo", "artículos") : "No se encontró ningún encabezado «Artículo N»."
      },
      {
        ok: headings > 0,
        label: "Estructura jerárquica",
        detail:
          headings > 0
            ? `${plural(titles, "título", "títulos")} · ${plural(chapters, "capítulo", "capítulos")} · ${plural(sections, "sección", "secciones")}`
            : "Sin títulos, capítulos ni secciones."
      },
      {
        ok: articles > 0 && duplicates === 0,
        label: "Numeración sin duplicados",
        detail:
          articles === 0
            ? "Sin artículos que evaluar."
            : duplicates
              ? plural(duplicates, "grupo con números repetidos", "grupos con números repetidos")
              : "Sin duplicados por sección."
      },
      {
        ok: articles > 0 && empty === 0,
        label: "Artículos con texto",
        detail:
          articles === 0
            ? "Sin artículos que evaluar."
            : empty
              ? plural(empty, "artículo sin cuerpo", "artículos sin cuerpo")
              : "Todos los artículos tienen cuerpo."
      },
      {
        ok: !mojibake,
        label: "Codificación del texto",
        detail: mojibake ? "Hay caracteres dañados (Ã, �)." : "Texto legible, sin caracteres dañados."
      }
    ];

    const passed = checks.filter((check) => check.ok).length;
    let status = "ok";
    if (letters < 40 || articles === 0) status = "fail";
    else if (passed < checks.length || headings === 0) status = "partial";

    const info = {
      ok: {
        label: "Bien estructurado",
        summary: "Se reconocen el texto, los artículos y la jerarquía del documento."
      },
      partial: {
        label: "Estructura parcial",
        summary: "Se detectaron artículos, pero falta jerarquía o hay detalles por revisar."
      },
      fail: {
        label: "Sin estructura reconocible",
        summary: "No se pudieron reconocer artículos. El archivo puede ser un escaneo o un texto sin formato legal."
      }
    }[status];

    return { checks, passed, total: checks.length, status, ...info };
  }

  function validationHtml(report, doc) {
    const canOcr = doc?.format === "pdf" || doc?.format === "imagen";
    return `<section class="validation status-${report.status}">
      <header class="validation-head">
        <div>
          <p class="eyebrow">Validación de estructura</p>
          <h2>${esc(report.label)}</h2>
          <p>${esc(report.summary)}</p>
        </div>
        <span class="status-pill">${report.passed} de ${report.total}</span>
      </header>
      <ul class="checks">
        ${report.checks
          .map(
            (check) => `<li class="check ${check.ok ? "is-ok" : "is-warn"}">
              <span class="check-ico" aria-hidden="true">${check.ok ? "✓" : "!"}</span>
              <span class="check-copy"><strong>${esc(check.label)}</strong><span>${esc(check.detail)}</span></span>
            </li>`
          )
          .join("")}
      </ul>
      <div class="validation-actions">
        ${canOcr ? `<button type="button" class="btn btn-ghost btn-sm" data-action="open-file-ocr">Reintentar con OCR</button>` : ""}
        <button type="button" class="btn btn-quiet btn-sm" data-action="open-paste">Pegar texto</button>
        <button type="button" class="btn btn-quiet btn-sm" data-action="tab" data-tab="lectura">Ver texto completo</button>
      </div>
    </section>`;
  }

  function qualityBanner(report, doc) {
    if (report.status === "ok") return "";
    const canOcr = doc?.format === "pdf" || doc?.format === "imagen";
    const message =
      report.status === "fail"
        ? "No se detectaron artículos. El archivo puede ser un escaneo sin OCR o un texto sin la estructura «Artículo N»."
        : "Se detectaron artículos, pero la estructura está incompleta. Revisa la validación antes de confiar en el índice.";

    return `<div class="quality-banner status-${report.status}">
      <span class="quality-mark" aria-hidden="true">!</span>
      <div class="quality-copy">
        <strong>${esc(report.label)}</strong>
        <p>${esc(message)}</p>
      </div>
      <div class="quality-actions">
        ${canOcr ? `<button type="button" class="btn btn-ghost btn-sm" data-action="open-file-ocr">Reintentar con OCR</button>` : ""}
        <button type="button" class="btn btn-quiet btn-sm" data-action="tab" data-tab="diagnostico">Ver validación</button>
      </div>
    </div>`;
  }

  function diagnosticsHtml(analysis) {
    const stats = analysis.stats;
    const issues = analysis.issues;
    const avg = stats.articles ? Math.round(stats.words / stats.articles) : 0;
    const longest = analysis.articles.reduce(
      (best, article) => (wordCount(article.text) > wordCount(best?.text || "") ? article : best),
      null
    );

    const numbering = issues.numbering.length
      ? `${fmt(issues.numbering[0])}–${fmt(issues.numbering[issues.numbering.length - 1])}`
      : "sin numeración arábiga";
    const doc = state.docs.find((item) => item.id === state.activeId);
    const report = structureReport(analysis);

    return `<div class="diag">
      ${validationHtml(report, doc)}

      <header class="diag-head">
        <h2>Cómo quedó el documento</h2>
        <p>Estos datos salen del propio archivo. Sirven para detectar rápido si el texto se extrajo bien y si la numeración está completa.</p>
      </header>

      <div class="diag-grid">
        ${diagnosticCard("Artículos detectados", fmt(stats.articles), "El total del documento, incluidas disposiciones.")}
        ${diagnosticCard("Palabras", fmt(stats.words), `${fmt(stats.chars)} caracteres.`)}
        ${diagnosticCard("Promedio por artículo", fmt(avg), "Palabras por artículo, en promedio.")}
        ${diagnosticCard("Numeración principal", numbering, "Rango de números encontrados.")}
      </div>

      <div class="diag-panels">
        <article class="panel">
          <h3>Numeración</h3>
          <p class="panel-note">${issues.missing.length ? "Faltan estos números en el articulado principal:" : "No se detectaron saltos en el articulado principal."}</p>
          ${issues.missing.length ? `<div class="chips chips-plain">${issues.missing.map((n) => `<span class="chip chip-static">${esc(n)}</span>`).join("")}</div>` : ""}
          ${issues.outOfOrder.length
            ? `<p class="panel-note"><strong>${issues.outOfOrder.length}</strong> artículos aparecen fuera de orden. Puede ser normal si el documento está compuesto por varias leyes.</p>`
            : ""}
        </article>

        <article class="panel">
          <h3>Duplicados por sección</h3>
          ${issues.duplicates.length
            ? `<ul class="diag-list">${issues.duplicates
                .map(
                  (dup) => `<li>
                    <span>Número ${esc(dup.number)}</span>
                    <span class="diag-links">${dup.articles.map((a) => `<button type="button" class="linklike" data-action="open-article" data-id="${a.id}">${esc(a.label)}</button>`).join(", ")}</span>
                  </li>`
                )
                .join("")}</ul>`
            : '<p class="panel-note">Sin duplicados. Los artículos de disposiciones transitorias se cuentan por separado, como corresponde.</p>'}
        </article>

        <article class="panel">
          <h3>Artículos sin cuerpo</h3>
          ${issues.empty.length
            ? `<ul class="diag-list">${issues.empty
                .slice(0, 20)
                .map((a) => `<li><button type="button" class="linklike" data-action="open-article" data-id="${a.id}">${esc(a.label)}</button><span>${esc(a.path.slice(-1)[0] || "")}</span></li>`)
                .join("")}</ul>
                <p class="panel-note">Suelen ser artículos derogados o encabezados sin texto debajo.</p>`
            : '<p class="panel-note">Todos los artículos tienen texto.</p>'}
        </article>

        <article class="panel">
          <h3>Extracto más largo</h3>
          ${longest
            ? `<p class="panel-note">${esc(longest.label)} · ${fmt(wordCount(longest.text))} palabras</p>
               <button type="button" class="btn btn-quiet btn-sm" data-action="open-article" data-id="${longest.id}">Leer artículo</button>`
            : '<p class="panel-note">Sin artículos.</p>'}
        </article>
      </div>

      <article class="panel panel-wide">
        <h3>Qué se reconoce</h3>
        <div class="recognized">
          <div><strong>${fmt(stats.titles)}</strong><span>Títulos</span></div>
          <div><strong>${fmt(stats.chapters)}</strong><span>Capítulos</span></div>
          <div><strong>${fmt(stats.sections)}</strong><span>Secciones</span></div>
          <div><strong>${fmt(stats.disposiciones)}</strong><span>Disposiciones</span></div>
          <div><strong>${fmt(stats.preambulos)}</strong><span>Preámbulos</span></div>
          <div><strong>${fmt(stats.headings)}</strong><span>Encabezados en total</span></div>
        </div>
        <p class="panel-note">Se aceptan «Artículo 1.», «ARTÍCULO 1°», «Art. 1», sufijos como «5 bis» o «12 ter», títulos en números romanos y ordinales («CAPÍTULO PRIMERO»). Si algo no aparece, revisa que el PDF tenga texto seleccionable.</p>
      </article>
    </div>`;
  }

  function diagnosticCard(label, value, note) {
    return `<div class="diag-card"><span class="diag-label">${esc(label)}</span><strong>${esc(value)}</strong><span class="diag-note">${esc(note)}</span></div>`;
  }

  /* ------------------------------ Texto y referencias --------------- */

  function proseHtml(text, analysis, contextArticle) {
    return String(text)
      .split(/\n{2,}/)
      .map((block) => {
        const lines = block.split("\n").filter((l) => l.trim());
        if (!lines.length) return "";
        const isList = lines.filter((l) => /^\s*(?:[a-z]\)|\d+\)|[•\-–])\s+/i.test(l)).length >= 2;
        if (isList) {
          return `<div class="prose-list">${lines.map((line) => `<p>${refsInline(line.trim(), analysis, contextArticle)}</p>`).join("")}</div>`;
        }
        const flat = lines.join(" ").replace(/\s+/g, " ").trim();
        return `<p>${refsInline(flat, analysis, contextArticle)}</p>`;
      })
      .join("");
  }

  const REF_RE =
    /\bart[íi]culos?\s+(?:n[°º]\s*)?(\d{1,4})(?:\s*(bis|ter|qu[aá]ter|quinquies|sexies|septies))?/giu;

  function refsInline(text, analysis, contextArticle) {
    if (!analysis) return esc(text);
    let out = "";
    let last = 0;
    let match;
    REF_RE.lastIndex = 0;
    while ((match = REF_RE.exec(text))) {
      if (match.index < last) continue;
      out += esc(text.slice(last, match.index));
      const target = findReference(match[1], (match[2] || "").toLowerCase(), contextArticle, analysis);
      if (target) {
        out += `<button type="button" class="xref" data-action="open-article" data-id="${target.id}" title="Ir a ${escAttr(target.label)}">${esc(match[0])}</button>`;
      } else {
        out += esc(match[0]);
      }
      last = match.index + match[0].length;
    }
    out += esc(text.slice(last));
    return out;
  }

  function findReference(number, suffix, contextArticle, analysis) {
    const candidates = analysis.articles.filter(
      (article) => article.number === String(Number(number)) && (!suffix || article.suffix === suffix)
    );
    if (!candidates.length) return null;
    if (contextArticle) {
      const group = groupOf(contextArticle);
      const sameGroup = candidates.find((article) => groupOf(article) === group);
      if (sameGroup) return sameGroup;
    }
    return candidates[0];
  }

  function groupOf(article) {
    for (let i = (article.ancestorIds || []).length - 1; i >= 0; i--) {
      const id = article.ancestorIds[i];
      const heading = state.analysis.headings.find((h) => h.id === id);
      if (heading && (heading.type === "disposicion" || heading.type === "preambulo")) return id;
    }
    return "root";
  }

  function markHtml(text, ranges) {
    let html = "";
    let last = 0;
    for (const [start, end] of ranges || []) {
      if (start < last || start >= text.length) continue;
      const safeEnd = Math.min(end, text.length);
      html += esc(text.slice(last, start));
      html += `<mark>${esc(text.slice(start, safeEnd))}</mark>`;
      last = safeEnd;
    }
    html += esc(text.slice(last));
    return html;
  }

  function firstParagraph(text) {
    const clean = String(text || "").replace(/\s+/g, " ").trim();
    return clean.length > 260 ? clean.slice(0, 257).replace(/\s+\S*$/, "") + "…" : clean;
  }

  /* ------------------------------------------------------------------ */
  /* Utilidades                                                          */
  /* ------------------------------------------------------------------ */

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    storageSet(THEME_KEY, theme);
    if (el.themeBtn) {
      el.themeBtn.innerHTML = theme === "light" ? ICON.moon : ICON.sun;
      el.themeBtn.setAttribute("aria-label", theme === "light" ? "Activar tema oscuro" : "Activar tema claro");
    }
  }

  function toggleSidebar(force) {
    const open = typeof force === "boolean" ? force : !document.body.classList.contains("sidebar-open");
    document.body.classList.toggle("sidebar-open", open);
  }

  function storageGet(key) {
    try {
      return localStorage.getItem(key);
    } catch (error) {
      return null;
    }
  }

  function storageSet(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (error) {
      /* Sin almacenamiento disponible: la app sigue funcionando en memoria. */
    }
  }

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => {
      switch (char) {
        case "&": return "&amp;";
        case "<": return "&lt;";
        case ">": return "&gt;";
        case '"': return "&quot;";
        default: return "&#39;";
      }
    });
  }

  function escAttr(value) {
    return esc(value).replace(/\n/g, " ");
  }

  function fmt(value) {
    return Number(value || 0).toLocaleString("es-VE");
  }

  function plural(value, one, many) {
    const n = Number(value || 0);
    return `${fmt(n)} ${n === 1 ? one : many}`;
  }

  function fmtBytes(bytes) {
    const n = Number(bytes || 0);
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  }

  function formatLabel(format) {
    const map = {
      pdf: "PDF",
      docx: "Word",
      txt: "Texto",
      text: "Texto",
      md: "Markdown",
      markdown: "Markdown",
      html: "HTML",
      htm: "HTML",
      texto: "Texto pegado",
      imagen: "Imagen",
      png: "Imagen",
      jpg: "Imagen",
      jpeg: "Imagen",
      webp: "Imagen",
      bmp: "Imagen"
    };
    return map[String(format || "").toLowerCase()] || String(format || "Documento").toUpperCase();
  }

  function dateLabel(timestamp) {
    if (!timestamp) return "hoy";
    try {
      return new Date(timestamp).toLocaleDateString("es-VE", { day: "2-digit", month: "short", year: "numeric" });
    } catch (error) {
      return "hoy";
    }
  }

  function wordCount(text) {
    return (String(text || "").match(/[\p{L}\p{N}]+/gu) || []).length;
  }

  function slug(text) {
    return String(text || "documento")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "documento";
  }

  function download(filename, content, type) {
    const blob = new Blob([content], { type: type || "application/octet-stream" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function nextFrame() {
    // setTimeout (no requestAnimationFrame) para que el trabajo avance también
    // cuando la pestaña está en segundo plano.
    return new Promise((resolve) => setTimeout(resolve, 0));
  }

  function showLoading(text, cancelable = false) {
    loadingDepth += 1;
    el.loadingText.textContent = text || "Trabajando…";
    el.loadingCancel.hidden = !cancelable;
    el.loadingCancel.disabled = false;
    el.loading.hidden = false;
  }

  function setLoadingText(text) {
    el.loadingText.textContent = text;
  }

  function hideLoading() {
    loadingDepth = Math.max(0, loadingDepth - 1);
    if (!loadingDepth) {
      el.loading.hidden = true;
      el.loadingCancel.hidden = true;
    }
  }

  let toastTimer = 0;
  function toast(message, type = "info", duration = 4200) {
    clearTimeout(toastTimer);
    el.toast.textContent = message;
    el.toast.dataset.type = type;
    el.toast.classList.add("is-visible");
    toastTimer = setTimeout(() => el.toast.classList.remove("is-visible"), duration);
  }
})();
