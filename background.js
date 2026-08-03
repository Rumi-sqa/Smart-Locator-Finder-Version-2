// Smart Locator Finder — background service worker (MV3)
// Opens the full tool page in a new tab when the toolbar icon is clicked.
// -------------------------------------------------------------------------
// Copyright (c) 2026 Shawkat Imran Rumi. All Rights Reserved.
// Proprietary and confidential. Licensed under the terms in LICENSE.txt.
// You may not copy, redistribute, rebrand, or publish this code as your own.
// Contact: shawkat.imran.sqa@gmail.com

const APP_URL = "app.html";

function openApp() {
  const url = chrome.runtime.getURL(APP_URL);
  // Focus an existing tab if the tool is already open, otherwise create one.
  chrome.tabs.query({}, (tabs) => {
    const existing = tabs.find((t) => t.url && t.url.startsWith(url));
    if (existing) {
      chrome.tabs.update(existing.id, { active: true });
      if (existing.windowId != null) {
        chrome.windows.update(existing.windowId, { focused: true });
      }
    } else {
      chrome.tabs.create({ url });
    }
  });
}

chrome.action.onClicked.addListener(openApp);

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "open-smart-locator-finder",
    title: "Open Smart Locator Finder",
    contexts: ["action"],
  });
});

chrome.contextMenus.onClicked.addListener((info) => {
  if (info.menuItemId === "open-smart-locator-finder") openApp();
});
