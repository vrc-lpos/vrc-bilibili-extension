(() => {
  const SHARED = {
    "--vr-radius-lg": "12px",
    "--vr-radius": "8px",
    "--vr-radius-sm": "6px",
    "--vr-font":
      '"PingFang SC", "HarmonyOS_Regular", "Helvetica Neue", "Microsoft YaHei", -apple-system, BlinkMacSystemFont, sans-serif',
    "--vr-mono": '"JetBrains Mono", "SF Mono", Consolas, "Cascadia Mono", monospace',
    "--vr-success": "#2AC864",
    "--vr-warning": "#FF9838",
    "--vr-danger": "#FF5C5C",
    "--vr-on-brand": "#FFFFFF"
  };

  const THEMES = {
    bilibili: {
      id: "bilibili",
      name: "哔哩哔哩",
      tokens: {
        "--vr-brand": "#00AEEC",
        "--vr-brand-soft": "#E3F6FD",
        "--vr-accent": "#FF6699",
        "--vr-accent-soft": "#FFECF1",
        "--vr-bg": "#FFFFFF",
        "--vr-bg-soft": "#F4F5F7",
        "--vr-bg-hover": "#EAECEF",
        "--vr-text-1": "#18191C",
        "--vr-text-2": "#3B4048",
        "--vr-text-3": "#5C6370",
        "--vr-line": "#D8DCE2",
        "--vr-shadow": "0 12px 36px rgba(0, 0, 0, 0.16), 0 2px 10px rgba(0, 0, 0, 0.08)"
      },
      darkTokens: {
        "--vr-brand": "#20B8F0",
        "--vr-brand-soft": "rgba(32, 184, 240, 0.18)",
        "--vr-accent": "#FF75A3",
        "--vr-accent-soft": "rgba(255, 117, 163, 0.18)",
        "--vr-bg": "#1B1D23",
        "--vr-bg-soft": "#252830",
        "--vr-bg-hover": "#30343F",
        "--vr-text-1": "#F5F7FA",
        "--vr-text-2": "#D6DBE3",
        "--vr-text-3": "#A6AEBA",
        "--vr-line": "#363B46",
        "--vr-shadow": "0 14px 40px rgba(0, 0, 0, 0.55), 0 2px 10px rgba(0, 0, 0, 0.35)"
      }
    },

    default: {
      id: "default",
      name: "视频",
      tokens: {
        "--vr-brand": "#3B82F6",
        "--vr-brand-soft": "#E8F0FE",
        "--vr-accent": "#8B5CF6",
        "--vr-accent-soft": "#F1EBFE",
        "--vr-bg": "#FFFFFF",
        "--vr-bg-soft": "#F4F5F7",
        "--vr-bg-hover": "#EAECEF",
        "--vr-text-1": "#17181A",
        "--vr-text-2": "#3B4048",
        "--vr-text-3": "#5C6370",
        "--vr-line": "#D8DCE2",
        "--vr-shadow": "0 12px 36px rgba(15, 20, 30, 0.16)"
      },
      darkTokens: {
        "--vr-brand": "#60A5FA",
        "--vr-brand-soft": "rgba(96, 165, 250, 0.18)",
        "--vr-accent": "#A78BFA",
        "--vr-accent-soft": "rgba(167, 139, 250, 0.18)",
        "--vr-bg": "#1B1D23",
        "--vr-bg-soft": "#252830",
        "--vr-bg-hover": "#30343F",
        "--vr-text-1": "#F5F7FA",
        "--vr-text-2": "#D6DBE3",
        "--vr-text-3": "#A6AEBA",
        "--vr-line": "#363B46",
        "--vr-shadow": "0 14px 40px rgba(0, 0, 0, 0.55)"
      }
    }
  };

  const PLATFORM_RULES = [{ test: /(^|\.)bilibili\.com$/i, theme: "bilibili" }];

  function detectTheme(hostname = location.hostname) {
    const rule = PLATFORM_RULES.find((r) => r.test.test(hostname));
    return THEMES[rule ? rule.theme : "default"];
  }

  function block(tokens) {
    return Object.entries(tokens)
      .map(([k, v]) => `${k}: ${v};`)
      .join(" ");
  }

  function themeCss(theme) {
    let css = `:host { ${block(SHARED)} ${block(theme.tokens)} }`;
    if (theme.darkTokens) {
      css += ` :host([data-dark="1"]) { ${block(theme.darkTokens)} }`;
      css += ` @media (prefers-color-scheme: dark) { :host(:not([data-dark="0"])) { ${block(theme.darkTokens)} } }`;
    }
    return css;
  }

  globalThis.__VRC_UI = Object.assign(globalThis.__VRC_UI || {}, {
    THEMES,
    detectTheme,
    themeCss
  });
})();
