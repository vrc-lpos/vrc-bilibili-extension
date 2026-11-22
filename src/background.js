const PROBE_TIMEOUT_MS = 2800;
const VRC_CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_SNIFFED_PER_TAB = 30;

const BLOCKED_DOMAINS = ["v.qq.com", "qq.com", "gtimg.com", "iqiyi.com", "iq.com"];
const IGNORED_SNIFFER_HOSTS = /(^|\.)(bilibili\.com|bilivideo\.com|douyin\.com|iesdouyin\.com|kuaishou\.com|gifshow\.com|chenzhongtech\.com)$/i;

const BILIBILI_CDN_MIRRORS = [
  { host: "upos-sz-mirrorcos.bilivideo.com", label: "腾讯云 COS (深圳)", region: "domestic" },
  { host: "upos-sz-mirrorcosb.bilivideo.com", label: "腾讯云 COS-B", region: "domestic" },
  { host: "upos-sz-estgcos.bilivideo.com", label: "腾讯云 Edge", region: "domestic" },
  { host: "upos-sz-mirrorhw.bilivideo.com", label: "华为云 (深圳)", region: "domestic" },
  { host: "upos-sz-mirrorhwb.bilivideo.com", label: "华为云 B", region: "domestic" },
  { host: "upos-sz-mirroralib.bilivideo.com", label: "阿里云 B (深圳)", region: "domestic" },
  { host: "upos-sz-mirrorali.bilivideo.com", label: "阿里云 (深圳)", region: "domestic" },
  { host: "upos-sz-mirrorbd.bilivideo.com", label: "百度云", region: "domestic" },
  { host: "upos-sz-mirroralio1.bilivideo.com", label: "阿里云 O1 (亚太)", region: "apac" },
  { host: "upos-sz-mirrorcoso1.bilivideo.com", label: "腾讯云 O1 (亚太)", region: "apac" },
  { host: "upos-hz-mirroraliov.bilivideo.com", label: "阿里云 OV (海外)", region: "international" },
  { host: "upos-sz-mirroraliov.bilivideo.com", label: "阿里云 SZ-OV (海外)", region: "international" },
  { host: "upos-sz-mirrorcosov.bilivideo.com", label: "腾讯云 OV (海外)", region: "international" },
  { host: "upos-sz-mirrorhwov.bilivideo.com", label: "华为云 OV (海外)", region: "international" }
];

let vrcConfigCache = { expiresAt: 0, urlList: [] };
const vrcWorldCache = new Map();
const tabMediaMap = new Map();

const isBlockedDomain = (host = "") => {
  const h = String(host).toLowerCase();
  return BLOCKED_DOMAINS.some((d) => h === d || h.endsWith(`.${d}`));
};

const extractWorldId = (input) =>
  typeof input === "string" ? input.trim().match(/wrld_[0-9a-fA-F-]+/)?.[0] || "" : "";

