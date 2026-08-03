/* =========================================================================
   Smart Locator Finder — UI controller
   -------------------------------------------------------------------------
   Copyright (c) 2026 Shawkat Imran Rumi. All Rights Reserved.
   Proprietary and confidential. Licensed under the terms in LICENSE.txt.
   You may not copy, redistribute, rebrand, or publish this code as your own.
   Contact: shawkat.imran.sqa@gmail.com
   ========================================================================= */
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const el = {
    html: $("htmlInput"),
    testIdAttr: $("testIdAttr"),
    customTestId: $("customTestId"),
    priority: $("priority"),
    includeHeadings: $("includeHeadings"),
    analyze: $("analyzeBtn"),
    sample: $("sampleBtn"),
    clear: $("clearBtn"),
    msg: $("inputMsg"),
    results: $("resultsList"),
    empty: $("emptyState"),
    count: $("resultCount"),
    hint: $("resultsHint"),
    search: $("searchInput"),
    filterBar: $("filterBar"),
    filterChips: $("filterChips"),
    workingOnly: $("workingOnly"),
    exportBtn: $("exportBtn"),
    exportDropdown: $("exportDropdown"),
    theme: $("themeToggle"),
    toast: $("toast"),
  };

  let currentAnalysis = null;
  const activeCats = new Set();

  const PRIORITY_MAP = {
    best: ["role", "label", "placeholder", "text", "testid", "css", "xpath"],
    testid: ["testid", "role", "label", "placeholder", "text", "css", "xpath"],
    xpath: ["xpath", "css", "role", "label", "placeholder", "text", "testid"],
  };

  /* ---------- theme ---------- */
  function initTheme() {
    const saved = getPref("slf-theme");
    if (saved) document.documentElement.setAttribute("data-theme", saved);
    else if (window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches) {
      document.documentElement.setAttribute("data-theme", "dark");
    }
  }
  el.theme.addEventListener("click", () => {
    const cur = document.documentElement.getAttribute("data-theme");
    const next = cur === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    setPref("slf-theme", next);
  });
  // in-memory pref store (no browser storage in extension pages we rely on chrome.storage if present)
  const mem = {};
  function getPref(k) {
    try { return localStorage.getItem(k); } catch (e) { return mem[k]; }
  }
  function setPref(k, v) {
    try { localStorage.setItem(k, v); } catch (e) { mem[k] = v; }
  }

  /* ---------- test id attrs ---------- */
  el.testIdAttr.addEventListener("change", () => {
    el.customTestId.classList.toggle("hidden", el.testIdAttr.value !== "custom");
  });

  function resolveTestIdAttrs() {
    const v = el.testIdAttr.value;
    if (v === "id") return ["id"];
    if (v === "custom") {
      const c = el.customTestId.value.trim();
      return c ? [c, "data-testid"] : ["data-testid"];
    }
    return LocatorEngine.DEFAULT_TESTID_ATTRS.slice();
  }

  /* ---------- analyze ---------- */
  function runAnalyze() {
    const html = el.html.value.trim();
    if (!html) {
      showMsg("Paste some HTML first.", "err");
      return;
    }
    try {
      const analysis = LocatorEngine.analyze(html, {
        testIdAttrs: resolveTestIdAttrs(),
        priority: PRIORITY_MAP[el.priority.value] || PRIORITY_MAP.best,
        includeHeadings: el.includeHeadings.checked,
      });
      currentAnalysis = analysis;
      renderResults(analysis);
      if (analysis.count === 0) {
        showMsg("No interactive elements found. Try enabling 'Include headings & text elements'.", "err");
      } else {
        showMsg(`Found ${analysis.count} element${analysis.count === 1 ? "" : "s"}.`, "ok");
      }
    } catch (e) {
      console.error(e);
      showMsg("Could not parse that HTML: " + e.message, "err");
    }
  }

  function showMsg(text, kind) {
    el.msg.textContent = text;
    el.msg.className = "msg " + (kind || "");
  }

  /* ---------- render ---------- */
  function uniqBadge(count) {
    if (count === 1) return { cls: "ok", label: "unique" };
    if (count > 1) return { cls: "warn", label: count + "×" };
    return { cls: "bad", label: "no match" };
  }

  function renderResults(analysis) {
    el.results.innerHTML = "";
    el.empty.classList.toggle("hidden", analysis.count > 0);
    el.count.classList.toggle("hidden", analysis.count === 0);
    el.count.textContent = analysis.count;
    el.exportBtn.disabled = analysis.count === 0;
    el.hint.textContent = analysis.count
      ? "Click a row to expand all locator options. ★ = recommended."
      : "Results appear here after you find locators";

    analysis.results.forEach((r) => {
      el.results.appendChild(renderCard(r));
    });
    activeCats.clear();
    buildFilterChips(analysis);
    el.filterBar.classList.toggle("hidden", analysis.count === 0);
    applyFilters();
  }

  /* ---------- filter chips ---------- */
  function buildFilterChips(analysis) {
    const counts = {};
    const labels = {};
    analysis.results.forEach((r) => {
      counts[r.category] = (counts[r.category] || 0) + 1;
      labels[r.category] = r.categoryLabel;
    });
    // Preferred display order; unknown categories appended after.
    const order = ["textbox", "combobox", "search", "calendar", "checkbox", "radio",
      "switch", "spinbutton", "slider", "listbox", "option", "button", "link",
      "tab", "menuitem", "file", "color", "image", "heading", "listitem", "other"];
    const cats = Object.keys(counts).sort((a, b) => {
      const ia = order.indexOf(a), ib = order.indexOf(b);
      return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    });

    let html = `<span class="chip chip-all active" data-cat="__all">All <span class="chip-count">${analysis.count}</span></span>`;
    cats.forEach((c) => {
      html += `<span class="chip" data-cat="${escapeAttr(c)}">${escapeHtml(labels[c])} <span class="chip-count">${counts[c]}</span></span>`;
    });
    el.filterChips.innerHTML = html;

    el.filterChips.querySelectorAll(".chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const cat = chip.getAttribute("data-cat");
        if (cat === "__all") {
          activeCats.clear();
        } else {
          if (activeCats.has(cat)) activeCats.delete(cat);
          else activeCats.add(cat);
        }
        syncChipState();
        applyFilters();
      });
    });
  }

  function syncChipState() {
    el.filterChips.querySelectorAll(".chip").forEach((chip) => {
      const cat = chip.getAttribute("data-cat");
      if (cat === "__all") chip.classList.toggle("active", activeCats.size === 0);
      else chip.classList.toggle("active", activeCats.has(cat));
    });
  }

  function renderCard(r) {
    const card = document.createElement("div");
    card.className = "result-card";
    card.dataset.search = (r.elementName + " " + r.tag + " " + r.categoryLabel + " " + r.recommended.ts + " " + r.xpath).toLowerCase();
    card.dataset.cat = r.category;
    card.dataset.working = r.recommended.count === 1 ? "1" : "0";
    card.dataset.hasunique = r.locators.some((l) => l.count === 1) ? "1" : "0";

    const rb = uniqBadge(r.recommended.count);

    const head = document.createElement("div");
    head.className = "rc-head";
    head.innerHTML = `
      <div class="rc-idx">${r.index}</div>
      <div class="rc-main">
        <div class="rc-title">
          <span class="rc-tag">${escapeHtml(r.tag)}</span>
          ${r.role ? `<span class="rc-role">role: ${escapeHtml(r.role)}</span>` : ""}
          ${r.name ? `<span class="rc-name">${escapeHtml(truncate(r.name, 48))}</span>` : ""}
        </div>
        <div class="rc-reco">
          <span class="uniq ${rb.cls}">${rb.label}</span>
          <code>page.${escapeHtml(r.recommended.ts)}</code>
        </div>
      </div>
      <div class="rc-actions">
        <button class="copy-btn" data-copy="page.${escapeAttr(r.recommended.ts)}" title="Copy recommended locator">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>
          Copy
        </button>
        <svg class="chev" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>
      </div>`;

    const body = document.createElement("div");
    body.className = "rc-body";
    let rows = "";
    r.locators.forEach((l) => {
      const b = uniqBadge(l.count);
      const isReco = l === r.recommended;
      rows += `
        <div class="loc-row ${isReco ? "reco" : ""}" data-count="${l.count}">
          <div class="loc-label">${isReco ? '<span class="star">★</span>' : ""}${escapeHtml(l.label)}</div>
          <code class="loc-code">page.${escapeHtml(l.ts)}</code>
          <span class="loc-count ${b.cls}">${b.label}</span>
          <button class="mini-copy" data-copy="page.${escapeAttr(l.ts)}" title="Copy">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>
          </button>
        </div>`;
    });
    body.innerHTML = `
      <div class="rc-preview">${escapeHtml(r.outerHTMLPreview)}</div>
      <div class="loc-table">${rows}</div>`;

    head.addEventListener("click", (e) => {
      if (e.target.closest("[data-copy]")) return;
      card.classList.toggle("open");
    });

    card.appendChild(head);
    card.appendChild(body);
    return card;
  }

  /* ---------- copy delegation ---------- */
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-copy]");
    if (!btn) return;
    e.stopPropagation();
    copyText(btn.getAttribute("data-copy"), "Locator copied");
  });

  function copyText(text, label) {
    const done = () => toast(label || "Copied");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    } else {
      fallbackCopy(text, done);
    }
  }
  function fallbackCopy(text, cb) {
    const ta = document.createElement("textarea");
    ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); } catch (e) {}
    document.body.removeChild(ta); cb && cb();
  }

  /* ---------- toast ---------- */
  let toastTimer;
  function toast(text) {
    el.toast.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>' + escapeHtml(text);
    el.toast.classList.remove("hidden");
    requestAnimationFrame(() => el.toast.classList.add("show"));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.classList.remove("show");
      setTimeout(() => el.toast.classList.add("hidden"), 220);
    }, 1600);
  }

  /* ---------- search + filters ---------- */
  function applyFilters() {
    const q = el.search.value.trim().toLowerCase();
    const uniqueOnly = el.workingOnly.checked;
    let shown = 0;
    Array.from(el.results.children).forEach((card) => {
      if (card.classList.contains("filter-empty")) return;
      const okSearch = !q || (card.dataset.search || "").includes(q);
      const okCat = activeCats.size === 0 || activeCats.has(card.dataset.cat);
      // In "unique only" mode, only hide an element if it has NO unique locator at all.
      const okUnique = !uniqueOnly || card.dataset.hasunique === "1";
      const show = okSearch && okCat && okUnique;
      card.classList.toggle("hidden", !show);

      // Within each element, keep or reveal only the unique (working) locator rows.
      const locRows = card.querySelectorAll(".loc-row");
      locRows.forEach((row) => {
        const isUnique = row.getAttribute("data-count") === "1";
        row.classList.toggle("hidden", uniqueOnly && !isUnique);
      });
      // Auto-expand when filtering so the effect is visible without a manual click.
      if (show) card.classList.toggle("open", uniqueOnly);

      if (show) shown++;
    });
    let none = el.results.querySelector(".filter-empty");
    if (shown === 0) {
      if (!none) {
        none = document.createElement("div");
        none.className = "filter-empty";
        el.results.appendChild(none);
      }
      none.textContent = "No elements match the current filters.";
      none.classList.remove("hidden");
    } else if (none) {
      none.classList.add("hidden");
    }
  }
  el.search.addEventListener("input", applyFilters);
  el.workingOnly.addEventListener("change", applyFilters);

  /* ---------- export ---------- */
  el.exportBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    el.exportDropdown.classList.toggle("hidden");
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".export-menu")) el.exportDropdown.classList.add("hidden");
  });
  el.exportDropdown.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-export]");
    if (!btn || !currentAnalysis) return;
    const type = btn.getAttribute("data-export");
    el.exportDropdown.classList.add("hidden");
    if (type === "pageobject") copyText(LocatorEngine.exportPageObject(currentAnalysis), "Page Object copied");
    else if (type === "consts") copyText(LocatorEngine.exportLocatorConsts(currentAnalysis), "Locators copied");
    else if (type === "markdown") copyText(LocatorEngine.exportMarkdown(currentAnalysis), "Markdown copied");
    else if (type === "download-ts") download("GeneratedPage.ts", LocatorEngine.exportPageObject(currentAnalysis));
    else if (type === "download-md") download("locators.md", LocatorEngine.exportMarkdown(currentAnalysis));
  });

  function download(filename, content) {
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("Downloaded " + filename);
  }

  /* ---------- misc ---------- */
  function truncate(s, n) { return s.length > n ? s.slice(0, n) + "…" : s; }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function escapeAttr(s) { return escapeHtml(s).replace(/"/g, "&quot;"); }

  el.analyze.addEventListener("click", runAnalyze);
  el.clear.addEventListener("click", () => {
    el.html.value = "";
    currentAnalysis = null;
    el.results.innerHTML = "";
    el.empty.classList.remove("hidden");
    el.count.classList.add("hidden");
    el.exportBtn.disabled = true;
    el.filterBar.classList.add("hidden");
    el.filterChips.innerHTML = "";
    activeCats.clear();
    el.workingOnly.checked = false;
    showMsg("", "");
    el.html.focus();
  });
  el.html.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") runAnalyze();
  });
  el.sample.addEventListener("click", () => {
    el.html.value = SAMPLE_HTML;
    runAnalyze();
  });

  const SAMPLE_HTML = `<form id="checkout-form" class="checkout">
  <h2>Shipping details</h2>
  <label for="full-name">Full name</label>
  <input id="full-name" name="fullName" type="text" placeholder="Jane Doe" data-testid="name-field" />

  <label for="email">Email address</label>
  <input id="email" name="email" type="email" aria-label="Email address" placeholder="you@example.com" />

  <div class="row">
    <label><input type="checkbox" name="save" /> Save this address</label>
  </div>

  <select name="country" aria-label="Country">
    <option value="">Select country</option>
    <option value="bd">Bangladesh</option>
    <option value="us">United States</option>
  </select>

  <a href="/help" class="link-help">Need help?</a>

  <div class="btn-row">
    <button type="button" class="secondary">Cancel</button>
    <button type="submit" data-testid="place-order">Place order</button>
  </div>
</form>`;

  initTheme();
})();
