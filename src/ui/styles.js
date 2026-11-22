(() => {
  const ICONS = {
    logo: '<svg viewBox="0 0 24 24" fill="none"><rect x="2.5" y="5" width="19" height="13" rx="3" stroke="currentColor" stroke-width="1.8"/><path d="M8 2.5 10.5 5M16 2.5 13.5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M10.2 9.2v4.6a.5.5 0 0 0 .76.43l3.7-2.3a.5.5 0 0 0 0-.86l-3.7-2.3a.5.5 0 0 0-.76.43Z" fill="currentColor"/><path d="M8 21h8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none"><rect x="8" y="8" width="12" height="12" rx="2.5" stroke="currentColor" stroke-width="1.8"/><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8" stroke="currentColor" stroke-width="1.8"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none"><path d="m5 12.5 4.5 4.5L19 7.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" fill="none"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    bolt: '<svg viewBox="0 0 24 24" fill="none"><path d="M13 2.5 5 13.5h6l-1 8 8-11h-6l1-8Z" fill="currentColor"/></svg>',
    globe: '<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.8"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z" stroke="currentColor" stroke-width="1.8"/></svg>',
    history: '<svg viewBox="0 0 24 24" fill="none"><path d="M3 12a9 9 0 1 0 3-6.7L3 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 3v5h5M12 7v5l3 2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.8"/><path d="M12 7.5v5.5M12 16.2v.3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    shield: '<svg viewBox="0 0 24 24" fill="none"><path d="M12 3 5 6v5.5c0 4.3 3 8 7 9.5 4-1.5 7-5.2 7-9.5V6l-7-3Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="m9 12 2.2 2.2L15.5 10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };

  const CSS = `
    :host { all: initial; }
    *, *::before, *::after { box-sizing: border-box; }
    svg { width: 100%; height: 100%; display: block; }
    .ic { display: inline-flex; align-items: center; justify-content: center; width: 14px; height: 14px; flex: none; vertical-align: middle; }
    button { font: inherit; color: inherit; background: none; border: 0; padding: 0; cursor: pointer; }
    button:focus-visible, input:focus-visible { outline: 2px solid var(--vr-brand); outline-offset: 2px; }

    .wrap {
      position: relative;
      font-family: var(--vr-font);
      font-size: 13.5px;
      line-height: 1.5;
      color: var(--vr-text-1);
      -webkit-font-smoothing: antialiased;
    }

    .launcher {
      width: 48px; height: 48px;
      display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
      background: var(--vr-bg);
      border: 1px solid var(--vr-line);
      border-radius: var(--vr-radius);
      box-shadow: var(--vr-shadow);
      color: var(--vr-text-1);
      user-select: none;
      transition: color .2s, border-color .2s, background .2s, transform .2s;
    }
    .launcher:hover { color: var(--vr-brand); border-color: var(--vr-brand); background: var(--vr-brand-soft); transform: translateY(-2px); }
    .launcher:active { transform: scale(.94); }
    .launcher.pop-in { animation: vr-launcher-in .22s cubic-bezier(.22, 1, .36, 1) both; }
    @keyframes vr-launcher-in {
      from { opacity: 0; transform: scale(.75); }
      to { opacity: 1; transform: scale(1); }
    }
    .launcher .avatar-ic { width: 26px; height: 26px; border-radius: 50%; object-fit: cover; display: block; pointer-events: none; -webkit-user-drag: none; }
    .launcher .lb { font-size: 10.5px; font-weight: 600; letter-spacing: .3px; line-height: 1; }

    .panel {
      width: 720px;
      max-width: calc(100vw - 24px);
      max-height: var(--vr-maxh, 460px);
      display: flex; flex-direction: column;
      background: var(--vr-bg);
      border: 1px solid var(--vr-line);
      border-radius: var(--vr-radius-lg);
      box-shadow: var(--vr-shadow);
      overflow: hidden;
      transform-origin: bottom right;
      will-change: transform, opacity;
    }
    .panel.enter {
      animation: vr-open .28s cubic-bezier(.22, 1.15, .36, 1) both;
    }
    .panel.leave {
      animation: vr-close .2s cubic-bezier(.4, 0, .6, 1) both;
      pointer-events: none;
    }
    @keyframes vr-open {
      0% { opacity: 0; transform: translate(10px, 14px) scale(.86); filter: blur(4px); }
      100% { opacity: 1; transform: translate(0, 0) scale(1); filter: blur(0); }
    }
    @keyframes vr-close {
      0% { opacity: 1; transform: translate(0, 0) scale(1); filter: blur(0); }
      100% { opacity: 0; transform: translate(12px, 16px) scale(.84); filter: blur(4px); }
    }

    .hd {
      display: flex; align-items: center; gap: 10px;
      padding: 10px 14px;
      border-bottom: 1px solid var(--vr-line);
      background: var(--vr-bg);
      cursor: move; user-select: none; flex-wrap: wrap;
    }
    .logo {
      width: 32px; height: 32px; flex: none;
      display: grid; place-items: center;
      border-radius: 50%; overflow: hidden;
      background: var(--vr-bg-soft); border: 1px solid var(--vr-line);
    }
    .logo .avatar-ic { width: 100%; height: 100%; object-fit: cover; display: block; }
    .hd-text { min-width: 0; margin-right: auto; }
    .hd-title { font-size: 14px; font-weight: 600; color: var(--vr-text-1); line-height: 1.25; display: flex; align-items: center; gap: 6px; }
    .hd-sub { font-size: 11.5px; color: var(--vr-text-3); line-height: 1.3; display: flex; align-items: center; gap: 4px; }
    .hd-sub .ic { width: 12px; height: 12px; color: var(--vr-success); }
    .chip-platform {
      font-size: 11px; font-weight: 600; padding: 1px 7px; border-radius: 999px;
      color: var(--vr-accent); background: var(--vr-accent-soft);
    }
    .hd-actions { display: flex; align-items: center; gap: 8px; }
    .icon-btn {
      width: 28px; height: 28px; flex: none; display: grid; place-items: center;
      border-radius: var(--vr-radius-sm); color: var(--vr-text-2);
      transition: background .15s, color .15s;
    }
    .icon-btn:hover { background: var(--vr-bg-hover); color: var(--vr-text-1); }
    .icon-btn .ic { width: 16px; height: 16px; }

    .body {
      padding: 12px 14px;
      overflow-y: auto; overflow-anchor: none;
      display: flex; flex-direction: column; gap: 10px;
    }
    .body::-webkit-scrollbar { width: 6px; }
    .body::-webkit-scrollbar-thumb { background: var(--vr-line); border-radius: 3px; }
    .cols {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr);
      gap: 12px;
      align-items: start;
    }
    @media (max-width: 640px) {
      .cols { grid-template-columns: 1fr; }
    }
    .col { display: flex; flex-direction: column; gap: 10px; min-width: 0; }

    .video-title {
      font-size: 14px; font-weight: 600; color: var(--vr-text-1); line-height: 1.4;
      display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
    }
    .tags { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 6px; }
    .tag {
      font-size: 11.5px; line-height: 20px; padding: 0 7px; border-radius: 4px;
      color: var(--vr-text-2); background: var(--vr-bg-soft);
      max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .tag.mono { font-family: var(--vr-mono); }
    .tag.brand { color: var(--vr-brand); background: var(--vr-brand-soft); font-weight: 600; }

    .seg {
      display: flex; padding: 3px; gap: 2px; flex: none;
      background: var(--vr-bg-soft); border-radius: var(--vr-radius);
    }
    .seg button {
      padding: 0 10px; height: 26px; border-radius: var(--vr-radius-sm);
      font-size: 12px; font-weight: 500; color: var(--vr-text-2); transition: background .15s, color .15s;
    }
    .seg button:hover { color: var(--vr-text-1); }
    .seg button.on { background: var(--vr-brand); color: var(--vr-on-brand); font-weight: 600; box-shadow: 0 1px 4px rgba(0, 174, 236, .35); }

    .btn {
      height: 32px; padding: 0 12px; border-radius: var(--vr-radius);
      display: inline-flex; align-items: center; justify-content: center; gap: 5px;
      font-size: 12.5px; font-weight: 600; white-space: nowrap;
      transition: background .15s, opacity .15s, transform .1s;
    }
    .btn:active:not(:disabled) { transform: scale(.98); }
    .btn .ic { width: 14px; height: 14px; }
    .btn-primary { background: var(--vr-brand); color: var(--vr-on-brand); }
    .btn-primary:hover:not(:disabled) { background: color-mix(in srgb, var(--vr-brand) 86%, #000); }
    .btn-primary:disabled { opacity: .72; cursor: default; }
    .btn-accent { width: 100%; height: 34px; background: var(--vr-accent); color: var(--vr-on-brand); }
    .btn-accent:hover { background: color-mix(in srgb, var(--vr-accent) 86%, #000); }
    .btn-accent.done { background: var(--vr-success); }
    .btn-ghost { height: 32px; padding: 0 10px; background: var(--vr-brand-soft); color: var(--vr-brand); flex: none; }
    .btn-ghost:hover { background: color-mix(in srgb, var(--vr-brand) 22%, transparent); }

    .spin { width: 13px; height: 13px; border-radius: 50%; border: 2px solid currentColor; border-right-color: transparent; animation: vr-spin .7s linear infinite; }
    @keyframes vr-spin { to { transform: rotate(360deg); } }

    .card { border: 1px solid var(--vr-line); border-radius: var(--vr-radius); background: var(--vr-bg); }
    .card-hd {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 9px 11px 0; font-size: 12.5px; color: var(--vr-text-1); font-weight: 600;
    }
    .card-hd .muted { font-weight: 400; color: var(--vr-text-3); font-size: 11.5px; }
    .card-bd { padding: 8px 11px 10px; }

    .rec-meta { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; }
    .url {
      margin: 6px 0 8px; padding: 7px 9px;
      font-family: var(--vr-mono); font-size: 11.5px; line-height: 1.45; color: var(--vr-text-1);
      background: var(--vr-bg-soft); border-radius: var(--vr-radius-sm);
      word-break: break-all;
      display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
    }

    .badge {
      display: inline-flex; align-items: center; gap: 3px;
      font-size: 11px; line-height: 19px; padding: 0 6px; border-radius: 4px; font-weight: 600; white-space: nowrap;
    }
    .badge.ok { color: var(--vr-success); background: color-mix(in srgb, var(--vr-success) 15%, transparent); }
    .badge.warn { color: var(--vr-warning); background: color-mix(in srgb, var(--vr-warning) 15%, transparent); }
    .badge.err { color: var(--vr-danger); background: color-mix(in srgb, var(--vr-danger) 15%, transparent); }
    .badge.neutral { color: var(--vr-text-2); background: var(--vr-bg-soft); }
    .badge.cloud { color: var(--vr-brand); background: var(--vr-brand-soft); }
    .btn-row { display: flex; gap: 8px; }
    .btn-row .btn-accent { flex: 1; }
    .btn-danmaku { height: 34px; padding: 0 12px; background: var(--vr-brand-soft); color: var(--vr-brand); flex: none; }
    .btn-danmaku:hover { background: color-mix(in srgb, var(--vr-brand) 22%, transparent); }

    .notice {
      display: flex; gap: 7px; align-items: flex-start;
      padding: 7px 9px; border-radius: var(--vr-radius-sm); font-size: 12px; line-height: 1.45;
    }
    .notice .ic { width: 14px; height: 14px; flex: none; margin-top: 2px; }
    .notice.warn { color: var(--vr-warning); background: color-mix(in srgb, var(--vr-warning) 12%, transparent); }
    .notice.err { color: var(--vr-danger); background: color-mix(in srgb, var(--vr-danger) 12%, transparent); }
    .btn + .notice { margin-top: 8px; }

    .filter-bar {
      display: flex; flex-wrap: wrap; gap: 5px;
      margin-bottom: 8px; padding-bottom: 7px;
      border-bottom: 1px solid var(--vr-line);
    }
    .filter-chip {
      height: 24px; padding: 0 8px; border-radius: 999px;
      font-size: 11.5px; font-weight: 500;
      color: var(--vr-text-2); background: var(--vr-bg-soft);
      border: 1px solid transparent; transition: all .15s;
    }
    .filter-chip:hover { color: var(--vr-text-1); background: var(--vr-bg-hover); }
    .filter-chip.on {
      color: var(--vr-brand); background: var(--vr-brand-soft);
      border-color: var(--vr-brand); font-weight: 600;
    }
    .cdn-list { display: flex; flex-direction: column; gap: 3px; max-height: 210px; overflow-y: auto; overflow-anchor: none; margin: 0 -4px; }
    .cdn-list::-webkit-scrollbar { width: 6px; }
    .cdn-list::-webkit-scrollbar-thumb { background: var(--vr-line); border-radius: 3px; }
    .cdn {
      display: flex; align-items: center; gap: 9px; width: 100%; text-align: left;
      padding: 8px 8px; border-radius: var(--vr-radius-sm);
      transition: background .15s;
    }
    .cdn:hover { background: var(--vr-bg-hover); }
    .cdn.on { background: var(--vr-brand-soft); }
    .cdn.dead { opacity: .62; }
    .radio {
      width: 15px; height: 15px; flex: none; border-radius: 50%;
      border: 1.5px solid var(--vr-text-3); display: grid; place-items: center;
    }
    .cdn.on .radio { border-color: var(--vr-brand); }
    .cdn.on .radio::after { content: ""; width: 7px; height: 7px; border-radius: 50%; background: var(--vr-brand); }
    .cdn-main { flex: 1; min-width: 0; }
    .cdn-host {
      font-family: var(--vr-mono); font-size: 12px; font-weight: 600; color: var(--vr-text-1);
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .cdn.on .cdn-host { color: var(--vr-brand); }
    .cdn-sub { display: flex; align-items: center; gap: 5px; margin-top: 2px; font-size: 11.5px; color: var(--vr-text-2); white-space: nowrap; overflow: hidden; }
    .cdn-sub .badge { line-height: 17px; padding: 0 5px; font-size: 10.5px; }
    .lat { flex: none; display: flex; align-items: center; gap: 5px; font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; color: var(--vr-text-1); }
    .bars { display: flex; align-items: flex-end; gap: 2px; height: 12px; }
    .bars i { width: 3px; border-radius: 1px; background: var(--vr-line); }
    .bars i:nth-child(1) { height: 5px; } .bars i:nth-child(2) { height: 8px; } .bars i:nth-child(3) { height: 12px; }
    .bars.l3 i { background: var(--vr-success); }
    .bars.l2 i:nth-child(-n+2) { background: var(--vr-warning); }
    .bars.l1 i:nth-child(1) { background: var(--vr-danger); }

    .sk { border-radius: 4px; background: linear-gradient(90deg, var(--vr-bg-soft) 25%, var(--vr-bg-hover) 50%, var(--vr-bg-soft) 75%); background-size: 200% 100%; animation: vr-sk 1.2s ease-in-out infinite; }
    @keyframes vr-sk { from { background-position: 200% 0; } to { background-position: -200% 0; } }

    .field { display: flex; gap: 6px; margin-top: 6px; }
    .input {
      flex: 1; min-width: 0; height: 32px; padding: 0 10px;
      font: inherit; font-size: 12.5px; color: var(--vr-text-1);
      background: var(--vr-bg-soft); border: 1px solid var(--vr-line); border-radius: var(--vr-radius-sm);
      outline: none; transition: border-color .15s, background .15s;
    }
    .input::placeholder { color: var(--vr-text-3); }
    .input:focus { border-color: var(--vr-brand); background: var(--vr-bg); }
    .hint { margin-top: 6px; font-size: 11.5px; color: var(--vr-text-2); line-height: 1.45; }
    .hint.ok { color: var(--vr-success); font-weight: 500; }
    .hint.err { color: var(--vr-danger); font-weight: 500; }

    .pinned-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(156px, 1fr));
      gap: 6px;
      margin-top: 6px;
    }
    .pinned-chip {
      display: flex; align-items: center; justify-content: space-between; gap: 6px;
      padding: 6px 9px; border-radius: var(--vr-radius-sm);
      background: var(--vr-bg-soft); border: 1px solid transparent;
      text-align: left; transition: background .15s, border-color .15s;
    }
    .pinned-chip:hover { background: var(--vr-bg-hover); }
    .pinned-chip.active { background: var(--vr-brand-soft); border-color: var(--vr-brand); }
    .pinned-name {
      font-size: 12px; font-weight: 600; color: var(--vr-text-1);
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .pinned-chip.active .pinned-name { color: var(--vr-brand); }
    .hist-hd {
      display: flex; align-items: center; justify-content: space-between;
      margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--vr-line);
      font-size: 11.5px; color: var(--vr-text-2); font-weight: 600;
    }
    .hist-hd .ic { width: 13px; height: 13px; display: inline-block; vertical-align: -2px; margin-right: 4px; }
    .hist-list {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(156px, 1fr));
      gap: 6px;
      margin-top: 8px; max-height: 118px; overflow-y: auto; overflow-anchor: none;
    }
    .hist-list::-webkit-scrollbar { width: 5px; }
    .hist-list::-webkit-scrollbar-thumb { background: var(--vr-line); border-radius: 3px; }
    .hist-item {
      display: flex; align-items: center; gap: 6px;
      padding: 5px 8px; border-radius: var(--vr-radius-sm);
      background: var(--vr-bg-soft); transition: background .15s;
    }
    .hist-item:hover { background: var(--vr-bg-hover); }
    .hist-item.active { background: var(--vr-brand-soft); }
    .hist-pick {
      flex: 1; min-width: 0; text-align: left; display: flex; flex-direction: column;
    }
    .hist-name { font-size: 12px; font-weight: 600; color: var(--vr-text-1); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .hist-id { font-family: var(--vr-mono); font-size: 10.5px; color: var(--vr-text-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .hist-del {
      width: 20px; height: 20px; flex: none; display: grid; place-items: center;
      border-radius: 4px; color: var(--vr-text-3); font-size: 13px;
    }
    .hist-del:hover { background: color-mix(in srgb, var(--vr-danger) 16%, transparent); color: var(--vr-danger); }

    .empty { text-align: center; padding: 36px 12px; color: var(--vr-text-2); font-size: 13px; }
    .empty .ic { width: 30px; height: 30px; margin: 0 auto 8px; color: var(--vr-brand); }

    .toast {
      position: absolute; left: 50%; bottom: 14px; z-index: 2;
      transform: translate(-50%, 8px); opacity: 0; pointer-events: none;
      display: flex; align-items: center; gap: 6px;
      padding: 7px 14px; border-radius: 999px; white-space: nowrap;
      font-size: 12px; color: #fff; background: rgba(24, 25, 28, .92);
      box-shadow: 0 4px 16px rgba(0,0,0,.25);
      transition: opacity .2s, transform .2s;
    }
    .toast .ic { width: 14px; height: 14px; color: #4ADE80; }
    .toast.show { opacity: 1; transform: translate(-50%, 0); }
    .wrap.collapsed .toast { left: auto; right: 0; bottom: calc(100% + 8px); transform: translateY(8px); }
    .wrap.collapsed .toast.show { transform: none; }
  `;

  globalThis.__VRC_UI = Object.assign(globalThis.__VRC_UI || {}, { ICONS, CSS });
})();
