/* =========================================================================
   Smart Locator Finder — Locator Engine
   Parses pasted HTML/DOM and produces Playwright TS locators + best XPath.
   Pure browser JS (uses DOMParser + document.evaluate). No dependencies.
   -------------------------------------------------------------------------
   Copyright (c) 2026 Shawkat Imran Rumi. All Rights Reserved.
   Proprietary and confidential. Licensed under the terms in LICENSE.txt.
   You may not copy, redistribute, rebrand, or publish this code as your own.
   Contact: shawkat.imran.sqa@gmail.com
   ========================================================================= */
(function (global) {
  "use strict";

  const DEFAULT_TESTID_ATTRS = [
    "data-testid",
    "data-test",
    "data-test-id",
    "data-cy",
    "data-qa",
    "data-automation-id",
    "data-automationid",
  ];

  /* ---------- small utils ---------- */

  function cssEscape(value) {
    if (window.CSS && CSS.escape) return CSS.escape(value);
    return String(value).replace(/[^a-zA-Z0-9_-]/g, (c) => "\\" + c);
  }

  function xpathLiteral(str) {
    // Safely quote a string for use inside an XPath expression.
    if (str.indexOf("'") === -1) return "'" + str + "'";
    if (str.indexOf('"') === -1) return '"' + str + '"';
    // Contains both quotes -> concat()
    const parts = str.split("'").map((p) => "'" + p + "'");
    return "concat(" + parts.join(', "\'", ') + ")";
  }

  function normSpace(s) {
    return (s || "").replace(/\s+/g, " ").trim();
  }

  function tsString(str) {
    // Produce a TS single-quoted string literal.
    return "'" + String(str).replace(/\\/g, "\\\\").replace(/'/g, "\\'") + "'";
  }

  function looksDynamic(value) {
    if (!value) return false;
    const v = String(value);
    // Heuristics for auto-generated / unstable ids.
    if (/^[0-9]+$/.test(v)) return true; // pure numbers
    if (/^(ember|react|vue|mui|radix|ext|yui|ng-|_ngcontent|cdk|ui-id)/i.test(v)) return true;
    if (/[0-9a-f]{8,}/i.test(v)) return true; // long hex hashes
    if (/[:_-][0-9]{3,}$/.test(v)) return true; // trailing long numbers
    if (/^[a-z0-9]{20,}$/i.test(v)) return true; // long random tokens
    return false;
  }

  /* ---------- role mapping ---------- */

  function implicitRole(el) {
    const tag = el.tagName.toLowerCase();
    const type = (el.getAttribute("type") || "").toLowerCase();
    switch (tag) {
      case "a":
      case "area":
        return el.hasAttribute("href") ? "link" : null;
      case "button":
        return "button";
      case "textarea":
        return "textbox";
      case "select":
        return el.hasAttribute("multiple") || Number(el.getAttribute("size")) > 1
          ? "listbox"
          : "combobox";
      case "option":
        return "option";
      case "img":
        return el.getAttribute("alt") != null ? "img" : null;
      case "h1": case "h2": case "h3": case "h4": case "h5": case "h6":
        return "heading";
      case "nav": return "navigation";
      case "main": return "main";
      case "header": return "banner";
      case "footer": return "contentinfo";
      case "aside": return "complementary";
      case "form": return "form";
      case "ul": case "ol": return "list";
      case "li": return "listitem";
      case "table": return "table";
      case "summary": return "button";
      case "input": {
        switch (type) {
          case "button":
          case "submit":
          case "reset":
          case "image":
            return "button";
          case "checkbox": return "checkbox";
          case "radio": return "radio";
          case "range": return "slider";
          case "number": return "spinbutton";
          case "search": return "searchbox";
          case "email":
          case "tel":
          case "url":
          case "text":
          case "password":
          case "":
            return "textbox";
          case "hidden":
          case "file":
          case "color":
          case "date":
          case "datetime-local":
          case "month":
          case "week":
          case "time":
            return null; // no simple implicit ARIA role Playwright's getByRole matches
          default:
            return "textbox";
        }
      }
      default:
        return null;
    }
  }

  function computeRole(el) {
    const explicit = normSpace(el.getAttribute("role"));
    if (explicit) return explicit.split(" ")[0];
    return implicitRole(el);
  }

  /* ---------- accessible name ---------- */

  function textFromIds(doc, ids) {
    return ids
      .split(/\s+/)
      .map((id) => {
        const ref = doc.getElementById(id);
        return ref ? normSpace(ref.textContent) : "";
      })
      .filter(Boolean)
      .join(" ");
  }

  function associatedLabel(doc, el) {
    // 1) label[for=id]
    const id = el.getAttribute("id");
    if (id) {
      const forLabel = doc.querySelector('label[for="' + cssEscape(id).replace(/\\/g, "\\\\") + '"]');
      // fall back to manual scan for reliability across escaping edge cases
      if (forLabel) return normSpace(forLabel.textContent);
      const labels = doc.querySelectorAll("label[for]");
      for (const l of labels) {
        if (l.getAttribute("for") === id) return normSpace(l.textContent);
      }
    }
    // 2) wrapping <label>
    let p = el.parentElement;
    while (p) {
      if (p.tagName && p.tagName.toLowerCase() === "label") {
        // remove the control's own value from the label text where possible
        return normSpace(p.textContent);
      }
      p = p.parentElement;
    }
    return "";
  }

  function accessibleName(doc, el) {
    const tag = el.tagName.toLowerCase();
    const type = (el.getAttribute("type") || "").toLowerCase();

    // aria-labelledby
    const labelledby = el.getAttribute("aria-labelledby");
    if (labelledby) {
      const t = textFromIds(doc, labelledby);
      if (t) return { name: t, source: "aria-labelledby" };
    }
    // aria-label
    const ariaLabel = normSpace(el.getAttribute("aria-label"));
    if (ariaLabel) return { name: ariaLabel, source: "aria-label" };

    // form control label
    if (["input", "textarea", "select"].includes(tag) && type !== "button" && type !== "submit" && type !== "reset") {
      const lbl = associatedLabel(doc, el);
      if (lbl) return { name: lbl, source: "label" };
      const ph = normSpace(el.getAttribute("placeholder"));
      if (ph) return { name: ph, source: "placeholder" };
      const title = normSpace(el.getAttribute("title"));
      if (title) return { name: title, source: "title" };
    }

    // button-like
    if (tag === "button" || (tag === "input" && ["button", "submit", "reset"].includes(type)) || tag === "summary") {
      if (tag === "input") {
        const val = normSpace(el.getAttribute("value"));
        if (val) return { name: val, source: "value" };
        if (type === "submit") return { name: "Submit", source: "default" };
        if (type === "reset") return { name: "Reset", source: "default" };
      }
      const t = normSpace(el.textContent);
      if (t) return { name: t, source: "text" };
      const title = normSpace(el.getAttribute("title"));
      if (title) return { name: title, source: "title" };
    }

    // image
    if (tag === "img") {
      const alt = normSpace(el.getAttribute("alt"));
      if (alt) return { name: alt, source: "alt" };
    }
    if (tag === "input" && type === "image") {
      const alt = normSpace(el.getAttribute("alt"));
      if (alt) return { name: alt, source: "alt" };
    }

    // links / headings / generic with role -> visible text
    const role = computeRole(el);
    if (["link", "heading", "option", "menuitem", "tab", "listitem"].includes(role)) {
      const t = normSpace(el.textContent);
      if (t) return { name: t, source: "text" };
    }
    // generic clickable with short text
    const txt = normSpace(el.textContent);
    if (txt && txt.length <= 80 && el.children.length === 0) {
      return { name: txt, source: "text" };
    }

    const title = normSpace(el.getAttribute("title"));
    if (title) return { name: title, source: "title" };

    return { name: "", source: null };
  }

  /* ---------- uniqueness counters ---------- */

  function countCss(doc, selector) {
    try {
      return doc.querySelectorAll(selector).length;
    } catch (e) {
      return -1; // invalid selector
    }
  }

  function countXpath(doc, xpath) {
    try {
      const res = doc.evaluate(xpath, doc, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
      return res.snapshotLength;
    } catch (e) {
      return -1;
    }
  }

  function matchesTextName(el, name, exact) {
    const t = normSpace(el.textContent);
    if (exact) return t.toLowerCase() === name.toLowerCase();
    return t.toLowerCase().includes(name.toLowerCase());
  }

  // Approximate Playwright getByRole counting.
  function countByRole(doc, role, name) {
    let all = Array.from(doc.querySelectorAll("*")).filter((e) => computeRole(e) === role);
    if (name != null && name !== "") {
      all = all.filter((e) => {
        const an = accessibleName(doc, e).name;
        return normSpace(an).toLowerCase() === normSpace(name).toLowerCase();
      });
    }
    return all.length;
  }

  function countByLabel(doc, name) {
    return Array.from(doc.querySelectorAll("input, textarea, select, [role]")).filter((e) => {
      const info = accessibleName(doc, e);
      return (info.source === "label" || info.source === "aria-label" || info.source === "aria-labelledby") &&
        normSpace(info.name).toLowerCase() === normSpace(name).toLowerCase();
    }).length;
  }

  function countByPlaceholder(doc, ph) {
    return Array.from(doc.querySelectorAll("[placeholder]")).filter(
      (e) => normSpace(e.getAttribute("placeholder")) === normSpace(ph)
    ).length;
  }

  function countByText(doc, text) {
    return Array.from(doc.querySelectorAll("*")).filter((e) => {
      // leaf-ish text match like Playwright getByText (exact)
      return normSpace(e.textContent).toLowerCase() === normSpace(text).toLowerCase();
    }).length;
  }

  /* ---------- CSS selector builder (unique) ---------- */

  function uniqueCss(doc, el, testIdAttrs) {
    const tag = el.tagName.toLowerCase();
    const id = el.getAttribute("id");

    if (id && !looksDynamic(id)) {
      const sel = "#" + cssEscape(id);
      if (countCss(doc, sel) === 1) return sel;
    }
    // testid
    for (const attr of testIdAttrs) {
      const v = el.getAttribute(attr);
      if (v) {
        const sel = tag + "[" + attr + '="' + v.replace(/"/g, '\\"') + '"]';
        if (countCss(doc, sel) === 1) return sel;
      }
    }
    // name / type / placeholder / aria-label combos
    const attrsToTry = ["name", "placeholder", "aria-label", "type", "role", "title"];
    let base = tag;
    const used = [];
    for (const a of attrsToTry) {
      const v = el.getAttribute(a);
      if (v == null || v === "") continue;
      used.push("[" + a + '="' + v.replace(/"/g, '\\"') + '"]');
      const sel = base + used.join("");
      if (countCss(doc, sel) === 1) return sel;
    }
    // stable-ish single class
    const cls = (el.getAttribute("class") || "").split(/\s+/).filter((c) => c && !looksDynamic(c));
    for (const c of cls) {
      const sel = tag + "." + cssEscape(c) + used.join("");
      if (countCss(doc, sel) === 1) return sel;
    }
    // nth path fallback
    return cssPath(doc, el);
  }

  function cssPath(doc, el) {
    const parts = [];
    let node = el;
    while (node && node.nodeType === 1 && node.tagName.toLowerCase() !== "html") {
      let sel = node.tagName.toLowerCase();
      const id = node.getAttribute && node.getAttribute("id");
      if (id && !looksDynamic(id) && countCss(doc, "#" + cssEscape(id)) === 1) {
        parts.unshift("#" + cssEscape(id));
        break;
      }
      const parent = node.parentElement;
      if (parent) {
        const sameTag = Array.from(parent.children).filter(
          (c) => c.tagName === node.tagName
        );
        if (sameTag.length > 1) {
          const idx = sameTag.indexOf(node) + 1;
          sel += ":nth-of-type(" + idx + ")";
        }
      }
      parts.unshift(sel);
      node = node.parentElement;
    }
    return parts.join(" > ");
  }

  /* ---------- XPath builder (best + unique) ---------- */

  function bestXpath(doc, el, testIdAttrs, accName) {
    const tag = el.tagName.toLowerCase();
    const candidates = [];

    const id = el.getAttribute("id");
    if (id && !looksDynamic(id)) {
      candidates.push("//" + tag + "[@id=" + xpathLiteral(id) + "]");
    }
    for (const attr of testIdAttrs) {
      const v = el.getAttribute(attr);
      if (v) candidates.push("//" + tag + "[@" + attr + "=" + xpathLiteral(v) + "]");
    }
    const name = el.getAttribute("name");
    if (name) candidates.push("//" + tag + "[@name=" + xpathLiteral(name) + "]");

    const ariaLabel = el.getAttribute("aria-label");
    if (ariaLabel) candidates.push("//" + tag + "[@aria-label=" + xpathLiteral(ariaLabel) + "]");

    const ph = el.getAttribute("placeholder");
    if (ph) candidates.push("//" + tag + "[@placeholder=" + xpathLiteral(ph) + "]");

    // visible text for buttons / links / headings
    const role = computeRole(el);
    if (accName && accName.source === "text" && accName.name && ["button", "a", "summary"].includes(tag)) {
      candidates.push("//" + tag + "[normalize-space()=" + xpathLiteral(accName.name) + "]");
      candidates.push(
        "//" + tag + "[contains(normalize-space(.)," + xpathLiteral(accName.name) + ")]"
      );
    }
    if (["link", "heading"].includes(role) && accName && accName.name) {
      candidates.push("//" + tag + "[normalize-space()=" + xpathLiteral(accName.name) + "]");
    }

    // type attr for inputs
    const type = el.getAttribute("type");
    if (tag === "input" && type) {
      candidates.push("//input[@type=" + xpathLiteral(type) + "]");
    }

    // Return first UNIQUE candidate.
    for (const c of candidates) {
      if (countXpath(doc, c) === 1) return { xpath: c, unique: true };
    }
    // else first candidate (non-unique) or absolute path
    if (candidates.length) {
      const c = candidates[0];
      const n = countXpath(doc, c);
      // try to disambiguate with index
      const indexed = "(" + c + ")[1]";
      return { xpath: candidates[0], unique: n === 1, count: n, indexedFallback: indexed };
    }
    return { xpath: absoluteXpath(el), unique: true, absolute: true };
  }

  function absoluteXpath(el) {
    const parts = [];
    let node = el;
    while (node && node.nodeType === 1 && node.tagName.toLowerCase() !== "html") {
      const tag = node.tagName.toLowerCase();
      const parent = node.parentElement;
      let idx = 1;
      if (parent) {
        const same = Array.from(parent.children).filter((c) => c.tagName === node.tagName);
        idx = same.indexOf(node) + 1;
        parts.unshift(tag + "[" + idx + "]");
      } else {
        parts.unshift(tag);
      }
      node = node.parentElement;
    }
    return "//" + parts.join("/");
  }

  /* ---------- Playwright locator builders ---------- */

  function buildLocators(doc, el, accName, role, testIdAttrs) {
    const tag = el.tagName.toLowerCase();
    const locators = [];

    // getByRole
    if (role) {
      if (accName.name) {
        const count = countByRole(doc, role, accName.name);
        locators.push({
          kind: "role",
          label: "getByRole (name)",
          ts: `getByRole('${role}', { name: ${tsString(accName.name)} })`,
          count,
          rank: 1,
        });
      }
      const roleOnlyCount = countByRole(doc, role, "");
      locators.push({
        kind: "role-any",
        label: "getByRole",
        ts: `getByRole('${role}')`,
        count: roleOnlyCount,
        rank: 1.5,
      });
    }

    // getByLabel
    if (["label", "aria-label", "aria-labelledby"].includes(accName.source) && accName.name &&
        ["input", "textarea", "select"].includes(tag)) {
      locators.push({
        kind: "label",
        label: "getByLabel",
        ts: `getByLabel(${tsString(accName.name)})`,
        count: countByLabel(doc, accName.name),
        rank: 2,
      });
    }

    // getByPlaceholder
    const ph = normSpace(el.getAttribute("placeholder"));
    if (ph) {
      locators.push({
        kind: "placeholder",
        label: "getByPlaceholder",
        ts: `getByPlaceholder(${tsString(ph)})`,
        count: countByPlaceholder(doc, ph),
        rank: 3,
      });
    }

    // getByText (for non-inputs with own text)
    if (accName.source === "text" && accName.name && !["input", "textarea", "select"].includes(tag)) {
      locators.push({
        kind: "text",
        label: "getByText",
        ts: `getByText(${tsString(accName.name)}, { exact: true })`,
        count: countByText(doc, accName.name),
        rank: 4,
      });
    }

    // getByAltText
    if ((tag === "img" || (tag === "input" && (el.getAttribute("type") || "").toLowerCase() === "image"))) {
      const alt = normSpace(el.getAttribute("alt"));
      if (alt) {
        locators.push({
          kind: "alt",
          label: "getByAltText",
          ts: `getByAltText(${tsString(alt)})`,
          count: Array.from(doc.querySelectorAll("[alt]")).filter((e) => normSpace(e.getAttribute("alt")) === alt).length,
          rank: 3.5,
        });
      }
    }

    // getByTitle
    const title = normSpace(el.getAttribute("title"));
    if (title) {
      locators.push({
        kind: "title",
        label: "getByTitle",
        ts: `getByTitle(${tsString(title)})`,
        count: Array.from(doc.querySelectorAll("[title]")).filter((e) => normSpace(e.getAttribute("title")) === title).length,
        rank: 4.5,
      });
    }

    // getByTestId — only for the Playwright-default attr; others exposed as CSS/attribute locators
    for (const attr of testIdAttrs) {
      const v = el.getAttribute(attr);
      if (!v) continue;
      if (attr === "data-testid") {
        locators.push({
          kind: "testid",
          label: "getByTestId",
          ts: `getByTestId(${tsString(v)})`,
          count: Array.from(doc.querySelectorAll('[data-testid]')).filter((e) => e.getAttribute("data-testid") === v).length,
          rank: 5,
          note: "Playwright default testIdAttribute",
        });
      } else {
        locators.push({
          kind: "testid-attr",
          label: "locator (" + attr + ")",
          ts: `locator('[${attr}=${tsString(v).slice(1, -1) === v ? '"' + v + '"' : '"' + v + '"'}]')`,
          count: countCss(doc, "[" + attr + '="' + v.replace(/"/g, '\\"') + '"]'),
          rank: 5.2,
          note: "Configure test.use({ testIdAttribute: '" + attr + "' }) to use getByTestId",
        });
      }
      break; // one testid locator is enough
    }

    // CSS
    const css = uniqueCss(doc, el, testIdAttrs);
    locators.push({
      kind: "css",
      label: "locator (CSS)",
      ts: `locator(${tsString(css)})`,
      count: countCss(doc, css),
      rank: 6,
      raw: css,
    });

    // XPath
    const xp = bestXpath(doc, el, testIdAttrs, accName);
    locators.push({
      kind: "xpath",
      label: "locator (XPath)",
      ts: `locator(${tsString("xpath=" + xp.xpath)})`,
      count: xp.count != null ? xp.count : countXpath(doc, xp.xpath),
      rank: 7,
      raw: xp.xpath,
      unique: xp.unique,
      indexedFallback: xp.indexedFallback,
    });

    return { locators, css, xpath: xp };
  }

  /* ---------- element collection ---------- */

  const INTERACTIVE_SELECTOR = [
    "a[href]",
    "button",
    "input:not([type=hidden])",
    "textarea",
    "select",
    "option",
    "label",
    "summary",
    "[role]",
    "[contenteditable='true']",
    "[contenteditable='']",
    "[onclick]",
    "[tabindex]",
    "img[alt]",
    "h1", "h2", "h3", "h4", "h5", "h6",
  ].join(",");

  function collectElements(doc, testIdAttrs, includeHeadings) {
    const set = new Set();
    doc.querySelectorAll(INTERACTIVE_SELECTOR).forEach((e) => set.add(e));
    // Anything carrying a test id is worth capturing.
    testIdAttrs.forEach((attr) => {
      doc.querySelectorAll("[" + attr + "]").forEach((e) => set.add(e));
    });
    let els = Array.from(set);
    // filter out pure labels that wrap a single control (control itself is captured)
    els = els.filter((e) => {
      const tag = e.tagName.toLowerCase();
      if (tag === "label") {
        // keep label only if it has no associated control captured
        return false;
      }
      if (!includeHeadings && /^h[1-6]$/.test(tag)) {
        return e.hasAttribute("id") || testIdAttrs.some((a) => e.hasAttribute(a));
      }
      return true;
    });
    // keep DOM order
    els.sort((a, b) => {
      const pos = a.compareDocumentPosition(b);
      if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
      if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1;
      return 0;
    });
    return els;
  }

  /* ---------- recommendation ---------- */

  function pickRecommended(locators, priority) {
    // priority: array of kinds in preferred order.
    const order = priority || ["role", "label", "placeholder", "text", "testid", "css", "xpath"];
    // Prefer unique (count===1) locators following the order.
    for (const kind of order) {
      const uniq = locators.find((l) => matchKind(l.kind, kind) && l.count === 1);
      if (uniq) return uniq;
    }
    // fallback: first unique of any kind by rank
    const anyUnique = locators.filter((l) => l.count === 1).sort((a, b) => a.rank - b.rank)[0];
    if (anyUnique) return anyUnique;
    // fallback: best-ranked existing
    return locators.slice().sort((a, b) => a.rank - b.rank)[0];
  }

  function matchKind(kind, target) {
    if (target === "role") return kind === "role" || kind === "role-any";
    if (target === "testid") return kind === "testid" || kind === "testid-attr";
    return kind === target;
  }

  /* ---------- element category (friendly type) ---------- */

  // Returns { key, label } used for the UI filter chips.
  function categoryOf(el, role, accName) {
    const tag = el.tagName.toLowerCase();
    const type = (el.getAttribute("type") || "").toLowerCase();
    const hay = (
      (el.getAttribute("id") || "") + " " +
      (el.getAttribute("name") || "") + " " +
      (el.getAttribute("placeholder") || "") + " " +
      (el.getAttribute("aria-label") || "") + " " +
      (el.getAttribute("class") || "") + " " +
      (el.getAttribute("role") || "")
    ).toLowerCase();

    // Calendar / date pickers (native + common custom widgets)
    if (tag === "input" && ["date", "datetime-local", "month", "week", "time"].includes(type))
      return { key: "calendar", label: "Calendar / Date" };
    if (/datepicker|calendar|\bdate\b|datefield|day-?picker/.test(hay) &&
        (tag === "input" || role === "textbox" || el.hasAttribute("aria-haspopup")))
      return { key: "calendar", label: "Calendar / Date" };
    if (["grid", "gridcell", "rowheader"].includes(role) && /calendar|date/.test(hay))
      return { key: "calendar", label: "Calendar / Date" };

    // Search
    if (type === "search" || role === "searchbox")
      return { key: "search", label: "Search" };
    if ((role === "textbox" || tag === "input") && /(^|[^a-z])search([^a-z]|$)|query|find/.test(hay))
      return { key: "search", label: "Search" };

    // Combobox / dropdown / select
    if (role === "combobox" || tag === "select" || /dropdown|combobox|autocomplete|typeahead|\bselect\b/.test(hay))
      return { key: "combobox", label: "Combobox / Dropdown" };
    if (role === "listbox") return { key: "listbox", label: "Listbox" };

    // Text inputs / textareas
    if (role === "textbox" || tag === "textarea") return { key: "textbox", label: "Text box" };
    if (tag === "input" && ["text", "email", "tel", "url", "password", ""].includes(type))
      return { key: "textbox", label: "Text box" };

    // Native controls by role/type
    if (role === "checkbox" || type === "checkbox") return { key: "checkbox", label: "Checkbox" };
    if (role === "radio" || type === "radio") return { key: "radio", label: "Radio" };
    if (role === "slider" || type === "range") return { key: "slider", label: "Slider" };
    if (role === "spinbutton" || type === "number") return { key: "spinbutton", label: "Number / Spinner" };
    if (type === "file") return { key: "file", label: "File upload" };
    if (type === "color") return { key: "color", label: "Color picker" };

    if (role === "button" || tag === "button" || tag === "summary" ||
        (tag === "input" && ["button", "submit", "reset", "image"].includes(type)))
      return { key: "button", label: "Button" };
    if (role === "link" || (tag === "a" && el.hasAttribute("href")))
      return { key: "link", label: "Link" };
    if (role === "tab") return { key: "tab", label: "Tab" };
    if (role === "menuitem" || role === "menuitemcheckbox" || role === "menuitemradio")
      return { key: "menuitem", label: "Menu item" };
    if (role === "option" || tag === "option") return { key: "option", label: "Option" };
    if (role === "switch") return { key: "switch", label: "Toggle / Switch" };
    if (role === "heading" || /^h[1-6]$/.test(tag)) return { key: "heading", label: "Heading" };
    if (role === "img" || tag === "img") return { key: "image", label: "Image" };
    if (role === "listitem" || tag === "li") return { key: "listitem", label: "List item" };

    return { key: "other", label: role ? role.charAt(0).toUpperCase() + role.slice(1) : "Other" };
  }

  /* ---------- describe element ---------- */

  function describe(el, accName, role) {
    const tag = el.tagName.toLowerCase();
    const type = el.getAttribute("type");
    let base = tag;
    if (type) base += `[${type}]`;
    let label = accName.name ? `"${accName.name}"` : "";
    let kind = role ? role : tag;
    return { tag: base, kind, name: accName.name, elementName: `${kind}${label ? " " + label : ""}` };
  }

  /* ---------- main analyze ---------- */

  function analyze(html, options) {
    options = options || {};
    const testIdAttrs =
      options.testIdAttrs && options.testIdAttrs.length ? options.testIdAttrs : DEFAULT_TESTID_ATTRS.slice();
    const priority = options.priority;
    const includeHeadings = !!options.includeHeadings;

    const parser = new DOMParser();
    const doc = parser.parseFromString(html, "text/html");

    const els = collectElements(doc, testIdAttrs, includeHeadings);
    const results = [];
    let i = 0;
    for (const el of els) {
      const role = computeRole(el);
      const accName = accessibleName(doc, el);
      const built = buildLocators(doc, el, accName, role, testIdAttrs);
      const recommended = pickRecommended(built.locators, priority);
      const info = describe(el, accName, role);
      const category = categoryOf(el, role, accName);
      results.push({
        index: ++i,
        tag: info.tag,
        role: role || "",
        category: category.key,
        categoryLabel: category.label,
        name: accName.name,
        nameSource: accName.source || "",
        elementName: info.elementName,
        attributes: collectAttrs(el, testIdAttrs),
        recommended,
        locators: built.locators,
        css: built.css,
        xpath: built.xpath.xpath,
        xpathUnique: built.xpath.unique,
        outerHTMLPreview: previewOuter(el),
      });
    }
    return { results, count: results.length, testIdAttrs };
  }

  function collectAttrs(el, testIdAttrs) {
    const out = {};
    ["id", "name", "type", "class", "placeholder", "aria-label", "role", "href", "value", "title"].forEach((a) => {
      const v = el.getAttribute(a);
      if (v != null && v !== "") out[a] = v;
    });
    testIdAttrs.forEach((a) => {
      const v = el.getAttribute(a);
      if (v != null && v !== "") out[a] = v;
    });
    return out;
  }

  function previewOuter(el) {
    let s = el.outerHTML || "";
    if (s.length > 220) s = s.slice(0, 220) + "…";
    return s;
  }

  /* ---------- exporters ---------- */

  function toPascal(str) {
    const s = normSpace(str).replace(/[^a-zA-Z0-9 ]/g, " ");
    const parts = s.split(/\s+/).filter(Boolean);
    if (!parts.length) return "Element";
    return parts.map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join("");
  }

  function toCamel(str) {
    const p = toPascal(str);
    return p.charAt(0).toLowerCase() + p.slice(1);
  }

  function uniqueNames(results) {
    const seen = {};
    return results.map((r) => {
      let base = toCamel((r.role ? r.role + " " : "") + (r.name || r.tag));
      if (!base) base = "element";
      if (seen[base] == null) {
        seen[base] = 0;
        return base;
      }
      seen[base] += 1;
      return base + seen[base];
    });
  }

  function exportPageObject(analysis, className) {
    className = className || "GeneratedPage";
    const { results } = analysis;
    const names = uniqueNames(results);
    let out = "";
    out += "import { type Page, type Locator } from '@playwright/test';\n\n";
    out += "export class " + className + " {\n";
    out += "  readonly page: Page;\n";
    results.forEach((r, i) => {
      out += `  readonly ${names[i]}: Locator;\n`;
    });
    out += "\n  constructor(page: Page) {\n";
    out += "    this.page = page;\n";
    results.forEach((r, i) => {
      out += `    this.${names[i]} = page.${r.recommended.ts};` +
        `${describeComment(r)}\n`;
    });
    out += "  }\n";
    out += "}\n";
    return out;
  }

  function describeComment(r) {
    const c = r.recommended.count;
    const uniq = c === 1 ? "unique" : c > 1 ? c + " matches — refine" : "no match";
    return ` // ${r.elementName} [${uniq}]`;
  }

  function exportLocatorConsts(analysis) {
    const { results } = analysis;
    const names = uniqueNames(results);
    let out = "// Playwright locators — generated by Smart Locator Finder\n";
    out += "// Usage: const page = ...;  await locators.<name>.click();\n\n";
    results.forEach((r, i) => {
      out += `// ${r.elementName}\n`;
      out += `const ${names[i]} = page.${r.recommended.ts};\n`;
      const alts = r.locators
        .filter((l) => l !== r.recommended && l.count === 1)
        .slice(0, 2)
        .map((l) => "//   alt: page." + l.ts);
      if (alts.length) out += alts.join("\n") + "\n";
      out += "\n";
    });
    return out;
  }

  function exportMarkdown(analysis) {
    const { results } = analysis;
    let out = "# Smart Locator Finder — Playwright Locators\n\n";
    out += "> Recommended locator per element, following Playwright best-practice priority.\n\n";
    out += "| # | Element | Recommended (Playwright TS) | Unique? | Best XPath |\n";
    out += "|---|---------|------------------------------|---------|------------|\n";
    results.forEach((r) => {
      const uniq = r.recommended.count === 1 ? "✅" : r.recommended.count > 1 ? "⚠️ " + r.recommended.count : "❌";
      const md = (s) => String(s).replace(/\|/g, "\\|").replace(/\n/g, " ");
      out += `| ${r.index} | ${md(r.elementName)} | \`page.${md(r.recommended.ts)}\` | ${uniq} | \`${md(r.xpath)}\` |\n`;
    });
    out += "\n---\n\n## Full locator options per element\n\n";
    results.forEach((r) => {
      out += `### ${r.index}. ${r.elementName}\n\n`;
      out += "```html\n" + r.outerHTMLPreview + "\n```\n\n";
      r.locators.forEach((l) => {
        const uniq = l.count === 1 ? "unique" : l.count > 1 ? l.count + " matches" : "no match";
        out += `- **${l.label}** (${uniq}): \`page.${l.ts}\`\n`;
      });
      out += "\n";
    });
    return out;
  }

  global.LocatorEngine = {
    analyze,
    exportPageObject,
    exportLocatorConsts,
    exportMarkdown,
    DEFAULT_TESTID_ATTRS,
  };
})(window);
