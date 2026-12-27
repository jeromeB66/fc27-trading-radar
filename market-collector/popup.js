"use strict";

const $ = id => document.getElementById(id);
const STORAGE_KEY = "fc27_market_captures_v1";

async function getCaptures() {
  const data = await chrome.storage.local.get(STORAGE_KEY);
  return Array.isArray(data[STORAGE_KEY]) ? data[STORAGE_KEY] : [];
}

async function refreshCount() {
  const captures = await getCaptures();
  const count = captures.reduce((sum, capture) => sum + (capture.rows?.length || 0), 0);
  $("count").textContent = count.toLocaleString("fr-FR") + (count > 1 ? " annonces capturées" : " annonce capturée");
  $("export").disabled = captures.length === 0;
  $("clear").disabled = captures.length === 0;
  return captures;
}

$("capture").addEventListener("click", async () => {
  $("capture").disabled = true;
  $("status").textContent = "Lecture de la page EA…";
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !tab.url?.startsWith("https://www.ea.com/ea-sports-fc/ultimate-team/web-app/")) {
      throw new Error("Ouvre d'abord le marché des transferts EA FC 27 dans cet onglet.");
    }
    const result = await chrome.tabs.sendMessage(tab.id, { type: "FC27_CAPTURE_VISIBLE_MARKET" });
    if (!result?.ok) throw new Error(result?.error || "La capture a échoué.");
    if (!result.rows?.length) throw new Error("Aucune annonce Buy Now détectée. Lance une recherche et vérifie que les résultats sont affichés.");
    const captures = await getCaptures();
    captures.push({
      schema: "fc27-market-capture-v1",
      capturedAt: result.capturedAt,
      pageUrl: result.pageUrl,
      maxBuy: result.maxBuy ?? null,
      rows: result.rows
    });
    await chrome.storage.local.set({ [STORAGE_KEY]: captures.slice(-500) });
    await refreshCount();
    $("status").textContent = result.rows.length + " annonces enregistrées · plafond Max Buy : " + (result.maxBuy ? result.maxBuy.toLocaleString("fr-FR") : "non détecté") + ". Capture horodatée.";
  } catch (error) {
    $("status").textContent = String(error?.message || error);
  } finally {
    $("capture").disabled = false;
  }
});

$("export").addEventListener("click", async () => {
  const captures = await getCaptures();
  if (!captures.length) return;
  const payload = {
    schema: "fc27-market-captures-v1",
    exportedAt: new Date().toISOString(),
    captureCount: captures.length,
    listingCount: captures.reduce((sum, c) => sum + (c.rows?.length || 0), 0),
    captures
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "fc27-market-captures-" + new Date().toISOString().replace(/[:.]/g, "-") + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  $("status").textContent = "Export JSON préparé.";
});

$("clear").addEventListener("click", async () => {
  if (!confirm("Effacer toutes les captures enregistrées sur cet appareil ?")) return;
  await chrome.storage.local.remove(STORAGE_KEY);
  await refreshCount();
  $("status").textContent = "Captures locales effacées.";
});

refreshCount().catch(error => $("status").textContent = String(error));
