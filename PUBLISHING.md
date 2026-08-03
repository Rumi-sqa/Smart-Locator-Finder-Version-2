# Publishing & Protecting Smart Locator Finder

This guide covers three things:
1. Publishing to the **Chrome Web Store** (public use)
2. Publishing to a **public GitHub repo** (for your office team)
3. How your **copyright/license** protects the work

---

## Part 0 — Important reality check on "no one can clone it"

A Chrome extension ships as plain HTML/CSS/JavaScript. Once installed (or once
your GitHub repo is public), anyone technical can read the source. **No
technical measure fully prevents copying**, and Google's Chrome Web Store
policy actually *bans* obfuscated code — an obfuscated extension can be
rejected. So the protection here is **legal, not technical**:

- A clear **copyright notice** (`© 2026 Shawkat Imran Rumi. All Rights Reserved.`)
- A **proprietary LICENSE** (`LICENSE.txt`) that forbids copying, rebranding,
  redistributing, or republishing it as someone else's.

This is exactly how the vast majority of commercial software is protected. It
gives you the legal right to file a takedown (e.g. a DMCA notice) if someone
clones your extension and publishes it as their own. These files are already
included in the package.

---

## Part 1 — Publish to the Chrome Web Store

### 1.1 Register a developer account (one-time)
1. Go to the **Chrome Web Store Developer Dashboard**:
   https://chrome.google.com/webstore/devconsole
2. Sign in with the Google account you want to own the extension (use one you
   check often — the developer email **cannot be changed later**).
3. Accept the developer agreement and **pay the one-time US $5 registration
   fee**. This is a single lifetime payment that covers up to 20 extensions.

### 1.2 Prepare the upload package
- Upload the **ZIP** of the extension folder (the `smart-locator-finder.zip`
  provided). The ZIP must contain `manifest.json` at its top level.
- Before uploading, set your real repo URL in `manifest.json` → `homepage_url`
  (currently a placeholder).

### 1.3 Create the store listing
In the dashboard, click **Add new item**, upload the ZIP, then fill in:
- **Name:** Smart Locator Finder
- **Summary / description:** (you can reuse the text from `README.md`)
- **Category:** Developer Tools
- **Language**
- **Icon:** 128×128 (already in `icons/icon128.png`)
- **Screenshots:** at least one 1280×800 (or 640×400) PNG. Use the UI
  screenshots you already have, or take fresh ones.
- **Privacy:**
  - Add your **Privacy Policy URL** — host `PRIVACY.md` somewhere public
    (your GitHub repo's raw link works, e.g.
    `https://raw.githubusercontent.com/<you>/<repo>/main/PRIVACY.md`, or a
    GitHub Pages URL).
  - Fill the **Data usage** section: declare that you collect **no** user
    data (this extension doesn't).
  - Justify permissions: `contextMenus` is only used for the toolbar menu.

### 1.4 Submit for review
- Click **Submit for review**. Google reviews new extensions (often a few
  hours to a few business days).
- Once approved it goes live at a public URL you can share.

### Tips to pass review smoothly
- Do **not** minify/obfuscate the JS (this build is clean, readable source —
  keep it that way).
- Keep permissions minimal (this extension only uses `contextMenus`).
- Make sure the privacy disclosures match actual behavior (no data collected).

---

## Part 2 — Publish to a public GitHub repo (for your team)

From the extension folder on your computer:

```bash
# 1. Initialise the repo
git init
git add .
git commit -m "Smart Locator Finder v1.0.0 — initial release"

# 2. Create the repo on GitHub (via the website or GitHub CLI)
#    Then connect and push:
git branch -M main
git remote add origin https://github.com/<your-username>/smart-locator-finder.git
git push -u origin main
```

Your team installs it directly from the repo:
1. Download or clone the repo.
2. Open `chrome://extensions`, enable **Developer mode**.
3. Click **Load unpacked** → select the folder.

Because `LICENSE.txt` and the copyright headers are in the repo, the
proprietary terms travel with the code even though the repo is public. The
license explicitly allows your team's internal use while forbidding outside
parties from cloning or republishing it.

### Recommended: add a version tag for releases
```bash
git tag -a v1.0.0 -m "v1.0.0"
git push origin v1.0.0
```

---

## Part 3 — How the copyright protects you (and how to enforce it)

Your rights are already established the moment you created the work — the
included files make them explicit and enforceable:

| File | Purpose |
|------|---------|
| `LICENSE.txt` | Proprietary "All Rights Reserved" terms — the core legal protection |
| `NOTICE.txt` | Short copyright/attribution summary |
| Source headers | `© 2026 Shawkat Imran Rumi` in every `.js`, `.css`, `.html` |
| Footer line | Visible `© 2026 Shawkat Imran Rumi — All rights reserved` in the UI |
| `PRIVACY.md` | Required by the Chrome Web Store |

If someone clones it and publishes it as their own:
1. **Gather evidence** — your GitHub commit history and the Web Store publish
   date establish that you published first.
2. **File a takedown** — Google accepts DMCA / IP complaints against
   infringing extensions via the Chrome Web Store, and GitHub accepts DMCA
   notices for infringing repos.
3. Because your name, license, and dated history are baked into the code, you
   have a strong, documented ownership claim.

### Optional stronger steps
- **Register the copyright** with your national copyright office (e.g. the
  Copyright Office of Bangladesh, or the US Copyright Office). Registration is
  not required for protection but strengthens legal enforcement.
- **Trademark the name** "Smart Locator Finder" if you want brand protection
  for the name itself.
- Keep the code **non-obfuscated but clearly marked** — the visible copyright
  notices are what make infringement obvious and takedowns easy.

---

*Copyright (c) 2026 Shawkat Imran Rumi. All Rights Reserved.*