async function withTimeout(timeoutMs, fn) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fn(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJSON(url, { credentials = "omit", timeoutMs = 8000 } = {}) {
  return withTimeout(timeoutMs, async (signal) => {
    const resp = await fetch(url, { credentials, signal });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    return resp.json();
  });
}

function classifyStreamKind(url, contentType = "") {
  const ct = contentType.toLowerCase();
  const pathOnly = url.toLowerCase().split(/[?#]/)[0];
  if (/\.(ts|m4s|aac|vtt|srt|jpe?g|png|webp|gif|svg|css|js)$/i.test(pathOnly)) return "";
  if (ct.includes("mpegurl") || pathOnly.endsWith(".m3u8")) return "HLS";
  if (ct.startsWith("video/") || /\.(mp4|webm|flv|mov|mkv)$/i.test(pathOnly)) return "MP4";
  return "";
}

async function readHeadBytes(resp, maxBytes = 64) {
  if (!resp.body) return new Uint8Array((await resp.arrayBuffer()).slice(0, maxBytes));
  const reader = resp.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (total < maxBytes) {
      const { value, done } = await reader.read();
      if (done || !value) break;
      chunks.push(value);
      total += value.byteLength;
    }
  } finally {
    reader.cancel().catch(() => {});
  }
  const out = new Uint8Array(Math.min(total, maxBytes));
  let offset = 0;
  for (const c of chunks) {
    const take = Math.min(c.byteLength, out.length - offset);
    if (take <= 0) break;
    out.set(c.subarray(0, take), offset);
    offset += take;
  }
  return out;
}

function hasValidVideoContainerHeader(b) {
  if (!b || b.length < 8) return false;

  return (
    (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) ||
    (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) ||
    (b[0] === 0x46 && b[1] === 0x4c && b[2] === 0x56)
  );
}

chrome.webRequest?.onHeadersReceived.addListener(
  (details) => {
    if (details.tabId < 0 || details.statusCode < 200 || details.statusCode >= 400) return;
    let host = "";
    try {
      host = new URL(details.url).hostname;
      if (details.initiator && isBlockedDomain(new URL(details.initiator).hostname)) return;
    } catch {
      return;
    }
    if (!host || IGNORED_SNIFFER_HOSTS.test(host) || isBlockedDomain(host)) return;

    let contentType = "";
    let contentLength = 0;
    for (const { name = "", value = "" } of details.responseHeaders || []) {
      const k = name.toLowerCase();
      if (k === "content-type") contentType = value;
      else if (k === "content-length") contentLength = parseInt(value, 10) || 0;
    }

    const kind = classifyStreamKind(details.url, contentType);
    if (!kind || (kind === "MP4" && contentLength > 0 && contentLength < 32768)) return;

    let tabMap = tabMediaMap.get(details.tabId);
    if (!tabMap) tabMediaMap.set(details.tabId, (tabMap = new Map()));
    const isNew = !tabMap.has(details.url);
    tabMap.set(details.url, { url: details.url, host: host.toLowerCase(), kind });
    if (tabMap.size > MAX_SNIFFED_PER_TAB) tabMap.delete(tabMap.keys().next().value);
    if (isNew) chrome.tabs?.sendMessage(details.tabId, { type: "MEDIA_DETECTED" }).catch(() => {});
  },
  { urls: ["http://*/*", "https://*/*"] },
  ["responseHeaders"]
);

chrome.tabs?.onRemoved.addListener((id) => tabMediaMap.delete(id));
chrome.tabs?.onUpdated.addListener((id, info) => info.url && tabMediaMap.delete(id));

function matchesWhitelistPattern(host, pattern) {
  if (!host || !pattern) return false;
  let p = pattern.trim().toLowerCase();
  try {
    p = p.includes("://") ? new URL(p).hostname.toLowerCase() : p.split(/[/:]/)[0];
  } catch {
    return false;
  }
  const target = host.toLowerCase();
  return p.startsWith("*.") ? target.endsWith(p.slice(1)) || target === p.slice(2) : target === p;
}

async function fetchVrcWhitelist(worldInput) {
  const worldId = extractWorldId(worldInput);
  if (!worldId) throw new Error("无效的 VRChat 世界链接或世界 ID（需包含 wrld_...）");

  const now = Date.now();
  if (now > vrcConfigCache.expiresAt) {
    try {
      const cfg = await fetchJSON("https://api.vrchat.cloud/api/1/config");
      vrcConfigCache = { expiresAt: now + VRC_CACHE_TTL_MS, urlList: Array.isArray(cfg.urlList) ? cfg.urlList : [] };
    } catch {}
  }

  const cached = vrcWorldCache.get(worldId);
  if (cached && now < cached.expiresAt) {
    return { worldId, ...cached, globalUrlList: vrcConfigCache.urlList };
  }

  const w = await fetchJSON(`https://api.vrchat.cloud/api/1/worlds/${encodeURIComponent(worldId)}`);
  const entry = {
    expiresAt: now + VRC_CACHE_TTL_MS,
    worldName: w.name || worldId,
    worldUrlList: Array.isArray(w.urlList) ? w.urlList : []
  };
  vrcWorldCache.set(worldId, entry);
  return { worldId, ...entry, globalUrlList: vrcConfigCache.urlList };
}

function classifyHostTrust(host, whitelist) {
  if (!whitelist) return "unchecked";
  if (whitelist.globalUrlList.some((p) => matchesWhitelistPattern(host, p))) return "global";
  if (whitelist.worldUrlList.some((p) => matchesWhitelistPattern(host, p))) return "world";
  return "unlisted";
}

async function finalizeWithWhitelist(probed, worldInput, sorter) {
  const whitelist = worldInput
    ? await fetchVrcWhitelist(worldInput).catch((err) => ({ error: err.message }))
    : null;
  const valid = whitelist && !whitelist.error ? whitelist : null;
  const candidates = probed.map((c) => ({ ...c, vrcTrust: classifyHostTrust(c.host, valid) })).sort(sorter);
  return {
    candidates,
    recommended: candidates[0] || null,
    whitelistError: whitelist?.error || null,
    worldInfo: valid ? { worldId: valid.worldId, worldName: valid.worldName } : null
  };
}

async function probeCandidate(candidate) {
  const started = performance.now();
  try {
    return await withTimeout(PROBE_TIMEOUT_MS, async (signal) => {
      const resp = await fetch(candidate.url, {
        headers: { Range: "bytes=0-0" },
        credentials: "omit",
        cache: "no-store",
        signal
      });
      resp.body?.cancel().catch(() => {});
      return {
        ...candidate,
        ok: resp.ok || resp.status === 206,
        status: resp.status,
        latencyMs: Math.round(performance.now() - started)
      };
    });
  } catch (err) {
    return {
      ...candidate,
      ok: false,
      status: err.name === "AbortError" ? 408 : 0,
      latencyMs: Math.round(performance.now() - started)
    };
  }
}

function buildBilibiliCandidates(primaryUrl, backupUrls = []) {
  const seen = new Set();
  const list = [];
  const mirrorMap = new Map(BILIBILI_CDN_MIRRORS.map((m) => [m.host.toLowerCase(), m]));

  const push = (raw, fallbackLabel, isOriginal = false) => {
    try {
      const u = new URL(raw.replace(/^http:\/\//i, "https://"));
      const host = u.hostname.toLowerCase();
      if (!host || seen.has(host)) return;
      seen.add(host);
      const m = mirrorMap.get(host);
      list.push({ host, label: m?.label || fallbackLabel, region: m?.region || "upstream", url: u.toString(), isOriginal });
    } catch {}
  };

  push(primaryUrl, "上游主节点", true);
  (backupUrls || []).forEach((b, i) => push(b, `上游备用节点 ${i + 1}`));

  try {
    const base = new URL(primaryUrl.replace(/^http:\/\//i, "https://"));
    for (const m of BILIBILI_CDN_MIRRORS) {
      if (seen.has(m.host.toLowerCase())) continue;
      const u = new URL(base.toString());
      u.hostname = m.host;
      push(u.toString(), m.label);
    }
  } catch {}
  return list;
}

async function resolveBilibili({ bvid, aid, page = 1, qn = 80, useCookies = true, regionPref = "auto", worldInput = "" }) {
  const credentials = useCookies ? "include" : "omit";
  const q = bvid ? `bvid=${encodeURIComponent(bvid)}` : `aid=${encodeURIComponent(aid)}`;
  const view = await fetchJSON(`https://api.bilibili.com/x/web-interface/view?${q}`, { credentials });
  if (view.code !== 0 || !view.data) throw new Error(`获取视频信息失败: ${view.message || view.code}`);

  const d = view.data;
  const pages = Array.isArray(d.pages) ? d.pages : [];
  const sel = pages[Math.max(0, Math.min(pages.length - 1, Number(page) - 1))] || { cid: d.cid, page: 1, part: "", duration: d.duration };
  if (!sel.cid) throw new Error("未找到视频 CID");

  let playData = null;
  let usedQn = Number(qn) || 80;
  for (const tryQn of [...new Set([usedQn, 80, 64, 32])]) {
    const params = new URLSearchParams({
      bvid: d.bvid, avid: String(d.aid), cid: String(sel.cid),
      qn: String(tryQn), fnval: "1", fnver: "0", fourk: "1", platform: "html5", high_quality: "1"
    });
    const resp = await fetchJSON(`https://api.bilibili.com/x/player/playurl?${params}`, { credentials });
    if (resp.code === 0 && resp.data?.durl?.length) {
      playData = resp.data;
      usedQn = resp.data.quality || tryQn;
      break;
    }
  }
  if (!playData) throw new Error("未能获取到 VRChat 兼容的 MP4 直链（durl 为空，可能需要登录或该视频受限）");

  const stream = playData.durl[0];
  const rawCandidates = buildBilibiliCandidates(stream.url, stream.backup_url);
  const probed = await Promise.all(rawCandidates.map(probeCandidate));

  const ranked = await finalizeWithWhitelist(probed, worldInput, (a, b) => {
    if (a.ok !== b.ok) return a.ok ? -1 : 1;
    if (regionPref === "domestic" || regionPref === "international") {
      const diff = (a.region === regionPref ? 0 : 1) - (b.region === regionPref ? 0 : 1);
      if (diff !== 0) return diff;
    }
    return a.latencyMs - b.latencyMs;
  });

  return {
    bvid: d.bvid, aid: d.aid, cid: sel.cid, page: sel.page || page, part: sel.part || "",
    title: d.title, author: d.owner?.name || "", duration: sel.duration || d.duration || 0,
    requestedQn: Number(qn) || 80, quality: usedQn, sizeBytes: stream.size || 0,
    ...ranked
  };
}

async function probeGenericStream(item, prioritySet) {
  const started = performance.now();
  const base = { host: item.host, region: "generic", kind: item.kind, url: item.url, ok: false, score: 0 };
  try {
    return await withTimeout(PROBE_TIMEOUT_MS, async (signal) => {
      const resp = await fetch(item.url, {
        headers: item.kind === "HLS" ? {} : { Range: "bytes=0-15" },
        credentials: "omit",
        referrerPolicy: "no-referrer",
        cache: "no-store",
        signal
      });
      const latencyMs = Math.round(performance.now() - started);
      const ct = (resp.headers.get("content-type") || "").toLowerCase();

      if (!resp.ok && resp.status !== 206) {
        resp.body?.cancel().catch(() => {});
        return { ...base, label: item.kind === "HLS" ? "HLS (.m3u8)" : "直链视频", status: resp.status, latencyMs };
      }

      if (item.kind === "HLS") {
        const text = (await resp.text()).slice(0, 65536);
        if (!text.trimStart().startsWith("#EXTM3U")) {
          return { ...base, label: "无效 m3u8 (可能防盗链)", status: resp.status, latencyMs };
        }
        const isMaster = text.includes("#EXT-X-STREAM-INF");
        const isEnc = text.includes("#EXT-X-KEY");
        let secs = 0;
        for (const m of text.matchAll(/#EXTINF:\s*([\d.]+)/g)) secs += parseFloat(m[1]) || 0;
        const mins = Math.round(secs / 60);
        let label = isMaster ? "HLS 主清单 (.m3u8)" : mins > 0 ? `HLS 视频流 (~${mins}分钟)` : "HLS 播放列表 (.m3u8)";
        if (isEnc) label += " · 加密";
        const score = (prioritySet.has(item.url) ? 100 : 0) + (isEnc ? 1 : 10) + (isMaster ? 5 : secs >= 60 ? 4 : secs > 0 && secs < 30 ? -5 : 1);
        return { ...base, label, ok: true, status: resp.status, score, latencyMs };
      }

      const buf = await readHeadBytes(resp, 64);
      if (ct.includes("text/html") || ct.includes("application/json")) {
        return { ...base, label: "非视频响应 (可能防盗链)", status: resp.status, latencyMs };
      }
      if (!hasValidVideoContainerHeader(buf)) {
        return { ...base, label: "分段切片/非完整视频", status: resp.status, latencyMs };
      }

      const cr = resp.headers.get("content-range") || "";
      const bytes = parseInt(cr.split("/")[1] || resp.headers.get("content-length") || "0", 10) || 0;
      const sizeMb = bytes > 0 ? `${(bytes / 1048576).toFixed(1)}MB` : "";
      const lower = item.url.toLowerCase();
      let label = sizeMb ? `MP4 直链 (${sizeMb})` : "MP4 直链";
      let score = bytes >= 2 * 1048576 ? 10 : 6;

      if (ct.startsWith("audio/") || lower.includes("media-audio")) {
        label = sizeMb ? `仅音频/无画面 (${sizeMb})` : "仅音频/无画面";
        score = -10;
      } else if (lower.includes("media-video")) {
        label = sizeMb ? `仅视频/无声音 (${sizeMb})` : "仅视频/无声音";
        score = -5;
      } else if (bytes > 0 && bytes < 1048576) {
        label = `极小片段/特效 (${sizeMb})`;
        score = -2;
      } else if (prioritySet.has(item.url)) {
        label = sizeMb ? `当前播放 (${sizeMb})` : "当前播放直链";
        score += 100;
      }
      return { ...base, label, ok: true, status: resp.status, score, latencyMs };
    });
  } catch (err) {
    return { ...base, label: item.kind === "HLS" ? "HLS (.m3u8)" : "直链视频", status: err.name === "AbortError" ? 408 : 0, latencyMs: Math.round(performance.now() - started) };
  }
}

async function resolveGeneric({ tabId, domUrls = [], priorityUrls = [], worldInput = "", pageTitle = "", pageUrl = "" }) {
  try {
    if (pageUrl && isBlockedDomain(new URL(pageUrl).hostname)) {
      throw new Error("当前站点位于底层禁用名单中（腾讯视频 / 爱奇艺等），已禁止解析");
    }
  } catch (err) {
    if (err.message.includes("底层禁用名单")) throw err;
  }

  const prioritySet = new Set(priorityUrls);
  const merged = new Map(tabMediaMap.get(tabId) || []);
  for (const raw of [...priorityUrls, ...domUrls]) {
    if (typeof raw !== "string" || !/^https?:\/\//i.test(raw) || merged.has(raw)) continue;
    try {
      const u = new URL(raw);
      const kind = !IGNORED_SNIFFER_HOSTS.test(u.hostname) && classifyStreamKind(raw);
      if (kind) merged.set(raw, { url: raw, host: u.hostname.toLowerCase(), kind });
    } catch {}
  }

  if (!merged.size) throw new Error("未找到完整可播放的直链或 m3u8（该站可能使用 MSE 分片/加密流，VRChat 无法直接播放）");

  const probed = await Promise.all([...merged.values()].map((item) => probeGenericStream(item, prioritySet)));
  const ranked = await finalizeWithWhitelist(probed, worldInput, (a, b) => {
    if (a.ok !== b.ok) return a.ok ? -1 : 1;
    return (b.score || 0) !== (a.score || 0) ? (b.score || 0) - (a.score || 0) : a.latencyMs - b.latencyMs;
  });

  let siteHost = "";
  try { siteHost = new URL(pageUrl).hostname; } catch {}
  return { mode: "generic", title: pageTitle || siteHost || "网页视频", siteHost, ...ranked };
}

const HANDLERS = {
  GET_SNIFFED_COUNT: (_p, sender) => ({ count: tabMediaMap.get(sender?.tab?.id)?.size || 0 }),
  RESOLVE_BILIBILI: (p) => resolveBilibili(p),
  RESOLVE_GENERIC: (p, sender) => resolveGeneric({ ...p, tabId: sender?.tab?.id }),
  CHECK_VRC_WORLD: async (p) => {
    const wl = await fetchVrcWhitelist(p.worldInput);
    const trustMap = Object.fromEntries((p.hosts || []).map((h) => [h, classifyHostTrust(h, wl)]));
    return { worldId: wl.worldId, worldName: wl.worldName, trustMap };
  }
};

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const handler = msg?.type && HANDLERS[msg.type];
  if (!handler) return false;
  Promise.resolve(handler(msg.payload || {}, sender))
    .then((data) => sendResponse({ ok: true, data }))
    .catch((err) => sendResponse({ ok: false, error: err.message || String(err) }));
  return true;
});
