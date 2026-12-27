(() => {
  "use strict";

  const clean = value => String(value || "").replace(/\s+/g, " ").trim();
  const numberFromText = value => {
    const digits = String(value || "").replace(/[^0-9]/g, "");
    return digits ? Number(digits) : null;
  };

  function playerName(row) {
    const selectors = [".name", ".player-name", ".playerName", ".item-name", ".entityContainer .name"];
    for (const selector of selectors) {
      const value = clean(row.querySelector(selector)?.textContent);
      if (value.length >= 2 && value.length <= 60 && !/^[\d.,\s]+$/.test(value)) return value;
    }
    for (const el of row.querySelectorAll('[class*="name" i]')) {
      if (el.children.length) continue;
      const value = clean(el.textContent);
      if (value.length >= 2 && value.length <= 60 && !/^[\d.,\s]+$/.test(value)) return value;
    }
    return null;
  }

  function parseDuration(value) {
    const raw = clean(value).toLowerCase();
    if (!raw) return null;
    if (raw.startsWith("<") || raw.includes("moins de")) return 30;
    const match = raw.match(/(\d+)\s*(day|days|hour|hours|minute|min|minutes|second|sec|seconds|jour|jours|heure|heures|seconde|secondes)/i);
    if (!match) return null;
    const unit = match[2].toLowerCase();
    const factor = /^(day|days|jour|jours)/.test(unit) ? 86400
      : /^(hour|hours|heure|heures)/.test(unit) ? 3600
      : /^(minute|min|minutes)/.test(unit) ? 60 : 1;
    return Number(match[1]) * factor;
  }

  function readMaxBuy() {
    const container = document.querySelector(".search-prices");
    if (!container) return null;
    const label = [...container.querySelectorAll("*")].find(el => {
      if (el.children.length) return false;
      const text = clean(el.textContent).toLowerCase().replace(/:$/, "");
      return text.includes("buy now price") || text.includes("prix achat immédiat") || text.includes("prix achat immediat");
    });
    if (!label) return null;
    const inputs = [...container.querySelectorAll("input")].filter(input =>
      (label.compareDocumentPosition(input) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
    );
    return inputs.length >= 2 ? numberFromText(inputs[1].value) : null;
  }

  function readRows() {
    const rows = [];
    const diagnostics = { visibleRows: 0, withBuyNow: 0, withName: 0, withRating: 0, skippedWon: 0 };
    const now = Date.now();
    for (const row of document.querySelectorAll(".listFUTItem")) {
      diagnostics.visibleRows++;
      if (row.classList.contains("won")) { diagnostics.skippedWon++; continue; }
      const values = [...row.querySelectorAll(".auctionValue")];
      const buyNow = values.find(el => {
        const label = clean(el.querySelector(".label")?.textContent).toLowerCase();
        return label.includes("buy now") || label.includes("achat immédiat") || label.includes("achat immediat");
      });
      const price = numberFromText(buyNow?.querySelector(".value")?.textContent);
      if (!price || price <= 0) continue;
      diagnostics.withBuyNow++;

      const rating = numberFromText(row.querySelector(".rating")?.textContent);
      const name = playerName(row);
      if (name) diagnostics.withName++;
      if (rating && rating >= 40 && rating <= 99) diagnostics.withRating++;
      const timeValue = values.find(el => {
        const label = clean(el.querySelector(".label")?.textContent).toLowerCase();
        return label.includes("time remaining") || label.includes("temps restant");
      })?.querySelector(".value")?.textContent;
      const leftSec = parseDuration(timeValue);

      rows.push({
        name: name || "Inconnu",
        rating: rating && rating >= 40 && rating <= 99 ? rating : null,
        buyNow: price,
        leftSec,
        capturedAt: new Date(now).toISOString()
      });
    }
    return { rows, diagnostics };
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type !== "FC27_CAPTURE_VISIBLE_MARKET") return;
    try {
      const { rows, diagnostics } = readRows();
      sendResponse({
        ok: true,
        capturedAt: new Date().toISOString(),
        pageUrl: location.href,
        pageTitle: document.title,
        maxBuy: readMaxBuy(),
        rows,
        diagnostics,
        warning: "Capture des annonces visibles uniquement ; ce relevé n'est pas une garantie de disponibilité au moment de l'achat."
      });
    } catch (error) {
      sendResponse({ ok: false, error: String(error?.message || error) });
    }
    return true;
  });
})();