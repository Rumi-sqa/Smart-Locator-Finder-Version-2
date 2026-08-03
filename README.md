# Smart Locator Finder

A Chrome extension that turns any pasted HTML/DOM into **accurate Playwright TypeScript locators** and a **verified best XPath** — ready to hand straight to Claude Code for building automation scripts.

## What it does

Paste the `outerHTML` of a form, a section, or a whole page. For every interactive element it produces:

- The **recommended** Playwright locator following the official best-practice priority: `getByRole` → `getByLabel` → `getByPlaceholder` → `getByText` → `getByTestId` → CSS → XPath.
- **Every alternative** locator, each with a **uniqueness badge** (`unique` / `2×` / `no match`) computed against your pasted DOM — so you instantly see which selectors are safe.
- A **best XPath**, auto-selected from the most stable attribute available (`id`, `data-testid`, `name`, `aria-label`, text…) and verified to match exactly one node.
- **Filter by element type** — one-click chips for Text box, Combobox / Dropdown, Calendar / Date, Search, Checkbox, Radio, Button, Link, etc. (auto-generated from what's in your HTML, with counts). Combine multiple chips, plus a **Working only** toggle that hides anything whose recommended locator doesn't uniquely resolve.
- One-click **"Copy for Claude Code"** exports: a ready-to-use **Page Object class (.ts)**, plain **locator consts (.ts)**, or a **Markdown report**.

Every locator is validated against a real DOM (uniqueness counting matches how Playwright resolves selectors), so what you copy actually works.

## Install (load unpacked)

1. Unzip this folder somewhere permanent.
2. Open Chrome and go to `chrome://extensions`.
3. Turn on **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the `smart-locator-finder` folder.
5. Click the Smart Locator Finder icon in the toolbar — the tool opens in a new tab.

## How to use

1. In Chrome DevTools, right-click the element/form → **Copy → Copy element** (or Copy outerHTML). For a whole page section, copy the container.
2. Paste it into the box and press **Find Locators** (or `Ctrl/Cmd + Enter`).
3. Click any row to expand and see all locator options; use the copy buttons.
4. Hit **Copy for Claude Code → Page Object class** and paste it into Claude Code with a prompt like *"Use this Page Object to write a Playwright test that fills the form and submits."*

## Options

- **Test-ID attribute** — defaults to `data-testid` (plus common variants `data-test`, `data-cy`, `data-qa`, `data-automation-id`). Switch to `id` or a custom attribute.
- **Locator priority** — Playwright best-practice (default), Test-ID first, or XPath/CSS focused.
- **Include headings & text elements** — adds non-interactive elements for context.

## Notes

- Everything runs locally in your browser. Nothing is uploaded anywhere.
- Uniqueness is measured within the HTML you paste — paste enough surrounding context for the counts to reflect the real page.

## License & copyright

© 2026 **Shawkat Imran Rumi**. All Rights Reserved.

This is **proprietary software** — see [`LICENSE.txt`](LICENSE.txt). You may
use it, but you may **not** copy, modify for redistribution, rebrand, resell,
or publish it as your own. Your team is explicitly permitted to use it
internally. See [`PRIVACY.md`](PRIVACY.md) for the privacy policy and
[`PUBLISHING.md`](PUBLISHING.md) for how to publish it to the Chrome Web Store
and GitHub.

Contact: shawkat.imran.sqa@gmail.com
