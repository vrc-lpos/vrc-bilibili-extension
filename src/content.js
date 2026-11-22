(() => {
  if (window.__vrcBiliResolverInjected) return;
  window.__vrcBiliResolverInjected = true;

  const BLOCKED_DOMAINS = ["v.qq.com", "qq.com", "iqiyi.com", "iq.com"];
  if (BLOCKED_DOMAINS.some((d) => location.hostname === d || location.hostname.endsWith(`.${d}`))) return;

  const { ICONS, CSS, detectTheme, themeCss } = globalThis.__VRC_UI;
  const theme = detectTheme();
  const BRAND_ICON_URL = chrome.runtime.getURL("assets/icon-128.png");
  const isBilibili = /(^|\.)bilibili\.com$/i.test(location.hostname);

  const QUALITIES = [
    { qn: 80, label: "1080P" },
    { qn: 64, label: "720P" },
    { qn: 32, label: "480P" }
  ];
  const QUALITY_LABELS = { 80: "1080P", 64: "720P", 32: "480P", 16: "360P" };
  const TRUST = {
    global: { text: "VRC 全局信任", cls: "ok" },
    world: { text: "世界白名单", cls: "ok" },
    unlisted: { text: "未列入白名单", cls: "warn" }
  };
  const REGION_LABELS = { domestic: "国内", apac: "亚太", international: "海外", upstream: "上游", unknown: "上游", generic: "嗅探" };

  const PINNED_WORLDS = [
    { worldId: "wrld_61e374f5-a05f-44a9-80ff-6b845923dcd3", worldName: "［CN］ 中文新手教程 ［Tutorial］" },
    { worldId: "wrld_30251b70-8af3-4280-9d46-143e926da217", worldName: "咖啡厅v1․31" },
    { worldId: "wrld_29e92dbd-b1fa-479a-a53d-1f312cb54570", worldName: "孤" },
    { worldId: "wrld_633f8fbf-6d1f-48ff-b496-3aab01c58616", worldName: "后海KTV" },
    { worldId: "wrld_6a6b7552-d353-460f-8d3f-dd7d202096a7", worldName: "拾光KTV · Timeglow KTV" },
    { worldId: "wrld_a809a410-cfc0-4d2c-b00a-09d1f1c44b78", worldName: "暖夜KTV · Amber Night KTV" },
    { worldId: "wrld_4e7bc01b-98a2-4001-acb0-d0a54d9d583f", worldName: "台北纯K（装修中）" },
    { worldId: "wrld_4db986e1-9743-431a-9aef-ac57da20ece7", worldName: "Half Asleep Cinema" }
  ];

  const state = {
    expanded: false,
    justOpened: false,
    justClosed: false,
    closing: false,
    loading: false,
    videoRef: null,
    genericDetected: false,
    result: null,
    selectedUrl: "",
    cdnFilter: "all",
    error: "",
    worldDraft: "",
    worldHistory: [],
    copied: false,
    settings: {
      widgetEnabled: true,
      regionPref: "auto",
      useCookies: true,
      worldInput: "",
      preferredQn: 80,
      posRight: 24,
      posBottom: 160
    }
  };

  let hostEl, shadow, rootEl, wrapEl, toastEl;
  let toastTimer = 0, copiedTimer = 0, qnDebounceTimer = 0, pollTimer = 0, resolveSeq = 0, lastHref = "";
  const resultCache = new Map();

  const icon = (name) => `<span class="ic">${ICONS[name]}</span>`;
  const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const cacheKey = (ref, qn) => (ref ? `${ref.bvid || `av${ref.aid}`}|P${ref.page}|${qn}` : "");
  const formatSize = (b) => (b ? `${(b / 1048576).toFixed(1)} MB` : "");
  const latencyLevel = (c) => (!c.ok ? 0 : c.latencyMs < 350 ? 3 : c.latencyMs < 900 ? 2 : 1);

  function formatDuration(secs) {
    const s = Math.max(0, Math.floor(secs || 0));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = String(s % 60).padStart(2, "0");
    return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
  }

  function isContextValid() {
    try { return Boolean(chrome?.runtime?.id); } catch { return false; }
  }

  function safeStorageSet(obj) {
    if (!isContextValid()) return;
    try { chrome.storage.local.set(obj); } catch {}
  }

  function safeSendMessage(msg, cb) {
    if (!isContextValid()) return cb?.({ ok: false, error: "扩展已重新加载，请刷新当前页面后再试" });
    try {
      chrome.runtime.sendMessage(msg, (resp) => {
        cb?.(chrome.runtime.lastError ? { ok: false, error: chrome.runtime.lastError.message } : resp);
      });
    } catch {
      cb?.({ ok: false, error: "扩展已重新加载，请刷新当前页面后再试" });
    }
  }

  async function copyText(text) {
    if (!text) return false;
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const ta = Object.assign(document.createElement("textarea"), { value: text });
      ta.style.cssText = "position:fixed;opacity:0;";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    }
  }

  function showToast(text) {
    if (!toastEl) return;
    toastEl.innerHTML = `${icon("check")}<span>${esc(text)}</span>`;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 1600);
  }

  function parseVideoRef(href) {
    if (!isBilibili) return null;
    try {
      const url = new URL(href);
      const bv = url.pathname.match(/\/(BV[0-9A-Za-z]{10})/i)?.[1] ||
        (/^BV[0-9A-Za-z]{10}$/i.test(url.searchParams.get("bvid") || "") ? url.searchParams.get("bvid") : "");
      const aid = url.pathname.match(/\/av(\d+)/i)?.[1] || "";
      return bv || aid ? { bvid: bv, aid, page: Math.max(1, parseInt(url.searchParams.get("p") || "1", 10) || 1) } : null;
    } catch {
      return null;
    }
  }

  function getActiveVideoUrls() {
    const vw = window.innerWidth, vh = window.innerHeight;
    const active = [];
    for (const v of document.querySelectorAll("video")) {
      const src = v.currentSrc || v.src || "";
      if (!/^https?:\/\//i.test(src)) continue;
      const r = v.getBoundingClientRect();
      const visible = r.width > 120 && r.height > 120 && r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw;
      if (visible || !v.paused) active.push({ url: src, playing: !v.paused && visible });
    }
    return active.sort((a, b) => Number(b.playing) - Number(a.playing)).map((a) => a.url);
  }

  function scanDomMedia() {
    const urls = new Set();
    for (const el of document.querySelectorAll("video, source")) {
      const src = el.currentSrc || el.src || el.getAttribute("src") || "";
      if (/^https?:\/\//i.test(src)) urls.add(src);
    }
    try {
      for (const e of performance.getEntriesByType("resource") || []) {
        if (/^https?:\/\//i.test(e.name || "") && /\.(m3u8|mp4|webm|flv|mov|mkv)$/i.test(e.name.split("?")[0])) {
          urls.add(e.name);
        }
      }
    } catch {}
    return [...urls];
  }

  function syncColorScheme() {
    if (!hostEl) return;
    const html = document.documentElement;
    let dark = html.classList.contains("dark") || html.dataset.theme === "dark";
    if (!dark) {
      const m = getComputedStyle(document.body || html).backgroundColor.match(/\d+/g);
      if (m && m.length >= 3 && (m[0] * 299 + m[1] * 587 + m[2] * 114) / 1000 < 90) dark = true;
    }
    if (!dark) dark = window.matchMedia?.("(prefers-color-scheme: dark)")?.matches || false;
    hostEl.dataset.dark = dark ? "1" : "0";
  }

  function applyPosition() {
    if (!hostEl) return;
    hostEl.style.right = `${state.settings.posRight}px`;
    hostEl.style.bottom = `${state.settings.posBottom}px`;
    const maxh = Math.max(380, window.innerHeight - state.settings.posBottom - 20);
    hostEl.style.setProperty("--vr-maxh", `${Math.min(560, maxh)}px`);
  }

  function createShadowWidget() {
    if (hostEl) return;
    hostEl = document.createElement("div");
    hostEl.id = "vrc-resolver-host";
    hostEl.style.cssText = "position:fixed;z-index:2147483640;";
    applyPosition();
    syncColorScheme();

    shadow = hostEl.attachShadow({ mode: "open" });
    shadow.innerHTML = `
      <style>${themeCss(theme)}${CSS}</style>
      <div class="wrap collapsed" data-platform="${theme.id}">
        <div id="root"></div>
        <div class="toast" role="status" aria-live="polite"></div>
      </div>`;
    wrapEl = shadow.querySelector(".wrap");
    rootEl = shadow.querySelector("#root");
    toastEl = shadow.querySelector(".toast");
    document.documentElement.appendChild(hostEl);
    attachInteractions();

    new MutationObserver(syncColorScheme).observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });
    window.matchMedia?.("(prefers-color-scheme: dark)")?.addEventListener?.("change", syncColorScheme);
  }

  function attachInteractions() {
    let dragging = false, moved = false, sx = 0, sy = 0, sr = 0, sb = 0;

    shadow.addEventListener("mousedown", (e) => {
      const handle = e.button === 0 && e.target.closest("[data-drag-handle]");
      if (!handle || (!handle.classList.contains("launcher") && e.target.closest("button, input"))) return;
      dragging = true;
      moved = false;
      sx = e.clientX; sy = e.clientY;
      sr = state.settings.posRight; sb = state.settings.posBottom;
    });

    window.addEventListener("mousemove", (e) => {
      if (!dragging) return;
      const dx = sx - e.clientX, dy = sy - e.clientY;
      if (!moved && Math.abs(dx) < 4 && Math.abs(dy) < 4) return;
      moved = true;
      state.settings.posRight = Math.max(8, Math.min(window.innerWidth - 60, sr + dx));
      state.settings.posBottom = Math.max(8, Math.min(window.innerHeight - 60, sb + dy));
      applyPosition();
    });

    window.addEventListener("mouseup", () => {
      if (!dragging) return;
      dragging = false;
      if (moved) safeStorageSet({ posRight: state.settings.posRight, posBottom: state.settings.posBottom });
    });

    window.addEventListener("resize", applyPosition);
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && state.expanded && !state.closing) closePanelSmoothly();
    });

    shadow.addEventListener("click", (e) => {
      if (moved) { moved = false; e.stopPropagation(); return; }
      const el = e.target.closest("[data-action]");
      if (el) ACTIONS[el.dataset.action]?.(el, e);
    }, true);

    shadow.addEventListener("input", (e) => {
      if (e.target.id === "vrc-world-input") {
        state.worldDraft = e.target.value;
        render();
      }
    });

    shadow.addEventListener("keydown", (e) => {
      if (e.target.id === "vrc-world-input" && e.key === "Enter") {
        e.preventDefault();
        submitWorld();
      }
      e.stopPropagation();
    });
  }

  function recordWorldHistory(worldInfo) {
    if (!worldInfo?.worldId) return;
    const entry = { worldId: worldInfo.worldId, worldName: worldInfo.worldName || worldInfo.worldId, updatedAt: Date.now() };
    state.worldHistory = [entry, ...state.worldHistory.filter((w) => w.worldId !== entry.worldId)].slice(0, 30);
    safeStorageSet({ worldHistory: state.worldHistory });
  }

  function closePanelSmoothly() {
    if (!state.expanded || state.closing) return;
    const panelEl = shadow?.querySelector(".panel");
    if (!panelEl) { state.expanded = false; render(); return; }
    state.closing = true;
    panelEl.classList.remove("enter");
    panelEl.classList.add("leave");
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      state.closing = false;
      state.expanded = false;
      state.justClosed = true;
      render();
    };
    panelEl.addEventListener("animationend", finish, { once: true });
    setTimeout(finish, 230);
  }

  function triggerResolve({ force = false, keepResult = false } = {}) {
    if (isBilibili && !state.videoRef) {
      state.error = "当前页面未检测到 BV / av 视频号";
      return render();
    }

    const qn = state.settings.preferredQn;
    const key = cacheKey(state.videoRef, qn);
    if (isBilibili && !force && resultCache.has(key)) {
      const cached = resultCache.get(key);
      Object.assign(state, { loading: false, error: "", result: cached, selectedUrl: cached.recommended?.url || cached.candidates?.[0]?.url || "" });
      return render();
    }

    const seq = ++resolveSeq;
    state.loading = true;
    state.error = "";
    if (!keepResult && !state.result) state.result = null;
    render();

    const msg = isBilibili
      ? {
          type: "RESOLVE_BILIBILI",
          payload: {
            bvid: state.videoRef.bvid, aid: state.videoRef.aid, page: state.videoRef.page,
            qn, useCookies: state.settings.useCookies, regionPref: state.settings.regionPref, worldInput: state.settings.worldInput
          }
        }
      : {
          type: "RESOLVE_GENERIC",
          payload: { domUrls: scanDomMedia(), priorityUrls: getActiveVideoUrls(), worldInput: state.settings.worldInput, pageTitle: document.title, pageUrl: location.href }
        };

    safeSendMessage(msg, (resp) => {
      if (seq !== resolveSeq) return;
      state.loading = false;
      if (!resp?.ok) {
        state.error = resp?.error || "解析失败，请稍后重试";
      } else {
        if (isBilibili) resultCache.set(key, resp.data);
        state.result = resp.data;
        state.selectedUrl = resp.data.recommended?.url || resp.data.candidates?.[0]?.url || "";
        if (resp.data.worldInfo) recordWorldHistory(resp.data.worldInfo);
      }
      render();
    });
  }

  function checkWorldForCurrentCandidates(worldInput) {
    if (!state.result) return;
    safeSendMessage({ type: "CHECK_VRC_WORLD", payload: { worldInput, hosts: state.result.candidates.map((c) => c.host) } }, (resp) => {
      if (!state.result) return;
      if (resp?.ok) {
        const worldInfo = { worldId: resp.data.worldId, worldName: resp.data.worldName };
        state.result.worldInfo = worldInfo;
        state.result.whitelistError = null;
        state.result.candidates = state.result.candidates.map((c) => ({ ...c, vrcTrust: resp.data.trustMap[c.host] || "unlisted" }));
        recordWorldHistory(worldInfo);
      } else {
        state.result.whitelistError = resp?.error || "世界白名单查询失败";
      }
      render();
    });
  }

  function submitWorld() {
    const val = (state.worldDraft || "").trim();
    state.settings.worldInput = val;
    safeStorageSet({ worldInput: val });
    if (!val) {
      if (state.result) {
        Object.assign(state.result, {
          worldInfo: null,
          whitelistError: null,
          candidates: state.result.candidates.map((c) => ({ ...c, vrcTrust: "unchecked" }))
        });
      }
      return render();
    }
    state.result ? checkWorldForCurrentCandidates(val) : triggerResolve();
  }

  const ACTIONS = {
    toggle: () => {
      if (state.closing) return;
      syncColorScheme();
      state.expanded = true;
      state.justOpened = true;
      render();
      if (!state.result && !state.loading) triggerResolve();
    },
    close: closePanelSmoothly,
    resolve: () => {
      clearTimeout(qnDebounceTimer);
      triggerResolve({ force: true });
    },
    "set-qn": (el) => {
      const qn = Number(el.dataset.qn);
      if (qn === state.settings.preferredQn) return;
      state.settings.preferredQn = qn;
      safeStorageSet({ preferredQn: qn });
      clearTimeout(qnDebounceTimer);
      const cached = resultCache.get(cacheKey(state.videoRef, qn));
      if (cached) {
        resolveSeq++;
        Object.assign(state, { loading: false, error: "", result: cached, selectedUrl: cached.recommended?.url || cached.candidates?.[0]?.url || "" });
        return render();
      }
      render();
      if (state.result || state.loading) qnDebounceTimer = setTimeout(() => triggerResolve({ keepResult: true }), 350);
    },
    "copy-selected": async () => {
      if (!(await copyText(state.selectedUrl))) return;
      state.copied = true;
      render();
      showToast("已复制，粘贴到 VRChat 播放器即可");
      clearTimeout(copiedTimer);
      copiedTimer = setTimeout(() => { state.copied = false; render(); }, 1800);
    },
    "select-cdn": async (el) => {
      if (!el.dataset.url) return;
      state.selectedUrl = el.dataset.url;
      render();
      if (await copyText(el.dataset.url)) showToast("已切换节点并复制直链");
    },
    "set-cdn-filter": (el) => {
      const fid = el.dataset.filter || "all";
      if (fid !== state.cdnFilter) { state.cdnFilter = fid; render(); }
    },
    "check-world": submitWorld,
    "pick-world": (el) => {
      const wid = el.dataset.worldId;
      if (!wid) return;
      state.worldDraft = wid;
      state.settings.worldInput = wid;
      safeStorageSet({ worldInput: wid });
      state.result ? checkWorldForCurrentCandidates(wid) : triggerResolve();
    },
    "del-world": (el, e) => {
      e.stopPropagation();
      if (!el.dataset.worldId) return;
      state.worldHistory = state.worldHistory.filter((w) => w.worldId !== el.dataset.worldId);
      safeStorageSet({ worldHistory: state.worldHistory });
      render();
    }
  };

  function renderLauncher() {
    const pop = state.justClosed ? " pop-in" : "";
    state.justClosed = false;
    return `
      <button class="launcher${pop}" data-drag-handle="1" data-action="toggle" title="VRC 直链解析（可拖动）">
        <img class="avatar-ic" src="${BRAND_ICON_URL}" alt="VRC" draggable="false" />
        <span class="lb">VRC</span>
      </button>`;
  }

  function renderVideo() {
    const r = state.result;
    const title = isBilibili
      ? r?.title || document.title.replace(/_哔哩哔哩_bilibili$/, "").trim()
      : r?.title || document.title.trim() || location.hostname;
    const tags = isBilibili
      ? [
          `<span class="tag mono brand">${esc(state.videoRef.bvid || `av${state.videoRef.aid}`)}</span>`,
          `<span class="tag">P${state.videoRef.page}${r?.part ? ` · ${esc(r.part)}` : ""}</span>`,
          r?.duration ? `<span class="tag">${formatDuration(r.duration)}</span>` : "",
          r?.author ? `<span class="tag">UP · ${esc(r.author)}</span>` : ""
        ]
      : [
          `<span class="tag mono brand">${esc(location.hostname)}</span>`,
          `<span class="tag">${r?.candidates?.length ? `已捕获 ${r.candidates.length} 条流` : "动态嗅探就绪"}</span>`
        ];
    return `<section><div class="video-title" title="${esc(title)}">${esc(title)}</div><div class="tags">${tags.join("")}</div></section>`;
  }

  function renderDirectCard() {
    const r = state.result;
    const sel = r.candidates.find((c) => c.url === state.selectedUrl) || r.recommended;
    const trust = sel && TRUST[sel.vrcTrust];
    const reqQn = r.requestedQn || state.settings.preferredQn;
    const qBadge =
      r.mode === "generic"
        ? `<span class="badge cloud">${esc(sel?.kind || "直链")}</span>`
        : r.quality === reqQn
          ? `<span class="badge cloud">当前画质: ${QUALITY_LABELS[r.quality] || `qn ${r.quality}`}</span>`
          : `<span class="badge warn" title="B站 html5 接口上限限制">选 ${QUALITY_LABELS[reqQn] || reqQn} · 实际 ${QUALITY_LABELS[r.quality] || r.quality}</span>`;

    const meta = [
      qBadge,
      r.sizeBytes ? `<span class="badge neutral">${formatSize(r.sizeBytes)}</span>` : "",
      sel ? `<span class="badge ${sel.ok ? "ok" : "err"}">${sel.ok ? `${sel.latencyMs} ms` : "不可用"}</span>` : "",
      trust ? `<span class="badge ${trust.cls}">${trust.text}</span>` : ""
    ].join("");

    const isPcAntiLeech = isBilibili && /(?:^|[?&])platform=pc(?:&|$)/i.test(state.selectedUrl);
    const warn =
      isPcAntiLeech
        ? `<div class="notice warn">${icon("alert")}<span>B 站番剧接口返回了带 Referer 防盗链的 platform=pc 链接，VRChat 播放器可能会 403 无法播放。</span></div>`
        : sel?.score < 0
          ? `<div class="notice warn">${icon("alert")}<span>${esc(sel.label)}：该流不是完整音画合一视频，VRChat 播放可能无声或黑屏。</span></div>`
          : sel?.vrcTrust === "unlisted"
            ? `<div class="notice warn">${icon("alert")}<span>该节点不在世界白名单中，公开房需开启 Allow Untrusted URLs。</span></div>`
            : "";

    return `
      <div class="card">
        <div class="card-hd"><span>推荐直链</span><span class="rec-meta">${meta}</span></div>
        <div class="card-bd">
          <div class="url" title="${esc(state.selectedUrl)}">${esc(state.selectedUrl)}</div>
          <button class="btn btn-accent${state.copied ? " done" : ""}" data-action="copy-selected">
            ${state.copied ? `${icon("check")}已复制` : `${icon("copy")}复制 VRC 直链`}
          </button>
          ${warn}
        </div>
      </div>`;
  }

  function renderCdnCard() {
    const r = state.result;
    const filters = [{ id: "all", label: "全部" }];
    for (const reg of new Set(r.candidates.map((c) => c.region).filter((x) => x && x !== "generic" && x !== "unknown"))) {
      filters.push({ id: `region:${reg}`, label: REGION_LABELS[reg] || reg });
    }
    for (const kind of new Set(r.candidates.map((c) => c.kind).filter(Boolean))) {
      filters.push({ id: `kind:${kind}`, label: kind === "HLS" ? "HLS (.m3u8)" : kind });
    }
    if (r.candidates.some((c) => c.vrcTrust === "global" || c.vrcTrust === "world")) filters.push({ id: "whitelist", label: "世界白名单" });
    filters.push({ id: "ok", label: "可用" });

    const match = (c, fid) =>
      fid.startsWith("region:") ? c.region === fid.slice(7)
      : fid.startsWith("kind:") ? c.kind === fid.slice(5)
      : fid === "whitelist" ? c.vrcTrust === "global" || c.vrcTrust === "world"
      : fid === "ok" ? Boolean(c.ok) : true;

    const active = filters.some((f) => f.id === state.cdnFilter) ? state.cdnFilter : "all";
    const filtered = r.candidates.filter((c) => match(c, active));
    const filterHtml = filters
      .map((f) => `<button class="filter-chip${active === f.id ? " on" : ""}" data-action="set-cdn-filter" data-filter="${f.id}">${f.label} (${f.id === "all" ? r.candidates.length : r.candidates.filter((c) => match(c, f.id)).length})</button>`)
      .join("");

    const rows = filtered.length
      ? filtered.map((c) => {
          const t = TRUST[c.vrcTrust];
          return `
            <button class="cdn${c.url === state.selectedUrl ? " on" : ""}${c.ok ? "" : " dead"}" data-action="select-cdn" data-url="${esc(c.url)}" title="${esc(c.host)}">
              <span class="radio"></span>
              <span class="cdn-main">
                <span class="cdn-host" style="display:block">${esc(c.host)}</span>
                <span class="cdn-sub"><span>${REGION_LABELS[c.region] || "节点"} · ${esc(c.label)}</span>${t ? `<span class="badge ${t.cls}">${t.text}</span>` : ""}</span>
              </span>
              <span class="lat"><span>${c.ok ? `${c.latencyMs}ms` : c.status === 408 ? "超时" : "失败"}</span><span class="bars l${latencyLevel(c)}"><i></i><i></i><i></i></span></span>
            </button>`;
        }).join("")
      : `<div class="hint" style="text-align:center;padding:24px 8px;">当前筛选条件下暂无匹配节点</div>`;

    return `
      <div class="card">
        <div class="card-hd"><span>CDN 节点列表</span><span class="muted">${r.candidates.filter((c) => c.ok).length}/${r.candidates.length} 可用 · 点击切换并复制</span></div>
        <div class="card-bd"><div class="filter-bar">${filterHtml}</div><div class="cdn-list">${rows}</div></div>
      </div>`;
  }

  function renderWorldCard() {
    const r = state.result;
    const hint = r?.worldInfo
      ? `<div class="hint ok">已核对：${esc(r.worldInfo.worldName)}</div>`
      : r?.whitelistError
        ? `<div class="hint err">${esc(r.whitelistError)}</div>`
        : `<div class="hint">输入 VRChat 世界名搜索历史，或粘贴新链接 / wrld_... 校验。</div>`;
    const badge = r?.worldInfo ? `<span class="badge ok">${esc(r.worldInfo.worldName)}</span>` : r?.whitelistError ? `<span class="badge err">校验失败</span>` : "";

    const activeWid = r?.worldInfo?.worldId || state.settings.worldInput;
    const pinnedHtml = `
      <div class="pinned-grid">
        ${PINNED_WORLDS.map((w) => {
          const active = activeWid === w.worldId ? " active" : "";
          return `<button class="pinned-chip${active}" data-action="pick-world" data-world-id="${esc(w.worldId)}" title="${esc(w.worldName)} (${esc(w.worldId)})"><span class="pinned-name">${esc(w.worldName)}</span></button>`;
        }).join("")}
      </div>`;

    const q = (state.worldDraft || "").trim().toLowerCase();
    const list = q
      ? state.worldHistory.filter((w) => w.worldName.toLowerCase().includes(q) || w.worldId.toLowerCase().includes(q))
      : state.worldHistory;

    const histHtml = state.worldHistory.length
      ? `<div class="hist-hd"><span>${icon("history")}历史世界 (${list.length}/${state.worldHistory.length})</span><span style="font-weight:400;color:var(--vr-text-3)">点击快速切换</span></div>
         <div class="hist-list">${list.length ? list.map((w) => {
           const active = activeWid === w.worldId ? " active" : "";
           return `<div class="hist-item${active}"><button class="hist-pick" data-action="pick-world" data-world-id="${esc(w.worldId)}"><span class="hist-name">${esc(w.worldName)}</span><span class="hist-id">${esc(w.worldId)}</span></button><button class="hist-del" data-action="del-world" data-world-id="${esc(w.worldId)}" title="从历史移除">×</button></div>`;
         }).join("") : `<div class="hint" style="margin:4px 0;">未匹配到「${esc(state.worldDraft)}」</div>`}</div>`
      : "";

    return `
      <div class="card">
        <div class="card-hd"><span style="display:inline-flex;align-items:center;gap:6px;">${icon("globe")}VRChat 世界白名单</span>${badge}</div>
        <div class="card-bd">
          ${pinnedHtml}
          <div class="field" style="margin-top:8px;"><input id="vrc-world-input" class="input" type="text" spellcheck="false" placeholder="搜索历史世界名 / 输入新 wrld_... 链接" value="${esc(state.worldDraft)}" /><button class="btn btn-ghost" data-action="check-world">校验</button></div>
          ${hint}${histHtml}
        </div>
      </div>`;
  }

  function renderPanel() {
    const segHtml = isBilibili
      ? `<div class="seg">${QUALITIES.map((q) => `<button class="${q.qn === state.settings.preferredQn ? "on" : ""}" data-action="set-qn" data-qn="${q.qn}">${q.label}</button>`).join("")}</div>`
      : "";
    const actionBtn = state.loading
      ? `<button class="btn btn-primary" disabled><span class="spin"></span>解析测速中</button>`
      : `<button class="btn btn-primary" data-action="resolve">${icon(state.result ? "refresh" : "bolt")}${state.result ? (isBilibili ? "重新解析" : "刷新嗅探") : isBilibili ? "解析直链" : "嗅探直链"}</button>`;
    const skRow = `<div style="display:flex;align-items:center;gap:10px;padding:8px 2px;"><div class="sk" style="width:16px;height:16px;border-radius:50%"></div><div style="flex:1"><div class="sk" style="height:10px;width:70%"></div><div class="sk" style="height:8px;width:40%;margin-top:6px"></div></div><div class="sk" style="width:36px;height:10px"></div></div>`;

    const left = `${renderVideo()}${state.error ? `<div class="notice err">${icon("alert")}<span>${esc(state.error)}</span></div>` : ""}${
      state.result ? renderDirectCard() : state.loading ? `<div class="card"><div class="card-bd"><div class="sk" style="height:14px;width:45%"></div><div class="sk" style="height:36px;margin:10px 0"></div><div class="sk" style="height:34px;border-radius:8px"></div></div></div>` : ""
    }`;

    const right = state.result
      ? renderCdnCard()
      : state.loading
        ? `<div class="card"><div class="card-bd" style="padding-top:10px">${skRow.repeat(4)}</div></div>`
        : `<div class="card"><div class="card-bd"><div class="empty">${icon("bolt")}点击右上角「${isBilibili ? "解析直链" : "嗅探直链"}」获取 VRChat 可播放地址</div></div></div>`;

    const enter = state.justOpened ? " enter" : "";
    state.justOpened = false;

    return `
      <div class="panel${enter}" role="dialog" aria-label="VRC 直链解析">
        <header class="hd" data-drag-handle="1">
          <div class="logo"><img class="avatar-ic" src="${BRAND_ICON_URL}" alt="VRC" draggable="false" /></div>
          <div class="hd-text">
            <div class="hd-title">VRC 直链解析 <span class="chip-platform">${esc(isBilibili ? theme.name : location.hostname.replace(/^www\./i, ""))}</span></div>
            <div class="hd-sub">${icon("shield")}纯本地解析 · 不上传任何数据</div>
          </div>
          <div class="hd-actions">${segHtml}${actionBtn}<button class="icon-btn" data-action="close" title="收起 (Esc)">${icon("close")}</button></div>
        </header>
        <div class="body">
          <div class="cols"><div class="col">${left}</div><div class="col">${right}</div></div>
          ${renderWorldCard()}
        </div>
      </div>`;
  }

  function render() {
    if (!rootEl) return;
    const show = state.settings.widgetEnabled && (isBilibili ? Boolean(state.videoRef) : state.genericDetected);
    if (!show) { rootEl.innerHTML = ""; return; }

    const sBody = shadow.querySelector(".body")?.scrollTop ?? 0;
    const sCdn = shadow.querySelector(".cdn-list")?.scrollTop ?? 0;
    const sHist = shadow.querySelector(".hist-list")?.scrollTop ?? 0;
    const active = shadow.activeElement;
    const focusInput = active?.id === "vrc-world-input";
    const [cs, ce] = focusInput ? [active.selectionStart, active.selectionEnd] : [null, null];

    wrapEl.classList.toggle("collapsed", !state.expanded);
    rootEl.innerHTML = state.expanded ? renderPanel() : renderLauncher();

    const nBody = shadow.querySelector(".body"); if (nBody && sBody > 0) nBody.scrollTop = sBody;
    const nCdn = shadow.querySelector(".cdn-list"); if (nCdn && sCdn > 0) nCdn.scrollTop = sCdn;
    const nHist = shadow.querySelector(".hist-list"); if (nHist && sHist > 0) nHist.scrollTop = sHist;
    if (focusInput) {
      const inp = shadow.querySelector("#vrc-world-input");
      if (inp) { inp.focus(); if (cs != null) inp.setSelectionRange(cs, ce); }
    }
  }

  function syncUrlState() {
    if (location.href === lastHref) return;
    lastHref = location.href;
    if (!isBilibili) {
      resolveSeq++;
      Object.assign(state, { loading: false, result: null, selectedUrl: "", error: "" });
      render();
      if (state.expanded) triggerResolve();
      return;
    }
    const next = parseVideoRef(location.href), prev = state.videoRef;
    const changed = !prev || !next || prev.bvid !== next.bvid || prev.aid !== next.aid || prev.page !== next.page;
    state.videoRef = next;
    if (!changed) return;
    clearTimeout(qnDebounceTimer);
    resolveSeq++;
    resultCache.clear();
    Object.assign(state, { loading: false, result: null, selectedUrl: "", error: "" });
    render();
    if (state.expanded && state.videoRef) triggerResolve();
  }

  function checkGenericMedia() {
    if (!isContextValid()) { clearInterval(pollTimer); return; }
    if (isBilibili || state.genericDetected) return;
    if (scanDomMedia().length > 0 || document.querySelector("video")) {
      state.genericDetected = true;
      return render();
    }
    safeSendMessage({ type: "GET_SNIFFED_COUNT" }, (r) => {
      if (r?.ok && r.data?.count > 0 && !state.genericDetected) { state.genericDetected = true; render(); }
    });
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === "MEDIA_DETECTED" && !isBilibili && !state.genericDetected) {
      state.genericDetected = true;
      render();
    }
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    for (const [k, { newValue }] of Object.entries(changes)) {
      if (k in state.settings) state.settings[k] = newValue;
      if (k === "worldInput") state.worldDraft = newValue || "";
      if (k === "worldHistory" && Array.isArray(newValue)) state.worldHistory = newValue;
    }
    applyPosition();
    render();
  });

  chrome.storage.local.get({ ...state.settings, worldHistory: [] }, (stored) => {
    if (!isContextValid()) return;
    const { worldHistory, ...settings } = stored;
    Object.assign(state.settings, settings);
    state.worldHistory = Array.isArray(worldHistory) ? worldHistory : [];
    state.worldDraft = state.settings.worldInput || "";
    createShadowWidget();
    syncUrlState();
    checkGenericMedia();
    render();
    pollTimer = setInterval(() => {
      if (!isContextValid()) { clearInterval(pollTimer); return; }
      syncUrlState();
      checkGenericMedia();
    }, 1000);
    window.addEventListener("popstate", syncUrlState);
  });
})();
