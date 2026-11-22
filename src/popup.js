const DEFAULTS = {
  widgetEnabled: true,
  useCookies: true,
  regionPref: "auto",
  worldInput: ""
};

const widgetEnabledEl = document.getElementById("widgetEnabled");
const useCookiesEl = document.getElementById("useCookies");
const regionRadios = document.querySelectorAll('input[name="region"]');
const worldInputEl = document.getElementById("worldInput");
const statusEl = document.getElementById("status");
let savedTimer = 0;

function showSaved() {
  statusEl.classList.add("show");
  clearTimeout(savedTimer);
  savedTimer = setTimeout(() => statusEl.classList.remove("show"), 1200);
}

chrome.storage.local.get(DEFAULTS, (stored) => {
  widgetEnabledEl.checked = Boolean(stored.widgetEnabled);
  useCookiesEl.checked = Boolean(stored.useCookies);
  const region = stored.regionPref || "auto";
  regionRadios.forEach((r) => (r.checked = r.value === region));
  worldInputEl.value = stored.worldInput || "";
});

function saveSettings() {
  const region = [...regionRadios].find((r) => r.checked)?.value || "auto";
  chrome.storage.local.set(
    {
      widgetEnabled: widgetEnabledEl.checked,
      useCookies: useCookiesEl.checked,
      regionPref: region,
      worldInput: worldInputEl.value.trim()
    },
    showSaved
  );
}

widgetEnabledEl.addEventListener("change", saveSettings);
useCookiesEl.addEventListener("change", saveSettings);
regionRadios.forEach((r) => r.addEventListener("change", saveSettings));
worldInputEl.addEventListener("change", saveSettings);
