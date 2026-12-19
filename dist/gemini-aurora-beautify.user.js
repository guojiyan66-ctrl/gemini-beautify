// ==UserScript==
// @name         Gemini Aurora Beautify - 界面美化套件
// @namespace    https://gemini.google.com/
// @version      1.11.6
// @description  为 Gemini 网页版与 Edge PWA 提供多套高颜值主题、毛玻璃质感、宽屏布局调节、卡片透明度与自定义壁纸面板。
// @author       Antigravity
// @homepageURL  https://github.com/guojiyan66-ctrl/gemini-beautify
// @supportURL   https://github.com/guojiyan66-ctrl/gemini-beautify/issues
// @updateURL    https://raw.githubusercontent.com/guojiyan66-ctrl/gemini-beautify/main/dist/gemini-aurora-beautify.meta.js
// @downloadURL  https://raw.githubusercontent.com/guojiyan66-ctrl/gemini-beautify/main/dist/gemini-aurora-beautify.user.js
// @match        https://gemini.google.com/*
// @run-at       document-start
// @grant        GM_addStyle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_registerMenuCommand
// ==/UserScript==

"use strict";
(() => {
  // src/constants.ts
  var APP_VERSION = true ? "1.11.6" : "1.11.6";
  var DEFAULT_SWITCH_ORDER = [
    "woodfish",
    "emerald-abyss",
    "velvet-crimson",
    "sakura-twilight",
    "cyber-grid"
  ];
  var ZEN_SCHEMES = [
    { id: "off", label: "关闭", description: "保持 Gemini 完整界面元素" },
    {
      id: "clean",
      label: "轻度精简",
      description: "隐藏顶部「下载应用」「分享」与底部免责声明/推广文字，保留输入框完整底部留白"
    },
    { id: "focus", label: "专注阅读", description: "在精简基础上，平时半透明淡化侧栏/顶栏与推荐卡片，悬停恢复" },
    { id: "pure", label: "极致纯享", description: "收起侧边栏并居中对话，隐藏推荐卡片，顶栏平时隐身悬停浮现" },
    { id: "cinema", label: "剧场宽屏", description: "纯享布局 + 对话区自动扩展至超宽视野，适合阅读长文与代码" }
  ];
  var CONFIG_STORAGE_KEY = "gemini_aurora_beautify_config_v1";
  var WALLPAPER_STORAGE_KEY = "gemini_aurora_beautify_wallpaper_v1";
  var GALLERY_STORAGE_KEY = "gemini_aurora_beautify_gallery_v1";
  var TOC_CACHE_STORAGE_KEY = "gemini_aurora_beautify_toc_cache_v1";
  var STYLE_ELEMENT_ID = "gemini-aurora-beautify-style";
  var WALLPAPER_STYLE_ID = "gemini-aurora-beautify-wallpaper";
  var BG_LAYER_ID = "gemini-aurora-beautify-bg";
  var UI_HOST_ID = "gemini-aurora-beautify-ui";
  var TOC_HOST_ID = "gemini-aurora-beautify-toc";
  var HIDDEN_ATTR = "data-ga-hidden";
  var DOWNLOAD_APP_HIDDEN_VALUE = "download-app";
  var SHARE_HIDDEN_VALUE = "share-button";
  var ACTIVE_CONV_ATTR = "data-ga-active-conv";
  var STREAMING_ATTR = "data-ga-streaming";
  var TOC_FLASH_ATTR = "data-ga-toc-flash";
  var POWER_SAVE_ATTR = "data-ga-paused";
  var IDB_NAME = "gemini_aurora_beautify_db";
  var IDB_STORE = "assets";
  var IDB_WALLPAPER_KEY = "wallpaper";
  var IDB_GALLERY_KEY = "wallpaper_gallery_v1";
  var MAX_WALLPAPER_PRESETS = 8;
  var CONFIG_LIMITS = {
    chatWidth: { min: 680, max: 1600, step: 20 },
    blurPx: { min: 0, max: 28, step: 1 },
    fontSize: { min: 13, max: 20, step: 1 },
    cardOpacity: { min: 30, max: 100, step: 5 },
    wallpaperDim: { min: 0, max: 90, step: 5 },
    fabTopPct: { min: 10, max: 90, step: 1 },
    lineHeight: { min: 1.4, max: 2.2, step: 0.05 },
    paragraphGap: { min: 4, max: 28, step: 2 },
    autoSwitchIntervalSec: { min: 5, max: 86400 }
  };
  var DEFAULT_CONFIG = {
    enabled: true,
    theme: "woodfish",
    chatWidth: 940,
    blurPx: 22,
    fontSize: 15,
    cardOpacity: 82,
    zenPreset: "off",
    codeMathPolish: true,
    streamingGlow: true,
    miniToc: true,
    fabTopPct: 50,
    fontPreset: "sans",
    lineHeight: 1.75,
    paragraphGap: 12,
    rainbowText: false,
    glowHalo: false,
    typingFx: false,
    mouseTrail: false,
    fxPalette: "rainbow",
    wallpaperDim: 45,
    wallpaperReadingGuard: true,
    autoSwitch: {
      enabled: false,
      intervalSec: 60,
      order: [...DEFAULT_SWITCH_ORDER]
    }
  };
  var FONT_STACK = '"Segoe UI Variable Text", "PingFang SC", "Microsoft YaHei UI", "Inter", system-ui, -apple-system, sans-serif';
  var MONO_FONT_STACK = '"Cascadia Code", "JetBrains Mono", "Fira Code", Consolas, monospace';
  var FONT_PRESETS = {
    sans: {
      id: "sans",
      label: "现代无衬线",
      description: "清晰通透 · 适合日常对话",
      sample: "Aa 永",
      stack: FONT_STACK
    },
    serif: {
      id: "serif",
      label: "文艺衬线体",
      description: "书卷质感 · 适合长文阅读",
      sample: "Aa 永",
      stack: '"Georgia", "Noto Serif CJK SC", "Source Han Serif SC", "Songti SC", "SimSun", "Times New Roman", serif'
    },
    mono: {
      id: "mono",
      label: "极客等宽混排",
      description: "对齐锐利 · 适合技术文档",
      sample: "Aa 01",
      stack: '"Cascadia Code", "JetBrains Mono", "Fira Code", "PingFang SC", "Microsoft YaHei UI", Consolas, monospace'
    }
  };

  // src/themes/presets.ts
  var THEMES = {
    woodfish: {
      id: "woodfish",
      shortLabel: "彩云",
      fullLabel: "彩云流光",
      name: "彩云流光 · Sunset Nebula",
      tag: "暖杏粉紫彩云",
      bg: "#110d1f",
      backdrop: "radial-gradient(64% 52% at 18% 20%, rgba(251, 146, 60, 0.30) 0%, transparent 65%), radial-gradient(56% 50% at 74% 26%, rgba(236, 72, 153, 0.26) 0%, transparent 64%), radial-gradient(62% 52% at 84% 80%, rgba(99, 102, 241, 0.24) 0%, transparent 68%), radial-gradient(58% 46% at 24% 84%, rgba(192, 132, 252, 0.22) 0%, transparent 66%), linear-gradient(145deg, #171029 0%, #0e1222 55%, #160f24 100%)",
      surface: "rgba(22, 17, 37, 0.62)",
      surfaceElevated: "rgba(28, 21, 46, 0.80)",
      userBubble: "linear-gradient(135deg, rgba(251, 146, 60, 0.22), rgba(236, 72, 153, 0.18))",
      modelCard: "rgba(20, 15, 34, 0.56)",
      border: "rgba(255, 226, 238, 0.13)",
      borderHover: "rgba(251, 191, 36, 0.38)",
      borderGlow: "rgba(251, 191, 36, 0.60)",
      text: "#fdf4f7",
      textMuted: "#b7a9c9",
      accent: "#fbbf24",
      accentSecondary: "#f472b6",
      inlineCodeBg: "rgba(251, 191, 36, 0.14)",
      inlineCodeText: "#fde68a",
      codeBg: "rgba(12, 9, 22, 0.80)",
      specular: "inset 0 1px 0 rgba(255, 236, 245, 0.14)",
      shadow: "0 16px 42px rgba(8, 4, 18, 0.48)"
    },
    "emerald-abyss": {
      id: "emerald-abyss",
      shortLabel: "翡翠",
      fullLabel: "翡翠极昼",
      name: "翡翠极昼 · Emerald Aurora",
      tag: "深海青翠极光",
      bg: "#041412",
      backdrop: "radial-gradient(66% 52% at 16% 14%, rgba(16, 185, 129, 0.28) 0%, transparent 66%), radial-gradient(54% 48% at 86% 24%, rgba(45, 212, 191, 0.22) 0%, transparent 64%), radial-gradient(60% 52% at 52% 90%, rgba(56, 189, 248, 0.18) 0%, transparent 68%), linear-gradient(160deg, #041714 0%, #051116 60%, #031512 100%)",
      surface: "rgba(7, 26, 23, 0.64)",
      surfaceElevated: "rgba(10, 34, 30, 0.82)",
      userBubble: "linear-gradient(135deg, rgba(16, 185, 129, 0.24), rgba(6, 182, 212, 0.18))",
      modelCard: "rgba(6, 23, 20, 0.56)",
      border: "rgba(167, 243, 208, 0.13)",
      borderHover: "rgba(52, 211, 153, 0.40)",
      borderGlow: "rgba(45, 212, 191, 0.58)",
      text: "#ecfdf7",
      textMuted: "#8cc2b4",
      accent: "#34d399",
      accentSecondary: "#67e8f9",
      inlineCodeBg: "rgba(52, 211, 153, 0.14)",
      inlineCodeText: "#a7f3d0",
      codeBg: "rgba(4, 16, 14, 0.82)",
      specular: "inset 0 1px 0 rgba(209, 250, 229, 0.13)",
      shadow: "0 16px 40px rgba(2, 12, 10, 0.50)"
    },
    "velvet-crimson": {
      id: "velvet-crimson",
      shortLabel: "绯夜",
      fullLabel: "绯夜魅影",
      name: "绯夜魅影 · Velvet Crimson",
      tag: "黑曜石与香槟金",
      bg: "#0c070a",
      backdrop: "radial-gradient(60% 48% at 14% 16%, rgba(225, 29, 72, 0.25) 0%, transparent 65%), radial-gradient(50% 46% at 86% 18%, rgba(251, 191, 36, 0.16) 0%, transparent 64%), radial-gradient(58% 50% at 54% 88%, rgba(159, 18, 57, 0.22) 0%, transparent 68%), linear-gradient(155deg, #13080d 0%, #0a0609 60%, #16090f 100%)",
      surface: "rgba(23, 11, 16, 0.66)",
      surfaceElevated: "rgba(32, 15, 22, 0.84)",
      userBubble: "linear-gradient(135deg, rgba(225, 29, 72, 0.24), rgba(245, 158, 11, 0.16))",
      modelCard: "rgba(20, 10, 14, 0.58)",
      border: "rgba(255, 214, 224, 0.12)",
      borderHover: "rgba(251, 113, 133, 0.40)",
      borderGlow: "rgba(251, 113, 133, 0.58)",
      text: "#fff1f4",
      textMuted: "#c59aa6",
      accent: "#fb7185",
      accentSecondary: "#fcd34d",
      inlineCodeBg: "rgba(251, 113, 133, 0.14)",
      inlineCodeText: "#fecdd3",
      codeBg: "rgba(13, 6, 9, 0.84)",
      specular: "inset 0 1px 0 rgba(255, 228, 234, 0.12)",
      shadow: "0 16px 44px rgba(8, 2, 5, 0.56)"
    },
    "sakura-twilight": {
      id: "sakura-twilight",
      shortLabel: "樱夜",
      fullLabel: "樱吹雪夜",
      name: "樱吹雪夜 · Sakura Twilight",
      tag: "靛蓝夜樱梦幻",
      bg: "#100e23",
      backdrop: "radial-gradient(62% 52% at 20% 16%, rgba(244, 114, 182, 0.25) 0%, transparent 66%), radial-gradient(54% 48% at 84% 22%, rgba(129, 140, 248, 0.24) 0%, transparent 64%), radial-gradient(58% 50% at 48% 88%, rgba(249, 168, 212, 0.18) 0%, transparent 68%), linear-gradient(150deg, #13112b 0%, #191330 55%, #0f1024 100%)",
      surface: "rgba(24, 19, 46, 0.62)",
      surfaceElevated: "rgba(32, 26, 60, 0.80)",
      userBubble: "linear-gradient(135deg, rgba(249, 168, 212, 0.22), rgba(129, 140, 248, 0.20))",
      modelCard: "rgba(21, 17, 42, 0.54)",
      border: "rgba(245, 208, 254, 0.14)",
      borderHover: "rgba(249, 168, 212, 0.42)",
      borderGlow: "rgba(249, 168, 212, 0.58)",
      text: "#fdf4fb",
      textMuted: "#b9aad8",
      accent: "#f9a8d4",
      accentSecondary: "#a5b4fc",
      inlineCodeBg: "rgba(249, 168, 212, 0.14)",
      inlineCodeText: "#fbcfe8",
      codeBg: "rgba(14, 11, 29, 0.82)",
      specular: "inset 0 1px 0 rgba(253, 242, 248, 0.14)",
      shadow: "0 16px 40px rgba(8, 5, 22, 0.48)"
    },
    "cyber-grid": {
      id: "cyber-grid",
      shortLabel: "赛博",
      fullLabel: "赛博霓虹",
      name: "赛博霓虹 · Cyberpunk",
      tag: "电光青粉微网格",
      bg: "#05060b",
      backdrop: "linear-gradient(rgba(0, 245, 212, 0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(0, 245, 212, 0.035) 1px, transparent 1px), radial-gradient(56% 48% at 15% 15%, rgba(0, 245, 212, 0.20) 0%, transparent 66%), radial-gradient(54% 48% at 86% 82%, rgba(255, 42, 133, 0.19) 0%, transparent 66%), #05060b",
      surface: "rgba(10, 13, 22, 0.72)",
      surfaceElevated: "rgba(15, 19, 32, 0.88)",
      userBubble: "linear-gradient(135deg, rgba(0, 245, 212, 0.18), rgba(255, 42, 133, 0.16))",
      modelCard: "rgba(11, 14, 24, 0.60)",
      border: "rgba(0, 245, 212, 0.22)",
      borderHover: "rgba(0, 245, 212, 0.50)",
      borderGlow: "rgba(0, 245, 212, 0.72)",
      text: "#eefcff",
      textMuted: "#88a4c2",
      accent: "#00f5d4",
      accentSecondary: "#ff2a85",
      inlineCodeBg: "rgba(0, 245, 212, 0.14)",
      inlineCodeText: "#67e8f9",
      codeBg: "rgba(6, 8, 14, 0.90)",
      specular: "inset 0 1px 0 rgba(0, 245, 212, 0.18)",
      shadow: "0 14px 38px rgba(0, 0, 0, 0.60)"
    }
  };
  function getThemePreset(id) {
    if (typeof id === "string" && Object.hasOwn(THEMES, id)) {
      return THEMES[id];
    }
    return THEMES.woodfish;
  }

  // src/storage/idb.ts
  function openDb() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === "undefined") {
        reject(new Error("IndexedDB unavailable"));
        return;
      }
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => db.close();
        resolve(db);
      };
      req.onerror = () => reject(req.error ?? new Error("IndexedDB open failed"));
    });
  }
  async function runTransaction(mode, start) {
    let db;
    try {
      db = await openDb();
      const tx = db.transaction(IDB_STORE, mode);
      return await new Promise((resolve) => {
        tx.oncomplete = () => resolve(true);
        tx.onabort = tx.onerror = () => resolve(false);
        start(tx.objectStore(IDB_STORE));
      });
    } catch {
      return false;
    } finally {
      db?.close();
    }
  }
  async function idbGetValue(key) {
    let value = null;
    const committed = await runTransaction("readonly", (store) => {
      const req = store.get(key);
      req.onsuccess = () => {
        value = req.result ?? null;
      };
    });
    return committed ? value : null;
  }
  function idbSetValue(key, value) {
    return runTransaction("readwrite", (store) => {
      if (value === null || value === void 0 || value === "") {
        store.delete(key);
      } else {
        store.put(value, key);
      }
    });
  }
  async function idbGetWallpaper() {
    const val = await idbGetValue(IDB_WALLPAPER_KEY);
    return typeof val === "string" ? val : "";
  }
  async function idbSetWallpaper(dataUrl) {
    return idbSetValue(IDB_WALLPAPER_KEY, dataUrl || null);
  }
  async function idbGetGallery() {
    return idbGetValue(IDB_GALLERY_KEY);
  }
  async function idbSetGallery(lib) {
    return idbSetValue(IDB_GALLERY_KEY, lib);
  }

  // src/storage/config.ts
  var LEGACY_THEME_MAP = {
    acrylic: "woodfish",
    aurora: "emerald-abyss",
    catppuccin: "sakura-twilight",
    nord: "emerald-abyss",
    cyber: "cyber-grid",
    paper: "woodfish",
    "ivory-silk": "woodfish",
    "matcha-paper": "emerald-abyss"
  };
  var SAFE_WALLPAPER_DATA_URL_RE = /^data:image\/[a-z0-9.+-]+(?:;[a-z0-9=._-]+)*,[a-z0-9+/=%_-]+$/i;
  function sanitizeWallpaperDataUrl(raw) {
    if (typeof raw !== "string") return "";
    const trimmed = raw.trim();
    if (!trimmed) return "";
    return SAFE_WALLPAPER_DATA_URL_RE.test(trimmed) ? trimmed : "";
  }
  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }
  function numOr(value, fallback) {
    if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return fallback;
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }
  function resolveThemeId(raw) {
    if (typeof raw !== "string") return null;
    if (Object.hasOwn(THEMES, raw)) return raw;
    if (Object.hasOwn(LEGACY_THEME_MAP, raw)) return LEGACY_THEME_MAP[raw];
    return null;
  }
  function sanitizeAutoSwitchConfig(raw) {
    const input = raw && typeof raw === "object" ? raw : {};
    const intervalSec = clamp(
      Math.round(numOr(input.intervalSec, DEFAULT_CONFIG.autoSwitch.intervalSec)),
      CONFIG_LIMITS.autoSwitchIntervalSec.min,
      CONFIG_LIMITS.autoSwitchIntervalSec.max
    );
    const rawOrder = Array.isArray(input.order) ? input.order : [];
    const order = [];
    const seen = /* @__PURE__ */ new Set();
    for (const item of rawOrder) {
      const resolved = resolveThemeId(item);
      if (resolved && !seen.has(resolved)) {
        seen.add(resolved);
        order.push(resolved);
      }
    }
    return {
      enabled: typeof input.enabled === "boolean" ? input.enabled : DEFAULT_CONFIG.autoSwitch.enabled,
      intervalSec,
      order: order.length > 0 ? order : [...DEFAULT_CONFIG.autoSwitch.order]
    };
  }
  function getNextAutoSwitchTheme(currentTheme, order) {
    if (order.length === 0) return null;
    const idx = order.indexOf(currentTheme);
    if (idx === -1) return order[0];
    const next = order[(idx + 1) % order.length];
    return next === currentTheme ? null : next;
  }
  function formatIntervalLabel(seconds) {
    const sec = Math.max(1, Math.round(seconds));
    if (sec < 60) return `${sec}秒`;
    if (sec < 3600) {
      const mins = Math.floor(sec / 60);
      const remSec = sec % 60;
      return remSec > 0 ? `${mins}分${remSec}秒` : `${mins}分钟`;
    }
    const hrs = Math.floor(sec / 3600);
    const remMin = Math.floor(sec % 3600 / 60);
    return remMin > 0 ? `${hrs}小时${remMin}分` : `${hrs}小时`;
  }
  function sanitizeConfig(raw) {
    const input = raw && typeof raw === "object" ? raw : {};
    const theme = resolveThemeId(input.theme) ?? DEFAULT_CONFIG.theme;
    const validZenIds = new Set(ZEN_SCHEMES.map((s) => s.id));
    let zenPreset = DEFAULT_CONFIG.zenPreset;
    if (typeof input.zenPreset === "string" && validZenIds.has(input.zenPreset)) {
      zenPreset = input.zenPreset;
    } else if (typeof input.zenMode === "boolean") {
      zenPreset = input.zenMode ? "clean" : "off";
    }
    const fxPalette = input.fxPalette === "gold" || input.fxPalette === "rainbow" ? input.fxPalette : DEFAULT_CONFIG.fxPalette;
    const fontPreset = typeof input.fontPreset === "string" && Object.hasOwn(FONT_PRESETS, input.fontPreset) ? input.fontPreset : DEFAULT_CONFIG.fontPreset;
    const rawLineHeight = clamp(
      numOr(input.lineHeight, DEFAULT_CONFIG.lineHeight),
      CONFIG_LIMITS.lineHeight.min,
      CONFIG_LIMITS.lineHeight.max
    );
    const lineHeight = Math.round(rawLineHeight * 100) / 100;
    const paragraphGap = Math.round(
      clamp(
        numOr(input.paragraphGap, DEFAULT_CONFIG.paragraphGap),
        CONFIG_LIMITS.paragraphGap.min,
        CONFIG_LIMITS.paragraphGap.max
      )
    );
    return {
      enabled: typeof input.enabled === "boolean" ? input.enabled : DEFAULT_CONFIG.enabled,
      theme,
      chatWidth: clamp(
        numOr(input.chatWidth, DEFAULT_CONFIG.chatWidth),
        CONFIG_LIMITS.chatWidth.min,
        CONFIG_LIMITS.chatWidth.max
      ),
      blurPx: clamp(
        numOr(input.blurPx, DEFAULT_CONFIG.blurPx),
        CONFIG_LIMITS.blurPx.min,
        CONFIG_LIMITS.blurPx.max
      ),
      fontSize: clamp(
        numOr(input.fontSize, DEFAULT_CONFIG.fontSize),
        CONFIG_LIMITS.fontSize.min,
        CONFIG_LIMITS.fontSize.max
      ),
      cardOpacity: clamp(
        numOr(input.cardOpacity, DEFAULT_CONFIG.cardOpacity),
        CONFIG_LIMITS.cardOpacity.min,
        CONFIG_LIMITS.cardOpacity.max
      ),
      zenPreset,
      codeMathPolish: typeof input.codeMathPolish === "boolean" ? input.codeMathPolish : DEFAULT_CONFIG.codeMathPolish,
      streamingGlow: typeof input.streamingGlow === "boolean" ? input.streamingGlow : DEFAULT_CONFIG.streamingGlow,
      miniToc: typeof input.miniToc === "boolean" ? input.miniToc : DEFAULT_CONFIG.miniToc,
      fabTopPct: clamp(
        numOr(input.fabTopPct, DEFAULT_CONFIG.fabTopPct),
        CONFIG_LIMITS.fabTopPct.min,
        CONFIG_LIMITS.fabTopPct.max
      ),
      fontPreset,
      lineHeight,
      paragraphGap,
      rainbowText: typeof input.rainbowText === "boolean" ? input.rainbowText : DEFAULT_CONFIG.rainbowText,
      glowHalo: typeof input.glowHalo === "boolean" ? input.glowHalo : DEFAULT_CONFIG.glowHalo,
      typingFx: typeof input.typingFx === "boolean" ? input.typingFx : DEFAULT_CONFIG.typingFx,
      mouseTrail: typeof input.mouseTrail === "boolean" ? input.mouseTrail : DEFAULT_CONFIG.mouseTrail,
      fxPalette,
      wallpaperDim: clamp(
        numOr(input.wallpaperDim, DEFAULT_CONFIG.wallpaperDim),
        CONFIG_LIMITS.wallpaperDim.min,
        CONFIG_LIMITS.wallpaperDim.max
      ),
      wallpaperReadingGuard: typeof input.wallpaperReadingGuard === "boolean" ? input.wallpaperReadingGuard : DEFAULT_CONFIG.wallpaperReadingGuard,
      autoSwitch: sanitizeAutoSwitchConfig(input.autoSwitch)
    };
  }
  var lastConfigSavedAt = 0;
  function readSavedStamp(val) {
    if (!val || typeof val !== "object" || Array.isArray(val)) return 0;
    const stamp = val._savedAt;
    return typeof stamp === "number" && Number.isFinite(stamp) && stamp > 0 ? stamp : 0;
  }
  function createDefaultBackend() {
    return {
      get(key) {
        let gmVal = null;
        try {
          if (typeof GM_getValue === "function") {
            const val = GM_getValue(key, null);
            if (val !== null && val !== void 0) gmVal = val;
          }
        } catch {
        }
        let lsVal = null;
        try {
          if (typeof window !== "undefined" && window.localStorage) {
            const raw = window.localStorage.getItem(key);
            if (raw) {
              const parsed = JSON.parse(raw);
              if (parsed !== null && parsed !== void 0) lsVal = parsed;
            }
          }
        } catch {
        }
        if (gmVal !== null && lsVal !== null) {
          return readSavedStamp(lsVal) > readSavedStamp(gmVal) ? lsVal : gmVal;
        }
        return gmVal ?? lsVal;
      },
      set(key, value) {
        let payload = value;
        if (value && typeof value === "object" && !Array.isArray(value)) {
          lastConfigSavedAt = Math.max(Date.now(), lastConfigSavedAt + 1);
          payload = { ...value, _savedAt: lastConfigSavedAt };
        }
        try {
          if (typeof GM_setValue === "function") {
            GM_setValue(key, payload);
          }
        } catch {
        }
        try {
          if (typeof window !== "undefined" && window.localStorage) {
            window.localStorage.setItem(key, JSON.stringify(payload));
          }
        } catch {
        }
      }
    };
  }
  function loadConfigAndMigrateWallpaper(backend = createDefaultBackend()) {
    const raw = backend.get(CONFIG_STORAGE_KEY);
    const config = sanitizeConfig(raw);
    let syncWallpaper = "";
    try {
      if (typeof GM_getValue === "function") {
        const gmWall = GM_getValue(WALLPAPER_STORAGE_KEY, "");
        syncWallpaper = sanitizeWallpaperDataUrl(gmWall);
      }
    } catch {
    }
    let migratedFromConfig = false;
    const embedded = raw?.wallpaperDataUrl;
    if (typeof embedded === "string" && embedded) {
      const legacyWall = sanitizeWallpaperDataUrl(embedded);
      if (!syncWallpaper && legacyWall) {
        syncWallpaper = legacyWall;
      }
      migratedFromConfig = true;
      if (syncWallpaper) {
        const stripLegacy = () => {
          const latest = backend.get(CONFIG_STORAGE_KEY);
          if (!latest || latest.wallpaperDataUrl !== embedded) return;
          const next = { ...latest };
          delete next.wallpaperDataUrl;
          backend.set(CONFIG_STORAGE_KEY, next);
        };
        let gmSaved = false;
        try {
          if (typeof GM_setValue === "function") {
            GM_setValue(WALLPAPER_STORAGE_KEY, syncWallpaper);
            gmSaved = true;
          }
        } catch {
        }
        if (gmSaved) stripLegacy();
        void idbSetWallpaper(syncWallpaper).then((saved) => {
          if (saved && !gmSaved) stripLegacy();
        });
      }
    }
    return { config, syncWallpaper, migratedFromConfig };
  }
  function saveConfig(config, backend = createDefaultBackend()) {
    const legacy = backend.get(CONFIG_STORAGE_KEY)?.wallpaperDataUrl;
    const clean = sanitizeConfig(config);
    backend.set(
      CONFIG_STORAGE_KEY,
      sanitizeWallpaperDataUrl(legacy) ? { ...clean, wallpaperDataUrl: legacy } : clean
    );
  }
  async function loadWallpaperAsync() {
    try {
      if (typeof GM_getValue === "function") {
        const gmWall = sanitizeWallpaperDataUrl(GM_getValue(WALLPAPER_STORAGE_KEY, ""));
        if (gmWall) {
          return gmWall;
        }
      }
    } catch {
    }
    return sanitizeWallpaperDataUrl(await idbGetWallpaper());
  }
  async function saveWallpaper(dataUrl) {
    const safeUrl = sanitizeWallpaperDataUrl(dataUrl);
    let gmOk = false;
    try {
      if (typeof GM_setValue === "function") {
        if (safeUrl) {
          GM_setValue(WALLPAPER_STORAGE_KEY, safeUrl);
        } else if (typeof GM_deleteValue === "function") {
          GM_deleteValue(WALLPAPER_STORAGE_KEY);
        } else {
          GM_setValue(WALLPAPER_STORAGE_KEY, "");
        }
        gmOk = true;
      }
    } catch {
      gmOk = false;
    }
    const idbOk = await idbSetWallpaper(safeUrl);
    if (gmOk && idbOk) return { ok: true, via: "GM + IndexedDB" };
    if (gmOk) return { ok: true, via: "GM_storage" };
    if (idbOk) return { ok: true, via: "IndexedDB" };
    return { ok: false, via: "none" };
  }
  function estimateDataUrlBytes(dataUrl) {
    const commaIdx = dataUrl.indexOf(",");
    if (commaIdx === -1) return dataUrl.length;
    const padding = dataUrl.endsWith("==") ? 2 : dataUrl.endsWith("=") ? 1 : 0;
    return Math.max(0, Math.floor((dataUrl.length - commaIdx - 1) * 3 / 4) - padding);
  }
  function cleanPresetName(rawName, fallback = "自定义壁纸") {
    if (typeof rawName !== "string") return fallback;
    const trimmed = rawName.replace(/\.[^.]{1,6}$/, "").trim();
    if (!trimmed) return fallback;
    return trimmed.slice(0, 36);
  }
  function sanitizeWallpaperLibrary(raw) {
    const input = raw && typeof raw === "object" ? raw : {};
    const rawPresets = Array.isArray(input.presets) ? input.presets : [];
    const presets = [];
    const seenIds = /* @__PURE__ */ new Set();
    for (const item of rawPresets) {
      if (presets.length >= MAX_WALLPAPER_PRESETS) break;
      if (!item || typeof item !== "object") continue;
      const rec = item;
      const safeUrl = sanitizeWallpaperDataUrl(rec.dataUrl);
      if (!safeUrl) continue;
      const rawId = typeof rec.id === "string" && rec.id.trim() ? rec.id.trim() : `wp-${presets.length + 1}`;
      if (seenIds.has(rawId)) continue;
      seenIds.add(rawId);
      const bytes = typeof rec.bytes === "number" && Number.isFinite(rec.bytes) && rec.bytes >= 0 ? Math.round(rec.bytes) : estimateDataUrlBytes(safeUrl);
      const createdAt = typeof rec.createdAt === "number" && Number.isFinite(rec.createdAt) ? rec.createdAt : Date.now();
      const safeThumb = sanitizeWallpaperDataUrl(rec.thumbDataUrl);
      const preset = {
        id: rawId,
        name: cleanPresetName(rec.name, `壁纸 #${presets.length + 1}`),
        dataUrl: safeUrl,
        bytes,
        createdAt
      };
      if (safeThumb && safeThumb.length < safeUrl.length) {
        preset.thumbDataUrl = safeThumb;
      }
      presets.push(preset);
    }
    const activeId = typeof input.activeId === "string" && presets.some((p) => p.id === input.activeId) ? input.activeId : null;
    const themeBindings = {};
    if (input.themeBindings && typeof input.themeBindings === "object") {
      for (const [k, v] of Object.entries(input.themeBindings)) {
        if (Object.hasOwn(THEMES, k) && typeof v === "string" && presets.some((p) => p.id === v)) {
          themeBindings[k] = v;
        }
      }
    }
    const auroraMode = typeof input.auroraMode === "boolean" ? input.auroraMode : activeId === null && presets.length > 0;
    const lib = { presets, activeId, themeBindings, auroraMode };
    const { updatedAt } = input;
    if (typeof updatedAt === "number" && Number.isSafeInteger(updatedAt) && updatedAt >= 0) {
      lib.updatedAt = updatedAt;
    }
    return lib;
  }
  function getActiveWallpaperUrl(lib) {
    if (lib.auroraMode || !lib.activeId) return "";
    return lib.presets.find((p) => p.id === lib.activeId)?.dataUrl ?? "";
  }
  function upsertWallpaperPreset(lib, input) {
    const safeUrl = sanitizeWallpaperDataUrl(input.dataUrl);
    if (!safeUrl) {
      return { ok: false, reason: "invalid", library: lib };
    }
    const rawThumb = sanitizeWallpaperDataUrl(input.thumbDataUrl);
    const safeThumb = rawThumb && rawThumb.length < safeUrl.length ? rawThumb : void 0;
    const existing = lib.presets.find((p) => p.dataUrl === safeUrl);
    if (existing) {
      const nextName = input.name ? cleanPresetName(input.name, existing.name) : existing.name;
      const updated = {
        ...existing,
        name: nextName,
        ...safeThumb ? { thumbDataUrl: safeThumb } : {}
      };
      const nextPresets = lib.presets.map((p) => p.id === existing.id ? updated : p);
      return {
        ok: true,
        library: { ...lib, presets: nextPresets, activeId: existing.id, auroraMode: false },
        preset: updated,
        activeUrl: updated.dataUrl
      };
    }
    if (lib.presets.length >= MAX_WALLPAPER_PRESETS) {
      return { ok: false, reason: "full", library: lib };
    }
    const now = Date.now();
    const id = `wp-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const preset = {
      id,
      name: cleanPresetName(input.name, `壁纸 #${lib.presets.length + 1}`),
      dataUrl: safeUrl,
      ...safeThumb ? { thumbDataUrl: safeThumb } : {},
      bytes: typeof input.bytes === "number" && Number.isFinite(input.bytes) && input.bytes >= 0 ? Math.round(input.bytes) : estimateDataUrlBytes(safeUrl),
      createdAt: now
    };
    return {
      ok: true,
      library: {
        ...lib,
        presets: [preset, ...lib.presets],
        activeId: preset.id,
        auroraMode: false
      },
      preset,
      activeUrl: preset.dataUrl
    };
  }
  function patchWallpaperThumb(lib, presetId, thumbDataUrl) {
    const safeThumb = sanitizeWallpaperDataUrl(thumbDataUrl);
    if (!safeThumb) return { library: lib, changed: false };
    const target = lib.presets.find((p) => p.id === presetId);
    if (!target || safeThumb.length >= target.dataUrl.length || target.thumbDataUrl === safeThumb) {
      return { library: lib, changed: false };
    }
    const nextPresets = lib.presets.map(
      (p) => p.id === presetId ? { ...p, thumbDataUrl: safeThumb } : p
    );
    return { library: { ...lib, presets: nextPresets }, changed: true };
  }
  function selectWallpaperPreset(lib, id) {
    if (id === null) {
      return {
        library: { ...lib, activeId: null, auroraMode: true },
        activeUrl: ""
      };
    }
    const match = lib.presets.find((p) => p.id === id);
    if (!match) {
      return { library: lib, activeUrl: getActiveWallpaperUrl(lib) };
    }
    return {
      library: { ...lib, activeId: match.id, auroraMode: false },
      activeUrl: match.dataUrl
    };
  }
  function removeWallpaperPreset(lib, id) {
    const nextPresets = lib.presets.filter((p) => p.id !== id);
    const nextBindings = {};
    for (const [k, v] of Object.entries(lib.themeBindings)) {
      if (Object.hasOwn(THEMES, k) && v && v !== id) {
        nextBindings[k] = v;
      }
    }
    const removedActive = lib.activeId === id;
    const nextActiveId = removedActive ? null : lib.activeId;
    const nextLib = {
      ...lib,
      presets: nextPresets,
      activeId: nextActiveId,
      themeBindings: nextBindings,
      auroraMode: removedActive || lib.auroraMode
    };
    return { library: nextLib, activeUrl: getActiveWallpaperUrl(nextLib) };
  }
  function bindWallpaperToTheme(lib, presetId, themeId, currentTheme) {
    const presetExists = lib.presets.some((p) => p.id === presetId);
    if (!presetExists) {
      return { library: lib, activeUrl: getActiveWallpaperUrl(lib) };
    }
    const nextBindings = {};
    for (const [k, v] of Object.entries(lib.themeBindings)) {
      if (Object.hasOwn(THEMES, k) && v && v !== presetId && k !== themeId) {
        nextBindings[k] = v;
      }
    }
    if (themeId !== null && Object.hasOwn(THEMES, themeId)) {
      nextBindings[themeId] = presetId;
    }
    const shouldActivateNow = Boolean(
      currentTheme && Object.hasOwn(nextBindings, currentTheme) && nextBindings[currentTheme] === presetId
    );
    const nextLib = {
      ...lib,
      themeBindings: nextBindings,
      activeId: shouldActivateNow ? presetId : lib.activeId,
      auroraMode: shouldActivateNow ? false : lib.auroraMode
    };
    return { library: nextLib, activeUrl: getActiveWallpaperUrl(nextLib) };
  }
  function syncLibraryForTheme(lib, themeId, forceExitAurora = false) {
    const nextAurora = forceExitAurora ? false : lib.auroraMode;
    if (nextAurora) {
      const nextLib2 = { ...lib, auroraMode: true };
      return {
        library: nextLib2,
        activeUrl: "",
        changed: nextAurora !== lib.auroraMode
      };
    }
    const boundId = Object.hasOwn(lib.themeBindings, themeId) ? lib.themeBindings[themeId] : void 0;
    if (boundId && lib.presets.some((p) => p.id === boundId)) {
      const nextLib2 = {
        ...lib,
        activeId: boundId,
        auroraMode: false
      };
      return {
        library: nextLib2,
        activeUrl: getActiveWallpaperUrl(nextLib2),
        changed: nextLib2.activeId !== lib.activeId || nextLib2.auroraMode !== lib.auroraMode
      };
    }
    const fallbackId = lib.activeId && lib.presets.some((p) => p.id === lib.activeId) ? lib.activeId : forceExitAurora && lib.presets.length > 0 ? lib.presets[0].id : null;
    const nextLib = {
      ...lib,
      activeId: fallbackId,
      auroraMode: false
    };
    return {
      library: nextLib,
      activeUrl: getActiveWallpaperUrl(nextLib),
      changed: nextLib.activeId !== lib.activeId || nextLib.auroraMode !== lib.auroraMode
    };
  }
  var lastGalleryUpdate = 0;
  async function saveWallpaperLibrary(lib) {
    const clean = sanitizeWallpaperLibrary(lib);
    lastGalleryUpdate = Math.max(Date.now(), lastGalleryUpdate + 1, (clean.updatedAt ?? 0) + 1);
    clean.updatedAt = lastGalleryUpdate;
    const idbOk = await idbSetGallery(clean);
    if (idbOk) {
      try {
        if (typeof GM_deleteValue === "function" && typeof GM_getValue === "function") {
          const fallback = readGalleryRecord(GM_getValue(GALLERY_STORAGE_KEY, null));
          if (fallback && (fallback.updatedAt ?? 0) <= clean.updatedAt) {
            GM_deleteValue(GALLERY_STORAGE_KEY);
          }
        }
      } catch {
      }
      return { ok: true, via: "IndexedDB" };
    }
    try {
      if (typeof GM_setValue === "function") {
        GM_setValue(GALLERY_STORAGE_KEY, clean);
        return { ok: true, via: "GM_storage" };
      }
    } catch {
    }
    return { ok: false, via: "none" };
  }
  function readGalleryRecord(raw) {
    if (!raw || typeof raw !== "object" || !Object.hasOwn(raw, "presets")) return null;
    const { presets } = raw;
    if (!Array.isArray(presets)) return null;
    const lib = sanitizeWallpaperLibrary(raw);
    return presets.length > 0 && !lib.presets.length ? null : lib;
  }
  async function loadWallpaperLibrary(currentActiveUrl = "") {
    const idb = readGalleryRecord(await idbGetGallery());
    let gm = null;
    try {
      if (typeof GM_getValue === "function") {
        gm = readGalleryRecord(GM_getValue(GALLERY_STORAGE_KEY, null));
      }
    } catch {
    }
    const latest = gm && (!idb || (gm.updatedAt ?? 0) > (idb.updatedAt ?? 0)) ? gm : idb;
    const lib = latest ?? sanitizeWallpaperLibrary(null);
    if (lib.presets.length || lib.auroraMode || lib.updatedAt) return lib;
    const safeCurrent = sanitizeWallpaperDataUrl(currentActiveUrl);
    if (safeCurrent) {
      const added = upsertWallpaperPreset(lib, { name: "当前壁纸", dataUrl: safeCurrent });
      if (added.ok) {
        await saveWallpaperLibrary(added.library);
        return added.library;
      }
    }
    return lib;
  }

  // src/storage/toc-cache.ts
  var MAX_CACHED_CONVERSATIONS = 40;
  var MAX_CACHED_TURNS_PER_CHAT = 200;
  var MAX_CACHED_TEXT_LEN = 2400;
  var MAX_CACHE_SERIALIZED_CHARS = 18e4;
  var APP_CHAT_RE = /^(?:\/u\/\d+)?\/app\/([a-zA-Z0-9_-]{4,})(?:\/|$)/;
  var GEM_CHAT_RE = /^(?:\/u\/\d+)?\/gem\/([a-zA-Z0-9_-]+)\/([a-zA-Z0-9_-]{4,})(?:\/|$)/;
  function extractConversationId(hrefOrPath) {
    if (!hrefOrPath || typeof hrefOrPath !== "string") return null;
    let pathname = hrefOrPath.trim();
    if (!pathname) return null;
    if (/^https?:\/\//i.test(pathname)) {
      try {
        pathname = new URL(pathname).pathname;
      } catch {
        return null;
      }
    } else {
      pathname = pathname.split(/[?#]/, 1)[0];
    }
    const appMatch = pathname.match(APP_CHAT_RE);
    if (appMatch) return `app:${appMatch[1]}`;
    const gemMatch = pathname.match(GEM_CHAT_RE);
    if (gemMatch) return `gem:${gemMatch[1]}:${gemMatch[2]}`;
    return null;
  }
  function normalizeCachedText(text) {
    const trimmed = text.trim();
    return trimmed.length > MAX_CACHED_TEXT_LEN ? trimmed.slice(0, MAX_CACHED_TEXT_LEN) : trimmed;
  }
  function toCachedTurn(turn) {
    return {
      label: turn.label.trim().slice(0, 64),
      fullText: normalizeCachedText(turn.fullText)
    };
  }
  function trimCachedTurns(turns) {
    if (turns.length <= MAX_CACHED_TURNS_PER_CHAT) return turns;
    return turns.slice(turns.length - MAX_CACHED_TURNS_PER_CHAT);
  }
  function mergeConversationTurns(cached, live, opts) {
    if (live.length === 0) {
      return { turns: [], cacheTurns: cached };
    }
    if (opts?.authoritative || cached.length === 0) {
      const turns2 = live.map((item, idx) => ({
        index: idx + 1,
        label: item.label,
        fullText: item.fullText,
        target: item.target,
        loaded: true
      }));
      return {
        turns: turns2,
        cacheTurns: trimCachedTurns(live.map(toCachedTurn))
      };
    }
    const cachedKeys = cached.map((t) => normalizeCachedText(t.fullText));
    const liveKeys = live.map((t) => normalizeCachedText(t.fullText));
    let best = null;
    for (let pos = 0; pos < cachedKeys.length; pos += 1) {
      let len = 0;
      while (pos + len < cachedKeys.length && len < liveKeys.length && cachedKeys[pos + len] === liveKeys[len]) {
        len += 1;
      }
      if (len === 0) continue;
      const reachesTail = pos + len === cachedKeys.length;
      if (!reachesTail && len < 2 && len < liveKeys.length) continue;
      if (!best || len > best.len || len === best.len && reachesTail && !best.reachesTail || len === best.len && reachesTail === best.reachesTail && pos > best.pos) {
        best = { pos, len, reachesTail };
      }
    }
    if (!best || best.pos === 0) {
      const turns2 = live.map((item, idx) => ({
        index: idx + 1,
        label: item.label,
        fullText: item.fullText,
        target: item.target,
        loaded: true
      }));
      return {
        turns: turns2,
        cacheTurns: trimCachedTurns(live.map(toCachedTurn))
      };
    }
    const prefix = cached.slice(0, best.pos);
    const turns = [
      ...prefix.map((item, idx) => ({
        index: idx + 1,
        label: item.label,
        fullText: item.fullText,
        target: null,
        loaded: false
      })),
      ...live.map((item, idx) => ({
        index: prefix.length + idx + 1,
        label: item.label,
        fullText: item.fullText,
        target: item.target,
        loaded: true
      }))
    ];
    const cacheTurns = trimCachedTurns([
      ...prefix.map(toCachedTurn),
      ...live.map(toCachedTurn)
    ]);
    return { turns, cacheTurns };
  }
  function sanitizeTurnList(raw) {
    if (!Array.isArray(raw)) return [];
    const out = [];
    for (const item of raw) {
      if (!item || typeof item !== "object") continue;
      const rec = item;
      if (typeof rec.label !== "string" || typeof rec.fullText !== "string") continue;
      const label = rec.label.trim().slice(0, 64);
      const fullText = normalizeCachedText(rec.fullText);
      if (!label || !fullText) continue;
      out.push({ label, fullText });
    }
    return trimCachedTurns(out);
  }
  function sanitizeStore(raw) {
    const store = /* @__PURE__ */ Object.create(null);
    let parsed = raw;
    if (typeof raw === "string") {
      try {
        parsed = JSON.parse(raw);
      } catch {
        return store;
      }
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return store;
    for (const [chatId, entry] of Object.entries(parsed)) {
      if (!chatId || !entry || typeof entry !== "object") continue;
      const rec = entry;
      const turns = sanitizeTurnList(rec.turns);
      if (turns.length === 0) continue;
      const updatedAt = typeof rec.updatedAt === "number" && Number.isFinite(rec.updatedAt) ? rec.updatedAt : 0;
      store[chatId] = { turns, updatedAt };
    }
    return store;
  }
  function readRawStore() {
    try {
      if (typeof GM_getValue === "function") {
        const gmVal = GM_getValue(TOC_CACHE_STORAGE_KEY, null);
        if (gmVal !== null && gmVal !== void 0) {
          return sanitizeStore(gmVal);
        }
      }
    } catch {
    }
    try {
      if (typeof localStorage !== "undefined") {
        const raw = localStorage.getItem(TOC_CACHE_STORAGE_KEY);
        if (raw) return sanitizeStore(raw);
      }
    } catch {
    }
    return /* @__PURE__ */ Object.create(null);
  }
  function jsonStringSize(value) {
    let size = value.length + 2;
    const escapes = /["\\\u0000-\u001f\ud800-\udfff]/gu;
    let match;
    while (match = escapes.exec(value)) {
      size += '"\\\b	\n\f\r'.includes(match[0]) ? 1 : 5;
    }
    return size;
  }
  function writeRawStore(store) {
    const entries = Object.entries(store).filter(([, entry]) => entry.turns.length > 0).sort((a, b) => b[1].updatedAt - a[1].updatedAt).slice(0, MAX_CACHED_CONVERSATIONS);
    const trimmed = /* @__PURE__ */ Object.create(null);
    let used = 2;
    for (const [chatId, entry] of entries) {
      const { turns, updatedAt } = entry;
      let size = (used > 2 ? 1 : 0) + jsonStringSize(chatId) + ':{"turns":[],"updatedAt":}'.length + String(Number.isFinite(updatedAt) ? updatedAt : null).length;
      let start = turns.length;
      while (start > 0) {
        const turn = turns[start - 1];
        const cost = (start < turns.length ? 1 : 0) + '{"label":,"fullText":}'.length + jsonStringSize(turn.label) + jsonStringSize(turn.fullText);
        if (used + size + cost > MAX_CACHE_SERIALIZED_CHARS) break;
        size += cost;
        start -= 1;
      }
      if (start > 0 && (used > 2 || start === turns.length)) break;
      trimmed[chatId] = start === 0 ? entry : { turns: turns.slice(start), updatedAt };
      used += size;
      if (start > 0) break;
    }
    try {
      if (typeof GM_setValue === "function") {
        GM_setValue(TOC_CACHE_STORAGE_KEY, trimmed);
        return;
      }
    } catch {
    }
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(TOC_CACHE_STORAGE_KEY, JSON.stringify(trimmed));
      }
    } catch {
    }
  }
  function loadConversationTocCache(chatId) {
    if (!chatId) return [];
    const store = readRawStore();
    if (!Object.hasOwn(store, chatId)) return [];
    return store[chatId].turns;
  }
  function saveConversationTocCache(chatId, turns, now = Date.now()) {
    if (!chatId || turns.length === 0) return;
    const store = readRawStore();
    store[chatId] = {
      turns: trimCachedTurns(turns.map(toCachedTurn)),
      updatedAt: now
    };
    writeRawStore(store);
  }

  // src/core/injector.ts
  function injectStyleById(elementId, cssText) {
    let el2 = document.getElementById(elementId);
    if (!el2) {
      el2 = document.createElement("style");
      el2.id = elementId;
      el2.type = "text/css";
      const parent = document.head || document.documentElement;
      if (parent) {
        parent.appendChild(el2);
      } else if (typeof GM_addStyle === "function") {
        GM_addStyle(cssText);
        return;
      }
    }
    if (el2.textContent !== cssText) {
      el2.textContent = cssText;
    }
  }
  function injectStyle(cssText) {
    injectStyleById(STYLE_ELEMENT_ID, cssText);
  }
  function injectWallpaperStyle(cssText) {
    injectStyleById(WALLPAPER_STYLE_ID, cssText);
  }
  function ensureBackgroundLayer(enabled) {
    if (!document.body) return null;
    let bg = document.getElementById(BG_LAYER_ID);
    if (!bg) {
      bg = document.createElement("div");
      bg.id = BG_LAYER_ID;
      bg.setAttribute("aria-hidden", "true");
      document.body.appendChild(bg);
    }
    if (!enabled) {
      const state = wallpaperStates.get(bg);
      if (state) cancelFadeOverlay(state);
      bg.style.display = "none";
    } else if (bg.style.display === "none") {
      bg.style.removeProperty("display");
    }
    return bg;
  }
  var BLOB_URL_MIN_LENGTH = 4096;
  var CROSSFADE_DURATION_MS = 280;
  var CROSSFADE_FALLBACK_MS = 360;
  var wallpaperStates = /* @__PURE__ */ new WeakMap();
  function getOrCreateLayerState(bg) {
    let state = wallpaperStates.get(bg);
    if (!state) {
      state = {
        rawUrl: "",
        objectUrl: null,
        cssUrl: "",
        fadeEl: null,
        fadeTimer: null,
        fadeRaf: null,
        pendingRevokeUrl: null
      };
      wallpaperStates.set(bg, state);
    }
    return state;
  }
  function revokeObjectUrlSafe(url) {
    if (!url) return;
    try {
      if (typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
        URL.revokeObjectURL(url);
      }
    } catch {
    }
  }
  function dataUrlToBlob(dataUrl) {
    if (typeof Blob === "undefined") return null;
    const commaIdx = dataUrl.indexOf(",");
    if (commaIdx === -1) return null;
    const header = dataUrl.slice(0, commaIdx);
    const payload = dataUrl.slice(commaIdx + 1);
    const mimeMatch = /^data:([^;,]+)/i.exec(header);
    const mime = mimeMatch?.[1] || "application/octet-stream";
    try {
      if (/;base64$/i.test(header) || /;base64;/i.test(header)) {
        if (typeof atob !== "function") return null;
        const binary = atob(payload);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) {
          bytes[i] = binary.charCodeAt(i);
        }
        return new Blob([bytes], { type: mime });
      }
      return new Blob([decodeURIComponent(payload)], { type: mime });
    } catch {
      return null;
    }
  }
  function createBlobUrlForWallpaper(safeUrl) {
    if (safeUrl.length < BLOB_URL_MIN_LENGTH || typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
      return null;
    }
    const blob = dataUrlToBlob(safeUrl);
    if (!blob) return null;
    try {
      const objectUrl = URL.createObjectURL(blob);
      return typeof objectUrl === "string" && objectUrl ? objectUrl : null;
    } catch {
      return null;
    }
  }
  function cancelFadeOverlay(state) {
    if (state.fadeRaf !== null && typeof window !== "undefined" && typeof window.cancelAnimationFrame === "function") {
      window.cancelAnimationFrame(state.fadeRaf);
      state.fadeRaf = null;
    }
    if (state.fadeTimer !== null && typeof window !== "undefined") {
      window.clearTimeout(state.fadeTimer);
      state.fadeTimer = null;
    }
    if (state.fadeEl) {
      state.fadeEl.remove?.();
      state.fadeEl = null;
    }
    if (state.pendingRevokeUrl && state.pendingRevokeUrl !== state.objectUrl) {
      revokeObjectUrlSafe(state.pendingRevokeUrl);
    }
    state.pendingRevokeUrl = null;
  }
  function prefersReducedMotion() {
    try {
      return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  }
  function startBackgroundCrossfade(bg) {
    if (!bg || typeof window === "undefined" || typeof document === "undefined" || document.hidden || bg.style?.display === "none" || prefersReducedMotion() || typeof window.getComputedStyle !== "function" || typeof document.createElement !== "function") {
      return null;
    }
    const computed = window.getComputedStyle(bg);
    const bgImage = computed?.backgroundImage ?? "";
    const bgColor = computed?.backgroundColor ?? "";
    const hasVisiblePaint = bgImage && bgImage !== "none" || bgColor && bgColor !== "transparent" && bgColor !== "rgba(0, 0, 0, 0)";
    if (!hasVisiblePaint) return null;
    const state = getOrCreateLayerState(bg);
    cancelFadeOverlay(state);
    state.pendingRevokeUrl = state.objectUrl;
    const overlay = document.createElement("div");
    overlay.className = "ga-bg-fade-out";
    overlay.setAttribute("aria-hidden", "true");
    overlay.style.position = "absolute";
    overlay.style.inset = "0";
    overlay.style.pointerEvents = "none";
    overlay.style.zIndex = "1";
    overlay.style.backgroundImage = bgImage || "none";
    overlay.style.backgroundColor = bgColor || "transparent";
    overlay.style.backgroundPosition = computed.backgroundPosition || "center";
    overlay.style.backgroundSize = computed.backgroundSize || "cover";
    overlay.style.backgroundRepeat = computed.backgroundRepeat || "no-repeat";
    overlay.style.opacity = "1";
    overlay.style.willChange = "opacity";
    overlay.style.transition = `opacity ${CROSSFADE_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;
    bg.appendChild(overlay);
    state.fadeEl = overlay;
    const cleanup = () => {
      if (state.fadeEl !== overlay) return;
      cancelFadeOverlay(state);
    };
    overlay.addEventListener?.("transitionend", (ev) => {
      const prop = ev.propertyName;
      if (!prop || prop === "opacity") cleanup();
    });
    return () => {
      if (state.fadeEl !== overlay) return;
      const triggerFade = () => {
        if (state.fadeEl !== overlay) return;
        state.fadeRaf = null;
        overlay.style.opacity = "0";
        state.fadeTimer = window.setTimeout(cleanup, CROSSFADE_FALLBACK_MS);
      };
      if (typeof window.requestAnimationFrame === "function") {
        state.fadeRaf = window.requestAnimationFrame(() => {
          if (state.fadeEl !== overlay) return;
          state.fadeRaf = window.requestAnimationFrame(triggerFade);
        });
      } else {
        triggerFade();
      }
    };
  }
  function syncBackgroundWallpaperImage(bg, url) {
    const existing = wallpaperStates.get(bg);
    if (existing && existing.rawUrl === url) return;
    const safeUrl = sanitizeWallpaperDataUrl(url);
    if (existing && existing.rawUrl === safeUrl) return;
    const state = existing ?? getOrCreateLayerState(bg);
    const prevObjectUrl = state.objectUrl;
    const nextObjectUrl = safeUrl ? createBlobUrlForWallpaper(safeUrl) : null;
    const nextCssUrl = nextObjectUrl ?? safeUrl;
    bg.style?.setProperty?.("--ga-wall-image", nextCssUrl ? `url("${nextCssUrl}")` : "none");
    state.rawUrl = safeUrl;
    state.objectUrl = nextObjectUrl;
    state.cssUrl = nextCssUrl;
    if (prevObjectUrl && prevObjectUrl !== state.pendingRevokeUrl) {
      revokeObjectUrlSafe(prevObjectUrl);
    }
  }
  function createWallpaperSpotlightSync() {
    let background = null;
    let preset = null;
    let chatWidth = 0;
    let pending = false;
    let observedBody = null;
    let observedContainer = null;
    let observedChat = null;
    function disconnect() {
      resize?.disconnect();
      mount.disconnect();
      observedBody = observedContainer = observedChat = null;
    }
    function measure() {
      pending = false;
      if (!background || !preset || document.hidden || !document.body) return;
      const centered = preset === "pure" || preset === "cinema";
      const chat = centered ? null : document.querySelector("chat-window-content") ?? document.querySelector("chat-window");
      const column = centered ? null : document.querySelector(".conversation-container");
      const container = column ?? chat;
      const targetsChanged = observedBody !== document.body || observedContainer !== container || observedChat !== chat;
      if (!centered && targetsChanged) {
        disconnect();
        observedBody = document.body;
        observedContainer = container;
        observedChat = chat;
        resize?.observe(document.body);
        if (chat && chat !== container) resize?.observe(chat);
        if (container) resize?.observe(container);
        if (!column) mount.observe(document.body, { childList: true, subtree: true });
      }
      let spotX = 50;
      if (container && window.innerWidth > 0) {
        const rect = container.getBoundingClientRect();
        if (rect.width > 0) {
          const centerX = rect.left + rect.width / 2;
          spotX = Math.round(clamp(centerX / window.innerWidth * 100, 35, 65) * 10) / 10;
        }
      }
      const value = `${spotX}%`;
      if (background.style.getPropertyValue("--ga-spot-x") !== value) {
        background.style.setProperty("--ga-spot-x", value);
      }
    }
    function schedule() {
      if (pending || !background || !preset || document.hidden) return;
      pending = true;
      if (window.requestAnimationFrame) window.requestAnimationFrame(measure);
      else measure();
    }
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
    const mount = new MutationObserver((records) => {
      if (pending || document.hidden) return;
      const selector = ".conversation-container, chat-window-content, chat-window";
      for (const { target, addedNodes } of records) {
        if (addedNodes.length === 0) continue;
        if (target instanceof Element && target.closest?.(`#${UI_HOST_ID}, #${TOC_HOST_ID}, model-response, user-query`)) {
          continue;
        }
        for (const node of addedNodes) {
          if (node instanceof Element && (node.matches(selector) || node.querySelector(selector))) {
            schedule();
            return;
          }
        }
      }
    });
    window.addEventListener("resize", schedule);
    document.addEventListener("visibilitychange", schedule);
    return (bg, zen, width) => {
      if (bg === background && zen === preset && width === chatWidth) return;
      background = bg;
      preset = zen;
      chatWidth = width;
      if (!bg || !zen || zen === "pure" || zen === "cinema") disconnect();
      schedule();
    };
  }
  function observeDomIntegrity(onEnsureStyle, onEnsureUi) {
    let observedHead = null;
    let observedBody = null;
    const headObserver = new MutationObserver(() => {
      if (!document.getElementById(STYLE_ELEMENT_ID) || !document.getElementById(WALLPAPER_STYLE_ID)) {
        onEnsureStyle();
      }
    });
    const bodyObserver = new MutationObserver(() => {
      if (!document.getElementById(UI_HOST_ID) || !document.getElementById(TOC_HOST_ID) || !document.getElementById(BG_LAYER_ID)) {
        onEnsureUi();
      }
    });
    const syncHeadObserver = () => {
      if (document.head && document.head !== observedHead) {
        headObserver.disconnect();
        observedHead = document.head;
        headObserver.observe(document.head, { childList: true, subtree: false });
      }
    };
    const attachBodyObserver = () => {
      onEnsureStyle();
      onEnsureUi();
      syncHeadObserver();
      if (document.body && document.body !== observedBody) {
        bodyObserver.disconnect();
        observedBody = document.body;
        bodyObserver.observe(document.body, { childList: true, subtree: false });
      }
    };
    syncHeadObserver();
    if (document.body) {
      attachBodyObserver();
    } else {
      window.addEventListener("DOMContentLoaded", attachBodyObserver, { once: true });
    }
    if (document.documentElement) {
      const rootObserver = new MutationObserver(() => {
        syncHeadObserver();
        if (document.body && document.body !== observedBody) {
          attachBodyObserver();
        } else if (!document.getElementById(STYLE_ELEMENT_ID) || !document.getElementById(WALLPAPER_STYLE_ID)) {
          onEnsureStyle();
        }
      });
      rootObserver.observe(document.documentElement, { childList: true, subtree: false });
    }
  }

  // src/core/dom-cleaner.ts
  var PREV_DISPLAY_ATTR = "data-ga-prev-display";
  var PREV_PRIORITY_ATTR = "data-ga-prev-display-priority";
  var DOWNLOAD_APP_EXACT_LABELS = /* @__PURE__ */ new Set([
    "下载应用",
    "下载应用程序",
    "下載應用程式",
    "下載應用",
    "获取应用",
    "獲取應用",
    "下载 gemini 应用"
  ]);
  var DOWNLOAD_APP_PHRASE = /下载应用|下載應用|下载 gemini 应用|\b(?:get|download) (?:gemini )?app\b/i;
  var SHARE_EXACT_LABELS = /* @__PURE__ */ new Set([
    "分享",
    "分享对话",
    "分享此对话",
    "分享当前对话",
    "共享",
    "share",
    "share chat",
    "share conversation",
    "share this conversation"
  ]);
  var PROTECTED_ANCESTORS = `#${UI_HOST_ID}, #${TOC_HOST_ID}, model-response, generative-ui-response, .response-container, user-query, .user-query-container, .query-text, .markdown, bard-sidenav, mat-sidenav, .sidenav-container, .mat-drawer, input-area-v2, input-area, .input-area, .input-area-container, .mat-mdc-menu-panel, .mdc-menu-surface, [role="menu"], [role="dialog"], mat-dialog-container, mdc-dialog-container`;
  var TOP_BAR_ANCESTORS = 'header, [role="banner"], top-bar-actions, .top-bar-container';
  var ICON_LIGATURE_PREFIX = /^(?:file_download|get_app|install_desktop|install_mobile|smartphone|open_in_new|ios_share|(?:download|share)(?=\s+(?:download\b|get\b|share\b|[\u3400-\u9fff])))\s+/i;
  var SKIP_ICON_TAGS = /* @__PURE__ */ new Set(["MAT-ICON", "SVG", "I"]);
  var SKIP_CLASS_FRAGMENTS = [
    "google-symbols",
    "material-symbols",
    "material-icons",
    "visually-hidden",
    "sr-only"
  ];
  var CONTAINER_CUSTOM_TAGS = /* @__PURE__ */ new Set([
    "CHAT-APP",
    "BARD-SIDENAV-CONTAINER",
    "BARD-SIDENAV",
    "MAT-SIDENAV-CONTAINER",
    "MAT-SIDENAV-CONTENT",
    "MAT-SIDENAV",
    "TOP-BAR-ACTIONS"
  ]);
  var CANDIDATE_SELECTOR = 'button, a, [role="button"], mat-chip, [tabindex]';
  var MAX_LABEL_LENGTH = 32;
  function normalizeLabel(text) {
    return text.replace(/\s+/g, " ").trim().toLowerCase();
  }
  function shouldSkipElement(elem) {
    if (SKIP_ICON_TAGS.has(elem.tagName.toUpperCase())) return true;
    if (elem.getAttribute("aria-hidden") === "true") return true;
    const cls = elem.getAttribute("class");
    if (cls) {
      const lowerCls = cls.toLowerCase();
      for (const frag of SKIP_CLASS_FRAGMENTS) {
        if (lowerCls.includes(frag)) return true;
      }
    }
    return false;
  }
  function getVisibleLabel(root) {
    const parts = [];
    const walk = (node) => {
      if (node.nodeType === 3) {
        if (node.textContent) parts.push(node.textContent);
        return;
      }
      if (node.nodeType !== 1) return;
      const elem = node;
      if (shouldSkipElement(elem)) return;
      for (let i = 0; i < elem.childNodes.length; i += 1) {
        walk(elem.childNodes[i]);
      }
    };
    walk(root);
    return normalizeLabel(parts.join("")).replace(ICON_LIGATURE_PREFIX, "");
  }
  function matchesDownloadAppLabel(raw) {
    const label = normalizeLabel(raw).replace(ICON_LIGATURE_PREFIX, "");
    if (!label || label.length > MAX_LABEL_LENGTH) return false;
    return DOWNLOAD_APP_EXACT_LABELS.has(label) || DOWNLOAD_APP_PHRASE.test(label);
  }
  function matchesElementLabel(elem, matcher) {
    const aria = elem.getAttribute("aria-label");
    if (aria && matcher(aria)) return true;
    const title = elem.getAttribute("title");
    if (title && matcher(title)) return true;
    const visibleText = getVisibleLabel(elem);
    return Boolean(visibleText && matcher(visibleText));
  }
  function isDownloadAppElement(elem) {
    if (typeof elem.closest === "function" && elem.closest(PROTECTED_ANCESTORS) !== null) {
      return false;
    }
    return matchesElementLabel(elem, matchesDownloadAppLabel);
  }
  function matchesShareLabel(raw) {
    const label = normalizeLabel(raw).replace(ICON_LIGATURE_PREFIX, "");
    if (!label || label.length > MAX_LABEL_LENGTH) return false;
    return SHARE_EXACT_LABELS.has(label);
  }
  function isTopShareElement(elem) {
    if (typeof elem.closest === "function") {
      if (elem.closest(PROTECTED_ANCESTORS) !== null) {
        return false;
      }
      const inTopBar = elem.closest(TOP_BAR_ANCESTORS) !== null;
      if (!inTopBar && typeof elem.getBoundingClientRect === "function") {
        const rect = elem.getBoundingClientRect();
        if (rect.height > 0 && rect.top > 160) {
          return false;
        }
      }
    }
    return matchesElementLabel(elem, matchesShareLabel);
  }
  function resolveHideTarget(elem) {
    const parent = elem.parentElement;
    if (parent && parent.tagName.includes("-") && !CONTAINER_CUSTOM_TAGS.has(parent.tagName.toUpperCase()) && parent.children.length === 1) {
      return parent;
    }
    return elem;
  }
  var cachedShadowRoots = /* @__PURE__ */ new Set();
  var shadowScanDirty = true;
  var lastShadowScanAt = 0;
  function collectRoots(root, scan) {
    const isDoc = typeof document !== "undefined" && root === document;
    if (!scan && !isDoc) return [root];
    if (scan && (!isDoc || shadowScanDirty)) {
      const roots2 = [root];
      const visited = /* @__PURE__ */ new Set([root]);
      const queue = [root];
      if (isDoc) {
        cachedShadowRoots.clear();
        lastShadowScanAt = Date.now();
      }
      while (queue.length > 0) {
        const current = queue.shift();
        let scanScopes = [current];
        if (isDoc && current === root && typeof current.querySelectorAll === "function") {
          const bars = Array.from(current.querySelectorAll(TOP_BAR_ANCESTORS));
          if (bars.length > 0) {
            scanScopes = bars.filter((bar) => !bar.parentElement?.closest?.(TOP_BAR_ANCESTORS));
          }
        }
        for (const scope of scanScopes) {
          if (scope !== current && "shadowRoot" in scope) {
            const barEl = scope;
            const sr = barEl.shadowRoot;
            if (sr && barEl.id !== UI_HOST_ID && barEl.id !== TOC_HOST_ID && !visited.has(sr)) {
              visited.add(sr);
              roots2.push(sr);
              queue.push(sr);
              if (isDoc) cachedShadowRoots.add(sr);
            }
          }
          const allElems = scope.querySelectorAll?.("*");
          if (!allElems) continue;
          allElems.forEach((el2) => {
            const sr = el2.shadowRoot;
            if (sr && el2.id !== UI_HOST_ID && el2.id !== TOC_HOST_ID && !visited.has(sr)) {
              visited.add(sr);
              roots2.push(sr);
              queue.push(sr);
              if (isDoc) {
                cachedShadowRoots.add(sr);
              }
            }
          });
        }
      }
      if (isDoc) {
        shadowScanDirty = false;
      }
      return roots2;
    }
    const roots = [root];
    for (const sr of cachedShadowRoots) {
      if (sr.host?.isConnected) {
        roots.push(sr);
      } else {
        cachedShadowRoots.delete(sr);
      }
    }
    return roots;
  }
  function applyHide(target, reason) {
    if (target.getAttribute(HIDDEN_ATTR) !== reason) {
      target.setAttribute(HIDDEN_ATTR, reason);
    }
    const styled = target;
    if (styled.style && typeof styled.style.setProperty === "function") {
      if (!target.hasAttribute(PREV_DISPLAY_ATTR)) {
        target.setAttribute(PREV_DISPLAY_ATTR, styled.style.display);
        target.setAttribute(PREV_PRIORITY_ATTR, styled.style.getPropertyPriority("display"));
      }
      if (styled.style.display !== "none" || styled.style.getPropertyPriority("display") !== "important") {
        styled.style.setProperty("display", "none", "important");
      }
    }
  }
  function restoreHide(target) {
    target.removeAttribute(HIDDEN_ATTR);
    const styled = target;
    if (styled.style && typeof styled.style.removeProperty === "function") {
      const prev = target.getAttribute(PREV_DISPLAY_ATTR);
      if (prev) {
        styled.style.setProperty("display", prev, target.getAttribute(PREV_PRIORITY_ATTR) ?? "");
      } else {
        styled.style.removeProperty("display");
      }
    }
    target.removeAttribute(PREV_DISPLAY_ATTR);
    target.removeAttribute(PREV_PRIORITY_ATTR);
  }
  function syncCleanUiVisibility(shouldHide, root = typeof document !== "undefined" ? document : null) {
    if (!root) return;
    const hiddenSelector = `[${HIDDEN_ATTR}="${DOWNLOAD_APP_HIDDEN_VALUE}"], [${HIDDEN_ATTR}="${SHARE_HIDDEN_VALUE}"]`;
    for (const scope of collectRoots(root, shouldHide)) {
      const stale = new Set(scope.querySelectorAll(hiddenSelector));
      const scanCandidates = (region) => {
        region.querySelectorAll(CANDIDATE_SELECTOR).forEach((candidate) => {
          const reason = isDownloadAppElement(candidate) ? DOWNLOAD_APP_HIDDEN_VALUE : isTopShareElement(candidate) ? SHARE_HIDDEN_VALUE : null;
          if (!reason) return;
          const target = resolveHideTarget(candidate);
          stale.delete(target);
          applyHide(target, reason);
        });
      };
      if (shouldHide) {
        const bars = typeof document !== "undefined" && scope === document ? scope.querySelectorAll(TOP_BAR_ANCESTORS) : null;
        if (bars?.length) {
          bars.forEach((bar) => {
            if (!bar.parentElement?.closest(TOP_BAR_ANCESTORS)) scanCandidates(bar);
          });
        } else {
          scanCandidates(scope);
        }
      }
      stale.forEach(restoreHide);
    }
  }
  function syncActiveConversationTag(enabled, root = typeof document !== "undefined" ? document : null, currentPathname = typeof window !== "undefined" ? window.location.pathname : "") {
    if (!root) return;
    const existing = root.querySelectorAll(`[${ACTIVE_CONV_ATTR}="true"]`);
    if (!enabled) {
      existing.forEach((node) => node.removeAttribute(ACTIVE_CONV_ATTR));
      return;
    }
    const sidebar = root.querySelector("bard-sidenav, mat-sidenav, .sidenav-container, .mat-drawer");
    if (!sidebar) return;
    const normalizedPath = currentPathname.replace(/\/+$/, "");
    const isSpecificChat = normalizedPath.startsWith("/app/") && normalizedPath.length > 5;
    existing.forEach((node) => node.removeAttribute(ACTIVE_CONV_ATTR));
    if (!isSpecificChat) return;
    const extractPathname = (rawHref) => {
      const trimmed = rawHref.trim();
      if (!trimmed) return "";
      try {
        const parsed = new URL(trimmed, "https://gemini.google.com");
        if (parsed.origin !== "https://gemini.google.com") return "";
        return parsed.pathname.replace(/\/+$/, "");
      } catch {
        return trimmed.split("?")[0].split("#")[0].replace(/\/+$/, "");
      }
    };
    const links = sidebar.querySelectorAll("a[href]");
    links.forEach((link) => {
      const hrefPath = extractPathname(link.getAttribute("href") ?? "");
      if (hrefPath === normalizedPath) {
        const target = link.closest('.conversation, [role="listitem"], mat-list-item') ?? link;
        target.setAttribute(ACTIVE_CONV_ATTR, "true");
      }
    });
  }
  function observeDomCleanup(shouldHide, shouldGlowConv = () => true) {
    let syncTimer = null;
    let shadowTimer = null;
    let lastPathname = typeof window !== "undefined" ? window.location.pathname : "";
    let convTagDirty = true;
    let observer = null;
    let observing = false;
    let clickAttached = false;
    const runAllSync = (forceConv = false) => {
      const hideOn = shouldHide();
      const convOn = shouldGlowConv();
      if (!hideOn && !convOn) return;
      if (hideOn) {
        syncCleanUiVisibility(true);
      }
      const currentPath = typeof window !== "undefined" ? window.location.pathname : "";
      if (convOn && (forceConv || convTagDirty || currentPath !== lastPathname)) {
        lastPathname = currentPath;
        convTagDirty = false;
        syncActiveConversationTag(true);
      }
    };
    const scheduleSync = () => {
      if (syncTimer !== null) return;
      syncTimer = window.setTimeout(() => {
        syncTimer = null;
        runAllSync(false);
      }, 180);
    };
    const runStaggeredSync = () => {
      if (!shouldHide() && !shouldGlowConv()) return;
      convTagDirty = true;
      scheduleSync();
      setTimeout(() => runAllSync(true), 400);
      setTimeout(() => runAllSync(true), 1500);
    };
    const onWindowClick = (e) => {
      if (!shouldHide() && !shouldGlowConv()) return;
      const target = e.target;
      if (target instanceof Element && target.closest(
        `#${UI_HOST_ID}, #${TOC_HOST_ID}, model-response, user-query, input-area-v2, input-area, rich-textarea`
      )) {
        return;
      }
      convTagDirty = true;
      setTimeout(() => runAllSync(true), 180);
    };
    const syncObserverState = () => {
      const needed = shouldHide() || shouldGlowConv();
      if (!needed) {
        if (observing && observer) {
          observer.disconnect();
          observing = false;
        }
        if (clickAttached && typeof window !== "undefined" && typeof window.removeEventListener === "function") {
          window.removeEventListener("click", onWindowClick, true);
          clickAttached = false;
        }
        if (syncTimer !== null && typeof window !== "undefined") {
          window.clearTimeout(syncTimer);
          syncTimer = null;
        }
        if (shadowTimer !== null && typeof window !== "undefined") {
          window.clearTimeout(shadowTimer);
          shadowTimer = null;
        }
        return;
      }
      if (!document.body) return;
      if (!observing) {
        if (!observer) {
          observer = new MutationObserver((mutations) => {
            if (!shouldHide() && !shouldGlowConv()) {
              syncObserverState();
              return;
            }
            let shouldSchedule = false;
            for (const m of mutations) {
              if (m.type === "childList" && m.addedNodes.length === 0) continue;
              if (m.target instanceof Element && m.target.closest(
                `#${UI_HOST_ID}, #${TOC_HOST_ID}, model-response, user-query, .conversation-container, .cdk-overlay-container, input-area-v2, input-area, .input-area-container, rich-textarea, .ql-editor`
              )) {
                continue;
              }
              if (m.target instanceof Element && m.target.closest("bard-sidenav, mat-sidenav")) {
                convTagDirty = true;
              }
              if (m.type === "childList" && shouldHide() && !shadowScanDirty && shadowTimer === null) {
                const remaining = 2500 - (Date.now() - lastShadowScanAt);
                if (remaining <= 0) {
                  shadowScanDirty = true;
                } else {
                  shadowTimer = window.setTimeout(() => {
                    shadowTimer = null;
                    shadowScanDirty = true;
                    if (shouldHide()) syncCleanUiVisibility(true);
                  }, remaining);
                }
              }
              shouldSchedule = true;
            }
            if (shouldSchedule) {
              scheduleSync();
            }
          });
        }
        observer.observe(document.body, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ["aria-label", "title"]
        });
        observing = true;
      }
      if (!clickAttached && typeof window !== "undefined") {
        window.addEventListener("click", onWindowClick, true);
        clickAttached = true;
      }
    };
    const startObserver = () => {
      syncObserverState();
      runStaggeredSync();
      if (typeof window !== "undefined") {
        window.addEventListener("popstate", runStaggeredSync);
      }
    };
    if (typeof document !== "undefined" && document.body) {
      startObserver();
    } else if (typeof window !== "undefined") {
      window.addEventListener("DOMContentLoaded", startObserver, { once: true });
    }
    return syncObserverState;
  }

  // src/core/power.ts
  var IDLE_PAUSE_MS = 25e3;
  var BLUR_GRACE_MS = 3500;
  function getFrameFloorMs() {
    return 24;
  }
  function evaluatePowerSave(input) {
    if (input.hidden) {
      return { paused: true, reason: "tab-hidden" };
    }
    if (!input.hasFocus && !input.isStreaming && input.blurredMs >= BLUR_GRACE_MS) {
      return { paused: true, reason: "window-blur" };
    }
    if (!input.isStreaming && input.idleMs >= IDLE_PAUSE_MS) {
      return { paused: true, reason: "user-idle" };
    }
    return { paused: false, reason: "active" };
  }
  function getAdaptiveFrameIntervalMs(params) {
    if (params.paused) return 0;
    if (!params.hasFocus && params.isStreaming) return 42;
    return getFrameFloorMs();
  }
  function createPowerSaveController(opts) {
    const activeSnapshot = () => ({
      paused: false,
      reason: "active",
      targetFps: Math.round(1e3 / getFrameFloorMs())
    });
    let snapshot = activeSnapshot();
    let started = false;
    let lastActivityAt = Date.now();
    let blurStartedAt = null;
    let lastActivityBumpAt = 0;
    const listeners = /* @__PURE__ */ new Set();
    const defaultStreamingCheck = () => typeof document !== "undefined" && document.documentElement?.getAttribute(STREAMING_ATTR) === "true";
    const checkStreaming = () => opts?.isStreaming ? opts.isStreaming() : defaultStreamingCheck();
    const windowHasFocus = () => typeof document === "undefined" || typeof document.hasFocus !== "function" || document.hasFocus();
    const computeSnapshot = () => {
      if (typeof document === "undefined") {
        return activeSnapshot();
      }
      const now = Date.now();
      const hidden = Boolean(document.hidden);
      const hasFocus = windowHasFocus();
      if (hasFocus) {
        blurStartedAt = null;
      } else if (blurStartedAt === null) {
        blurStartedAt = now;
      }
      const isStreaming = checkStreaming();
      const idleMs = Math.max(0, now - lastActivityAt);
      const blurredMs = blurStartedAt === null ? 0 : Math.max(0, now - blurStartedAt);
      const decision = evaluatePowerSave({
        hidden,
        hasFocus,
        isStreaming,
        idleMs,
        blurredMs
      });
      const interval = getAdaptiveFrameIntervalMs({
        paused: decision.paused,
        hasFocus,
        isStreaming
      });
      const targetFps = interval === 0 ? 0 : Math.round(1e3 / interval);
      return {
        paused: decision.paused,
        reason: decision.reason,
        targetFps
      };
    };
    const sync = () => {
      const next = computeSnapshot();
      const changed = next.paused !== snapshot.paused || next.reason !== snapshot.reason || next.targetFps !== snapshot.targetFps;
      snapshot = next;
      if (typeof document !== "undefined" && document.documentElement) {
        if (next.paused) {
          if (document.documentElement.getAttribute(POWER_SAVE_ATTR) !== "true") {
            document.documentElement.setAttribute(POWER_SAVE_ATTR, "true");
          }
        } else {
          document.documentElement.removeAttribute(POWER_SAVE_ATTR);
        }
      }
      if (changed) {
        listeners.forEach((cb) => cb(next));
      }
    };
    const notifyActivity = () => {
      const now = Date.now();
      const wasPaused = snapshot.paused;
      lastActivityAt = now;
      blurStartedAt = null;
      if (!wasPaused) {
        lastActivityBumpAt = now;
        return;
      }
      if (now - lastActivityBumpAt < 200) {
        return;
      }
      lastActivityBumpAt = now;
      sync();
    };
    const notifyActivityThrottled = () => {
      const now = Date.now();
      if (now - lastActivityBumpAt < 300) return;
      lastActivityBumpAt = now;
      lastActivityAt = now;
      if (snapshot.paused) {
        sync();
      }
    };
    const onVisibilityChange = () => {
      if (typeof document !== "undefined" && !document.hidden) {
        blurStartedAt = null;
        lastActivityAt = Date.now();
      }
      sync();
    };
    const start = () => {
      if (started || typeof window === "undefined" || typeof document === "undefined") return;
      started = true;
      document.addEventListener("visibilitychange", onVisibilityChange);
      window.addEventListener("focus", () => {
        blurStartedAt = null;
        notifyActivity();
      });
      window.addEventListener("blur", () => {
        if (blurStartedAt === null) {
          blurStartedAt = Date.now();
        }
        sync();
      });
      window.addEventListener("pointerdown", notifyActivity, { passive: true });
      window.addEventListener("pointermove", notifyActivityThrottled, { passive: true });
      window.addEventListener("wheel", notifyActivityThrottled, { passive: true });
      document.addEventListener("keydown", notifyActivity, { passive: true, capture: true });
      if (typeof window.setInterval === "function") {
        window.setInterval(() => {
          if (document.hidden && snapshot.paused) return;
          sync();
        }, 2e3);
      }
      sync();
    };
    return {
      start,
      sync,
      notifyActivity,
      getSnapshot: () => snapshot,
      getFrameIntervalMs: () => getAdaptiveFrameIntervalMs({
        paused: snapshot.paused,
        hasFocus: windowHasFocus(),
        isStreaming: checkStreaming()
      }),
      subscribe: (listener) => {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      }
    };
  }

  // src/core/effects.ts
  var DEFAULT_TRAIL_DECAY = 0.025;
  var MIN_TRAIL_ALPHA = 0.02;
  var FX_CANVAS_ID = "gemini-aurora-fx-canvas";
  var PALETTES = {
    rainbow: ["#fbbf24", "#f472b6", "#c084fc", "#38bdf8", "#34d399", "#fde68a"],
    gold: ["#ffd700", "#fde68a", "#fbbf24", "#f59e0b", "#fffbeb"]
  };
  function pickFxColors(palette) {
    return PALETTES[palette] ?? PALETTES.rainbow;
  }
  function measureTextNodeChar(textNode, offset, edge, createRange) {
    const len = textNode.textContent?.length ?? 0;
    if (len === 0) return null;
    const start = Math.max(0, Math.min(len - 1, offset));
    const end = Math.min(len, start + 1);
    const sub = createRange();
    sub.setStart(textNode, start);
    sub.setEnd(textNode, end);
    const r = sub.getBoundingClientRect();
    const x = edge === "right" ? r.right : r.left;
    if (r.height > 0 && (x > 0 || r.top > 0)) {
      return { x, y: r.top + r.height * 0.5, height: r.height };
    }
    return null;
  }
  function resolveCaretFromSelection(sel, createRange = () => document.createRange()) {
    if (!sel || sel.rangeCount === 0) return null;
    const baseRange = sel.getRangeAt(0);
    const range = baseRange.cloneRange();
    range.collapse(true);
    const clientRects = range.getClientRects();
    if (clientRects.length > 0) {
      const r = clientRects[0];
      if (r.height > 0 && (r.left > 0 || r.top > 0)) {
        return { x: r.left, y: r.top + r.height * 0.5, height: r.height };
      }
    }
    const container = range.startContainer;
    const offset = range.startOffset;
    if (container && container.nodeType === 3) {
      const textLen = container.textContent?.length ?? 0;
      if (offset > 0) {
        const pt = measureTextNodeChar(container, offset - 1, "right", createRange);
        if (pt) return pt;
      } else if (textLen > 0) {
        const pt = measureTextNodeChar(container, 0, "left", createRange);
        if (pt) return pt;
      }
    }
    if (container && container.nodeType === 1) {
      const elem = container;
      if (offset > 0 && elem.childNodes[offset - 1]) {
        const prevChild = elem.childNodes[offset - 1];
        if (prevChild.nodeType === 3) {
          const len = prevChild.textContent?.length ?? 0;
          if (len > 0) {
            const pt = measureTextNodeChar(prevChild, len - 1, "right", createRange);
            if (pt) return pt;
          }
        } else if (prevChild.nodeType === 1) {
          const prevEl = prevChild;
          if (prevEl.tagName !== "BR") {
            const pr = prevEl.getBoundingClientRect();
            if (pr.height > 0 && (pr.right > 0 || pr.top > 0)) {
              return { x: pr.right, y: pr.top + pr.height * 0.5, height: pr.height };
            }
          }
        }
      }
      const nextChild = elem.childNodes[offset];
      if (nextChild) {
        if (nextChild.nodeType === 3) {
          const pt = measureTextNodeChar(nextChild, 0, "left", createRange);
          if (pt) return pt;
        } else if (nextChild.nodeType === 1) {
          const nr = nextChild.getBoundingClientRect();
          if (nr.height > 0 && (nr.left > 0 || nr.top > 0)) {
            return { x: nr.left, y: nr.top + nr.height * 0.5, height: nr.height };
          }
        }
      }
    }
    const bounding = range.getBoundingClientRect();
    if (bounding.height > 0 && (bounding.left > 0 || bounding.top > 0)) {
      return {
        x: bounding.left,
        y: bounding.top + bounding.height * 0.5,
        height: bounding.height
      };
    }
    if (container && container.nodeType === 1) {
      const er = container.getBoundingClientRect();
      if (er.height > 0 && (er.left > 0 || er.top > 0)) {
        return {
          x: er.left + 4,
          y: er.top + Math.min(20, er.height * 0.5),
          height: Math.min(22, Math.max(16, er.height * 0.7))
        };
      }
    }
    return null;
  }
  function distanceSquared(dx, dy) {
    return dx * dx + dy * dy;
  }
  function fadeNodes(nodes, decay = DEFAULT_TRAIL_DECAY) {
    let live = 0;
    for (let i = 0; i < nodes.length; i += 1) {
      const node = nodes[i];
      node.alpha -= decay;
      if (node.alpha > MIN_TRAIL_ALPHA) nodes[live++] = node;
    }
    nodes.length = live;
  }
  function getDeepActiveElement() {
    let active = document.activeElement;
    while (active && active.shadowRoot?.activeElement) {
      active = active.shadowRoot.activeElement;
    }
    return active;
  }
  function getDeepSelection(target) {
    const root = typeof target.getRootNode === "function" ? target.getRootNode() : null;
    const shadow = root instanceof ShadowRoot ? root : target.shadowRoot;
    if (shadow && typeof shadow.getSelection === "function") {
      const shadowSel = shadow.getSelection();
      if (shadowSel && shadowSel.rangeCount > 0) return shadowSel;
    }
    return window.getSelection();
  }
  function resolveEventTarget(e) {
    if (typeof e.composedPath === "function") {
      const path = e.composedPath();
      if (path.length > 0) return path[0];
    }
    return e.target;
  }
  function isComposerElement(target) {
    if (!(target instanceof HTMLElement)) return false;
    if (target.closest(`#${UI_HOST_ID}`)) return false;
    if (target.tagName === "TEXTAREA") return true;
    if (target.isContentEditable) return true;
    return target.closest('rich-textarea, [contenteditable="true"]') !== null;
  }
  function getCaretPosition(target) {
    if (target.tagName === "TEXTAREA") {
      const rect = target.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return null;
      return {
        x: rect.left + Math.min(rect.width * 0.5, 48),
        y: rect.top + rect.height * 0.5,
        height: 18
      };
    }
    const fromSel = resolveCaretFromSelection(getDeepSelection(target));
    if (fromSel) return fromSel;
    const fallback = target.getBoundingClientRect();
    if (fallback.width === 0 && fallback.height === 0) return null;
    return { x: fallback.left + 16, y: fallback.top + Math.min(24, fallback.height * 0.5), height: 18 };
  }
  function findLastTextEndPoint(container) {
    const walkBack = (node) => {
      if (node.nodeType === 3 && node.textContent && node.textContent.trim().length > 0) {
        return node;
      }
      for (let i = node.childNodes.length - 1; i >= 0; i -= 1) {
        const found = walkBack(node.childNodes[i]);
        if (found) return found;
      }
      return null;
    };
    const textNode = walkBack(container);
    if (!textNode || !textNode.textContent) return null;
    const trimmedLen = textNode.textContent.replace(/\s+$/, "").length;
    if (trimmedLen === 0) return null;
    try {
      return measureTextNodeChar(textNode, trimmedLen - 1, "right", () => document.createRange());
    } catch {
      return null;
    }
  }
  function startTypingFxEngine(options) {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    const particles = [];
    let caretNodes = [];
    let streamNodes = [];
    const mouseNodes = [];
    let canvas = null;
    let ctx = null;
    let rafId = 0;
    let lastFrameAt = 0;
    let targetCaret = null;
    let visualHead = null;
    let headGlowAlpha = 0;
    let targetStream = null;
    let streamHead = null;
    let streamGlowAlpha = 0;
    let colorCycleIdx = 0;
    let latestMutatedMarkdown = null;
    let lastStreamCaretAt = 0;
    let caretUpdateRaf = 0;
    let pendingCaretTarget = null;
    let pendingBurstCount = 0;
    let prevDirtyRect = null;
    let dirtyMinX = Infinity;
    let dirtyMinY = Infinity;
    let dirtyMaxX = -Infinity;
    let dirtyMaxY = -Infinity;
    const markDirty = (x, y, pad) => {
      if (x - pad < dirtyMinX) dirtyMinX = x - pad;
      if (y - pad < dirtyMinY) dirtyMinY = y - pad;
      if (x + pad > dirtyMaxX) dirtyMaxX = x + pad;
      if (y + pad > dirtyMaxY) dirtyMaxY = y + pad;
    };
    const resetFrameDirty = () => {
      dirtyMinX = Infinity;
      dirtyMinY = Infinity;
      dirtyMaxX = -Infinity;
      dirtyMaxY = -Infinity;
    };
    const prefersReducedMotion2 = () => typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const streamEnabled = () => options.isEnabled() && (options.isStreamingGlowEnabled?.() ?? true);
    const resizeCanvas = () => {
      if (!canvas) return;
      canvas.width = Math.max(1, window.innerWidth);
      canvas.height = Math.max(1, window.innerHeight);
      prevDirtyRect = null;
    };
    const ensureCanvas = () => {
      if (!document.body) return null;
      if (!canvas || !document.body.contains(canvas)) {
        canvas = document.createElement("canvas");
        canvas.id = FX_CANVAS_ID;
        Object.assign(canvas.style, {
          position: "fixed",
          inset: "0",
          width: "100vw",
          height: "100vh",
          pointerEvents: "none",
          zIndex: "2147483635",
          display: "none"
        });
        document.body.appendChild(canvas);
        ctx = canvas.getContext("2d");
        resizeCanvas();
      }
      if (canvas.style.display === "none") {
        canvas.style.display = "block";
      }
      return ctx;
    };
    const buildStrokeStyle = (context, x1, y1, x2, y2, colors, idxOffset) => {
      const headColor = colors[(colorCycleIdx + idxOffset + 1) % colors.length];
      if (distanceSquared(x2 - x1, y2 - y1) < 16) {
        return headColor;
      }
      const grad = context.createLinearGradient(x1, y1, x2, y2);
      if (colors.length >= 2) {
        grad.addColorStop(0, "rgba(255, 255, 255, 0)");
        grad.addColorStop(0.35, colors[(colorCycleIdx + idxOffset) % colors.length]);
        grad.addColorStop(1, headColor);
      } else {
        grad.addColorStop(0, "rgba(255, 215, 0, 0)");
        grad.addColorStop(1, headColor);
      }
      return grad;
    };
    const ribbonHalfHeights = [];
    const drawCometRibbon = (context, nodes, colors, idxOffset) => {
      if (nodes.length < 2) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      const style = buildStrokeStyle(context, first.x, first.y, last.x, last.y, colors, idxOffset);
      context.save();
      context.shadowBlur = 0;
      context.beginPath();
      for (let i = 0; i < nodes.length; i += 1) {
        const t = i / (nodes.length - 1);
        const halfH = Math.max(2, nodes[i].height * 0.44 * Math.pow(t, 1.1));
        ribbonHalfHeights[i] = halfH;
        markDirty(nodes[i].x, nodes[i].y, halfH + 10);
        const py = nodes[i].y - halfH;
        if (i === 0) context.moveTo(nodes[i].x, py);
        else context.lineTo(nodes[i].x, py);
      }
      for (let i = nodes.length - 1; i >= 0; i -= 1) {
        const py = nodes[i].y + ribbonHalfHeights[i];
        context.lineTo(nodes[i].x, py);
      }
      context.closePath();
      context.globalAlpha = Math.min(0.68, last.alpha * 0.72);
      context.fillStyle = style;
      context.fill();
      context.beginPath();
      for (let i = 0; i < nodes.length; i += 1) {
        if (i === 0) context.moveTo(nodes[i].x, nodes[i].y);
        else context.lineTo(nodes[i].x, nodes[i].y);
      }
      context.strokeStyle = style;
      context.lineCap = "round";
      context.lineJoin = "round";
      context.lineWidth = 7.2;
      context.globalAlpha = Math.min(0.24, last.alpha * 0.25);
      context.stroke();
      context.lineWidth = 2.8;
      context.globalAlpha = Math.min(0.96, last.alpha);
      context.stroke();
      context.restore();
    };
    const drawGlowingHead = (context, head, alpha, colors, idxOffset) => {
      if (!head || alpha <= MIN_TRAIL_ALPHA) return;
      const headColor = colors[(colorCycleIdx + idxOffset + 1) % colors.length];
      const halfH = Math.max(7, head.height * 0.48);
      markDirty(head.x, head.y, halfH + 10);
      context.save();
      context.shadowBlur = 0;
      context.strokeStyle = headColor;
      context.lineCap = "round";
      context.globalAlpha = alpha * 0.28;
      context.lineWidth = 8;
      context.beginPath();
      context.moveTo(head.x, head.y - halfH);
      context.lineTo(head.x, head.y + halfH);
      context.stroke();
      context.globalAlpha = alpha;
      context.lineWidth = 2.6;
      context.stroke();
      context.restore();
    };
    const drawMouseRibbon = (context, colors) => {
      if (mouseNodes.length < 2) return;
      context.save();
      context.lineCap = "round";
      context.shadowBlur = 0;
      const segments = mouseNodes.length - 1;
      for (let i = 0; i < mouseNodes.length; i += 1) {
        markDirty(mouseNodes[i].x, mouseNodes[i].y, 12);
      }
      for (let pass = 0; pass < 2; pass += 1) {
        const opacity = pass === 0 ? 0.22 : 0.88;
        const baseWidth = pass === 0 ? 4.2 : 0.8;
        const taper = pass === 0 ? 5.2 : 3.4;
        for (let i = 1; i <= segments; i += 1) {
          const prev = mouseNodes[i - 1];
          const curr = mouseNodes[i];
          const t = i / segments;
          context.globalAlpha = curr.alpha * opacity * t;
          context.strokeStyle = colors[(colorCycleIdx + i) % colors.length];
          context.lineWidth = baseWidth + t * taper;
          context.beginPath();
          context.moveTo(prev.x, prev.y);
          context.lineTo(curr.x, curr.y);
          context.stroke();
        }
      }
      context.restore();
    };
    const stepChaser = (target, head, nodes) => {
      if (target && head) {
        const dx = target.x - head.x;
        const dy = target.y - head.y;
        const distSq = distanceSquared(dx, dy);
        if (distSq > 0.4 ** 2) {
          const lerp = distSq > 90 ** 2 ? 0.28 : 0.22;
          head.x += dx * lerp;
          head.y += dy * lerp;
          head.height += (target.height - head.height) * 0.3;
          nodes.push({ ...head, alpha: 0.96 });
        }
      }
      if (nodes.length > 28) nodes.splice(0, nodes.length - 28);
      fadeNodes(nodes);
    };
    const clearTyping = () => {
      if (caretUpdateRaf) window.cancelAnimationFrame(caretUpdateRaf);
      caretUpdateRaf = 0;
      pendingCaretTarget = null;
      pendingBurstCount = 0;
      particles.length = 0;
      caretNodes.length = 0;
      targetCaret = null;
      visualHead = null;
      headGlowAlpha = 0;
    };
    const clearStreaming = () => {
      latestMutatedMarkdown = null;
      streamNodes.length = 0;
      targetStream = null;
      streamHead = null;
      streamGlowAlpha = 0;
    };
    const clearFxAndStop = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = 0;
      lastFrameAt = 0;
      lastStreamCaretAt = 0;
      clearTyping();
      clearStreaming();
      mouseNodes.length = 0;
      if (ctx && canvas) {
        if (prevDirtyRect) {
          ctx.clearRect(prevDirtyRect.x, prevDirtyRect.y, prevDirtyRect.w, prevDirtyRect.h);
        } else {
          ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
        }
        canvas.style.display = "none";
      }
      prevDirtyRect = null;
    };
    let typingListenersAttached = false;
    let mouseListenerAttached = false;
    let streamObserver = null;
    let streamObserving = false;
    const detachStreamObserver = () => {
      if (streamObserving && streamObserver) {
        streamObserver.disconnect();
        streamObserving = false;
      }
    };
    const syncListenerSubscriptions = () => {
      const typingOn = options.isEnabled();
      const mouseOn = options.isMouseTrailEnabled();
      const streamOn = streamEnabled();
      if (typingOn && !typingListenersAttached) {
        document.addEventListener("input", onDocInput, true);
        document.addEventListener("compositionupdate", onDocComposition, true);
        document.addEventListener("selectionchange", onDocSelection, true);
        document.addEventListener("keyup", onDocKeyup, true);
        document.addEventListener("mouseup", onDocMouseup, true);
        typingListenersAttached = true;
      } else if (!typingOn && typingListenersAttached) {
        if (typeof document.removeEventListener === "function") {
          document.removeEventListener("input", onDocInput, true);
          document.removeEventListener("compositionupdate", onDocComposition, true);
          document.removeEventListener("selectionchange", onDocSelection, true);
          document.removeEventListener("keyup", onDocKeyup, true);
          document.removeEventListener("mouseup", onDocMouseup, true);
        }
        typingListenersAttached = false;
      }
      if (mouseOn && !mouseListenerAttached) {
        window.addEventListener("pointermove", onWindowPointerMove, { passive: true });
        mouseListenerAttached = true;
      } else if (!mouseOn && mouseListenerAttached) {
        if (typeof window.removeEventListener === "function") {
          window.removeEventListener("pointermove", onWindowPointerMove);
        }
        mouseListenerAttached = false;
      }
      if (streamOn && document.body) {
        if (!streamObserving) {
          if (!streamObserver) {
            streamObserver = new MutationObserver((mutations) => {
              if (latestMutatedMarkdown || !streamEnabled() || options.shouldPause?.()) return;
              for (let i = mutations.length - 1; i >= 0; i -= 1) {
                const m = mutations[i];
                const target = m.target instanceof Element ? m.target : m.target.parentElement;
                const markdown = target?.closest("model-response .markdown, generative-ui-response .markdown");
                if (!markdown) continue;
                latestMutatedMarkdown = markdown;
                kickLoop();
                break;
              }
            });
          }
          streamObserver.observe(document.body, { childList: true, characterData: true, subtree: true });
          streamObserving = true;
        }
      } else {
        detachStreamObserver();
      }
    };
    const syncEnabledEffects = () => {
      syncListenerSubscriptions();
      if (options.shouldPause?.() || !options.isEnabled() && !options.isMouseTrailEnabled()) {
        clearFxAndStop();
        return;
      }
      if (!options.isEnabled()) clearTyping();
      if (!streamEnabled()) clearStreaming();
      if (!options.isMouseTrailEnabled()) mouseNodes.length = 0;
    };
    const tick = (now = performance.now()) => {
      rafId = 0;
      if (options.shouldPause?.() || prefersReducedMotion2()) {
        clearFxAndStop();
        return;
      }
      const floor = getFrameFloorMs();
      const minInterval = Math.max(floor, options.getFrameIntervalMs?.() ?? floor);
      if (lastFrameAt > 0 && now - lastFrameAt < minInterval) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }
      lastFrameAt = now;
      const markdown = latestMutatedMarkdown;
      if (markdown) {
        if (now - lastStreamCaretAt >= 80) {
          latestMutatedMarkdown = null;
          lastStreamCaretAt = now;
          if (markdown.isConnected) updateStreamCaret(markdown);
        }
      }
      const context = ensureCanvas();
      if (!context || !canvas) return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (prevDirtyRect) {
        context.clearRect(prevDirtyRect.x, prevDirtyRect.y, prevDirtyRect.w, prevDirtyRect.h);
      } else {
        context.clearRect(0, 0, w, h);
      }
      resetFrameDirty();
      const colors = pickFxColors(options.getPalette());
      stepChaser(targetCaret, visualHead, caretNodes);
      headGlowAlpha = Math.max(0, headGlowAlpha - DEFAULT_TRAIL_DECAY);
      drawCometRibbon(context, caretNodes, colors, 0);
      drawGlowingHead(context, visualHead, headGlowAlpha, colors, 0);
      stepChaser(targetStream, streamHead, streamNodes);
      streamGlowAlpha = Math.max(0, streamGlowAlpha - 0.032);
      drawCometRibbon(context, streamNodes, colors, 2);
      drawGlowingHead(context, streamHead, streamGlowAlpha, colors, 2);
      fadeNodes(mouseNodes, 0.055);
      drawMouseRibbon(context, colors);
      if (particles.length > 0) {
        context.save();
        context.shadowBlur = 0;
        for (let i = particles.length - 1; i >= 0; i -= 1) {
          const p = particles[i];
          p.x += p.vx;
          p.y += p.vy;
          p.vy += 0.035;
          p.vx *= 0.98;
          p.alpha -= p.decay;
          if (p.alpha <= MIN_TRAIL_ALPHA) {
            particles.splice(i, 1);
            continue;
          }
          markDirty(p.x, p.y, p.radius * 2.4 + 2);
          context.fillStyle = p.color;
          if (p.alpha > 0.62 && particles.length <= 40) {
            context.globalAlpha = p.alpha * 0.24;
            context.beginPath();
            context.arc(p.x, p.y, p.radius * 2.1, 0, Math.PI * 2);
            context.fill();
          }
          context.globalAlpha = p.alpha;
          context.beginPath();
          context.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          context.fill();
        }
        context.restore();
      }
      if (dirtyMinX <= dirtyMaxX && dirtyMinY <= dirtyMaxY) {
        const rx = Math.max(0, Math.floor(dirtyMinX));
        const ry = Math.max(0, Math.floor(dirtyMinY));
        const rw = Math.min(w - rx, Math.ceil(dirtyMaxX) - rx);
        const rh = Math.min(h - ry, Math.ceil(dirtyMaxY) - ry);
        prevDirtyRect = rw > 0 && rh > 0 ? { x: rx, y: ry, w: rw, h: rh } : null;
      } else {
        prevDirtyRect = null;
      }
      const active = particles.length > 0 || caretNodes.length > 0 || streamNodes.length > 0 || mouseNodes.length > 0 || headGlowAlpha > MIN_TRAIL_ALPHA || streamGlowAlpha > MIN_TRAIL_ALPHA || Boolean(latestMutatedMarkdown);
      if (active) {
        rafId = window.requestAnimationFrame(tick);
      } else if (canvas) {
        if (prevDirtyRect) {
          context.clearRect(prevDirtyRect.x, prevDirtyRect.y, prevDirtyRect.w, prevDirtyRect.h);
          prevDirtyRect = null;
        }
        canvas.style.display = "none";
      }
    };
    const kickLoop = () => {
      if (options.shouldPause?.()) return;
      if (!rafId) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    if (options.onPowerSubscribe) {
      options.onPowerSubscribe((paused) => {
        if (paused) {
          clearFxAndStop();
        }
      });
    }
    const spawnBurst = (x, y, count) => {
      const colors = pickFxColors(options.getPalette());
      const maxParticles = 72;
      for (let i = 0; i < count; i += 1) {
        const angle = -Math.PI * 0.5 + (Math.random() - 0.5) * Math.PI * 1.4;
        const speed = 0.7 + Math.random() * 1.9;
        particles.push({
          x: x + (Math.random() - 0.5) * 4,
          y: y + (Math.random() - 0.5) * 6,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.4,
          radius: 1.4 + Math.random() * 1.7,
          color: colors[Math.floor(Math.random() * colors.length)],
          alpha: 0.92,
          decay: 0.028 + Math.random() * 0.02
        });
      }
      if (particles.length > maxParticles) {
        particles.splice(0, particles.length - maxParticles);
      }
    };
    const updateCaret = (target, burstCount) => {
      if (options.shouldPause?.() || !options.isEnabled()) return;
      const pos = getCaretPosition(target);
      if (!pos) return;
      if (!visualHead) {
        visualHead = { ...pos };
        caretNodes.push({ ...pos, alpha: 0.96 });
      } else {
        const jumpSq = distanceSquared(pos.x - visualHead.x, pos.y - visualHead.y);
        if (jumpSq > 420 ** 2) {
          caretNodes = [{ ...pos, alpha: 0.92 }];
          visualHead = { ...pos };
        } else if (jumpSq >= 1 ** 2) {
          caretNodes.push({ x: visualHead.x, y: visualHead.y, height: visualHead.height, alpha: 0.96 });
        }
      }
      targetCaret = pos;
      headGlowAlpha = 0.95;
      if (burstCount > 0) {
        colorCycleIdx = (colorCycleIdx + 1) % 12;
        spawnBurst(pos.x, pos.y, burstCount);
      }
      kickLoop();
    };
    const updateStreamCaret = (markdownEl) => {
      if (options.shouldPause?.() || !streamEnabled()) return;
      const pos = findLastTextEndPoint(markdownEl);
      if (!pos) return;
      if (!streamHead) {
        streamHead = { ...pos };
        streamNodes.push({ ...pos, alpha: 0.9 });
      } else {
        const jumpSq = distanceSquared(pos.x - streamHead.x, pos.y - streamHead.y);
        if (jumpSq > 360 ** 2) {
          streamNodes = [{ ...pos, alpha: 0.9 }];
          streamHead = { ...pos };
        } else if (jumpSq >= 1.5 ** 2) {
          streamNodes.push({ x: streamHead.x, y: streamHead.y, height: streamHead.height, alpha: 0.9 });
        }
      }
      targetStream = pos;
      streamGlowAlpha = 0.85;
    };
    const flushCaretUpdate = () => {
      caretUpdateRaf = 0;
      const target = pendingCaretTarget;
      const burst = pendingBurstCount;
      pendingCaretTarget = null;
      pendingBurstCount = 0;
      if (target && target.isConnected) {
        updateCaret(target, burst);
      }
    };
    const scheduleCaretUpdate = (target, burstCount) => {
      pendingCaretTarget = target;
      if (burstCount > pendingBurstCount) {
        pendingBurstCount = burstCount;
      }
      if (!caretUpdateRaf) {
        caretUpdateRaf = window.requestAnimationFrame(flushCaretUpdate);
      }
    };
    const onDocInput = (e) => {
      if (options.shouldPause?.() || !options.isEnabled()) return;
      const raw = resolveEventTarget(e);
      if (isComposerElement(raw)) {
        scheduleCaretUpdate(raw, 5);
      }
    };
    const onDocComposition = (e) => {
      if (options.shouldPause?.() || !options.isEnabled()) return;
      const raw = resolveEventTarget(e);
      if (isComposerElement(raw)) {
        scheduleCaretUpdate(raw, 2);
      }
    };
    const onDocSelection = () => {
      if (options.shouldPause?.() || !options.isEnabled()) return;
      const active = getDeepActiveElement();
      if (isComposerElement(active)) {
        scheduleCaretUpdate(active, 0);
      }
    };
    const onDocKeyup = (e) => {
      if (options.shouldPause?.() || !options.isEnabled()) return;
      if (e.key.startsWith("Arrow") || e.key === "Backspace" || e.key === "Delete" || e.key === "Home" || e.key === "End" || e.key === "Enter") {
        const raw = resolveEventTarget(e);
        if (isComposerElement(raw)) {
          scheduleCaretUpdate(raw, 0);
        }
      }
    };
    const onDocMouseup = (e) => {
      if (options.shouldPause?.() || !options.isEnabled()) return;
      const raw = resolveEventTarget(e);
      if (isComposerElement(raw)) {
        scheduleCaretUpdate(raw, 0);
      }
    };
    const onWindowPointerMove = (e) => {
      if (options.shouldPause?.() || !options.isMouseTrailEnabled()) return;
      const maxMouseNodes = 24;
      const last = mouseNodes[mouseNodes.length - 1];
      if (last && distanceSquared(e.clientX - last.x, e.clientY - last.y) < 9) {
        return;
      }
      if (mouseNodes.length >= maxMouseNodes) {
        const node = mouseNodes.shift();
        node.x = e.clientX;
        node.y = e.clientY;
        node.alpha = 0.92;
        mouseNodes.push(node);
      } else {
        mouseNodes.push({ x: e.clientX, y: e.clientY, alpha: 0.92 });
      }
      colorCycleIdx = (colorCycleIdx + 1) % 12;
      kickLoop();
    };
    syncListenerSubscriptions();
    if (!document.body) {
      window.addEventListener("DOMContentLoaded", syncListenerSubscriptions, { once: true });
    }
    window.addEventListener("resize", resizeCanvas);
    return syncEnabledEffects;
  }

  // src/core/streaming.ts
  var STOP_LABEL_RE = /(?:stop|cancel|停止|中止|暂停)/i;
  var VOICE_EXCLUDE_RE = /(?:voice|mic|record|dictat|语音|麦克风|录音)/i;
  var ACTIVE_RESPONSE_SELECTOR = 'model-response [aria-busy="true"], model-response .streaming, model-response.is-streaming, model-response .generating, model-response mat-progress-bar, model-response .avatar_spinner_animation, model-response .avatar-spinner, model-response lottie-animation[playing], generative-ui-response [aria-busy="true"], .response-container [aria-busy="true"]';
  var ACTIVE_RESPONSE_LOCAL_SELECTOR = '[aria-busy="true"], .streaming, .generating, mat-progress-bar, .avatar_spinner_animation, .avatar-spinner, lottie-animation[playing]';
  var BUTTON_SELECTOR = 'button, [role="button"]';
  var INPUT_SELECTOR = "input-area-v2, input-area, .bottom-container";
  var RESPONSE_SELECTOR = "model-response, generative-ui-response";
  function containsMatch(nodes, selector) {
    for (const node of nodes) {
      if (node instanceof Element && (node.matches(selector) || node.querySelector(selector))) {
        return true;
      }
    }
    return false;
  }
  var STOP_BUTTON_ICON_SELECTOR = '.stop-icon, [class*="stop-icon"], [class*="stop_icon"], [data-test-id*="stop"]';
  var STREAMING_BURST_MS = 950;
  var mutationBurstUntil = 0;
  var mutationBurstTimer = null;
  function isResponseNodeActive(el2) {
    if (typeof el2.matches === "function" && el2.matches('.is-streaming, [aria-busy="true"]')) {
      return true;
    }
    return Boolean(el2.querySelector(ACTIVE_RESPONSE_LOCAL_SELECTOR));
  }
  function detectStreamingReason(root = typeof document !== "undefined" ? document : null, hints) {
    if (!root) return null;
    if (hints?.lastResponse?.isConnected) {
      if (isResponseNodeActive(hints.lastResponse)) {
        return "active-marker";
      }
    } else if (root.querySelector(ACTIVE_RESPONSE_SELECTOR)) {
      return "active-marker";
    }
    const inputRegions = hints?.inputRegion?.isConnected ? [hints.inputRegion] : root.querySelectorAll(INPUT_SELECTOR);
    for (const region of inputRegions) {
      const buttons = region.querySelectorAll(BUTTON_SELECTOR);
      for (const btn of buttons) {
        if (btn.getAttribute("aria-disabled") === "true") continue;
        if ("disabled" in btn && btn.disabled) continue;
        if (btn.querySelector(STOP_BUTTON_ICON_SELECTOR)) {
          return "stop-button";
        }
        const icon = btn.querySelector("mat-icon");
        const labelParts = [
          btn.getAttribute("aria-label") ?? "",
          btn.getAttribute("title") ?? "",
          btn.getAttribute("data-test-id") ?? "",
          btn.getAttribute("class") ?? "",
          icon?.textContent ?? "",
          icon?.getAttribute("fonticon") ?? "",
          icon?.getAttribute("data-mat-icon-name") ?? ""
        ].join(" ").trim();
        if (!labelParts) continue;
        if (VOICE_EXCLUDE_RE.test(labelParts)) continue;
        if (STOP_LABEL_RE.test(labelParts)) {
          return "stop-button";
        }
        const cls = (btn.getAttribute("class") ?? "").toLowerCase();
        if (cls.includes("send-button") && btn.querySelector("svg rect")) {
          return "stop-button";
        }
      }
    }
    return null;
  }
  function getEffectiveReason(root, includeRuntimeSignals, hints) {
    const domReason = detectStreamingReason(root, hints);
    if (domReason) return domReason;
    if (includeRuntimeSignals && Date.now() < mutationBurstUntil) {
      return "mutation-burst";
    }
    return "idle";
  }
  function syncStreamingTag(enabled, root = typeof document !== "undefined" ? document : null, includeRuntimeSignals = false, hints) {
    if (!root) return false;
    const docEl = typeof document !== "undefined" && root === document ? document.documentElement : null;
    const reason = enabled ? getEffectiveReason(root, includeRuntimeSignals, hints) : "idle";
    if (!enabled || reason === "idle") {
      const hasDocTag = docEl ? docEl.getAttribute(STREAMING_ATTR) === "true" : true;
      const hasHintTag = hints?.lastResponse?.getAttribute(STREAMING_ATTR) === "true";
      if (!hints || hasDocTag || hasHintTag) {
        root.querySelectorAll(`[${STREAMING_ATTR}="true"]`).forEach((node) => {
          node.removeAttribute(STREAMING_ATTR);
        });
      }
      if (docEl && hasDocTag) docEl.removeAttribute(STREAMING_ATTR);
      return false;
    }
    const previous = root.querySelectorAll(`[${STREAMING_ATTR}="true"]`);
    const target = hints?.lastResponse?.isConnected ? hints.lastResponse : (() => {
      const targets = root.querySelectorAll(
        "model-response, generative-ui-response:not(model-response *), .response-container:not(model-response *):not(generative-ui-response *)"
      );
      return targets[targets.length - 1];
    })();
    previous.forEach((node) => {
      if (node !== target && node !== docEl) {
        node.removeAttribute(STREAMING_ATTR);
      }
    });
    if (target && target.getAttribute(STREAMING_ATTR) !== "true") {
      target.setAttribute(STREAMING_ATTR, "true");
    }
    if (docEl && docEl.getAttribute(STREAMING_ATTR) !== "true") {
      docEl.setAttribute(STREAMING_ATTR, "true");
    }
    return Boolean(target || docEl);
  }
  function observeStreamingState(isEnabled) {
    const startedAt = Date.now();
    let syncTimer = null;
    let lastSyncedAt = 0;
    let cachedLastResponse = null;
    let cachedInputRegion = null;
    let observer = null;
    let observing = false;
    const refreshLastResponse = () => {
      const responses = document.querySelectorAll(RESPONSE_SELECTOR);
      cachedLastResponse = responses[responses.length - 1] ?? null;
      return cachedLastResponse;
    };
    const getInputRegion = () => {
      if (!cachedInputRegion?.isConnected) {
        cachedInputRegion = document.querySelector(INPUT_SELECTOR);
      }
      return cachedInputRegion;
    };
    const runSync = () => {
      lastSyncedAt = Date.now();
      const enabled = isEnabled();
      if (!enabled) {
        cachedLastResponse = null;
        cachedInputRegion = null;
        syncStreamingTag(false, document, true);
        return;
      }
      if (!cachedLastResponse?.isConnected) refreshLastResponse();
      syncStreamingTag(true, document, true, {
        lastResponse: cachedLastResponse,
        inputRegion: getInputRegion()
      });
    };
    const bumpMutationBurst = () => {
      mutationBurstUntil = Date.now() + STREAMING_BURST_MS;
      if (mutationBurstTimer !== null) {
        window.clearTimeout(mutationBurstTimer);
      }
      mutationBurstTimer = window.setTimeout(() => {
        mutationBurstTimer = null;
        runSync();
      }, STREAMING_BURST_MS + 40);
    };
    const scheduleSync = () => {
      if (syncTimer !== null) return;
      const elapsed = Date.now() - lastSyncedAt;
      const delayMs = elapsed >= 240 ? 32 : 240 - elapsed;
      syncTimer = window.setTimeout(() => {
        syncTimer = null;
        runSync();
      }, delayMs);
    };
    const detachObserver = () => {
      if (observing && observer) {
        observer.disconnect();
        observing = false;
      }
      if (syncTimer !== null && typeof window !== "undefined") {
        window.clearTimeout(syncTimer);
        syncTimer = null;
      }
    };
    const ensureObserver = () => {
      if (!document.body) return;
      if (!isEnabled()) {
        detachObserver();
        runSync();
        return;
      }
      if (observing) return;
      if (!observer) {
        observer = new MutationObserver((mutations) => {
          if (!isEnabled()) {
            detachObserver();
            runSync();
            return;
          }
          let sawExternalMutation = false;
          const canDetectBurst = Date.now() - startedAt >= 1200;
          if (cachedLastResponse && mutations.some(
            (m) => m.type === "childList" && (containsMatch(m.addedNodes, RESPONSE_SELECTOR) || containsMatch(m.removedNodes, RESPONSE_SELECTOR))
          )) {
            cachedLastResponse = null;
          }
          let lastResponse = cachedLastResponse;
          const inputRegion = getInputRegion();
          for (const m of mutations) {
            const targetEl = m.target instanceof Element ? m.target : m.target.parentElement;
            if (!targetEl || targetEl.closest(
              `#${UI_HOST_ID}, #${TOC_HOST_ID}, rich-textarea, .ql-editor, [contenteditable="true"], textarea`
            )) {
              continue;
            }
            const inInput = inputRegion?.isConnected ? inputRegion.contains(targetEl) : Boolean(targetEl.closest(INPUT_SELECTOR));
            if (inInput && !targetEl.closest(BUTTON_SELECTOR)) {
              if (m.attributeName !== "role" && !containsMatch(m.addedNodes, BUTTON_SELECTOR) && !containsMatch(m.removedNodes, BUTTON_SELECTOR)) {
                continue;
              }
            }
            if (m.type === "attributes" && !inInput) {
              if (!lastResponse?.isConnected) lastResponse = refreshLastResponse();
              if (!lastResponse?.contains(targetEl)) continue;
            }
            if (!inInput && lastResponse?.isConnected && !lastResponse.contains(targetEl)) {
              const anyResponse = targetEl.closest(RESPONSE_SELECTOR);
              if (anyResponse && anyResponse !== lastResponse) continue;
            }
            sawExternalMutation = true;
            if (!canDetectBurst) break;
            if (m.type !== "characterData" && !m.addedNodes.length) continue;
            const markdown = targetEl.closest("model-response .markdown, generative-ui-response .markdown");
            if (!markdown) continue;
            if (!lastResponse?.isConnected) lastResponse = refreshLastResponse();
            if (lastResponse?.contains(markdown)) {
              bumpMutationBurst();
              break;
            }
          }
          if (sawExternalMutation) {
            scheduleSync();
          }
        });
      }
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: [
          "aria-label",
          "aria-busy",
          "aria-disabled",
          "disabled",
          "class",
          "fonticon",
          "data-mat-icon-name",
          "data-test-id",
          "title",
          "role",
          "playing"
        ]
      });
      observing = true;
    };
    const start = () => {
      runSync();
      ensureObserver();
    };
    if (typeof document !== "undefined" && document.body) {
      start();
    } else if (typeof window !== "undefined") {
      window.addEventListener("DOMContentLoaded", start, { once: true });
    }
    return () => {
      if (typeof document !== "undefined" && document.body) {
        ensureObserver();
      }
    };
  }

  // src/styles/color.ts
  function scaleCssAlpha(cssValue, opacityPercent) {
    const factor = Math.max(0, Math.min(100, opacityPercent)) / 100;
    if (factor === 1) return cssValue;
    return cssValue.replace(
      /rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([0-9]*\.?[0-9]+)\s*\)/gi,
      (_match, r, g, b, a) => {
        const baseAlpha = Number.parseFloat(a);
        if (!Number.isFinite(baseAlpha)) return _match;
        const nextAlpha = Math.max(0, Math.min(1, baseAlpha * factor));
        const formatted = Number(nextAlpha.toFixed(3)).toString();
        return `rgba(${r}, ${g}, ${b}, ${formatted})`;
      }
    );
  }
  function hexToRgba(hex, alpha) {
    const clampedAlpha = Math.max(0, Math.min(1, Number.isFinite(alpha) ? alpha : 0));
    const formattedAlpha = Number(clampedAlpha.toFixed(3)).toString();
    const normalized = hex.trim().replace(/^#/, "");
    let r = 8;
    let g = 11;
    let b = 18;
    if (/^[0-9a-f]{3}$/i.test(normalized)) {
      r = Number.parseInt(normalized[0] + normalized[0], 16);
      g = Number.parseInt(normalized[1] + normalized[1], 16);
      b = Number.parseInt(normalized[2] + normalized[2], 16);
    } else if (/^[0-9a-f]{6}$/i.test(normalized)) {
      r = Number.parseInt(normalized.slice(0, 2), 16);
      g = Number.parseInt(normalized.slice(2, 4), 16);
      b = Number.parseInt(normalized.slice(4, 6), 16);
    }
    return `rgba(${r}, ${g}, ${b}, ${formattedAlpha})`;
  }

  // src/styles/effects.ts
  function buildEffectsCss(cfg) {
    const parts = [];
    const stopButton = `[${STREAMING_ATTR}="true"] :is(input-area-v2, input-area) :is(button, [role="button"]):is([aria-label*="Stop" i], [aria-label*="停止"], [aria-label*="中止"], [aria-label*="暂停"], [data-test-id*="stop"], .stop, :has(.stop-icon), :has(mat-icon[fonticon*="stop" i]))`;
    const streamingEnabled = cfg.streamingGlow !== false;
    const streamingTargets = ["model-response", "generative-ui-response", ".response-container"].map((origin) => `${origin}[${STREAMING_ATTR}="true"]`);
    if (cfg.glowHalo) {
      parts.push(`
      @keyframes ga-halo-breathe {
        0%, 100% { opacity: 0.68; }
        50% { opacity: 1; }
      }
    `);
    }
    if (cfg.rainbowText) {
      parts.push(`
      @keyframes ga-rainbow-flow {
        0% { background-position: 0% 50%; }
        100% { background-position: 100% 50%; }
      }
    `);
    }
    if (cfg.glowHalo) {
      const haloGradient = "conic-gradient(from 135deg, var(--ga-accent) 0deg, var(--ga-accent-secondary) 120deg, var(--ga-border-glow) 240deg, var(--ga-accent) 360deg)";
      const outerBloom = "0 10px 30px rgba(0, 0, 0, 0.40), 0 0 22px -6px var(--ga-border-glow)";
      parts.push(`
      /* 流光呼吸光环：悬浮输入坞 */
      input-area-v2,
      input-area,
      .text-input-field:not(input-area-v2 *):not(input-area *) {
        position: relative !important;
        border-color: transparent !important;
        box-shadow: ${outerBloom}, var(--ga-specular) !important;
      }

      input-area-v2::after,
      input-area::after,
      .text-input-field:not(input-area-v2 *):not(input-area *)::after {
        content: "";
        position: absolute;
        inset: -1px;
        padding: 1.5px;
        border-radius: inherit;
        background: ${haloGradient};
        -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
        -webkit-mask-composite: xor;
        mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
        mask-composite: exclude;
        pointer-events: none;
        will-change: opacity;
        animation: ga-halo-breathe 5s ease-in-out infinite;
        opacity: 0.86;
      }

      input-area-v2:focus-within::after,
      input-area:focus-within::after,
      .text-input-field:not(input-area-v2 *):not(input-area *):focus-within::after {
        opacity: 1;
        padding: 2px;
      }

      /* 流光呼吸光环：侧边栏当前选中会话 */
      [${ACTIVE_CONV_ATTR}="true"],
      bard-sidenav .conversation.selected,
      bard-sidenav [aria-current="page"],
      bard-sidenav [aria-selected="true"],
      mat-sidenav [aria-current="page"],
      mat-sidenav .mdc-list-item--activated {
        position: relative !important;
        border-radius: 12px !important;
        background: var(--ga-surface-elevated) !important;
        box-shadow: 0 0 18px -6px var(--ga-border-glow) !important;
      }

      [${ACTIVE_CONV_ATTR}="true"]::after,
      bard-sidenav .conversation.selected::after,
      bard-sidenav [aria-current="page"]::after,
      bard-sidenav [aria-selected="true"]::after,
      mat-sidenav [aria-current="page"]::after,
      mat-sidenav .mdc-list-item--activated::after {
        content: "";
        position: absolute;
        inset: 0;
        padding: 1.5px;
        border-radius: inherit;
        background: ${haloGradient};
        -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
        -webkit-mask-composite: xor;
        mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
        mask-composite: exclude;
        pointer-events: none;
        will-change: opacity;
        animation: ga-halo-breathe 4.5s ease-in-out infinite;
      }
    `);
    }
    if (cfg.rainbowText) {
      const textGradient = "linear-gradient(95deg, #ff8fab 0%, #ffd166 10%, #5eead4 20%, #60a5fa 30%, #c084fc 40%, #ff8fab 50%, #ffd166 60%, #5eead4 70%, #60a5fa 80%, #c084fc 90%, #ff8fab 100%)";
      const replyTarget = ":is(model-response, generative-ui-response, .response-container, message-content:not(user-query *)) .markdown";
      const citationRoots = "source-footnote, sources-carousel-inline, source-inline-chip, .source-inline-chip-container, inline-source-card, source-card";
      const limits = `table, ${citationRoots}, code-block, .code-block, .katex, .math-block, .math-inline, pre`;
      const blocks = ":is(p, li, h1, h2, h3, h4, blockquote)";
      const tail = `:scope > :nth-last-child(-n+2)${blocks}, :scope > :nth-last-child(-n+2) ${blocks}`;
      parts.push(`
      /* AI 回复高辨识度彩虹流光文字（排除表格与行内资料引用组件以保持清晰易读） */
      @supports (-webkit-background-clip: text) {
        @scope (${replyTarget}) to (${limits}) {
          ${blocks} {
            background-image: ${textGradient} !important;
            background-size: 200% 100% !important;
            -webkit-background-clip: text !important;
            background-clip: text !important;
            -webkit-text-fill-color: transparent !important;
            color: transparent !important;
            text-shadow: none !important;
          }
          :is(strong, b, em) {
            -webkit-text-fill-color: inherit !important;
          }
        }

        html[${POWER_SAVE_ATTR}="true"] {
          --ga-rainbow-state: paused;
        }
        @scope (:is(${streamingTargets.join(", ")}) .markdown) to (${limits}) {
          ${tail} {
            animation: ga-rainbow-flow 8s steps(32) infinite;
            animation-play-state: var(--ga-rainbow-state, running);
          }
          @media (prefers-reduced-motion: reduce) {
            ${tail} { animation: none !important; }
          }
        }

        ${replyTarget} :is(code-block, .code-block) .code-block-decoration,
        ${replyTarget} :is(code-block, .code-block) .code-block-decoration * {
          background-image: none !important;
          -webkit-background-clip: border-box !important;
          background-clip: border-box !important;
          -webkit-text-fill-color: currentColor !important;
          animation: none !important;
        }

        ${replyTarget} :is(.katex, .math-block, .math-inline) {
          background-image: none !important;
          -webkit-background-clip: border-box !important;
          background-clip: border-box !important;
          color: var(--ga-text) !important;
          -webkit-text-fill-color: currentColor !important;
          animation: none !important;
        }

        ${replyTarget} :is(.katex, .math-block, .math-inline) * {
          background-image: none !important;
          -webkit-background-clip: border-box !important;
          background-clip: border-box !important;
          -webkit-text-fill-color: currentColor !important;
          animation: none !important;
        }

        ${replyTarget} :is(code, pre) {
          background-image: none !important;
          -webkit-background-clip: border-box !important;
          background-clip: border-box !important;
          color: var(--ga-text);
          -webkit-text-fill-color: currentColor !important;
          animation: none !important;
        }

        ${replyTarget} :is(code, pre) * {
          background-image: none !important;
          -webkit-background-clip: border-box !important;
          background-clip: border-box !important;
          -webkit-text-fill-color: currentColor !important;
          animation: none !important;
        }

        ${replyTarget} :is(${citationRoots}) {
          background-image: none !important;
          -webkit-background-clip: border-box !important;
          background-clip: border-box !important;
          color: var(--ga-text) !important;
          -webkit-text-fill-color: var(--ga-text) !important;
          animation: none !important;
        }

        ${replyTarget} :is(mat-icon, svg, button) {
          color: var(--ga-text) !important;
          -webkit-text-fill-color: var(--ga-text) !important;
        }

        @scope (${replyTarget}) to (code-block, .code-block, pre) {
          :scope code {
            -webkit-text-fill-color: var(--ga-inline-code-text) !important;
            color: var(--ga-inline-code-text) !important;
          }
        }

        ${replyTarget} a {
          background-image: none !important;
          -webkit-background-clip: border-box !important;
          background-clip: border-box !important;
          -webkit-text-fill-color: var(--ga-accent) !important;
          color: var(--ga-accent) !important;
          animation: none !important;
        }
      }
    `);
    }
    if (streamingEnabled) {
      parts.push(`
      @keyframes ga-streaming-breathe {
        0%, 100% { opacity: 0.45; }
        50% { opacity: 1; }
      }

      @keyframes ga-stop-pulse {
        0%, 100% {
          transform: scale(1);
          opacity: 0.8;
        }
        50% {
          transform: scale(1.06);
          opacity: 1;
        }
      }

      ${streamingTargets.join(",\n      ")} {
        position: relative !important;
        outline: 1.5px solid var(--ga-border-glow);
        outline-offset: 2px;
      }

      ${streamingTargets.map((selector) => `${selector}::before`).join(",\n      ")} {
        content: "";
        position: absolute;
        inset: -2px;
        padding: 2px;
        border-radius: inherit;
        background: linear-gradient(125deg, var(--ga-accent), var(--ga-accent-secondary), var(--ga-accent));
        box-shadow: 0 0 18px -2px var(--ga-border-glow);
        -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
        -webkit-mask-composite: xor;
        mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
        mask-composite: exclude;
        pointer-events: none;
        z-index: 2;
        animation: ga-streaming-breathe 2.2s ease-in-out infinite;
      }

      html${stopButton} {
        border-radius: 999px !important;
        outline: 2px solid var(--ga-border-glow);
        outline-offset: 2px;
        animation: ga-stop-pulse 1.6s ease-in-out infinite;
      }
    `);
    }
    parts.push(`
    @keyframes ga-toc-target-flash {
      0% {
        outline: 2.5px solid var(--ga-accent);
        outline-offset: 4px;
        filter: drop-shadow(0 0 18px var(--ga-border-glow)) brightness(1.08);
      }
      100% {
        outline: 2.5px solid transparent;
        outline-offset: 8px;
        filter: drop-shadow(0 0 0 transparent) brightness(1);
      }
    }

    [${TOC_FLASH_ATTR}="true"] {
      border-radius: 12px !important;
      animation: ga-toc-target-flash 1.15s ease-out forwards;
    }
  `);
    const animated = [];
    if (cfg.glowHalo) {
      animated.push(
        "input-area-v2::after",
        "input-area::after",
        ".text-input-field::after",
        `[${ACTIVE_CONV_ATTR}="true"]::after`,
        "bard-sidenav .conversation.selected::after",
        'bard-sidenav [aria-current="page"]::after',
        'bard-sidenav [aria-selected="true"]::after',
        'mat-sidenav [aria-current="page"]::after',
        "mat-sidenav .mdc-list-item--activated::after"
      );
    }
    if (streamingEnabled) {
      for (const selector of streamingTargets) {
        animated.push(`${selector}::before`);
      }
    }
    const pausedRoot = `html[${POWER_SAVE_ATTR}="true"]`;
    const paused = animated.map((selector) => `${pausedRoot} ${selector}`);
    paused.push(`${pausedRoot} [${TOC_FLASH_ATTR}="true"]`);
    if (streamingEnabled) {
      animated.push(`html${stopButton}`);
      paused.push(`${pausedRoot}${stopButton}`);
    }
    parts.push(`
    @media (prefers-reduced-motion: reduce) {
      [${TOC_FLASH_ATTR}="true"] { animation: none !important; }
      ${animated.length ? `${animated.join(",\n      ")} { animation: none !important; }` : ""}
    }
  `);
    if (paused.length) {
      parts.push(`
      /* 后台/失焦/无操作时自动暂停连续 CSS 动画，恢复即无缝继续 */
      ${paused.join(",\n      ")} {
        animation-play-state: paused !important;
      }
    `);
    }
    return parts.join("\n");
  }

  // src/styles/zen.ts
  var CLEAN_RULES = `
  /* 轻度精简：隐藏顶部「下载应用」「分享」、底部免责声明与推广提示，收紧底部留白 */
  :is(
    html body [${HIDDEN_ATTR}="${DOWNLOAD_APP_HIDDEN_VALUE}"],
    :root [${HIDDEN_ATTR}="${DOWNLOAD_APP_HIDDEN_VALUE}"],
    html body [${HIDDEN_ATTR}="${SHARE_HIDDEN_VALUE}"],
    :root [${HIDDEN_ATTR}="${SHARE_HIDDEN_VALUE}"],
    [data-test-id*="download-app"],
    [data-test-id*="get-app"],
    [data-testid*="download-app"],
    [data-testid*="get-app"],
    a[href*="gemini.google/download"],
    a[href*="play.google.com/store/apps/details?id=com.google.android.apps.bard"],
    a[href*="apps.apple.com"],
    button[aria-label*="下载应用"],
    a[aria-label*="下载应用"],
    button[aria-label="Get app" i],
    a[aria-label="Get app" i],
    button[aria-label="Download app" i],
    a[aria-label="Download app" i],
    top-bar-actions [data-test-id*="share"],
    top-bar-actions [data-testid*="share"],
    header [data-test-id*="share"],
    [role="banner"] [data-test-id*="share"],
    top-bar-actions button[aria-label*="分享"],
    top-bar-actions button[aria-label*="Share" i],
    .bottom-container .disclaimer-container,
    .bottom-container [class*="disclaimer"],
    hallucination-disclaimer,
    .hallucination-disclaimer,
    .upsell-container,
    [data-test-id*="upsell"],
    [data-testid*="upsell"],
    [data-test-id*="promo"]
  ):not(
    model-response, user-query, .markdown, .query-text, .user-query-container, generative-ui-response, .response-container,
    model-response *, user-query *, .markdown *, .query-text *, .user-query-container *, generative-ui-response *, .response-container *
  ) {
    display: none !important;
  }

  chat-window .bottom-container,
  .bottom-container {
    padding-bottom: 24px !important;
    overflow: visible !important;
  }

  chat-window .bottom-container > .input-area-container,
  .bottom-container > .input-area-container,
  .input-area-container {
    margin-bottom: 4px !important;
    overflow: visible !important;
  }
`;
  var FOCUS_RULES = `
  /* 专注阅读：平时淡化边栏/顶栏与推荐卡片，悬停恢复 */
  bard-sidenav,
  mat-sidenav,
  .mat-drawer,
  header,
  [role="banner"]:not(header *),
  top-bar-actions:not(header *):not([role="banner"] *),
  .top-bar-container:not(header *):not([role="banner"] *):not(top-bar-actions *) {
    opacity: 0.30 !important;
    transition: opacity 0.22s ease !important;
  }

  bard-sidenav:hover,
  bard-sidenav:focus-within,
  mat-sidenav:hover,
  mat-sidenav:focus-within,
  .mat-drawer:hover,
  .mat-drawer:focus-within,
  header:hover,
  header:focus-within,
  [role="banner"]:not(header *):hover,
  [role="banner"]:not(header *):focus-within,
  top-bar-actions:not(header *):not([role="banner"] *):hover,
  top-bar-actions:not(header *):not([role="banner"] *):focus-within,
  .top-bar-container:not(header *):not([role="banner"] *):not(top-bar-actions *):hover,
  .top-bar-container:not(header *):not([role="banner"] *):not(top-bar-actions *):focus-within {
    opacity: 1 !important;
  }

  suggestion-chip,
  .suggestion-chip {
    opacity: 0.42 !important;
  }

  suggestion-chip:hover,
  .suggestion-chip:hover {
    opacity: 1 !important;
  }
`;
  var PURE_LAYOUT_RULES = `
  /* 极致纯享：折叠侧边栏并重置内容居中，隐藏推荐卡片，顶栏悬停显形 */
  bard-sidenav,
  mat-sidenav,
  .mat-drawer {
    width: 0 !important;
    min-width: 0 !important;
    max-width: 0 !important;
    opacity: 0 !important;
    overflow: hidden !important;
    pointer-events: none !important;
    border: none !important;
  }

  mat-sidenav-content,
  .mat-drawer-content {
    margin-left: 0 !important;
    margin-right: 0 !important;
  }

  .mat-drawer-backdrop {
    display: none !important;
  }

  suggestion-chip,
  .suggestion-chip,
  .suggestion-chips-container {
    display: none !important;
  }

  header,
  [role="banner"]:not(header *),
  top-bar-actions:not(header *):not([role="banner"] *),
  .top-bar-container:not(header *):not([role="banner"] *):not(top-bar-actions *) {
    opacity: 0 !important;
    transition: opacity 0.22s ease !important;
  }

  header:hover,
  header:focus-within,
  [role="banner"]:not(header *):hover,
  [role="banner"]:not(header *):focus-within,
  top-bar-actions:not(header *):not([role="banner"] *):hover,
  top-bar-actions:not(header *):not([role="banner"] *):focus-within,
  .top-bar-container:not(header *):not([role="banner"] *):not(top-bar-actions *):hover,
  .top-bar-container:not(header *):not([role="banner"] *):not(top-bar-actions *):focus-within {
    opacity: 1 !important;
  }
`;
  var CINEMA_EXTRA_RULES = `
  /* 剧场宽屏：释放横向对话视野，提升长文与代码阅读体验 */
  .conversation-container,
  .gemini-conversation-container,
  chat-window-content .conversation-container,
  .input-area-container,
  .bottom-container > .input-area-container {
    max-width: max(var(--ga-chat-width), min(92vw, 1380px)) !important;
  }

  message-content,
  .markdown,
  .markdown p,
  .markdown li {
    line-height: 1.78 !important;
  }
`;
  function buildZenCss(preset) {
    switch (preset) {
      case "off":
        return "";
      case "clean":
        return CLEAN_RULES;
      case "focus":
        return `${CLEAN_RULES}
${FOCUS_RULES}`;
      case "pure":
        return `${CLEAN_RULES}
${PURE_LAYOUT_RULES}`;
      case "cinema":
        return `${CLEAN_RULES}
${PURE_LAYOUT_RULES}
${CINEMA_EXTRA_RULES}`;
    }
  }

  // src/styles/builder.ts
  function buildWallpaperBackdrop(baseLayer, theme, dimAlpha) {
    if (dimAlpha <= 0) {
      return baseLayer;
    }
    const accentAlpha = Math.round(Math.min(0.38, dimAlpha * 0.422) * 1e3) / 1e3;
    const secondaryAlpha = Math.round(Math.min(0.36, dimAlpha * 0.4) * 1e3) / 1e3;
    const centerAlpha = Math.round((0.08 * dimAlpha + 0.12 * dimAlpha * dimAlpha) * 1e3) / 1e3;
    const midAlpha = Math.round(dimAlpha * 0.54 * 1e3) / 1e3;
    const edgeAlpha = Math.round(Math.min(0.88, 1.18 * dimAlpha - 0.22 * dimAlpha * dimAlpha) * 1e3) / 1e3;
    return [
      `radial-gradient(38% 36% at 0% 0%, ${hexToRgba(theme.accent, accentAlpha)} 0%, transparent 72%)`,
      `radial-gradient(38% 36% at 100% 0%, ${hexToRgba(theme.accentSecondary, secondaryAlpha)} 0%, transparent 72%)`,
      `radial-gradient(38% 36% at 0% 100%, ${hexToRgba(theme.accentSecondary, secondaryAlpha)} 0%, transparent 72%)`,
      `radial-gradient(38% 36% at 100% 100%, ${hexToRgba(theme.accent, accentAlpha)} 0%, transparent 72%)`,
      `radial-gradient(ellipse 58% 54% at var(--ga-spot-x, 50%) 48%, ${hexToRgba(theme.bg, centerAlpha)} 0%, ${hexToRgba(theme.bg, centerAlpha)} 28%, ${hexToRgba(theme.bg, midAlpha)} 66%, ${hexToRgba(theme.bg, edgeAlpha)} 100%)`,
      baseLayer
    ].join(", ");
  }
  function buildBackdropRules(cfg, t, wallpaperDataUrl, mode) {
    const dimAlpha = clamp(
      numOr(cfg.wallpaperDim, DEFAULT_CONFIG.wallpaperDim),
      CONFIG_LIMITS.wallpaperDim.min,
      CONFIG_LIMITS.wallpaperDim.max
    ) / 100;
    const safeWallpaperUrl = sanitizeWallpaperDataUrl(wallpaperDataUrl);
    const hasWallpaper = Boolean(safeWallpaperUrl);
    const readingBase = hasWallpaper && cfg.wallpaperReadingGuard ? hexToRgba(t.bg, 0.62) : "transparent";
    const readingCardBase = hasWallpaper && cfg.wallpaperReadingGuard ? hexToRgba(t.bg, 0.52) : "transparent";
    if (hasWallpaper && mode === "external") {
      const image = buildWallpaperBackdrop("var(--ga-wall-image, none)", t, dimAlpha);
      return {
        readingBase,
        readingCardBase,
        rules: `background-image: ${image} !important;
      background-position: center !important;
      background-size: cover !important;
      background-repeat: no-repeat !important;`
      };
    }
    const backdropRule = hasWallpaper ? buildWallpaperBackdrop(
      `url("${safeWallpaperUrl}") center / cover no-repeat${mode === "fixed" ? " fixed" : ""}`,
      t,
      dimAlpha
    ) : t.backdrop;
    const backdropSizeRule = !hasWallpaper && t.id === "cyber-grid" ? "background-size: 48px 48px, 48px 48px, cover, cover, cover !important;" : "background-size: cover !important;";
    return {
      readingBase,
      readingCardBase,
      rules: `background: ${backdropRule} !important;
      ${backdropSizeRule}`
    };
  }
  function buildWallpaperCss(cfg, wallpaperDataUrl = "", options) {
    if (!cfg.enabled) {
      return `:root { --ga-reading-base: transparent; --ga-reading-card-base: transparent; }
    #${BG_LAYER_ID} { display: none !important; }`;
    }
    const t = getThemePreset(cfg.theme);
    const { rules, readingBase, readingCardBase } = buildBackdropRules(
      cfg,
      t,
      wallpaperDataUrl,
      options?.externalImageVar ? "external" : "inline"
    );
    return `
    :root { --ga-reading-base: ${readingBase}; --ga-reading-card-base: ${readingCardBase}; }
    #${BG_LAYER_ID} {
      display: block !important;
      position: fixed !important;
      inset: 0 !important;
      z-index: -1 !important;
      pointer-events: none !important;
      contain: layout paint style !important;
      transform: translateZ(0) !important;
      ${rules}
      background-color: ${t.bg} !important;
    }
  `;
  }
  function buildDocumentCardCss(cardSheen, cardShadow) {
    const scope = ":is(model-response, generative-ui-response, .response-container, message-content:not(user-query *))";
    const cardSelector = ':is(.chip-lr, [class*="immersive-entry"], [class*="attachment-card"])';
    const safeParentGuard = ":not(.markdown):not(message-content):not(model-response):not(generative-ui-response):not(.response-container)";
    return `
    /* 对话内嵌文档/附件卡片（Google 文档 / Canvas / Workspace 卡片）烟熏玻璃与排版精修（零嵌套滤镜） */
    ${scope} div${safeParentGuard}:has(> .chip-lr) {
      max-width: 100% !important;
      width: auto !important;
    }

    ${scope} div${safeParentGuard}:has(> .chip-lr + .chip-lr) {
      display: flex !important;
      flex-wrap: wrap !important;
      gap: 12px !important;
      align-items: stretch !important;
      margin: 14px 0 !important;
    }

    ${scope} ${cardSelector} {
      background-color: transparent !important;
      background: ${cardSheen}, var(--ga-surface-elevated) !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
      border: 1px solid var(--ga-border) !important;
      border-radius: 16px !important;
      box-shadow: ${cardShadow}, var(--ga-specular) !important;
      color: var(--ga-text) !important;
      width: auto !important;
      min-width: min(340px, 100%) !important;
      max-width: min(620px, 100%) !important;
      height: auto !important;
      min-height: 68px !important;
      padding: 12px 16px !important;
      margin: 14px 0 !important;
      align-items: center !important;
      transition: border-color 0.2s ease, box-shadow 0.2s ease, transform 0.18s ease !important;
    }

    ${scope} div${safeParentGuard}:has(> .chip-lr + .chip-lr) > ${cardSelector} {
      margin: 0 !important;
      flex: 1 1 320px !important;
    }

    ${scope} ${cardSelector}:hover {
      border-color: var(--ga-border-glow) !important;
      box-shadow: ${cardShadow}, var(--ga-specular), 0 0 20px -6px var(--ga-border-glow) !important;
      transform: translateY(-1px) !important;
    }

    @scope (${scope} ${cardSelector}) to (button, [role="button"], mat-icon, svg, .google-symbols, .material-icons) {
      :is(div, span, p, a) {
        white-space: normal !important;
        overflow: visible !important;
        text-overflow: unset !important;
        word-break: break-word !important;
        line-height: 1.45 !important;
        max-width: 100% !important;
      }
    }

    ${scope} ${cardSelector} :is(button, [role="button"]) {
      background: rgba(255, 255, 255, 0.08) !important;
      border: 1px solid var(--ga-border-hover) !important;
      border-radius: 999px !important;
      color: var(--ga-accent) !important;
      font-weight: 600 !important;
      white-space: nowrap !important;
      transition: background 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease !important;
    }

    ${scope} ${cardSelector} :is(button, [role="button"]):hover {
      background: var(--ga-inline-code-bg) !important;
      border-color: var(--ga-accent) !important;
      box-shadow: 0 0 14px -4px var(--ga-border-glow) !important;
    }
  `;
  }
  function buildCodeAndMathCss() {
    return `
    /* 行内代码青色微光胶囊与按键徽章 */
    @scope (.markdown, message-content) to (pre, code-block, .code-block) {
      code {
        background: var(--ga-inline-code-bg) !important;
        color: var(--ga-inline-code-text) !important;
        border: 1px solid var(--ga-border) !important;
        border-radius: 6px !important;
        padding: 1.5px 6px !important;
        vertical-align: 0.03em !important;
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06) !important;
        font-family: ${MONO_FONT_STACK} !important;
        font-size: 0.89em !important;
      }
    }

    .markdown kbd,
    message-content kbd {
      background: rgba(255, 255, 255, 0.08) !important;
      color: var(--ga-text) !important;
      border: 1px solid var(--ga-border) !important;
      border-bottom-width: 2px !important;
      border-radius: 6px !important;
      padding: 1px 6px !important;
      font-family: ${MONO_FONT_STACK} !important;
      font-size: 0.84em !important;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.10) !important;
    }

    /* 7. 代码块与数学公式精修（消除内层嵌套 backdrop-filter 重绘） */
    .markdown .md-has-block-component:has(code-block),
    response-element:has(> code-block) {
      max-width: 100% !important;
    }

    code-block,
    .code-block:not(code-block *) {
      display: block !important;
      background: var(--ga-code-bg) !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
      border: 1px solid var(--ga-border) !important;
      border-radius: 14px !important;
      overflow: hidden !important;
      margin: 14px 0 !important;
      padding: 0 !important;
      color: var(--ga-text) !important;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.24), var(--ga-specular) !important;
      transition: border-color 0.2s ease, box-shadow 0.2s ease !important;
    }

    code-block::before,
    code-block::after,
    code-block .code-block::before,
    code-block .code-block::after {
      content: none !important;
      display: none !important;
    }

    code-block:hover,
    .code-block:not(code-block *):hover {
      border-color: var(--ga-border-hover) !important;
    }

    code-block > :not(.code-block-decoration):not(pre),
    code-block .code-block,
    code-block .code-block-internal-container,
    code-block .formatted-code-block-internal-container,
    .code-block .formatted-code-block-internal-container {
      background: transparent !important;
      background-color: transparent !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
      border: none !important;
      border-radius: 0 !important;
      box-shadow: none !important;
      margin: 0 !important;
      padding: 0 !important;
    }

    code-block .code-block-decoration,
    .code-block .code-block-decoration {
      border-bottom: 1px solid var(--ga-border) !important;
      background: rgba(255, 255, 255, 0.03) !important;
      margin: 0 !important;
      padding: 8px 14px !important;
      min-height: 36px !important;
      color: var(--ga-text-muted) !important;
    }

    code-block .code-block-decoration > :not(.buttons):not(button):not(mat-icon),
    .code-block .code-block-decoration > :not(.buttons):not(button):not(mat-icon) {
      font-family: ${MONO_FONT_STACK} !important;
      font-size: 12px !important;
      font-weight: 600 !important;
      letter-spacing: 0.03em !important;
      color: var(--ga-accent) !important;
    }

    code-block .code-block-decoration button,
    .code-block .code-block-decoration button {
      color: var(--ga-text-muted) !important;
      border-radius: 8px !important;
      transition: color 0.16s ease, background 0.16s ease !important;
    }

    code-block .code-block-decoration button:hover,
    .code-block .code-block-decoration button:hover {
      color: var(--ga-accent) !important;
      background: rgba(255, 255, 255, 0.08) !important;
    }

    code-block pre,
    .code-block pre,
    code-block code,
    .code-block code {
      background: transparent !important;
      background-color: transparent !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
      border: none !important;
      border-radius: 0 !important;
      box-shadow: none !important;
      margin: 0 !important;
      padding: 0 !important;
    }

    code-block pre,
    .code-block pre {
      margin: 0 !important;
      padding: 14px 18px !important;
      overflow-x: auto !important;
      tab-size: 2 !important;
    }

    code-block pre,
    code-block code,
    .code-block pre,
    .code-block code {
      font-family: ${MONO_FONT_STACK} !important;
      font-size: calc(var(--ga-font-size) - 1.5px) !important;
      line-height: 1.66 !important;
      font-variant-ligatures: contextual !important;
    }

    code-block pre::selection,
    code-block code::selection,
    .code-block pre::selection,
    .code-block code::selection {
      background: rgba(255, 255, 255, 0.16) !important;
    }

    /* KaTeX 独立公式块与行内公式玻璃卡片精修 */
    .markdown .math-block,
    message-content .math-block,
    .markdown > .katex-display {
      background: rgba(255, 255, 255, 0.028) !important;
      border: 1px solid var(--ga-border) !important;
      border-radius: 14px !important;
      padding: 14px 20px !important;
      margin: 14px 0 !important;
      overflow-x: auto !important;
      overflow-y: hidden !important;
      text-align: center !important;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06) !important;
      transition: border-color 0.2s ease, background 0.2s ease !important;
    }

    .markdown .math-block:hover,
    message-content .math-block:hover,
    .markdown > .katex-display:hover {
      border-color: var(--ga-border-hover) !important;
      background: rgba(255, 255, 255, 0.04) !important;
    }

    .markdown .math-block .katex-display,
    message-content .math-block .katex-display {
      background: transparent !important;
      border: none !important;
      box-shadow: none !important;
      margin: 0 !important;
      padding: 2px 0 !important;
    }

    .markdown .katex,
    message-content .katex {
      color: var(--ga-text) !important;
    }

    .markdown .math-block .katex,
    message-content .math-block .katex,
    .markdown > .katex-display > .katex {
      font-size: calc(var(--ga-font-size) + 2px) !important;
      line-height: 1.45 !important;
    }

    .markdown :is(p, li, blockquote) .katex:not(.katex-display *),
    message-content .math-inline .katex {
      padding: 0 2px !important;
      font-size: 1.04em !important;
    }

    .markdown .katex .katex-svg:not(.katex-svg-colored),
    message-content .katex .katex-svg:not(.katex-svg-colored) {
      filter: invert(100%) !important;
    }

    .markdown table :is(.math-block, .katex-display),
    message-content table :is(.math-block, .katex-display) {
      background: transparent !important;
      border: none !important;
      border-radius: 0 !important;
      padding: 2px 0 !important;
      margin: 0 !important;
      box-shadow: none !important;
      text-align: start !important;
    }
  `;
  }
  function buildThemeCss(cfg, wallpaperDataUrl = "", options) {
    if (!cfg.enabled) {
      return `
      ${options?.externalWallpaperLayer ? "" : ":root { --ga-reading-base: transparent; --ga-reading-card-base: transparent; }"}
      #${UI_HOST_ID} { font-family: ${FONT_STACK}; }
    `;
    }
    const t = getThemePreset(cfg.theme);
    const blur = clamp(
      numOr(cfg.blurPx, DEFAULT_CONFIG.blurPx),
      CONFIG_LIMITS.blurPx.min,
      CONFIG_LIMITS.blurPx.max
    );
    const width = clamp(
      numOr(cfg.chatWidth, DEFAULT_CONFIG.chatWidth),
      CONFIG_LIMITS.chatWidth.min,
      CONFIG_LIMITS.chatWidth.max
    );
    const fontSize = clamp(
      numOr(cfg.fontSize, DEFAULT_CONFIG.fontSize),
      CONFIG_LIMITS.fontSize.min,
      CONFIG_LIMITS.fontSize.max
    );
    const fontPreset = typeof cfg.fontPreset === "string" && Object.hasOwn(FONT_PRESETS, cfg.fontPreset) ? cfg.fontPreset : DEFAULT_CONFIG.fontPreset;
    const readingFont = FONT_PRESETS[fontPreset].stack;
    const lineHeight = Math.round(
      clamp(
        numOr(cfg.lineHeight, DEFAULT_CONFIG.lineHeight),
        CONFIG_LIMITS.lineHeight.min,
        CONFIG_LIMITS.lineHeight.max
      ) * 100
    ) / 100;
    const paragraphGap = Math.round(
      clamp(
        numOr(cfg.paragraphGap, DEFAULT_CONFIG.paragraphGap),
        CONFIG_LIMITS.paragraphGap.min,
        CONFIG_LIMITS.paragraphGap.max
      )
    );
    const cardOpacity = clamp(
      numOr(cfg.cardOpacity, DEFAULT_CONFIG.cardOpacity),
      CONFIG_LIMITS.cardOpacity.min,
      CONFIG_LIMITS.cardOpacity.max
    );
    const surface = scaleCssAlpha(t.surface, cardOpacity);
    const surfaceElevated = scaleCssAlpha(t.surfaceElevated, cardOpacity);
    const userBubble = scaleCssAlpha(t.userBubble, cardOpacity);
    const userBubbleBase = scaleCssAlpha(t.modelCard, Math.round(cardOpacity * 0.65));
    const modelCard = scaleCssAlpha(t.modelCard, cardOpacity);
    const codeBg = scaleCssAlpha(t.codeBg, Math.max(60, cardOpacity));
    const backdrop = options?.externalWallpaperLayer ? null : buildBackdropRules(cfg, t, wallpaperDataUrl, "fixed");
    const { step, max } = CONFIG_LIMITS.blurPx;
    const strength = Math.max(0, blur - step) / (max - step);
    const glassFilter = (minPx, maxPx) => {
      if (blur === 0) return "none";
      const px = minPx + (maxPx - minPx) * strength;
      return `blur(${Math.round(px * 100) / 100}px)`;
    };
    const sidebarGlass = glassFilter(4, 10);
    const topbarGlass = glassFilter(2, 8);
    const inputGlass = glassFilter(4, 8);
    const popupGlass = glassFilter(5, 12);
    const cardSheen = `linear-gradient(150deg, ${hexToRgba(t.accent, 0.09)} 0%, ${hexToRgba(t.accentSecondary, 0.05)} 34%, transparent 72%)`;
    const bubbleShadow = "0 6px 20px rgba(0, 0, 0, 0.22)";
    const cardShadow = "0 8px 26px rgba(0, 0, 0, 0.18)";
    const quoteWash = "rgba(255, 255, 255, 0.035)";
    const tableSurfaceBg = hexToRgba(t.bg, 0.68);
    const tableOuterBorder = hexToRgba(t.accent, 0.44);
    const tableHeaderBorder = hexToRgba(t.accent, 0.42);
    const tableCellBorder = hexToRgba(t.accent, 0.22);
    const tableHeaderBg = `linear-gradient(135deg, ${hexToRgba(t.accent, 0.16)}, ${hexToRgba(t.accentSecondary, 0.11)})`;
    const tableStripeBg = hexToRgba(t.accentSecondary, 0.035);
    const tableHoverBg = hexToRgba(t.accent, 0.1);
    const selectionBg = hexToRgba(t.accent, 0.28);
    const sourceWrappers = ":is(source-footnote, sources-carousel-inline, source-inline-chip, .source-inline-chip-container)";
    const sourceCards = ":is(inline-source-card, source-card)";
    const overlaySourceCards = ":is(inline-source-card, source-card, sources-carousel-inline, source-footnote)";
    const sourcePillBg = `linear-gradient(135deg, ${hexToRgba(t.accent, 0.18)}, ${hexToRgba(t.accentSecondary, 0.14)}), linear-gradient(${hexToRgba(t.bg, 0.72)}, ${hexToRgba(t.bg, 0.72)})`;
    const sourcePillHoverBg = `linear-gradient(135deg, ${hexToRgba(t.accent, 0.28)}, ${hexToRgba(t.accentSecondary, 0.22)}), linear-gradient(${hexToRgba(t.bg, 0.82)}, ${hexToRgba(t.bg, 0.82)})`;
    const sourcePillBorder = hexToRgba(t.accent, 0.44);
    const scrollThumb = "rgba(150, 165, 190, 0.26)";
    const scrollThumbHover = "rgba(150, 165, 190, 0.48)";
    const docCardRules = buildDocumentCardCss(cardSheen, cardShadow);
    const codeMathRules = cfg.codeMathPolish !== false ? buildCodeAndMathCss() : "";
    const zenRules = buildZenCss(cfg.zenPreset);
    const effectsRules = buildEffectsCss(cfg);
    const darkModeContrastRules = `
      /* 深色主题文字与占位符对比度兜底（适配浅色原生状态） */
      bard-sidenav,
      mat-sidenav,
      .sidenav-container,
      .mat-drawer {
        color: var(--ga-text) !important;
      }

      bard-sidenav a,
      mat-sidenav a,
      bard-sidenav mat-icon,
      mat-sidenav mat-icon,
      .conversation-title,
      .sidenav-section-title {
        color: var(--ga-text) !important;
      }

      .ql-editor.ql-blank::before,
      input::placeholder,
      textarea::placeholder {
        color: var(--ga-text-muted) !important;
        opacity: 0.85 !important;
      }
    `;
    return `
    :root {
      --ga-bg: ${t.bg};
      --ga-surface: ${surface};
      --ga-surface-elevated: ${surfaceElevated};
      --ga-user-bubble: ${userBubble};
      --ga-user-bubble-base: ${userBubbleBase};
      --ga-model-card: ${modelCard};
      ${backdrop ? `--ga-reading-base: ${backdrop.readingBase}; --ga-reading-card-base: ${backdrop.readingCardBase};` : ""}
      --ga-border: ${t.border};
      --ga-border-hover: ${t.borderHover};
      --ga-border-glow: ${t.borderGlow};
      --ga-text: ${t.text};
      --ga-text-muted: ${t.textMuted};
      --ga-accent: ${t.accent};
      --ga-accent-secondary: ${t.accentSecondary};
      --ga-inline-code-bg: ${t.inlineCodeBg};
      --ga-inline-code-text: ${t.inlineCodeText};
      --ga-code-bg: ${codeBg};
      --ga-specular: ${t.specular};
      --ga-shadow: ${t.shadow};
      --ga-chat-width: ${width}px;
      --ga-font-size: ${fontSize}px;
      --ga-reading-font: ${readingFont};
      --ga-line-height: ${lineHeight};
      --ga-paragraph-gap: ${paragraphGap}px;
    }

    /* 1. 全局背景与渲染质感 */
    ::selection {
      background: ${selectionBg};
      color: var(--ga-text);
    }
    ${!backdrop ? `
    html {
      color-scheme: dark !important;
      background: var(--ga-bg) !important;
      background-color: var(--ga-bg) !important;
      color: var(--ga-text) !important;
      font-family: ${FONT_STACK} !important;
      -webkit-font-smoothing: antialiased;
    }

    body {
      color-scheme: dark !important;
      background: transparent !important;
      background-color: transparent !important;
      color: var(--ga-text) !important;
      font-family: ${FONT_STACK} !important;
      -webkit-font-smoothing: antialiased;
    }` : `
    html, body {
      color-scheme: dark !important;
      ${backdrop.rules}
      background-attachment: fixed !important;
      background-color: var(--ga-bg) !important;
      color: var(--ga-text) !important;
      font-family: ${FONT_STACK} !important;
      -webkit-font-smoothing: antialiased;
    }`}

    chat-app,
    bard-sidenav-container,
    mat-sidenav-container,
    mat-sidenav-content,
    .mat-drawer-container,
    .mat-drawer-content,
    main,
    [data-test-id="main-container"] {
      background: transparent !important;
      background-color: transparent !important;
    }

    /* 2. 侧边栏烟熏磨砂玻璃（仅作用于最外层侧栏，避免嵌套叠加多层模糊与边框） */
    bard-sidenav,
    mat-sidenav:not(bard-sidenav *),
    .sidenav-container:not(bard-sidenav *):not(mat-sidenav *),
    .mat-drawer:not(bard-sidenav *):not(mat-sidenav *):not(.sidenav-container *),
    nav[aria-label]:not(bard-sidenav *):not(mat-sidenav *):not(.sidenav-container *):not(.mat-drawer *),
    macro-scroller:not(bard-sidenav *):not(mat-sidenav *):not(.sidenav-container *):not(.mat-drawer *) {
      background: var(--ga-surface) !important;
      backdrop-filter: ${sidebarGlass} !important;
      -webkit-backdrop-filter: ${sidebarGlass} !important;
      border-right: 1px solid var(--ga-border) !important;
      box-shadow: var(--ga-specular) !important;
    }

    :is(bard-sidenav, mat-sidenav, .sidenav-container, .mat-drawer) :is(mat-sidenav, .sidenav-container, .mat-drawer, nav[aria-label], macro-scroller) {
      background: transparent !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
      border-right: none !important;
      box-shadow: none !important;
    }

    /* 3. 顶部栏发丝分割与透明融合 */
    header,
    [role="banner"]:not(header *),
    top-bar-actions:not(header *):not([role="banner"] *),
    .top-bar-container:not(header *):not([role="banner"] *):not(top-bar-actions *) {
      background: transparent !important;
      backdrop-filter: ${topbarGlass} !important;
      -webkit-backdrop-filter: ${topbarGlass} !important;
    }

    /* 4. 宽屏居中对话区 */
    .conversation-container,
    .gemini-conversation-container,
    chat-window-content .conversation-container,
    .input-area-container,
    .bottom-container > .input-area-container {
      max-width: var(--ga-chat-width) !important;
      width: 100% !important;
      margin-left: auto !important;
      margin-right: auto !important;
      background: transparent !important;
    }

    /* 5. 用户提问气泡（亚克力透光 + 顶部高光，避免外层容器与内层气泡双重叠加） */
    user-query .user-query-bubble-with-background,
    .user-query-bubble-with-background,
    user-query .query-content:not(:has(.user-query-bubble-with-background)) {
      background: var(--ga-user-bubble), linear-gradient(var(--ga-user-bubble-base), var(--ga-user-bubble-base)), var(--ga-reading-base, transparent) !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
      border: 1px solid var(--ga-border) !important;
      border-radius: 16px !important;
      box-shadow: ${bubbleShadow}, var(--ga-specular) !important;
      color: var(--ga-text) !important;
    }

    user-query .query-content:has(.user-query-bubble-with-background) {
      background: transparent !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
      border: none !important;
      box-shadow: none !important;
    }

    /* 6. 模型回复面板（烟熏亚克力 + 编辑级排版，避免外层与内层双框叠加） */
    model-response:not([data-ga-streaming="true"]):not(:last-of-type) {
      content-visibility: auto;
      contain-intrinsic-size: auto 320px;
    }

    user-query:not(:last-of-type) {
      content-visibility: auto;
      contain-intrinsic-size: auto 96px;
    }

    model-response,
    generative-ui-response:not(model-response *),
    .response-container:not(model-response *):not(generative-ui-response *) {
      display: block !important;
      background-color: transparent !important;
      background: ${cardSheen}, linear-gradient(var(--ga-model-card), var(--ga-model-card)), var(--ga-reading-card-base, transparent) !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
      border: 1px solid var(--ga-border) !important;
      border-radius: 18px !important;
      padding: 18px 24px !important;
      margin-bottom: 14px !important;
      box-shadow: ${cardShadow}, var(--ga-specular) !important;
      transition: border-color 0.16s ease !important;
    }

    model-response .response-container,
    model-response .presented-response-container,
    model-response .response-container-content,
    model-response generative-ui-response,
    generative-ui-response .response-container {
      background: transparent !important;
      background-color: transparent !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
      border: none !important;
      box-shadow: none !important;
      padding: 0 !important;
      margin-bottom: 0 !important;
    }

    model-response:hover,
    generative-ui-response:not(model-response *):hover,
    .response-container:not(model-response *):not(generative-ui-response *):hover {
      border-color: var(--ga-border-hover) !important;
    }

    message-content,
    .markdown,
    .markdown p,
    .markdown li,
    .query-text {
      font-size: var(--ga-font-size) !important;
      line-height: var(--ga-line-height) !important;
      color: var(--ga-text) !important;
    }

    ${cfg.rainbowText ? "" : `
    .markdown,
    .query-text {
      text-shadow: 0 1px 2px rgba(4, 6, 14, 0.52);
    }`}

    :is(message-content, .markdown, .query-text) {
      font-family: var(--ga-reading-font) !important;
    }

    @scope (.markdown) to (.katex, code, pre, code-block, .code-block, mat-icon, .google-symbols, [class*="material-symbols-"], .material-icons) {
      :is(p, li, h1, h2, h3, h4, blockquote, td, th) {
        font-family: var(--ga-reading-font) !important;
      }
    }

    .markdown :is(p, ul, ol):not(blockquote *):not(li *) {
      margin-top: 0 !important;
      margin-bottom: var(--ga-paragraph-gap) !important;
    }

    .markdown :is(p, ul, ol):last-child {
      margin-bottom: 0 !important;
    }

    .markdown h1,
    .markdown h2,
    .markdown h3,
    .markdown h4 {
      color: var(--ga-text) !important;
      font-weight: 600 !important;
      letter-spacing: -0.015em !important;
      margin-top: 1.15em !important;
      margin-bottom: 0.55em !important;
    }

    .markdown h1,
    .markdown h2 {
      padding-bottom: 6px !important;
      border-bottom: 1px solid var(--ga-border) !important;
    }

    .markdown a {
      color: var(--ga-accent) !important;
      text-decoration-thickness: 1px !important;
      text-underline-offset: 3px !important;
    }

    .markdown li {
      margin-bottom: 5px !important;
    }

    .markdown li::marker {
      color: var(--ga-accent) !important;
      font-weight: 600 !important;
    }

    /* 引用/提示条：参考终端流光侧竖线卡片 */
    .markdown blockquote {
      background: ${quoteWash} !important;
      border-left: 3px solid var(--ga-accent-secondary) !important;
      border-radius: 0 10px 10px 0 !important;
      color: var(--ga-text) !important;
      padding: 10px 16px !important;
      margin: 12px 0 !important;
    }

    .markdown blockquote p {
      color: var(--ga-text) !important;
      margin-bottom: 0 !important;
    }

    .markdown hr {
      border: none !important;
      border-top: 1px solid var(--ga-border) !important;
      margin: 16px 0 !important;
    }

    /* 表格精修（主题色高辨识度边框与清晰表头层次） */
    .markdown table {
      width: 100% !important;
      border-collapse: separate !important;
      border-spacing: 0 !important;
      background: ${tableSurfaceBg} !important;
      border: 1.5px solid ${tableOuterBorder} !important;
      border-radius: 12px !important;
      overflow: hidden !important;
      margin: 12px 0 !important;
      box-shadow: 0 3px 10px rgba(0, 0, 0, 0.18) !important;
      -webkit-text-fill-color: currentColor !important;
    }

    .markdown th,
    .markdown td {
      padding: 8px 12px !important;
      border-bottom: 1px solid ${tableCellBorder} !important;
      border-right: 1px solid ${tableCellBorder} !important;
    }

    .markdown th {
      background: ${tableHeaderBg} !important;
      color: var(--ga-accent) !important;
      font-weight: 600 !important;
      text-align: left !important;
      border-bottom: 1.5px solid ${tableHeaderBorder} !important;
    }

    .markdown td {
      color: var(--ga-text) !important;
    }

    .markdown th:last-child,
    .markdown td:last-child {
      border-right: none !important;
    }

    .markdown tr:last-child td {
      border-bottom: none !important;
    }

    .markdown tbody tr:nth-child(even) {
      background: ${tableStripeBg} !important;
    }

    .markdown tbody tr:hover {
      background: ${tableHoverBg} !important;
    }

    /* 行内资料引用胶囊与悬停来源浮窗美化 */
    .markdown :is(source-footnote, sources-carousel-inline, source-inline-chip, .source-inline-chip-container) button,
    .markdown button.multiple-button,
    message-content :is(source-footnote, sources-carousel-inline, source-inline-chip, .source-inline-chip-container) button,
    message-content button.multiple-button {
      background: ${sourcePillBg} !important;
      border: 1px solid ${sourcePillBorder} !important;
      border-radius: 999px !important;
      color: var(--ga-text) !important;
      -webkit-text-fill-color: var(--ga-text) !important;
      padding: 2px 10px !important;
      margin: 0 3px !important;
      max-width: min(320px, 100%) !important;
      box-shadow: var(--ga-specular) !important;
      vertical-align: middle !important;
      transition: background 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease, transform 0.16s ease !important;
    }

    .markdown :is(source-footnote, sources-carousel-inline, source-inline-chip, .source-inline-chip-container) button:hover,
    .markdown button.multiple-button:hover,
    message-content :is(source-footnote, sources-carousel-inline, source-inline-chip, .source-inline-chip-container) button:hover,
    message-content button.multiple-button:hover {
      background: ${sourcePillHoverBg} !important;
      border-color: var(--ga-accent) !important;
      box-shadow: 0 0 14px -4px var(--ga-border-glow), var(--ga-specular) !important;
      transform: translateY(-0.5px) !important;
    }

    .markdown :is(source-footnote, sources-carousel-inline, source-inline-chip, .source-inline-chip-container) button :is(span, div),
    .markdown button.multiple-button :is(span, div),
    message-content button.multiple-button :is(span, div) {
      max-width: min(296px, 100%) !important;
      color: inherit !important;
      -webkit-text-fill-color: inherit !important;
    }

    .markdown ${sourceWrappers} {
      color: var(--ga-text) !important;
      -webkit-text-fill-color: var(--ga-text) !important;
    }

    .markdown ${sourceCards},
    .cdk-overlay-container ${overlaySourceCards} {
      background: var(--ga-surface-elevated) !important;
      border: 1px solid ${sourcePillBorder} !important;
      border-radius: 14px !important;
      box-shadow: var(--ga-shadow), var(--ga-specular) !important;
      color: var(--ga-text) !important;
      -webkit-text-fill-color: var(--ga-text) !important;
    }

    ${docCardRules}
    ${codeMathRules}

    /* 8. 悬浮烟熏玻璃输入坞（避免外层输入坞与内层文本框双框叠加） */
    input-area-v2,
    input-area:not(input-area-v2 *),
    .input-area:not(input-area-v2 *):not(input-area *),
    .text-input-field:not(input-area-v2 *):not(input-area *),
    .input-box-wrapper:not(input-area-v2 *):not(input-area *) {
      background: var(--ga-surface-elevated) !important;
      backdrop-filter: ${inputGlass} !important;
      -webkit-backdrop-filter: ${inputGlass} !important;
      border: 1px solid var(--ga-border) !important;
      border-radius: 22px !important;
      box-shadow: var(--ga-shadow), var(--ga-specular) !important;
      transition: border-color 0.22s ease, box-shadow 0.22s ease !important;
    }

    input-area-v2 :is(.input-area, .text-input-field, .input-box-wrapper),
    input-area :is(.input-area, .text-input-field, .input-box-wrapper) {
      background: transparent !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
      border-color: transparent !important;
      box-shadow: none !important;
    }

    input-area-v2:focus-within,
    input-area:not(input-area-v2 *):focus-within,
    .text-input-field:not(input-area-v2 *):not(input-area *):focus-within {
      border-color: var(--ga-border-glow) !important;
      box-shadow:
        var(--ga-shadow),
        var(--ga-specular),
        0 0 0 1px var(--ga-border-glow),
        0 0 26px -6px var(--ga-border-glow) !important;
    }

    rich-textarea,
    .ql-editor,
    div[contenteditable="true"],
    textarea {
      background: transparent !important;
      color: var(--ga-text) !important;
      font-size: var(--ga-font-size) !important;
    }

    .bottom-container {
      background: transparent !important;
    }

    .bottom-container::before,
    .bottom-container::after {
      background: transparent !important;
    }

    /* 9. 推荐提示词卡片 & 弹出菜单 */
    suggestion-chip,
    .suggestion-chip {
      background: var(--ga-surface) !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
      border: 1px solid var(--ga-border) !important;
      border-radius: 14px !important;
      box-shadow: var(--ga-specular) !important;
      transition: transform 0.18s ease, border-color 0.18s ease, opacity 0.18s ease !important;
    }

    suggestion-chip:hover {
      transform: translateY(-2px) !important;
      border-color: var(--ga-border-glow) !important;
    }

    .mat-mdc-menu-panel,
    .mdc-menu-surface,
    mdc-dialog-container,
    .mat-mdc-dialog-surface,
    .cdk-overlay-container ${overlaySourceCards} {
      background: var(--ga-surface-elevated) !important;
      backdrop-filter: ${popupGlass} !important;
      -webkit-backdrop-filter: ${popupGlass} !important;
      border: 1px solid var(--ga-border) !important;
      border-radius: 16px !important;
      box-shadow: var(--ga-shadow), var(--ga-specular) !important;
      color: var(--ga-text) !important;
    }

    /* 10. 细长滚动条 */
    ::-webkit-scrollbar {
      width: 6px;
      height: 6px;
    }
    ::-webkit-scrollbar-track {
      background: transparent;
    }
    ::-webkit-scrollbar-thumb {
      background: ${scrollThumb};
      border-radius: 999px;
    }
    ::-webkit-scrollbar-thumb:hover {
      background: ${scrollThumbHover};
    }

    ${darkModeContrastRules}
    ${zenRules}
    ${effectsRules}

    @media (prefers-reduced-motion: reduce) {
      model-response,
      generative-ui-response,
      .response-container,
      code-block,
      .code-block,
      code-block .code-block-decoration button,
      .code-block .code-block-decoration button,
      .markdown .math-block,
      message-content .math-block,
      .markdown > .katex-display,
      .chip-lr,
      .chip-lr :is(button, [role="button"]),
      .markdown button.multiple-button,
      message-content button.multiple-button,
      suggestion-chip,
      input-area-v2,
      input-area,
      bard-sidenav,
      mat-sidenav,
      .mat-drawer,
      header,
      [role="banner"],
      top-bar-actions,
      .top-bar-container {
        transition: none !important;
      }
    }
  `;
  }

  // src/ui/dom.ts
  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "style" && v && typeof v === "object") {
        Object.assign(node.style, v);
      } else if (k.startsWith("on") && typeof v === "function") {
        node.addEventListener(k.slice(2).toLowerCase(), v);
      } else if (v !== void 0 && v !== null) {
        node.setAttribute(k, String(v));
      }
    }
    for (const child of children) {
      if (typeof child === "string") {
        node.appendChild(document.createTextNode(child));
      } else if (child) {
        node.appendChild(child);
      }
    }
    return node;
  }
  function floatingGlass(blurSetting, maxBlur, saturation = 135) {
    const normalized = Number.isFinite(blurSetting) ? Math.max(0, Math.min(28, blurSetting)) : 0;
    if (normalized === 0) {
      return "backdrop-filter: none; -webkit-backdrop-filter: none;";
    }
    const px = Math.round(normalized / 28 * maxBlur * 100) / 100;
    const filter = `blur(${px}px) saturate(${saturation}%)`;
    return `backdrop-filter: ${filter}; -webkit-backdrop-filter: ${filter};`;
  }

  // src/ui/panel-styles.ts
  function buildPanelCss(cfg) {
    const t = getThemePreset(cfg.theme);
    const bg = cfg.enabled ? t.surfaceElevated : "rgba(16, 21, 34, 0.90)";
    const fabBg = cfg.enabled ? t.surfaceElevated : "rgba(20, 26, 42, 0.80)";
    const fabHover = cfg.enabled ? t.surface : "rgba(35, 48, 78, 0.92)";
    const text = cfg.enabled ? t.text : "#eef2ff";
    const muted = cfg.enabled ? t.textMuted : "#cbd5e1";
    const accent = cfg.enabled ? t.accent : "#7aa2ff";
    const border = cfg.enabled ? t.border : "rgba(255, 255, 255, 0.14)";
    const activeBorder = cfg.enabled ? t.borderGlow : "rgba(122, 162, 255, 0.65)";
    const specular = cfg.enabled ? t.specular : "inset 0 1px 0 rgba(255, 255, 255, 0.12)";
    const shadow = cfg.enabled ? t.shadow : "0 20px 50px rgba(0, 0, 0, 0.48)";
    const sectionBg = cfg.enabled ? hexToRgba(t.text, 0.035) : "rgba(255, 255, 255, 0.035)";
    const btnBg = cfg.enabled ? hexToRgba(t.text, 0.055) : "rgba(255, 255, 255, 0.06)";
    const btnHover = cfg.enabled ? hexToRgba(t.text, 0.115) : "rgba(255, 255, 255, 0.13)";
    const activeBg = cfg.enabled ? hexToRgba(t.accent, 0.16) : "rgba(122, 162, 255, 0.18)";
    const swatchBorder = cfg.enabled ? hexToRgba(t.text, 0.28) : "rgba(255, 255, 255, 0.30)";
    const inputBg = cfg.enabled ? hexToRgba(t.bg, 0.62) : "rgba(8, 11, 20, 0.58)";
    const statusOk = "#4ade80";
    const statusErr = "#f87171";
    const dangerBg = "rgba(248, 113, 113, 0.16)";
    const dangerBorder = "rgba(248, 113, 113, 0.56)";
    return `
    * { box-sizing: border-box; }
    button:focus-visible,
    input:focus-visible,
    select:focus-visible,
    summary:focus-visible,
    [tabindex]:focus-visible {
      outline: 2px solid ${accent};
      outline-offset: 2px;
    }
    .fab {
      position: absolute;
      top: 0;
      right: 0;
      transform: translateY(-50%);
      display: flex;
      align-items: center;
      justify-content: center;
      width: 36px;
      height: 48px;
      border-radius: 16px 0 0 16px;
      background: ${fabBg};
      ${floatingGlass(cfg.blurPx, 14, 135)}
      border: 1px solid ${activeBorder};
      border-right: none;
      color: ${accent};
      cursor: grab;
      touch-action: none;
      box-shadow: -4px 4px 20px rgba(0, 0, 0, 0.35), ${specular};
      transition: width 0.18s ease, background 0.18s ease, color 0.18s ease, box-shadow 0.18s ease;
      font-size: 16px;
      user-select: none;
    }
    .fab.dragging { cursor: grabbing; width: 42px; }
    .fab:hover {
      width: 42px;
      background: ${fabHover};
      color: ${text};
      box-shadow: -6px 6px 24px rgba(0, 0, 0, 0.45), 0 0 16px -4px ${activeBorder};
    }
    .drawer {
      position: fixed;
      top: 50%;
      right: 52px;
      transform: translateY(-50%);
      width: 344px;
      max-width: calc(100vw - 68px);
      max-height: 84vh;
      overflow: hidden;
      padding: 16px;
      border-radius: 16px;
      background: ${bg};
      ${floatingGlass(cfg.blurPx, 18, 135)}
      border: 1px solid ${border};
      box-shadow: ${shadow}, ${specular};
      color: ${text};
      display: none;
      flex-direction: column;
      gap: 10px;
      font-size: 13px;
    }
    .drawer.open { display: flex; }
    .tab-bar {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 6px;
      padding: 4px;
      border-radius: 10px;
      background: ${sectionBg};
      border: 1px solid ${border};
    }
    .tab-btn {
      padding: 6px 6px;
      border-radius: 6px;
      border: 1px solid transparent;
      background: transparent;
      color: ${muted};
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
      transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
    }
    .tab-btn:hover { color: ${text}; background: ${btnBg}; }
    .tab-btn.active {
      background: ${activeBg};
      border-color: ${activeBorder};
      color: ${text};
      font-weight: 600;
    }
    .tab-body {
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding-right: 2px;
      max-height: calc(84vh - 200px);
    }
    .tab-body::-webkit-scrollbar { width: 5px; }
    .tab-body::-webkit-scrollbar-track { background: transparent; }
    .tab-body::-webkit-scrollbar-thumb {
      background: rgba(150, 165, 190, 0.28);
      border-radius: 999px;
    }
    .tab-panel {
      display: none;
      flex-direction: column;
      gap: 10px;
    }
    .tab-panel.active { display: flex; }
    .section {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 10px;
      border-radius: 10px;
      background: ${sectionBg};
      border: 1px solid ${border};
    }
    .section-title {
      font-size: 12px;
      font-weight: 600;
      color: ${text};
      line-height: 1.3;
    }
    .drawer-footer {
      border-top: 1px solid ${border};
      padding-top: 10px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .version-tag {
      font-size: 11px;
      color: ${muted};
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding-bottom: 8px;
      border-bottom: 1px solid ${border};
    }
    .title { font-weight: 600; font-size: 14px; letter-spacing: 0.2px; }
    .close-btn {
      background: ${btnBg};
      border: none;
      color: ${muted};
      width: 26px;
      height: 26px;
      border-radius: 6px;
      cursor: pointer;
      font-size: 14px;
      flex-shrink: 0;
    }
    .close-btn:hover { background: ${btnHover}; color: ${text}; }
    .back-btn {
      padding: 4px 8px;
      border-radius: 6px;
      border: 1px solid ${border};
      background: ${btnBg};
      color: ${text};
      font-size: 12px;
      cursor: pointer;
      flex-shrink: 0;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .back-btn:hover { background: ${btnHover}; border-color: ${activeBorder}; }
    .row { display: flex; flex-direction: column; gap: 6px; }
    .row.is-disabled { opacity: 0.65; }
    .row.is-disabled input:disabled { cursor: not-allowed; }
    .row-inline {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .palette-wrap {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding-top: 4px;
      border-top: 1px solid ${border};
    }
    .palette-wrap.is-hidden { display: none; }
    label { color: ${muted}; font-size: 12px; }
    .val { color: ${accent}; font-weight: 600; font-size: 12px; font-variant-numeric: tabular-nums; }
    .theme-grid {
      display: grid;
      grid-template-columns: 1fr;
      gap: 6px;
    }
    .theme-btn {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 7px 10px;
      border-radius: 10px;
      background: ${btnBg};
      border: 1px solid ${border};
      color: ${text};
      cursor: pointer;
      text-align: left;
      font-size: 12px;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .theme-btn:hover { background: ${btnHover}; }
    .theme-btn.active {
      background: ${activeBg};
      border-color: ${activeBorder};
      font-weight: 600;
    }
    .zen-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 6px;
    }
    .zen-btn {
      padding: 6px 8px;
      border-radius: 10px;
      background: ${btnBg};
      border: 1px solid ${border};
      color: ${text};
      cursor: pointer;
      text-align: center;
      font-size: 12px;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .zen-btn.span-full { grid-column: 1 / -1; }
    .zen-btn:hover { background: ${btnHover}; }
    .zen-btn.active {
      background: ${activeBg};
      border-color: ${activeBorder};
      font-weight: 600;
    }
    .hint {
      font-size: 11px;
      line-height: 1.45;
      color: ${muted};
    }
    .swatch {
      width: 30px;
      height: 18px;
      border-radius: 6px;
      border: 1px solid ${swatchBorder};
      flex-shrink: 0;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.20);
    }
    .theme-meta {
      display: flex;
      flex-direction: column;
      gap: 1px;
      min-width: 0;
    }
    .theme-name {
      font-size: 12px;
      line-height: 1.25;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .theme-tag {
      font-size: 11px;
      color: ${muted};
      line-height: 1.25;
    }
    input[type="range"] {
      width: 100%;
      accent-color: ${accent};
      cursor: pointer;
    }
    .btn-row { display: flex; gap: 8px; }
    .btn {
      flex: 1;
      padding: 7px 10px;
      border-radius: 10px;
      border: 1px solid ${border};
      background: ${btnBg};
      color: ${text};
      cursor: pointer;
      font-size: 12px;
      white-space: nowrap;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .btn:hover { background: ${btnHover}; }
    .btn:disabled { opacity: 0.6; cursor: wait; }
    .btn-accent {
      background: ${activeBg};
      border-color: ${activeBorder};
      font-weight: 600;
    }
    .btn-danger-confirm {
      background: ${dangerBg};
      border-color: ${dangerBorder};
      color: ${statusErr};
      font-weight: 600;
    }
    .btn-compact {
      padding: 4px 10px;
      border-radius: 10px;
      border: 1px solid ${border};
      background: ${btnBg};
      color: ${text};
      cursor: pointer;
      font-size: 12px;
      white-space: nowrap;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .btn-compact:hover { background: ${btnHover}; border-color: ${activeBorder}; }
    .fold {
      border-radius: 10px;
      border: 1px solid ${border};
      background: ${btnBg};
      overflow: hidden;
    }
    .fold-summary {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 10px;
      font-size: 12px;
      font-weight: 600;
      color: ${text};
      cursor: pointer;
      list-style: none;
    }
    .fold-summary::-webkit-details-marker { display: none; }
    .fold-meta {
      font-size: 11px;
      font-weight: 500;
      color: ${accent};
      font-variant-numeric: tabular-nums;
    }
    .fold-body {
      padding: 8px 10px 10px;
      border-top: 1px solid ${border};
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .gallery-win,
    .rotation-win {
      position: absolute;
      inset: 10px;
      z-index: 12;
      border-radius: 16px;
      background: ${bg};
      ${floatingGlass(cfg.blurPx, 20, 135)}
      border: 1px solid ${activeBorder};
      box-shadow: ${shadow}, ${specular};
      padding: 12px;
      display: none;
      flex-direction: column;
      gap: 10px;
    }
    .rotation-win { z-index: 14; }
    .gallery-win.open,
    .rotation-win.open { display: flex; }
    .gallery-auto-bar {
      padding: 8px 10px;
      border-radius: 10px;
      border: 1px solid ${border};
      background: ${btnBg};
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .gallery-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 8px;
      overflow-y: auto;
      padding-right: 2px;
      flex: 1;
      align-content: start;
    }
    .gallery-grid::-webkit-scrollbar { width: 5px; }
    .gallery-grid::-webkit-scrollbar-track { background: transparent; }
    .gallery-grid::-webkit-scrollbar-thumb {
      background: rgba(150, 165, 190, 0.28);
      border-radius: 999px;
    }
    .gallery-empty {
      grid-column: 1 / -1;
      padding: 20px 12px;
      border-radius: 10px;
      border: 1px dashed ${border};
      color: ${muted};
      font-size: 12px;
      line-height: 1.55;
      text-align: center;
    }
    .gallery-card {
      position: relative;
      display: flex;
      flex-direction: column;
      border-radius: 10px;
      overflow: hidden;
      border: 1px solid ${border};
      background: ${btnBg};
      cursor: pointer;
      padding: 0;
      text-align: left;
      color: ${text};
      transition: border-color 0.15s ease, transform 0.15s ease, box-shadow 0.15s ease;
    }
    .gallery-card:hover {
      border-color: ${activeBorder};
      transform: translateY(-1px);
    }
    .gallery-card.active {
      border-color: ${accent};
      box-shadow: 0 0 0 1px ${accent}, 0 6px 18px -6px ${activeBorder};
    }
    .gallery-thumb {
      width: 100%;
      height: 76px;
      object-fit: cover;
      display: block;
      background: rgba(0, 0, 0, 0.25);
    }
    .gallery-badge {
      position: absolute;
      top: 5px;
      left: 5px;
      padding: 1px 6px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 600;
      background: ${accent};
      color: #090d16;
    }
    .gallery-del {
      position: absolute;
      top: 5px;
      right: 5px;
      min-width: 22px;
      height: 22px;
      padding: 0 5px;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.22);
      background: rgba(10, 14, 24, 0.76);
      color: #f8fafc;
      font-size: 11px;
      line-height: 1;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .gallery-del:hover,
    .gallery-del.confirming {
      background: ${statusErr};
      border-color: ${statusErr};
      color: #090d16;
      font-weight: 600;
    }
    .gallery-meta {
      padding: 6px 8px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 4px;
    }
    .gallery-name {
      font-size: 11px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      min-width: 0;
    }
    .gallery-size {
      font-size: 11px;
      color: ${muted};
      flex-shrink: 0;
    }
    .gallery-theme-bar {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 4px;
    }
    .gallery-theme-chip {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      padding: 4px 3px;
      border-radius: 6px;
      border: 1px solid ${border};
      background: ${btnBg};
      color: ${muted};
      font-size: 11px;
      cursor: pointer;
      white-space: nowrap;
      transition: border-color 0.15s ease, background 0.15s ease, color 0.15s ease;
    }
    .gallery-theme-chip:hover { background: ${btnHover}; color: ${text}; }
    .gallery-theme-chip.bound {
      border-color: ${activeBorder};
      color: ${text};
    }
    .gallery-theme-chip.active {
      background: ${activeBg};
      border-color: ${accent};
      color: ${text};
      font-weight: 600;
    }
    .gallery-theme-dot {
      width: 7px;
      height: 7px;
      border-radius: 999px;
      flex-shrink: 0;
    }
    .gallery-bind {
      width: 100%;
      padding: 4px 6px;
      border: none;
      border-top: 1px solid ${border};
      background: ${inputBg};
      color: ${text};
      font-size: 11px;
      cursor: pointer;
    }
    .gallery-bind.matched {
      color: ${accent};
      font-weight: 600;
    }
    .gallery-bind option {
      background: #121624;
      color: #eef2ff;
    }
    .rotation-intervals {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 6px;
    }
    .rotation-custom {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .rot-num {
      width: 68px;
      padding: 5px 7px;
      border-radius: 10px;
      border: 1px solid ${border};
      background: ${inputBg};
      color: ${text};
      font-size: 12px;
    }
    .rot-unit {
      padding: 5px 6px;
      border-radius: 10px;
      border: 1px solid ${border};
      background: ${inputBg};
      color: ${text};
      font-size: 12px;
      cursor: pointer;
    }
    .rot-unit option {
      background: #121624;
      color: #eef2ff;
    }
    .rotation-list {
      display: flex;
      flex-direction: column;
      gap: 6px;
      overflow-y: auto;
      padding-right: 2px;
      flex: 1;
    }
    .rotation-list::-webkit-scrollbar { width: 5px; }
    .rotation-list::-webkit-scrollbar-track { background: transparent; }
    .rotation-list::-webkit-scrollbar-thumb {
      background: rgba(150, 165, 190, 0.28);
      border-radius: 999px;
    }
    .rotation-item {
      display: flex;
      align-items: center;
      gap: 7px;
      padding: 6px 8px;
      border-radius: 10px;
      border: 1px solid ${border};
      background: ${btnBg};
      font-size: 12px;
    }
    .rotation-item.off { opacity: 0.58; }
    .rotation-rank {
      width: 20px;
      font-size: 11px;
      font-weight: 600;
      color: ${accent};
      text-align: center;
      font-variant-numeric: tabular-nums;
      flex-shrink: 0;
    }
    .rotation-item-name {
      flex: 1;
      min-width: 0;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .rotation-item-tag {
      font-size: 11px;
      color: ${muted};
      flex-shrink: 0;
    }
    .rot-move {
      width: 24px;
      height: 24px;
      padding: 0;
      border-radius: 6px;
      border: 1px solid ${border};
      background: ${sectionBg};
      color: ${text};
      cursor: pointer;
      font-size: 12px;
      flex-shrink: 0;
    }
    .rot-move:hover:not(:disabled) {
      background: ${btnHover};
      border-color: ${activeBorder};
    }
    .rot-move:disabled { opacity: 0.35; cursor: not-allowed; }
    .typo-fonts {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 6px;
    }
    .typo-font-card {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      padding: 7px 6px;
      border-radius: 10px;
      border: 1px solid ${border};
      background: ${btnBg};
      color: ${text};
      cursor: pointer;
      text-align: center;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .typo-font-card:hover { background: ${btnHover}; border-color: ${activeBorder}; }
    .typo-font-card.active {
      background: ${activeBg};
      border-color: ${accent};
      font-weight: 600;
    }
    .typo-font-sample {
      width: 100%;
      padding: 3px 4px;
      border-radius: 6px;
      background: ${sectionBg};
      border: 1px solid ${border};
      text-align: center;
      font-size: 12px;
      color: ${accent};
    }
    .typo-font-label {
      font-size: 11px;
      line-height: 1.25;
      white-space: nowrap;
    }
    input[type="checkbox"] { accent-color: ${accent}; width: 15px; height: 15px; cursor: pointer; flex-shrink: 0; }
    .status {
      font-size: 11px;
      line-height: 1.4;
      color: ${muted};
      min-height: 15px;
    }
    .status.ok { color: ${statusOk}; }
    .status.err { color: ${statusErr}; }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        transition: none !important;
        animation: none !important;
      }
    }
  `;
  }

  // src/ui/wallpaper.ts
  var MAX_EDGE_PX = 2560;
  var THUMB_MAX_EDGE_PX = 320;
  var THUMB_MIN_SOURCE_BYTES = 24 * 1024;
  var DIRECT_THRESHOLD_BYTES = 1.2 * 1024 * 1024;
  var VECTOR_MAX_BYTES = 4 * 1024 * 1024;
  function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    const kb = bytes / 1024;
    if (kb < 1024) return `${Math.round(kb)} KB`;
    return `${(kb / 1024).toFixed(2)} MB`;
  }
  function readAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          resolve(reader.result);
        } else {
          reject(new Error("无法读取图片内容"));
        }
      };
      reader.onerror = () => reject(reader.error ?? new Error("文件读取失败"));
      reader.readAsDataURL(file);
    });
  }
  function loadImageFromUrl(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("图片解码失败，请更换文件"));
      img.src = src;
    });
  }
  function loadImage(file) {
    const url = URL.createObjectURL(file);
    return loadImageFromUrl(url).finally(() => URL.revokeObjectURL(url));
  }
  function createThumbnailFromImage(img, sourceDataUrl) {
    if (typeof document === "undefined") return void 0;
    const { naturalWidth, naturalHeight } = img;
    const maxDim = Math.max(naturalWidth, naturalHeight);
    if (maxDim <= 0) return void 0;
    if (maxDim <= THUMB_MAX_EDGE_PX && estimateDataUrlBytes(sourceDataUrl) < THUMB_MIN_SOURCE_BYTES) {
      return void 0;
    }
    const scale = maxDim > THUMB_MAX_EDGE_PX ? THUMB_MAX_EDGE_PX / maxDim : 1;
    const targetW = Math.max(1, Math.round(naturalWidth * scale));
    const targetH = Math.max(1, Math.round(naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return void 0;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "medium";
    ctx.drawImage(img, 0, 0, targetW, targetH);
    let thumb = canvas.toDataURL("image/webp", 0.72);
    if (!thumb.startsWith("data:image/webp")) {
      thumb = canvas.toDataURL("image/jpeg", 0.74);
    }
    return thumb && thumb.length < sourceDataUrl.length ? thumb : void 0;
  }
  async function createThumbnailFromDataUrl(dataUrl) {
    if (typeof Image === "undefined" || typeof document === "undefined") return void 0;
    if (!dataUrl || dataUrl.startsWith("data:image/svg+xml") || dataUrl.startsWith("data:image/gif")) {
      return void 0;
    }
    if (estimateDataUrlBytes(dataUrl) < THUMB_MIN_SOURCE_BYTES) return void 0;
    try {
      const img = await loadImageFromUrl(dataUrl);
      return createThumbnailFromImage(img, dataUrl);
    } catch {
      return void 0;
    }
  }
  async function processWallpaperFile(file) {
    if (!file.type.startsWith("image/")) {
      throw new Error("请选择有效的图片文件");
    }
    const preserveOriginalFormat = file.type === "image/gif" || file.type === "image/svg+xml";
    if (preserveOriginalFormat) {
      if (file.size > VECTOR_MAX_BYTES) {
        throw new Error("GIF / SVG 文件过大（超过 4 MB），请压缩后再上传");
      }
      const dataUrl2 = await readAsDataUrl(file);
      return {
        dataUrl: dataUrl2,
        originalBytes: file.size,
        finalBytes: estimateDataUrlBytes(dataUrl2),
        compressed: false
      };
    }
    const img = await loadImage(file);
    const { naturalWidth, naturalHeight } = img;
    const maxDim = Math.max(naturalWidth, naturalHeight);
    if (file.size <= DIRECT_THRESHOLD_BYTES && maxDim <= MAX_EDGE_PX) {
      const dataUrl2 = await readAsDataUrl(file);
      return {
        dataUrl: dataUrl2,
        thumbDataUrl: createThumbnailFromImage(img, dataUrl2),
        originalBytes: file.size,
        finalBytes: estimateDataUrlBytes(dataUrl2),
        compressed: false
      };
    }
    const scale = maxDim > MAX_EDGE_PX ? MAX_EDGE_PX / maxDim : 1;
    const targetW = Math.max(1, Math.round(naturalWidth * scale));
    const targetH = Math.max(1, Math.round(naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("浏览器 Canvas 上下文不可用");
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, targetW, targetH);
    let dataUrl = canvas.toDataURL("image/webp", 0.86);
    if (!dataUrl.startsWith("data:image/webp")) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.86);
    }
    const finalBytes = estimateDataUrlBytes(dataUrl);
    return {
      dataUrl,
      thumbDataUrl: createThumbnailFromImage(img, dataUrl),
      originalBytes: file.size,
      finalBytes,
      compressed: true
    };
  }

  // src/ui/panel.ts
  function formatBlurReadout(val) {
    if (val <= 0) return "关闭";
    return `${Math.round(val / CONFIG_LIMITS.blurPx.max * 100)}%`;
  }
  function createPanelController(deps) {
    let hostEl = null;
    let uiStyleEl = null;
    let drawerEl = null;
    let fabEl = null;
    let galleryBusy = false;
    let subwindows = [];
    let controlId = 0;
    let statusElRef = null;
    let refreshGalleryRef = null;
    let refreshRotationRef = null;
    let refreshTypoRef = null;
    let syncAllControlsRef = null;
    let globalListenersAttached = false;
    function syncDrawerExpanded() {
      const isOpen = Boolean(drawerEl?.classList.contains("open"));
      fabEl?.setAttribute("aria-expanded", String(isOpen));
    }
    function closeDrawer() {
      for (const win of subwindows) win.classList.remove("open");
      drawerEl?.classList.remove("open");
      syncDrawerExpanded();
    }
    function bindSubwindow(win, openBtn, closeBtn, onOpen) {
      openBtn.addEventListener("click", () => {
        win.classList.add("open");
        onOpen();
      });
      closeBtn.addEventListener("click", () => win.classList.remove("open"));
    }
    function attachGlobalCloseListeners() {
      if (globalListenersAttached) return;
      globalListenersAttached = true;
      window.addEventListener("keydown", (e) => {
        if (e.isComposing || e.key !== "Escape") return;
        const top = subwindows.find((win) => win.classList.contains("open"));
        if (top) top.classList.remove("open");
        else closeDrawer();
      });
      window.addEventListener(
        "pointerdown",
        (e) => {
          if (!drawerEl?.classList.contains("open") || !hostEl) return;
          const path = typeof e.composedPath === "function" ? e.composedPath() : [];
          if (path.includes(hostEl) || e.target instanceof Node && hostEl.contains(e.target)) {
            return;
          }
          closeDrawer();
        },
        true
      );
    }
    function refreshTheme() {
      if (uiStyleEl) {
        uiStyleEl.textContent = buildPanelCss(deps.getConfig());
      }
    }
    function getActiveWallpaperLabel() {
      const lib = deps.getWallpaperLibrary();
      if (lib.auroraMode || !deps.getWallpaper()) {
        return "当前使用主题极光渐变背景";
      }
      const active = lib.activeId ? lib.presets.find((p) => p.id === lib.activeId) : null;
      if (active) return `当前壁纸：${active.name}`;
      return "当前已应用自定义预设壁纸";
    }
    function refreshWallpaperStatus() {
      if (statusElRef) {
        statusElRef.className = "status";
        statusElRef.textContent = getActiveWallpaperLabel();
      }
      refreshGalleryRef?.();
      refreshRotationRef?.();
    }
    function refreshConfig() {
      syncAllControlsRef?.(deps.getConfig());
      refreshWallpaperStatus();
    }
    function makeSlider(labelText, min, max, step, formatValue, getVal, onChange) {
      const format = typeof formatValue === "function" ? formatValue : (v) => `${v}${formatValue}`;
      const valSpan = el("span", { class: "val" }, [format(getVal())]);
      const range = el("input", {
        id: `slider-${++controlId}`,
        type: "range",
        min: String(min),
        max: String(max),
        step: String(step),
        value: String(getVal())
      });
      let rafId = 0;
      let latestNum = getVal();
      const commitSliderValue = () => {
        rafId = 0;
        onChange(latestNum, true);
      };
      range.addEventListener("input", () => {
        const num = Number(range.value);
        valSpan.textContent = format(num);
        latestNum = num;
        if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
          if (!rafId) {
            rafId = window.requestAnimationFrame(commitSliderValue);
          }
        } else {
          onChange(num, true);
        }
      });
      range.addEventListener("change", () => {
        if (rafId && typeof window !== "undefined" && typeof window.cancelAnimationFrame === "function") {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        const num = Number(range.value);
        valSpan.textContent = format(num);
        latestNum = num;
        onChange(num, false);
      });
      const row = el("div", { class: "row" }, [
        el("div", { class: "row-inline" }, [el("label", { for: range.id }, [labelText]), valSpan]),
        range
      ]);
      const sync = () => {
        const current = getVal();
        range.value = String(current);
        valSpan.textContent = format(current);
      };
      return { row, range, sync };
    }
    function makeCheckbox(labelText, getChecked, onChange) {
      const checkbox = el("input", { id: `toggle-${++controlId}`, type: "checkbox" });
      checkbox.checked = getChecked();
      checkbox.addEventListener("change", () => {
        onChange(checkbox.checked);
      });
      const row = el("div", { class: "row-inline" }, [
        el("label", { for: checkbox.id }, [labelText]),
        checkbox
      ]);
      const sync = () => {
        checkbox.checked = getChecked();
      };
      return { row, checkbox, sync };
    }
    function mount() {
      if (!document.body || document.getElementById(UI_HOST_ID)) return;
      const cfg = deps.getConfig();
      const clampedTopPct = Math.max(
        CONFIG_LIMITS.fabTopPct.min,
        Math.min(CONFIG_LIMITS.fabTopPct.max, cfg.fabTopPct)
      );
      const host = el("div", {
        id: UI_HOST_ID,
        style: {
          position: "fixed",
          top: `${clampedTopPct}%`,
          right: "0",
          width: "0",
          height: "0",
          zIndex: "2147483640",
          fontFamily: FONT_STACK
        }
      });
      hostEl = host;
      const shadow = host.attachShadow({ mode: "open" });
      uiStyleEl = el("style", {}, [buildPanelCss(cfg)]);
      const fab = el(
        "button",
        {
          class: "fab",
          title: "点击打开面板 · 上下拖拽可调位置",
          "aria-label": "打开或收起 Aurora 美化控制台",
          "aria-expanded": "false"
        },
        ["✦"]
      );
      fabEl = fab;
      const drawer = el("div", {
        class: "drawer",
        role: "dialog",
        "aria-label": "Aurora 美化控制台"
      });
      drawerEl = drawer;
      const closeBtn = el("button", { class: "close-btn", title: "收起", "aria-label": "收起面板" }, [
        "✕"
      ]);
      const header = el("div", { class: "header" }, [
        el("span", { class: "title" }, ["✦ Aurora 美化控制台"]),
        closeBtn
      ]);
      const enabledToggle = makeCheckbox(
        "启用界面美化",
        () => deps.getConfig().enabled,
        (checked) => {
          deps.updateConfig({ enabled: checked });
          syncDependentControls();
          refreshTheme();
        }
      );
      const codeMathToggle = makeCheckbox(
        "代码块与公式精修",
        () => deps.getConfig().codeMathPolish,
        (checked) => deps.updateConfig({ codeMathPolish: checked })
      );
      const zenGrid = el("div", { class: "zen-grid" });
      const currentZenScheme = ZEN_SCHEMES.find((s) => s.id === cfg.zenPreset) ?? ZEN_SCHEMES[0];
      const zenDescEl = el("div", { class: "hint" }, [currentZenScheme.description]);
      const zenButtons = {};
      const syncZenButtons = (activeZen) => {
        Object.entries(zenButtons).forEach(([k, b]) => {
          const full = k === "cinema" ? " span-full" : "";
          b.className = `zen-btn${full}${k === activeZen ? " active" : ""}`;
        });
        const zenMeta = ZEN_SCHEMES.find((s) => s.id === activeZen) ?? ZEN_SCHEMES[0];
        zenDescEl.textContent = zenMeta.description;
      };
      for (const scheme of ZEN_SCHEMES) {
        const full = scheme.id === "cinema" ? " span-full" : "";
        const btn = el(
          "button",
          {
            class: `zen-btn${full}${cfg.zenPreset === scheme.id ? " active" : ""}`,
            title: scheme.description,
            onClick: () => {
              deps.updateConfig({ zenPreset: scheme.id });
              syncZenButtons(scheme.id);
            }
          },
          [scheme.label]
        );
        zenButtons[scheme.id] = btn;
        zenGrid.appendChild(btn);
      }
      const rainbowTextToggle = makeCheckbox(
        "彩虹流光回复文字",
        () => deps.getConfig().rainbowText,
        (checked) => deps.updateConfig({ rainbowText: checked })
      );
      const glowHaloToggle = makeCheckbox(
        "流光呼吸光环（侧栏/输入坞）",
        () => deps.getConfig().glowHalo,
        (checked) => deps.updateConfig({ glowHalo: checked })
      );
      const typingFxToggle = makeCheckbox(
        "打字光点粒子与输入拖尾",
        () => deps.getConfig().typingFx,
        (checked) => {
          deps.updateConfig({ typingFx: checked });
          syncDependentControls();
        }
      );
      const mouseTrailToggle = makeCheckbox(
        "鼠标指针流光拖尾",
        () => deps.getConfig().mouseTrail,
        (checked) => {
          deps.updateConfig({ mouseTrail: checked });
          syncDependentControls();
        }
      );
      const streamingGlowToggle = makeCheckbox(
        "AI 输出中呼吸光效",
        () => deps.getConfig().streamingGlow,
        (checked) => deps.updateConfig({ streamingGlow: checked })
      );
      const miniTocToggle = makeCheckbox(
        "长对话悬浮目录条",
        () => deps.getConfig().miniToc,
        (checked) => deps.updateConfig({ miniToc: checked })
      );
      const fxPaletteRow = el("div", { class: "btn-row" });
      const paletteOptions = [
        { id: "rainbow", label: "七彩霓虹粒子" },
        { id: "gold", label: "鎏金星尘粒子" }
      ];
      const paletteButtons = {};
      for (const opt of paletteOptions) {
        const btn = el(
          "button",
          {
            class: `zen-btn${cfg.fxPalette === opt.id ? " active" : ""}`,
            style: { flex: "1" },
            onClick: () => {
              deps.updateConfig({ fxPalette: opt.id });
              Object.entries(paletteButtons).forEach(
                ([k, b]) => {
                  b.className = `zen-btn${k === opt.id ? " active" : ""}`;
                }
              );
            }
          },
          [opt.label]
        );
        paletteButtons[opt.id] = btn;
        fxPaletteRow.appendChild(btn);
      }
      const paletteWrap = el("div", { class: "palette-wrap" }, [
        el("label", {}, ["粒子配色"]),
        fxPaletteRow
      ]);
      const themeGrid = el("div", { class: "theme-grid" });
      const themeButtons = {};
      const syncThemeButtonsUI = (activeTheme) => {
        Object.entries(themeButtons).forEach(([k, b]) => {
          b.className = `theme-btn${k === activeTheme ? " active" : ""}`;
        });
      };
      const selectTheme = (theme) => {
        if (galleryBusy || deps.getConfig().theme === theme) return;
        deps.updateConfig({ theme });
        syncThemeButtonsUI(theme);
        syncDependentControls();
        refreshTheme();
      };
      for (const [key, item] of Object.entries(THEMES)) {
        const btn = el(
          "button",
          {
            class: `theme-btn${cfg.theme === key ? " active" : ""}`,
            onClick: () => selectTheme(key)
          },
          [
            el("span", {
              class: "swatch",
              style: {
                background: `linear-gradient(135deg, ${item.bg} 0%, ${item.accent} 58%, ${item.accentSecondary} 100%)`
              }
            }),
            el("span", { class: "theme-meta" }, [
              el("span", { class: "theme-name" }, [item.name]),
              el("span", { class: "theme-tag" }, [item.tag])
            ])
          ]
        );
        themeButtons[key] = btn;
        themeGrid.appendChild(btn);
      }
      const widthSlider = makeSlider(
        "对话区宽度",
        CONFIG_LIMITS.chatWidth.min,
        CONFIG_LIMITS.chatWidth.max,
        CONFIG_LIMITS.chatWidth.step,
        "px",
        () => deps.getConfig().chatWidth,
        (v, defer) => deps.updateConfig({ chatWidth: v }, { deferSave: defer })
      );
      const blurSlider = makeSlider(
        "毛玻璃模糊强度",
        CONFIG_LIMITS.blurPx.min,
        CONFIG_LIMITS.blurPx.max,
        CONFIG_LIMITS.blurPx.step,
        formatBlurReadout,
        () => deps.getConfig().blurPx,
        (v, defer) => deps.updateConfig({ blurPx: v }, { deferSave: defer })
      );
      const blurHint = el("div", { class: "hint", id: "blur-mode-hint" });
      blurSlider.range.setAttribute("aria-describedby", blurHint.id);
      blurSlider.row.appendChild(blurHint);
      const opacitySlider = makeSlider(
        "卡片透明度",
        CONFIG_LIMITS.cardOpacity.min,
        CONFIG_LIMITS.cardOpacity.max,
        CONFIG_LIMITS.cardOpacity.step,
        "%",
        () => deps.getConfig().cardOpacity,
        (v, defer) => deps.updateConfig({ cardOpacity: v }, { deferSave: defer })
      );
      const fontSlider = makeSlider(
        "正文字号",
        CONFIG_LIMITS.fontSize.min,
        CONFIG_LIMITS.fontSize.max,
        CONFIG_LIMITS.fontSize.step,
        "px",
        () => deps.getConfig().fontSize,
        (v, defer) => deps.updateConfig({ fontSize: v }, { deferSave: defer })
      );
      const dimSlider = makeSlider(
        "壁纸暗角与主题光晕",
        CONFIG_LIMITS.wallpaperDim.min,
        CONFIG_LIMITS.wallpaperDim.max,
        CONFIG_LIMITS.wallpaperDim.step,
        "%",
        () => deps.getConfig().wallpaperDim,
        (v, defer) => deps.updateConfig({ wallpaperDim: v }, { deferSave: defer })
      );
      const dimHint = el("div", { class: "hint", id: "wallpaper-dim-hint" });
      dimSlider.range.setAttribute("aria-describedby", dimHint.id);
      dimSlider.row.appendChild(dimHint);
      const readingGuard = makeCheckbox(
        "亮色壁纸阅读保护",
        () => deps.getConfig().wallpaperReadingGuard,
        (checked) => deps.updateConfig({ wallpaperReadingGuard: checked })
      );
      const guardHint = el("div", { class: "hint", id: "wallpaper-guard-hint" }, [
        "开启后在壁纸上方为消息卡片与气泡垫入深色护眼底衬，防止浅色壁纸影响阅读对比度。"
      ]);
      readingGuard.checkbox.setAttribute("aria-describedby", guardHint.id);
      const guardRow = el("div", { class: "row" }, [readingGuard.row, guardHint]);
      const syncDependentControls = () => {
        const current = deps.getConfig();
        const wallActive = current.enabled && !deps.getWallpaperLibrary().auroraMode && Boolean(deps.getWallpaper());
        dimSlider.sync();
        readingGuard.sync();
        dimSlider.range.disabled = !wallActive;
        readingGuard.checkbox.disabled = !wallActive;
        dimSlider.row.classList.toggle("is-disabled", !wallActive);
        guardRow.classList.toggle("is-disabled", !wallActive);
        dimHint.textContent = !current.enabled ? "启用界面美化后生效" : wallActive ? "调节边缘暗化与四角主题光晕，0% 关闭" : "仅对自定义壁纸生效，当前使用极光背景";
        const blurDisabled = !current.enabled;
        blurSlider.sync();
        blurSlider.range.disabled = blurDisabled;
        blurSlider.row.classList.toggle("is-disabled", blurDisabled);
        blurHint.textContent = !current.enabled ? "启用界面美化后生效" : "同步控制页面浮层、控制面板与悬浮目录的模糊度";
        const particlesActive = current.typingFx || current.mouseTrail;
        paletteWrap.classList.toggle("is-hidden", !particlesActive);
      };
      const statusEl = el("div", { class: "status", role: "status", "aria-live": "polite" }, [
        getActiveWallpaperLabel()
      ]);
      statusElRef = statusEl;
      const galleryStatusEl = el("div", { class: "status", role: "status", "aria-live": "polite" }, [
        `点击卡片一键切换，最多保存 ${MAX_WALLPAPER_PRESETS} 张壁纸预设`
      ]);
      const setStatus = (msg, tone = "neutral") => {
        statusEl.textContent = msg;
        statusEl.className = tone === "neutral" ? "status" : `status ${tone}`;
      };
      const setGalleryStatus = (msg, tone = "neutral") => {
        galleryStatusEl.textContent = msg;
        galleryStatusEl.className = tone === "neutral" ? "status" : `status ${tone}`;
      };
      const fileInput = el("input", {
        type: "file",
        accept: "image/*",
        multiple: "",
        style: { display: "none" }
      });
      const presetWallBtn = el("button", { class: "btn" }, ["预设壁纸"]);
      const auroraBgBtn = el("button", { class: "btn" }, ["极光背景"]);
      const galleryTitle = el("span", { class: "title" }, [
        `预设壁纸 (0/${MAX_WALLPAPER_PRESETS})`
      ]);
      const closeGalleryBtn = el("button", { class: "back-btn", title: "返回控制台" }, ["← 返回"]);
      const galleryAddBtn = el("button", { class: "btn btn-accent", onClick: () => fileInput.click() }, [
        "+ 添加壁纸"
      ]);
      const autoSwitchMainCheck = el("input", {
        id: `toggle-${++controlId}`,
        type: "checkbox"
      });
      autoSwitchMainCheck.checked = deps.getConfig().autoSwitch.enabled;
      const autoSwitchOpenBtn = el("button", { class: "btn-compact" }, ["顺序与时间"]);
      const autoSwitchSummaryEl = el("div", { class: "status" });
      const galleryAutoBar = el("div", { class: "gallery-auto-bar" }, [
        el("div", { class: "row-inline" }, [
          el("label", { for: autoSwitchMainCheck.id, style: { color: "inherit", fontWeight: "600" } }, [
            "定时自动轮换"
          ]),
          el("div", { class: "row-inline", style: { gap: "8px" } }, [
            autoSwitchOpenBtn,
            autoSwitchMainCheck
          ])
        ]),
        autoSwitchSummaryEl
      ]);
      const galleryThemeBar = el("div", { class: "gallery-theme-bar" });
      const galleryGrid = el("div", { class: "gallery-grid" });
      const galleryWin = el("div", {
        class: "gallery-win",
        role: "dialog",
        "aria-label": "预设壁纸库"
      }, [
        el("div", { class: "header" }, [closeGalleryBtn, galleryTitle]),
        el("div", { class: "btn-row" }, [galleryAddBtn]),
        galleryAutoBar,
        galleryThemeBar,
        galleryGrid,
        galleryStatusEl
      ]);
      let pendingDeleteId = null;
      let pendingDeleteTimer = null;
      const clearPendingDelete = () => {
        if (pendingDeleteTimer !== null && typeof window !== "undefined") {
          window.clearTimeout(pendingDeleteTimer);
          pendingDeleteTimer = null;
        }
        pendingDeleteId = null;
      };
      const syncGalleryControls = () => {
        galleryAddBtn.disabled = presetWallBtn.disabled = auroraBgBtn.disabled = galleryBusy;
        galleryGrid.inert = galleryThemeBar.inert = themeGrid.inert = galleryBusy;
      };
      const runGalleryMutation = async (action) => {
        if (galleryBusy) return;
        galleryBusy = true;
        syncGalleryControls();
        try {
          await action();
        } catch (err) {
          const message = err instanceof Error ? err.message : "壁纸处理失败";
          setStatus(message, "err");
          setGalleryStatus(message, "err");
        } finally {
          galleryBusy = false;
          fileInput.value = "";
          refreshGalleryRef?.();
          refreshRotationRef?.();
        }
      };
      const refreshGallery = () => {
        syncGalleryControls();
        syncDependentControls();
        const lib = deps.getWallpaperLibrary();
        const isAuroraActive = lib.auroraMode || !deps.getWallpaper();
        presetWallBtn.textContent = lib.presets.length > 0 ? `预设壁纸 (${lib.presets.length})` : "预设壁纸";
        presetWallBtn.className = `btn${!isAuroraActive ? " btn-accent" : ""}`;
        auroraBgBtn.className = `btn${isAuroraActive ? " btn-accent" : ""}`;
        if (galleryWin.classList.contains("open")) renderGallery(lib);
      };
      const renderGallery = (lib) => {
        const currentTheme = deps.getConfig().theme;
        galleryTitle.textContent = `预设壁纸 (${lib.presets.length}/${MAX_WALLPAPER_PRESETS})`;
        galleryThemeBar.textContent = "";
        for (const theme of Object.values(THEMES)) {
          const isCurrent = theme.id === currentTheme;
          const isBound = Boolean(
            Object.hasOwn(lib.themeBindings, theme.id) && lib.presets.some((p) => p.id === lib.themeBindings[theme.id])
          );
          const chip = el(
            "button",
            {
              class: `gallery-theme-chip${isBound ? " bound" : ""}${isCurrent ? " active" : ""}`,
              title: `${theme.fullLabel}${isBound ? "（已匹配壁纸）" : "（未匹配壁纸）"}`,
              onClick: () => {
                if (galleryBusy) return;
                selectTheme(theme.id);
                setGalleryStatus(
                  isBound ? `已切换「${theme.fullLabel}」并自动应用匹配壁纸` : `已切换「${theme.fullLabel}」（尚未单独匹配壁纸）`,
                  "neutral"
                );
              }
            },
            [
              el("span", { class: "gallery-theme-dot", style: { background: theme.accent } }),
              theme.shortLabel,
              isBound ? "✓" : ""
            ]
          );
          galleryThemeBar.appendChild(chip);
        }
        galleryGrid.textContent = "";
        if (lib.presets.length === 0) {
          galleryGrid.appendChild(
            el("div", { class: "gallery-empty" }, [
              `暂无保存的壁纸预设。
点击「+ 添加壁纸」可存入多张壁纸（最多 ${MAX_WALLPAPER_PRESETS} 张，支持多选），并为每个主题分别匹配。`
            ])
          );
          return;
        }
        for (const preset of lib.presets) {
          const safeUrl = sanitizeWallpaperDataUrl(preset.dataUrl);
          if (!safeUrl) continue;
          const isActive = !lib.auroraMode && preset.id === lib.activeId;
          const boundTheme = Object.entries(lib.themeBindings).find(
            ([, pid]) => pid === preset.id
          )?.[0] ?? null;
          const isConfirmingDel = pendingDeleteId === preset.id;
          const delBtn = el(
            "button",
            {
              class: `gallery-del${isConfirmingDel ? " confirming" : ""}`,
              title: isConfirmingDel ? "再次点击确认删除" : "从预设库删除",
              "aria-label": isConfirmingDel ? `确认删除 ${preset.name}` : `删除 ${preset.name}`,
              onClick: async (e) => {
                e.stopPropagation();
                if (galleryBusy) return;
                if (pendingDeleteId !== preset.id) {
                  clearPendingDelete();
                  pendingDeleteId = preset.id;
                  setGalleryStatus(`再次点击「确认?」将移除「${preset.name}」`, "neutral");
                  renderGallery(deps.getWallpaperLibrary());
                  if (typeof window !== "undefined") {
                    pendingDeleteTimer = window.setTimeout(() => {
                      pendingDeleteTimer = null;
                      if (pendingDeleteId === preset.id) {
                        pendingDeleteId = null;
                        if (galleryWin.classList.contains("open")) {
                          renderGallery(deps.getWallpaperLibrary());
                        }
                      }
                    }, 3e3);
                  }
                  return;
                }
                clearPendingDelete();
                await runGalleryMutation(async () => {
                  const res = await deps.removeWallpaperFromLibrary(preset.id);
                  setStatus(getActiveWallpaperLabel(), "neutral");
                  setGalleryStatus(
                    res.ok ? `已移除「${preset.name}」` : "移除失败，请重试",
                    res.ok ? "ok" : "err"
                  );
                });
              }
            },
            [isConfirmingDel ? "确认?" : "✕"]
          );
          const bindSelect = el(
            "select",
            {
              class: `gallery-bind${boundTheme ? " matched" : ""}`,
              title: "为此壁纸匹配对应主题",
              "aria-label": `为 ${preset.name} 匹配主题`,
              onPointerdown: (e) => e.stopPropagation(),
              onClick: (e) => e.stopPropagation(),
              onChange: async (e) => {
                e.stopPropagation();
                await runGalleryMutation(async () => {
                  const rawVal = e.target.value;
                  const nextTheme = Object.hasOwn(THEMES, rawVal) ? rawVal : null;
                  const res = await deps.bindWallpaperTheme(preset.id, nextTheme);
                  if (!res.ok) {
                    const message = nextTheme ? "匹配保存失败，请检查存储空间后重试" : "取消绑定保存失败";
                    setStatus(message, "err");
                    setGalleryStatus(message, "err");
                    return;
                  }
                  setStatus(getActiveWallpaperLabel(), "neutral");
                  setGalleryStatus(
                    nextTheme ? `已为「${THEMES[nextTheme].fullLabel}」匹配「${preset.name}」` : `已取消「${preset.name}」的主题绑定`,
                    "ok"
                  );
                });
              }
            },
            [
              el("option", { value: "" }, ["未匹配主题"]),
              ...Object.values(THEMES).map(
                (theme) => el("option", { value: theme.id }, [`匹配: ${theme.fullLabel}`])
              )
            ]
          );
          bindSelect.value = boundTheme ?? "";
          const thumbUrl = sanitizeWallpaperDataUrl(preset.thumbDataUrl) || safeUrl;
          const card = el(
            "div",
            {
              class: `gallery-card${isActive ? " active" : ""}`,
              role: "button",
              tabindex: "0",
              "aria-label": preset.name,
              "aria-pressed": String(isActive),
              onKeydown: (e) => {
                if (e.target !== e.currentTarget || e.isComposing || e.repeat) return;
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                card.click();
              },
              onClick: async () => {
                clearPendingDelete();
                await runGalleryMutation(async () => {
                  const res = await deps.selectWallpaperFromLibrary(preset.id);
                  setStatus(
                    res.ok ? `已切换为「${preset.name}」` : "切换壁纸保存失败，请重试",
                    res.ok ? "ok" : "err"
                  );
                  setGalleryStatus(
                    res.ok ? `正在使用「${preset.name}」` : "本地保存失败，已临时应用",
                    res.ok ? "ok" : "err"
                  );
                });
              }
            },
            [
              el("img", {
                class: "gallery-thumb",
                src: thumbUrl,
                alt: preset.name,
                loading: "lazy",
                decoding: "async"
              }),
              isActive ? el("span", { class: "gallery-badge" }, ["使用中"]) : null,
              delBtn,
              el("div", { class: "gallery-meta" }, [
                el("span", { class: "gallery-name" }, [preset.name]),
                el("span", { class: "gallery-size" }, [formatBytes(preset.bytes)])
              ]),
              bindSelect
            ]
          );
          galleryGrid.appendChild(card);
        }
      };
      const thumbBackfillAttempted = /* @__PURE__ */ new Set();
      let thumbBackfillRunning = false;
      const backfillMissingThumbs = async () => {
        if (thumbBackfillRunning || !deps.backfillWallpaperThumb) return;
        thumbBackfillRunning = true;
        try {
          const snapshot = deps.getWallpaperLibrary().presets.filter(
            (p) => !p.thumbDataUrl && !thumbBackfillAttempted.has(p.id)
          );
          for (const preset of snapshot) {
            thumbBackfillAttempted.add(preset.id);
            const thumb = await createThumbnailFromDataUrl(preset.dataUrl);
            if (thumb) {
              await deps.backfillWallpaperThumb(preset.id, thumb);
            }
          }
        } finally {
          thumbBackfillRunning = false;
        }
      };
      refreshGalleryRef = refreshGallery;
      refreshGallery();
      bindSubwindow(galleryWin, presetWallBtn, closeGalleryBtn, () => {
        clearPendingDelete();
        renderGallery(deps.getWallpaperLibrary());
        setGalleryStatus(getActiveWallpaperLabel(), "neutral");
        void backfillMissingThumbs();
      });
      auroraBgBtn.addEventListener("click", () => {
        void runGalleryMutation(async () => {
          const res = await deps.selectWallpaperFromLibrary(null);
          const message = res.ok ? "已切回主题极光渐变背景（预设壁纸已保留）" : "极光背景仅临时应用，保存失败";
          setStatus(message, res.ok ? "ok" : "err");
          setGalleryStatus(message, res.ok ? "ok" : "err");
        });
      });
      fileInput.addEventListener("change", async () => {
        const files = fileInput.files ? Array.from(fileInput.files) : [];
        if (files.length === 0) return;
        await runGalleryMutation(async () => {
          setStatus(`正在优化并存入 ${files.length} 张壁纸…`);
          setGalleryStatus(`正在处理 ${files.length} 张图片…`);
          let addedCount = 0;
          let lastDetail = "";
          let hitFull = false;
          for (const file of files) {
            const processed = await processWallpaperFile(file);
            const saveRes = await deps.addWallpaperToLibrary({
              name: file.name,
              dataUrl: processed.dataUrl,
              thumbDataUrl: processed.thumbDataUrl,
              bytes: processed.finalBytes
            });
            if (!saveRes.ok) {
              if (saveRes.reason === "full") {
                hitFull = true;
                break;
              }
              setStatus("本地空间不足，壁纸仅临时预览（可先删除旧壁纸释放空间）", "err");
              setGalleryStatus("本地空间不足，请先删除旧壁纸后重试", "err");
              return;
            }
            addedCount += 1;
            lastDetail = processed.compressed ? `${formatBytes(processed.originalBytes)} → ${formatBytes(processed.finalBytes)}` : formatBytes(processed.finalBytes);
          }
          if (hitFull) {
            const fullMsg = addedCount > 0 ? `已存入 ${addedCount} 张，预设库已达上限 (${MAX_WALLPAPER_PRESETS} 张)` : `预设库已满（最多 ${MAX_WALLPAPER_PRESETS} 张），请先删除旧壁纸`;
            setStatus(fullMsg, "err");
            setGalleryStatus(fullMsg, "err");
          } else if (addedCount === 1) {
            const okMsg = `壁纸已存入本地预设库并应用 (${lastDetail})`;
            setStatus(okMsg, "ok");
            setGalleryStatus(okMsg, "ok");
          } else if (addedCount > 1) {
            const multiMsg = `已批量存入 ${addedCount} 张壁纸至本地预设库`;
            setStatus(multiMsg, "ok");
            setGalleryStatus(multiMsg, "ok");
          }
        });
      });
      const syncAllControls = (nextCfg) => {
        enabledToggle.sync();
        codeMathToggle.sync();
        rainbowTextToggle.sync();
        glowHaloToggle.sync();
        streamingGlowToggle.sync();
        miniTocToggle.sync();
        typingFxToggle.sync();
        mouseTrailToggle.sync();
        host.style.top = `${nextCfg.fabTopPct}%`;
        syncZenButtons(nextCfg.zenPreset);
        Object.entries(paletteButtons).forEach(
          ([k, b]) => {
            b.className = `zen-btn${k === nextCfg.fxPalette ? " active" : ""}`;
          }
        );
        syncThemeButtonsUI(nextCfg.theme);
        widthSlider.sync();
        blurSlider.sync();
        opacitySlider.sync();
        fontSlider.sync();
        syncDependentControls();
        refreshTypoRef?.();
      };
      syncAllControlsRef = syncAllControls;
      const closeRotationBtn = el("button", { class: "back-btn", title: "返回预设壁纸" }, ["← 返回"]);
      const rotEnableCheck = el("input", {
        id: `toggle-${++controlId}`,
        type: "checkbox"
      });
      const rotIntervalGrid = el("div", { class: "rotation-intervals" });
      const rotCustomNum = el("input", {
        type: "number",
        min: "1",
        class: "rot-num",
        value: "1",
        "aria-label": "自定义轮换数值"
      });
      const rotCustomUnit = el(
        "select",
        { class: "rot-unit", "aria-label": "自定义轮换时间单位" },
        [
          el("option", { value: "1" }, ["秒"]),
          el("option", { value: "60" }, ["分钟"]),
          el("option", { value: "3600" }, ["小时"])
        ]
      );
      const rotCustomApplyBtn = el("button", { class: "btn-compact" }, ["应用"]);
      const rotOrderList = el("div", { class: "rotation-list" });
      const rotResetBtn = el("button", { class: "btn" }, ["恢复默认顺序"]);
      const rotNextNowBtn = el("button", { class: "btn btn-accent" }, ["立即切下一套"]);
      const rotStatusEl = el("div", { class: "status", role: "status", "aria-live": "polite" }, [
        "开启后按顺序定时切换主题及对应匹配壁纸"
      ]);
      const setRotStatus = (msg, tone = "neutral") => {
        rotStatusEl.textContent = msg;
        rotStatusEl.className = tone === "neutral" ? "status" : `status ${tone}`;
      };
      const rotationWin = el("div", {
        class: "rotation-win",
        role: "dialog",
        "aria-label": "自动轮换设置"
      }, [
        el("div", { class: "header" }, [closeRotationBtn, el("span", { class: "title" }, ["自动轮换设置"])]),
        el("div", { class: "row-inline" }, [
          el("label", { for: rotEnableCheck.id, style: { color: "inherit" } }, ["开启定时自动轮换"]),
          rotEnableCheck
        ]),
        el("div", { class: "row" }, [
          el("label", {}, ["切换时间间隔"]),
          rotIntervalGrid,
          el("div", { class: "rotation-custom" }, [
            el("span", { class: "hint" }, ["自定义:"]),
            rotCustomNum,
            rotCustomUnit,
            rotCustomApplyBtn
          ])
        ]),
        el("div", { class: "row", style: { flex: "1", minHeight: "0" } }, [
          el("label", {}, ["自定义切换顺序（勾选参与 · 上下调整）"]),
          rotOrderList
        ]),
        el("div", { class: "btn-row" }, [rotResetBtn, rotNextNowBtn]),
        rotStatusEl
      ]);
      const INTERVAL_PRESETS = [
        { sec: 15, label: "15秒" },
        { sec: 30, label: "30秒" },
        { sec: 60, label: "1分钟" },
        { sec: 300, label: "5分钟" },
        { sec: 900, label: "15分钟" },
        { sec: 3600, label: "1小时" }
      ];
      const syncCustomIntervalInputs = (sec) => {
        if (sec >= 3600 && sec % 3600 === 0) {
          rotCustomNum.value = String(sec / 3600);
          rotCustomUnit.value = "3600";
        } else if (sec >= 60 && sec % 60 === 0) {
          rotCustomNum.value = String(sec / 60);
          rotCustomUnit.value = "60";
        } else {
          rotCustomNum.value = String(sec);
          rotCustomUnit.value = "1";
        }
      };
      const updateAutoSwitch = (patch) => {
        const current = deps.getConfig().autoSwitch;
        deps.updateConfig({
          autoSwitch: {
            ...current,
            ...patch
          }
        });
        renderRotation();
      };
      const renderRotation = () => {
        const auto = deps.getConfig().autoSwitch;
        autoSwitchMainCheck.checked = auto.enabled;
        rotEnableCheck.checked = auto.enabled;
        const intervalLabel = formatIntervalLabel(auto.intervalSec);
        autoSwitchSummaryEl.textContent = auto.enabled ? `运行中 · 每 ${intervalLabel}切换 · ${auto.order.length} 套参与` : `未开启 · 间隔 ${intervalLabel} · ${auto.order.length} 套顺序`;
        if (!rotationWin.classList.contains("open")) return;
        const lib = deps.getWallpaperLibrary();
        rotIntervalGrid.textContent = "";
        for (const preset of INTERVAL_PRESETS) {
          const pill = el(
            "button",
            {
              class: `zen-btn${auto.intervalSec === preset.sec ? " active" : ""}`,
              onClick: () => {
                updateAutoSwitch({ intervalSec: preset.sec });
                setRotStatus(`切换间隔已设为 ${preset.label}`, "ok");
              }
            },
            [preset.label]
          );
          rotIntervalGrid.appendChild(pill);
        }
        syncCustomIntervalInputs(auto.intervalSec);
        rotOrderList.textContent = "";
        const allThemeIds = Object.keys(THEMES);
        const disabledThemes = allThemeIds.filter((id) => !auto.order.includes(id));
        const displayIds = [...auto.order, ...disabledThemes];
        displayIds.forEach((themeId) => {
          const theme = THEMES[themeId];
          const enabledIdx = auto.order.indexOf(themeId);
          const isIncluded = enabledIdx !== -1;
          const hasBoundWall = Boolean(
            Object.hasOwn(lib.themeBindings, themeId) && lib.presets.some((p) => p.id === lib.themeBindings[themeId])
          );
          const includeCheck = el("input", { id: `rotate-${themeId}`, type: "checkbox" });
          includeCheck.checked = isIncluded;
          includeCheck.addEventListener("change", () => {
            if (includeCheck.checked) {
              if (!auto.order.includes(themeId)) {
                updateAutoSwitch({ order: [...auto.order, themeId] });
                setRotStatus(`已将「${theme.fullLabel}」加入轮换`, "ok");
              }
            } else {
              if (auto.order.length <= 1) {
                includeCheck.checked = true;
                setRotStatus("至少需要保留 1 个主题参与轮换", "err");
                return;
              }
              updateAutoSwitch({ order: auto.order.filter((id) => id !== themeId) });
              setRotStatus(`已将「${theme.fullLabel}」移出轮换`);
            }
          });
          const moveItem = (delta) => {
            if (enabledIdx === -1) return;
            const targetIdx = enabledIdx + delta;
            if (targetIdx < 0 || targetIdx >= auto.order.length) return;
            const nextOrder = [...auto.order];
            const [moved] = nextOrder.splice(enabledIdx, 1);
            nextOrder.splice(targetIdx, 0, moved);
            updateAutoSwitch({ order: nextOrder });
            setRotStatus(`已调整「${theme.fullLabel}」至第 ${targetIdx + 1} 位`, "ok");
          };
          const upBtn = el(
            "button",
            {
              class: "rot-move",
              title: "上移",
              "aria-label": `上移 ${theme.fullLabel}`,
              onClick: () => moveItem(-1)
            },
            ["↑"]
          );
          const downBtn = el(
            "button",
            {
              class: "rot-move",
              title: "下移",
              "aria-label": `下移 ${theme.fullLabel}`,
              onClick: () => moveItem(1)
            },
            ["↓"]
          );
          upBtn.disabled = !isIncluded || enabledIdx === 0;
          downBtn.disabled = !isIncluded || enabledIdx === auto.order.length - 1;
          const row = el("div", { class: `rotation-item${isIncluded ? "" : " off"}` }, [
            includeCheck,
            el("span", { class: "rotation-rank" }, [isIncluded ? `#${enabledIdx + 1}` : "--"]),
            el("span", { class: "gallery-theme-dot", style: { background: theme.accent } }),
            el("label", { class: "rotation-item-name", for: includeCheck.id }, [theme.fullLabel]),
            el("span", { class: "rotation-item-tag" }, [hasBoundWall ? "已配壁纸" : "极光"]),
            upBtn,
            downBtn
          ]);
          rotOrderList.appendChild(row);
        });
      };
      refreshRotationRef = renderRotation;
      renderRotation();
      autoSwitchMainCheck.addEventListener("change", () => {
        updateAutoSwitch({ enabled: autoSwitchMainCheck.checked });
      });
      rotEnableCheck.addEventListener("change", () => {
        updateAutoSwitch({ enabled: rotEnableCheck.checked });
        setRotStatus(
          rotEnableCheck.checked ? `定时轮换已开启（每 ${formatIntervalLabel(deps.getConfig().autoSwitch.intervalSec)}）` : "定时轮换已暂停",
          rotEnableCheck.checked ? "ok" : "neutral"
        );
      });
      bindSubwindow(rotationWin, autoSwitchOpenBtn, closeRotationBtn, renderRotation);
      rotCustomApplyBtn.addEventListener("click", () => {
        const val = Number(rotCustomNum.value);
        const unit = Number(rotCustomUnit.value) || 1;
        if (!Number.isFinite(val) || val <= 0) {
          setRotStatus("请输入大于 0 的有效时间", "err");
          return;
        }
        const clampedSec = Math.max(
          CONFIG_LIMITS.autoSwitchIntervalSec.min,
          Math.min(CONFIG_LIMITS.autoSwitchIntervalSec.max, Math.round(val * unit))
        );
        updateAutoSwitch({ intervalSec: clampedSec });
        setRotStatus(
          `已应用自定义间隔：${formatIntervalLabel(clampedSec)}（最小 ${CONFIG_LIMITS.autoSwitchIntervalSec.min} 秒）`,
          "ok"
        );
      });
      rotResetBtn.addEventListener("click", () => {
        updateAutoSwitch({ order: [...DEFAULT_SWITCH_ORDER] });
        setRotStatus("已恢复默认 5 主题轮换顺序", "ok");
      });
      rotNextNowBtn.addEventListener("click", () => {
        deps.triggerNextThemeNow();
        setRotStatus(`已切换至「${THEMES[deps.getConfig().theme].fullLabel}」`, "ok");
      });
      const typoFontList = el("div", { class: "typo-fonts" });
      const typoFontBtns = {};
      const spacingFoldMeta = el("span", { class: "fold-meta" });
      const spacingResetBtn = el("button", { class: "btn-compact" }, ["恢复默认间距"]);
      const lineHeightSlider = makeSlider(
        "正文行高比例",
        CONFIG_LIMITS.lineHeight.min,
        CONFIG_LIMITS.lineHeight.max,
        CONFIG_LIMITS.lineHeight.step,
        "×",
        () => deps.getConfig().lineHeight,
        (v, defer) => {
          deps.updateConfig({ lineHeight: Math.round(v * 100) / 100 }, { deferSave: defer });
          renderTypo();
        }
      );
      const paragraphGapSlider = makeSlider(
        "段落垂直间距",
        CONFIG_LIMITS.paragraphGap.min,
        CONFIG_LIMITS.paragraphGap.max,
        CONFIG_LIMITS.paragraphGap.step,
        "px",
        () => deps.getConfig().paragraphGap,
        (v, defer) => {
          deps.updateConfig({ paragraphGap: Math.round(v) }, { deferSave: defer });
          renderTypo();
        }
      );
      const renderTypo = () => {
        const cfgNow = deps.getConfig();
        spacingFoldMeta.textContent = `行高 ${cfgNow.lineHeight}× · 段距 ${cfgNow.paragraphGap}px`;
        Object.entries(typoFontBtns).forEach(
          ([fid, btn]) => {
            btn.className = `typo-font-card${fid === cfgNow.fontPreset ? " active" : ""}`;
          }
        );
        lineHeightSlider.sync();
        paragraphGapSlider.sync();
      };
      const FONT_SHORT_LABELS = {
        sans: "现代无衬线",
        serif: "文艺衬线体",
        mono: "极客等宽"
      };
      for (const preset of Object.values(FONT_PRESETS)) {
        const btn = el(
          "button",
          {
            class: `typo-font-card${deps.getConfig().fontPreset === preset.id ? " active" : ""}`,
            title: `${preset.label} · ${preset.description}`,
            onClick: () => {
              deps.updateConfig({ fontPreset: preset.id });
              renderTypo();
            }
          },
          [
            el(
              "span",
              { class: "typo-font-sample", style: { fontFamily: preset.stack } },
              [preset.sample]
            ),
            el("span", { class: "typo-font-label" }, [FONT_SHORT_LABELS[preset.id]])
          ]
        );
        typoFontBtns[preset.id] = btn;
        typoFontList.appendChild(btn);
      }
      const spacingFold = el("details", { class: "fold" }, [
        el("summary", { class: "fold-summary" }, [
          el("span", {}, ["精细行高与段距"]),
          spacingFoldMeta
        ]),
        el("div", { class: "fold-body" }, [
          lineHeightSlider.row,
          paragraphGapSlider.row,
          el("div", { class: "row-inline", style: { justifyContent: "flex-end" } }, [spacingResetBtn])
        ])
      ]);
      refreshTypoRef = renderTypo;
      renderTypo();
      spacingResetBtn.addEventListener("click", () => {
        deps.updateConfig({
          lineHeight: DEFAULT_CONFIG.lineHeight,
          paragraphGap: DEFAULT_CONFIG.paragraphGap
        });
        renderTypo();
      });
      let resetArmed = false;
      let resetArmTimer = null;
      const disarmReset = () => {
        if (resetArmTimer !== null && typeof window !== "undefined") {
          window.clearTimeout(resetArmTimer);
          resetArmTimer = null;
        }
        resetArmed = false;
        resetConfigBtn.textContent = "恢复默认设置";
        resetConfigBtn.className = "btn-compact";
      };
      const resetConfigBtn = el(
        "button",
        {
          class: "btn-compact",
          onClick: () => {
            if (!resetArmed) {
              resetArmed = true;
              resetConfigBtn.textContent = "再次点击确认恢复";
              resetConfigBtn.className = "btn-compact btn-danger-confirm";
              if (typeof window !== "undefined") {
                resetArmTimer = window.setTimeout(disarmReset, 3e3);
              }
              return;
            }
            disarmReset();
            deps.updateConfig({ ...DEFAULT_CONFIG });
            refreshConfig();
            refreshTheme();
            setStatus("已恢复默认美化配置（保留当前壁纸）", "ok");
          }
        },
        ["恢复默认设置"]
      );
      let activeTab = "themes";
      const tabDefs = [
        { id: "themes", label: "主题壁纸" },
        { id: "layout", label: "质感排版" },
        { id: "effects", label: "沉浸特效" }
      ];
      const tabBar = el("div", { class: "tab-bar", role: "tablist" });
      const tabButtons = {};
      const tabPanels = {
        themes: el("div", { class: "tab-panel active", role: "tabpanel" }, [
          el("div", { class: "section" }, [
            el("div", { class: "section-title" }, ["审美主题与壁纸"]),
            themeGrid,
            el("div", { class: "btn-row" }, [presetWallBtn, auroraBgBtn, fileInput]),
            statusEl
          ]),
          el("div", { class: "section" }, [
            el("div", { class: "section-title" }, ["壁纸对比度与护眼"]),
            dimSlider.row,
            guardRow
          ])
        ]),
        layout: el("div", { class: "tab-panel", role: "tabpanel" }, [
          el("div", { class: "section" }, [
            el("div", { class: "section-title" }, ["版面与玻璃材质"]),
            widthSlider.row,
            blurSlider.row,
            opacitySlider.row,
            fontSlider.row
          ]),
          el("div", { class: "section" }, [
            el("div", { class: "section-title" }, ["阅读字体与间距"]),
            typoFontList,
            spacingFold
          ]),
          el("div", { class: "section" }, [
            el("div", { class: "section-title" }, ["阅读辅助"]),
            codeMathToggle.row,
            miniTocToggle.row
          ])
        ]),
        effects: el("div", { class: "tab-panel", role: "tabpanel" }, [
          el("div", { class: "section" }, [
            el("div", { class: "section-title" }, ["沉浸布局模式"]),
            zenGrid,
            zenDescEl
          ]),
          el("div", { class: "section" }, [
            el("div", { class: "section-title" }, ["动态装饰"]),
            streamingGlowToggle.row,
            rainbowTextToggle.row,
            glowHaloToggle.row,
            typingFxToggle.row,
            mouseTrailToggle.row,
            paletteWrap
          ])
        ])
      };
      const setActiveTab = (nextTab) => {
        activeTab = nextTab;
        Object.entries(tabButtons).forEach(([id, btn]) => {
          const selected = id === activeTab;
          btn.className = `tab-btn${selected ? " active" : ""}`;
          btn.setAttribute("aria-selected", String(selected));
        });
        Object.entries(tabPanels).forEach(([id, panel]) => {
          panel.className = `tab-panel${id === activeTab ? " active" : ""}`;
        });
      };
      for (const def of tabDefs) {
        const selected = def.id === activeTab;
        const btn = el(
          "button",
          {
            class: `tab-btn${selected ? " active" : ""}`,
            role: "tab",
            "aria-selected": String(selected),
            onClick: () => setActiveTab(def.id)
          },
          [def.label]
        );
        tabButtons[def.id] = btn;
        tabBar.appendChild(btn);
      }
      const tabBody = el("div", { class: "tab-body" }, [
        tabPanels.themes,
        tabPanels.layout,
        tabPanels.effects
      ]);
      const footer = el("div", { class: "drawer-footer" }, [
        el("span", { class: "version-tag" }, [`v${APP_VERSION}`]),
        resetConfigBtn
      ]);
      drawer.append(
        header,
        enabledToggle.row,
        tabBar,
        tabBody,
        footer,
        galleryWin,
        rotationWin
      );
      let dragActive = false;
      let dragMoved = false;
      let suppressNextClick = false;
      let dragStartY = 0;
      let dragStartPct = clampedTopPct;
      let currentDragPct = clampedTopPct;
      fab.addEventListener("pointerdown", (e) => {
        if (e.button !== 0) return;
        dragActive = true;
        dragMoved = false;
        dragStartY = e.clientY;
        dragStartPct = deps.getConfig().fabTopPct;
        currentDragPct = dragStartPct;
        if (typeof fab.setPointerCapture === "function") {
          try {
            fab.setPointerCapture(e.pointerId);
          } catch {
          }
        }
      });
      fab.addEventListener("pointermove", (e) => {
        if (!dragActive) return;
        const dy = e.clientY - dragStartY;
        if (!dragMoved && Math.abs(dy) > 4) {
          dragMoved = true;
          fab.classList.add("dragging");
        }
        if (!dragMoved) return;
        const viewportH = Math.max(240, window.innerHeight || 800);
        const rawPct = Math.round(dragStartPct + dy / viewportH * 100);
        currentDragPct = Math.max(
          CONFIG_LIMITS.fabTopPct.min,
          Math.min(CONFIG_LIMITS.fabTopPct.max, rawPct)
        );
        host.style.top = `${currentDragPct}%`;
      });
      const finishFabDrag = () => {
        if (!dragActive) return;
        dragActive = false;
        fab.classList.remove("dragging");
        if (dragMoved) {
          suppressNextClick = true;
          deps.updateConfig({ fabTopPct: currentDragPct });
        }
      };
      fab.addEventListener("pointerup", finishFabDrag);
      fab.addEventListener("pointercancel", finishFabDrag);
      fab.addEventListener("click", () => {
        if (suppressNextClick) {
          suppressNextClick = false;
          return;
        }
        toggleDrawer();
      });
      closeBtn.addEventListener("click", closeDrawer);
      subwindows = [rotationWin, galleryWin];
      syncDependentControls();
      shadow.append(uiStyleEl, fab, drawer);
      (document.body || document.documentElement).appendChild(host);
      attachGlobalCloseListeners();
    }
    function toggleDrawer() {
      if (drawerEl?.classList.contains("open")) {
        closeDrawer();
      } else {
        drawerEl?.classList.add("open");
        syncDrawerExpanded();
      }
    }
    return { mount, toggleDrawer, refreshTheme, refreshWallpaperStatus, refreshConfig };
  }

  // src/ui/toc.ts
  var QUERY_SELECTOR = "user-query, .user-query-container";
  var SCROLLER_FALLBACK_SELECTOR = 'infinite-scroller.chat-history, [data-test-id="chat-history-container"], .chat-history-scroll-container, infinite-scroller, .chat-history';
  var LOADING_INDICATOR_SELECTOR = 'mat-progress-spinner, [role="progressbar"], .loading-history, .chat-history-loading';
  var SPEAKER_PREFIX_RE = /^(?:你说|你說|you said)\s+/i;
  var HIDDEN_TEXT_CLASS_RE = /\b(?:cdk-visually-hidden|visually-hidden|sr-only)\b/i;
  var BLOCK_TEXT_TAGS = /* @__PURE__ */ new Set(["P", "DIV", "LI", "BLOCKQUOTE", "PRE", "H1", "H2", "H3", "H4", "H5", "H6"]);
  var MAX_LOAD_ROUNDS = 40;
  var HISTORY_POLL_MS = 140;
  var HISTORY_IDLE_WAIT_MS = 1800;
  var HISTORY_BUSY_WAIT_MS = 4200;
  var HISTORY_SETTLE_MS = 120;
  var SCROLL_NUDGE_MS = 40;
  var CACHE_SAVE_MS = 500;
  function extractVisibleQueryText(node) {
    if (node.nodeType === 3) return node.textContent ?? "";
    if (node.nodeType !== 1) return "";
    const elem = node;
    const tag = typeof elem.tagName === "string" ? elem.tagName.toUpperCase() : "";
    if (tag === "BR") return "\n";
    const cls = typeof elem.getAttribute === "function" ? elem.getAttribute("class") : null;
    if (cls && HIDDEN_TEXT_CLASS_RE.test(cls)) return "";
    if (elem.childNodes && elem.childNodes.length > 0) {
      let out = "";
      for (let i = 0; i < elem.childNodes.length; i += 1) {
        const child = elem.childNodes[i];
        const part = extractVisibleQueryText(child);
        if (!part) continue;
        const childTag = child.nodeType === 1 && typeof child.tagName === "string" ? child.tagName.toUpperCase() : "";
        if (BLOCK_TEXT_TAGS.has(childTag) && out && !out.endsWith("\n")) {
          out += "\n";
        }
        out += part;
        if (BLOCK_TEXT_TAGS.has(childTag) && !out.endsWith("\n")) {
          out += "\n";
        }
      }
      return out;
    }
    return elem.textContent ?? "";
  }
  function normalizeFullText(raw) {
    const cleaned = raw.replace(/\r\n?/g, "\n").split("\n").map((line) => line.replace(/[ \t]+/g, " ").trimEnd()).join("\n").replace(/\n{3,}/g, "\n\n").trim();
    return cleaned.replace(SPEAKER_PREFIX_RE, "").trim();
  }
  function truncateText(raw, maxLen) {
    const normalized = raw.replace(/\s+/g, " ").trim().replace(SPEAKER_PREFIX_RE, "").trim();
    if (!normalized) return "";
    return normalized.length > maxLen ? `${normalized.slice(0, maxLen - 1)}…` : normalized;
  }
  function readOutline(root, cache) {
    const queryNodes = Array.from(root.querySelectorAll(QUERY_SELECTOR)).filter(
      (node) => !node.parentElement?.closest(QUERY_SELECTOR)
    );
    const turns = [];
    queryNodes.forEach((queryEl, idx) => {
      let parsed = cache?.get(queryEl);
      if (!parsed) {
        const textSource = queryEl.querySelector(".query-text, .user-query-bubble-with-background, p") ?? queryEl;
        const rawText = extractVisibleQueryText(textSource) || (textSource.textContent ?? "");
        const fullText2 = normalizeFullText(rawText);
        parsed = { rawLen: rawText.length, fullText: fullText2, label: truncateText(fullText2, 30) };
        cache?.set(queryEl, parsed);
      }
      const fullText = parsed.fullText || `提问 #${idx + 1}`;
      turns.push({
        index: idx + 1,
        label: parsed.label || fullText,
        fullText,
        target: queryEl
      });
    });
    return turns;
  }
  function findChatScrollContainer(anchorEl = null, doc = typeof document !== "undefined" ? document : null) {
    let cur = anchorEl?.parentElement ?? null;
    while (cur && (!doc || cur !== doc.body && cur !== doc.documentElement)) {
      const htmlCur = cur;
      const scrollHeight = typeof htmlCur.scrollHeight === "number" ? htmlCur.scrollHeight : 0;
      const clientHeight = typeof htmlCur.clientHeight === "number" ? htmlCur.clientHeight : 0;
      if (scrollHeight > clientHeight + 2) {
        if (typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
          const overflowY = window.getComputedStyle(htmlCur).overflowY || "";
          if (/auto|scroll|overlay/i.test(overflowY) || typeof htmlCur.matches === "function" && htmlCur.matches(SCROLLER_FALLBACK_SELECTOR)) {
            return htmlCur;
          }
        } else {
          return htmlCur;
        }
      }
      cur = cur.parentElement;
    }
    if (doc) {
      const known = doc.querySelector(SCROLLER_FALLBACK_SELECTOR);
      if (known) return known;
      const fallback = doc.scrollingElement ?? doc.documentElement;
      if (fallback) return fallback;
    }
    return null;
  }
  function inspectMutation(mutation, cache) {
    const target = mutation.target.nodeType === 1 ? mutation.target : mutation.target.parentElement;
    if (!target) return false;
    if (target.closest(
      `#${UI_HOST_ID}, #${TOC_HOST_ID}, model-response, generative-ui-response, .response-container, input-area-v2, input-area, .bottom-container, bard-sidenav, mat-sidenav, .cdk-overlay-container`
    )) {
      return false;
    }
    let query = target.closest(QUERY_SELECTOR);
    if (query) {
      while (query && cache) {
        cache.delete(query);
        query = query.parentElement?.closest(QUERY_SELECTOR) ?? null;
      }
      return true;
    }
    if (mutation.type !== "childList") return false;
    if (!cache) return hasElement(mutation.addedNodes) || hasElement(mutation.removedNodes);
    return containsQuery(mutation.addedNodes) || containsQuery(mutation.removedNodes);
  }
  function containsQuery(nodes) {
    for (const node of nodes) {
      if (node.nodeType !== 1) continue;
      const el2 = node;
      if (el2.matches(QUERY_SELECTOR) || el2.querySelector(QUERY_SELECTOR)) return true;
    }
    return false;
  }
  function hasElement(nodes) {
    for (let i = 0; i < nodes.length; i += 1) {
      if (nodes[i].nodeType === 1) return true;
    }
    return false;
  }
  function dispatchScrollEvent(scroller) {
    try {
      if (typeof Event === "function" && typeof scroller.dispatchEvent === "function") {
        scroller.dispatchEvent(new Event("scroll"));
      }
    } catch {
    }
  }
  function hasLoadingIndicator(scroller) {
    if (!scroller || typeof scroller.querySelector !== "function") return false;
    return Boolean(scroller.querySelector(LOADING_INDICATOR_SELECTOR));
  }
  function countFromBottomByKey(turns, turnIndex) {
    const target = turns[turnIndex];
    if (!target) return null;
    const key = normalizeCachedText(target.fullText);
    let rankFromBottom = 0;
    for (let i = turns.length - 1; i > turnIndex; i -= 1) {
      if (normalizeCachedText(turns[i].fullText) === key) {
        rankFromBottom += 1;
      }
    }
    return { key, rankFromBottom };
  }
  function findIndexByKeyFromBottom(turns, key, rankFromBottom) {
    let seen = 0;
    for (let i = turns.length - 1; i >= 0; i -= 1) {
      if (normalizeCachedText(turns[i].fullText) === key) {
        if (seen === rankFromBottom) return i;
        seen += 1;
      }
    }
    return -1;
  }
  function buildTocCss(cfg) {
    const t = getThemePreset(cfg.theme);
    const tintSubtle = hexToRgba(t.text, 0.055);
    const tintHover = hexToRgba(t.text, 0.11);
    const tintActive = hexToRgba(t.accent, 0.15);
    return `
    * { box-sizing: border-box; }
    button:focus-visible {
      outline: 2px solid ${t.accent};
      outline-offset: 2px;
    }
    .toc-wrap {
      position: relative;
      display: flex;
      align-items: center;
      pointer-events: auto;
    }
    .toc-rail {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 6px;
      padding: 8px 7px;
      max-height: calc(42vh - 20px);
      overflow-y: auto;
      scrollbar-width: none;
      border-radius: 16px;
      background: ${t.surfaceElevated};
      ${floatingGlass(cfg.blurPx, 14, 135)}
      border: 1px solid ${t.border};
      box-shadow: ${t.specular}, 0 8px 24px rgba(0, 0, 0, 0.32);
      transition: border-color 0.2s ease, opacity 0.2s ease, box-shadow 0.2s ease;
      opacity: 0.92;
    }
    .toc-rail::-webkit-scrollbar { display: none; }
    .toc-badge {
      border: none;
      background: ${tintSubtle};
      color: ${t.accent};
      border-radius: 999px;
      padding: 2px 6px;
      font-size: 11px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      line-height: 1.2;
      cursor: pointer;
      align-self: center;
      margin-bottom: 2px;
      transition: background 0.15s ease, color 0.15s ease;
    }
    .toc-badge:hover {
      background: ${tintHover};
      color: ${t.text};
    }
    .toc-wrap:hover .toc-rail,
    .toc-wrap.pinned .toc-rail {
      opacity: 1;
      border-color: ${t.borderGlow};
      box-shadow: ${t.specular}, 0 8px 26px rgba(0, 0, 0, 0.42);
    }
    .toc-dot {
      width: 10px;
      height: 5px;
      border-radius: 999px;
      border: none;
      padding: 0;
      cursor: pointer;
      background: ${t.textMuted};
      opacity: 0.72;
      flex-shrink: 0;
      transition: width 0.18s ease, background 0.18s ease, opacity 0.18s ease, box-shadow 0.18s ease;
    }
    .toc-dot.cached {
      opacity: 0.42;
    }
    .toc-dot:hover,
    .toc-dot.active {
      width: 20px;
      opacity: 1;
      background: ${t.accent};
      box-shadow: 0 0 12px ${t.borderGlow};
    }
    .toc-popover {
      position: absolute;
      right: calc(100% + 8px);
      top: 0;
      width: 268px;
      max-height: 58vh;
      padding: 10px;
      border-radius: 16px;
      background: ${t.surfaceElevated};
      ${floatingGlass(cfg.blurPx, 18, 135)}
      border: 1px solid ${t.border};
      box-shadow: ${t.shadow}, ${t.specular};
      color: ${t.text};
      display: none;
      flex-direction: column;
      gap: 4px;
      font-size: 12px;
    }
    .toc-popover::after {
      content: "";
      position: absolute;
      top: 0;
      bottom: 0;
      right: -10px;
      width: 10px;
    }
    .toc-wrap.bottom-anchor .toc-popover {
      top: auto;
      bottom: 0;
    }
    .toc-wrap:hover .toc-popover,
    .toc-wrap:focus-within .toc-popover,
    .toc-wrap.pinned .toc-popover {
      display: flex;
    }
    .toc-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 11px;
      font-weight: 600;
      color: ${t.textMuted};
      padding: 2px 4px 7px;
      border-bottom: 1px solid ${t.border};
      margin-bottom: 2px;
      flex-shrink: 0;
    }
    .toc-header-title {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .toc-load-btn {
      border: 1px solid ${t.border};
      background: ${tintSubtle};
      color: ${t.text};
      border-radius: 999px;
      padding: 2px 8px;
      font-size: 11px;
      font-weight: 600;
      line-height: 1.35;
      cursor: pointer;
      flex-shrink: 0;
      transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
    }
    .toc-load-btn:hover {
      background: ${tintHover};
      border-color: ${t.borderGlow};
    }
    .toc-load-btn.active {
      background: ${tintActive};
      border-color: ${t.borderGlow};
      color: ${t.accent};
    }
    .toc-load-btn.done {
      color: ${t.textMuted};
      background: transparent;
    }
    .toc-status {
      display: none;
      font-size: 11px;
      line-height: 1.4;
      color: ${t.accent};
      padding: 5px 8px;
      border-radius: 10px;
      background: ${tintSubtle};
      border: 1px solid ${t.border};
      flex-shrink: 0;
    }
    .toc-status.visible {
      display: block;
    }
    .toc-list {
      display: flex;
      flex-direction: column;
      gap: 4px;
      overflow-y: auto;
      min-height: 0;
    }
    .toc-list::-webkit-scrollbar { width: 4px; }
    .toc-list::-webkit-scrollbar-track { background: transparent; }
    .toc-list::-webkit-scrollbar-thumb {
      background: rgba(150, 165, 190, 0.28);
      border-radius: 999px;
    }
    .toc-item {
      display: flex;
      align-items: baseline;
      gap: 6px;
      width: 100%;
      padding: 6px 8px;
      border-radius: 10px;
      border: 1px solid transparent;
      background: transparent;
      color: ${t.text};
      font-size: 12px;
      line-height: 1.35;
      text-align: left;
      cursor: pointer;
      transition: background 0.15s ease, border-color 0.15s ease, opacity 0.15s ease;
    }
    .toc-item.cached {
      opacity: 0.78;
      border-style: dashed;
      border-color: ${t.border};
    }
    .toc-item:hover {
      opacity: 1;
      background: ${tintSubtle};
    }
    .toc-item.active {
      opacity: 1;
      background: ${tintActive};
      border-color: ${t.borderGlow};
    }
    .toc-num {
      font-size: 11px;
      font-weight: 600;
      color: ${t.accent};
      font-variant-numeric: tabular-nums;
      flex-shrink: 0;
    }
    .toc-text {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .toc-tag {
      font-size: 11px;
      line-height: 1.2;
      padding: 1px 6px;
      border-radius: 999px;
      color: ${t.textMuted};
      background: ${tintSubtle};
      flex-shrink: 0;
    }
    .toc-preview {
      position: absolute;
      right: calc(100% + 276px);
      top: 0;
      padding-right: 8px;
      display: none;
      pointer-events: auto;
      z-index: 2;
    }
    .toc-wrap.bottom-anchor .toc-preview {
      top: auto;
      bottom: 0;
    }
    .toc-preview.open {
      display: block;
    }
    .toc-preview-card {
      width: min(320px, calc(100vw - 340px));
      min-width: 180px;
      max-height: 56vh;
      overflow-y: auto;
      padding: 12px 14px;
      border-radius: 16px;
      background: ${t.surfaceElevated};
      ${floatingGlass(cfg.blurPx, 18, 135)}
      border: 1px solid ${t.border};
      box-shadow: ${t.shadow}, ${t.specular};
      color: ${t.text};
      display: flex;
      flex-direction: column;
      gap: 6px;
      font-size: 13px;
      line-height: 1.6;
    }
    .toc-preview-card::-webkit-scrollbar { width: 4px; }
    .toc-preview-card::-webkit-scrollbar-track { background: transparent; }
    .toc-preview-card::-webkit-scrollbar-thumb {
      background: rgba(150, 165, 190, 0.28);
      border-radius: 999px;
    }
    .toc-preview-header {
      font-size: 11px;
      font-weight: 600;
      color: ${t.accent};
      padding-bottom: 6px;
      border-bottom: 1px solid ${t.border};
      flex-shrink: 0;
    }
    .toc-preview-body {
      white-space: pre-wrap;
      word-break: break-word;
      color: ${t.text};
    }
    @media (max-width: 540px) {
      .toc-preview {
        display: none !important;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        transition: none !important;
      }
    }
  `;
  }
  function createTocController(deps) {
    let hostEl = null;
    let styleEl = null;
    let wrapEl = null;
    let railEl = null;
    let popoverEl = null;
    let badgeEl = null;
    let headerTitleEl = null;
    let loadBtnEl = null;
    let statusEl = null;
    let previewEl = null;
    let previewHeaderEl = null;
    let previewBodyEl = null;
    let hidePreviewTimer = null;
    let previewIndex = -1;
    let currentTurns = [];
    let dotEls = [];
    let itemEls = [];
    let lastSignature = "";
    let activeIndex = -1;
    let lastFlashEl = null;
    let flashTimer = null;
    let windowListenersAttached = false;
    let observedBody = null;
    let tocObserver = null;
    let mutTimer = null;
    let scheduleRefreshRef = null;
    let pinned = false;
    let lastHref = typeof window !== "undefined" ? window.location.href : "";
    let activeChatId = null;
    let chatContextInitialized = false;
    let cachedTurnsForChat = [];
    let lastSavedCacheSig = "";
    let cacheTimer = null;
    const queryCache = /* @__PURE__ */ new WeakMap();
    let lastLiveTargets = [];
    let scrollAncestors = /* @__PURE__ */ new WeakSet();
    let staleNodesFromPrevChat = /* @__PURE__ */ new Set();
    let loadRunId = 0;
    let loadingMode = "idle";
    let reachedTopChatId = null;
    let statusMessage = "";
    let statusTimer = null;
    function currentChatId() {
      if (typeof window === "undefined") return null;
      return extractConversationId(window.location.href || window.location.pathname);
    }
    function clearStatusTimer() {
      if (statusTimer !== null && typeof window !== "undefined") {
        window.clearTimeout(statusTimer);
        statusTimer = null;
      }
    }
    function setStatus(message, autoClearMs = 0) {
      clearStatusTimer();
      statusMessage = message;
      if (statusEl) {
        statusEl.textContent = message;
        statusEl.classList.toggle("visible", Boolean(message));
      }
      if (message && autoClearMs > 0 && typeof window !== "undefined") {
        statusTimer = window.setTimeout(() => {
          statusTimer = null;
          statusMessage = "";
          if (statusEl) {
            statusEl.textContent = "";
            statusEl.classList.remove("visible");
          }
        }, autoClearMs);
      }
    }
    function syncActionControls() {
      const liveCount = currentTurns.filter((t) => t.loaded).length;
      if (badgeEl) {
        badgeEl.textContent = loadingMode === "idle" ? `≡${currentTurns.length}` : `↻${currentTurns.length}`;
      }
      if (headerTitleEl) {
        headerTitleEl.textContent = `对话目录 (${currentTurns.length})`;
      }
      if (loadBtnEl) {
        const isDone = loadingMode === "idle" && reachedTopChatId !== null && reachedTopChatId === activeChatId;
        if (loadingMode === "all") {
          loadBtnEl.textContent = `停止 (${liveCount})`;
          loadBtnEl.title = "点击停止继续向上加载历史对话";
          loadBtnEl.className = "toc-load-btn active";
        } else if (loadingMode === "target") {
          loadBtnEl.textContent = "停止定位";
          loadBtnEl.title = "点击停止自动向上查找该历史提问";
          loadBtnEl.className = "toc-load-btn active";
        } else if (isDone) {
          loadBtnEl.textContent = "已到顶";
          loadBtnEl.title = "已加载到对话顶部，点击可再次检查更早历史";
          loadBtnEl.className = "toc-load-btn done";
        } else {
          loadBtnEl.textContent = "载入全部";
          loadBtnEl.title = "自动向上滚动触发加载本对话的全部更早历史";
          loadBtnEl.className = "toc-load-btn";
        }
      }
      if (statusEl) {
        statusEl.textContent = statusMessage;
        statusEl.classList.toggle("visible", Boolean(statusMessage));
      }
    }
    function cacheSignature() {
      return cachedTurnsForChat.map((t) => `${t.fullText.length}:${t.fullText}`).join("");
    }
    function clearCacheTimer() {
      if (cacheTimer !== null) window.clearTimeout(cacheTimer);
      cacheTimer = null;
    }
    function flushCache() {
      clearCacheTimer();
      if (!activeChatId || !cachedTurnsForChat.length) return;
      const sig = cacheSignature();
      if (sig === lastSavedCacheSig) return;
      saveConversationTocCache(activeChatId, cachedTurnsForChat);
      lastSavedCacheSig = sig;
    }
    function queueCacheSave(authoritative) {
      if (!activeChatId || loadingMode !== "idle") return;
      if (authoritative) return flushCache();
      clearCacheTimer();
      if (cacheSignature() !== lastSavedCacheSig) {
        cacheTimer = window.setTimeout(flushCache, CACHE_SAVE_MS);
      }
    }
    function cancelHistoryLoad(clearStatus = false) {
      loadRunId += 1;
      loadingMode = "idle";
      flushCache();
      if (clearStatus) setStatus("");
      syncActionControls();
    }
    function syncChatContext() {
      const nextChatId = currentChatId();
      if (chatContextInitialized && nextChatId === activeChatId) return;
      cancelHistoryLoad(true);
      if (chatContextInitialized && lastLiveTargets.length > 0) {
        staleNodesFromPrevChat = new Set(lastLiveTargets);
      } else {
        staleNodesFromPrevChat.clear();
      }
      chatContextInitialized = true;
      activeChatId = nextChatId;
      reachedTopChatId = null;
      lastSignature = "";
      cachedTurnsForChat = loadConversationTocCache(activeChatId);
      lastSavedCacheSig = cacheSignature();
    }
    function syncWrapClasses() {
      if (!wrapEl) return;
      const bottomAnchor = deps.getConfig().fabTopPct < 42;
      const classes = ["toc-wrap"];
      if (bottomAnchor) classes.push("bottom-anchor");
      if (pinned) classes.push("pinned");
      wrapEl.className = classes.join(" ");
    }
    function applyAnchorPosition() {
      if (!hostEl || !wrapEl) return;
      const bottomAnchor = deps.getConfig().fabTopPct < 42;
      if (bottomAnchor) {
        hostEl.style.top = "auto";
        hostEl.style.bottom = "96px";
      } else {
        hostEl.style.top = "78px";
        hostEl.style.bottom = "auto";
      }
      syncWrapClasses();
    }
    function getDotClass(idx, active) {
      const cached = currentTurns[idx] && !currentTurns[idx].loaded;
      return `toc-dot${cached ? " cached" : ""}${active ? " active" : ""}`;
    }
    function getItemClass(idx, active) {
      const cached = currentTurns[idx] && !currentTurns[idx].loaded;
      return `toc-item${cached ? " cached" : ""}${active ? " active" : ""}`;
    }
    function updateActiveDot(force = false) {
      if (!railEl || !popoverEl || currentTurns.length === 0) return;
      const viewportPivot = (window.innerHeight || 800) * 0.28;
      let bestIdx = -1;
      let bestDist = Infinity;
      let lo = currentTurns.length - lastLiveTargets.length;
      let hi = currentTurns.length;
      while (lo < hi) {
        let idx = lo + hi >>> 1;
        while (idx < hi && !currentTurns[idx].target?.isConnected) idx++;
        if (idx === hi) {
          hi = lo + hi >>> 1;
          continue;
        }
        const top = currentTurns[idx].target.getBoundingClientRect().top;
        const dist = Math.abs(top - viewportPivot);
        if (dist < bestDist || dist === bestDist && idx < bestIdx) {
          bestDist = dist;
          bestIdx = idx;
        }
        if (top < viewportPivot) lo = idx + 1;
        else hi = idx;
      }
      if (bestIdx < 0) return;
      if (!force && bestIdx === activeIndex) {
        return;
      }
      const prevIdx = activeIndex;
      activeIndex = bestIdx;
      if (dotEls[prevIdx]) dotEls[prevIdx].className = getDotClass(prevIdx, false);
      if (itemEls[prevIdx]) itemEls[prevIdx].className = getItemClass(prevIdx, false);
      if (dotEls[activeIndex]) dotEls[activeIndex].className = getDotClass(activeIndex, true);
      if (itemEls[activeIndex]) itemEls[activeIndex].className = getItemClass(activeIndex, true);
    }
    function clearFlash() {
      if (flashTimer !== null) window.clearTimeout(flashTimer);
      flashTimer = null;
      lastFlashEl?.removeAttribute(TOC_FLASH_ATTR);
      lastFlashEl = null;
    }
    function cancelHidePreview() {
      if (hidePreviewTimer !== null) {
        window.clearTimeout(hidePreviewTimer);
        hidePreviewTimer = null;
      }
    }
    function hidePreview(immediate = false) {
      cancelHidePreview();
      if (!immediate) {
        hidePreviewTimer = window.setTimeout(() => {
          hidePreviewTimer = null;
          hidePreview(true);
        }, 140);
        return;
      }
      previewIndex = -1;
      previewEl?.classList.remove("open");
      if (previewHeaderEl) previewHeaderEl.textContent = "";
      if (previewBodyEl) previewBodyEl.textContent = "";
    }
    function showPreview(turnIndex) {
      const turn = currentTurns[turnIndex];
      if (!turn || !previewEl || !previewHeaderEl || !previewBodyEl) return;
      cancelHidePreview();
      previewIndex = turnIndex;
      const numStr = String(turn.index).padStart(2, "0");
      previewHeaderEl.textContent = turn.loaded ? `#${numStr} 我的提问` : `#${numStr} 我的提问 · 历史缓存`;
      previewBodyEl.textContent = turn.fullText;
      previewEl.classList.add("open");
    }
    function resetOutline() {
      cancelHistoryLoad(true);
      clearFlash();
      hidePreview(true);
      lastSignature = "";
      currentTurns = [];
      lastLiveTargets = [];
      scrollAncestors = /* @__PURE__ */ new WeakSet();
      staleNodesFromPrevChat.clear();
      dotEls = [];
      itemEls = [];
      badgeEl = null;
      headerTitleEl = null;
      loadBtnEl = null;
      statusEl = null;
      activeIndex = -1;
      pinned = false;
      syncWrapClasses();
      if (railEl) railEl.textContent = "";
      if (popoverEl) popoverEl.textContent = "";
    }
    function scrollToLiveElement(target) {
      if (!target.isConnected) return;
      clearFlash();
      target.scrollIntoView({ behavior: "smooth", block: "start" });
      target.setAttribute(TOC_FLASH_ATTR, "true");
      lastFlashEl = target;
      flashTimer = window.setTimeout(clearFlash, 1150);
    }
    function sleep(ms) {
      return new Promise((resolve) => {
        window.setTimeout(resolve, ms);
      });
    }
    async function nudgeScrollTop(scroller, runId) {
      const scrollHeight = typeof scroller.scrollHeight === "number" ? scroller.scrollHeight : 0;
      const clientHeight = typeof scroller.clientHeight === "number" ? scroller.clientHeight : 0;
      const scrollTop = typeof scroller.scrollTop === "number" ? scroller.scrollTop : 0;
      const maxScroll = Math.max(0, scrollHeight - clientHeight);
      if (scrollTop <= 2 && maxScroll > 8) {
        scroller.scrollTop = Math.min(28, Math.max(4, maxScroll));
        dispatchScrollEvent(scroller);
        await sleep(SCROLL_NUDGE_MS);
        if (runId !== loadRunId) return;
      }
      scroller.scrollTop = 0;
      dispatchScrollEvent(scroller);
    }
    function waitForHistory(scroller, before, headText, isAborted) {
      return new Promise((resolve) => {
        let elapsed = 0;
        let timer = null;
        const finish = (grew) => {
          observer.disconnect();
          if (timer !== null) window.clearTimeout(timer);
          resolve(grew);
        };
        const check = () => {
          if (isAborted()) return finish(false);
          const nodes = scroller.querySelectorAll(QUERY_SELECTOR);
          if (nodes.length > before.length || nodes.length && (nodes[0] !== before[0] || nodes[0].textContent !== headText)) {
            return finish(true);
          }
          if (elapsed >= HISTORY_BUSY_WAIT_MS || elapsed >= HISTORY_IDLE_WAIT_MS && !hasLoadingIndicator(scroller)) {
            return finish(false);
          }
          if (timer === null) {
            timer = window.setTimeout(() => {
              timer = null;
              elapsed += HISTORY_POLL_MS;
              check();
            }, HISTORY_POLL_MS);
          }
        };
        const observer = new MutationObserver((records) => {
          if (records.some((m) => containsQuery(m.addedNodes) || containsQuery(m.removedNodes) || before[0]?.contains(m.target))) check();
        });
        observer.observe(scroller, { childList: true, subtree: true, characterData: true });
        check();
      });
    }
    async function runHistoryLoader(mode, targetInfo) {
      syncChatContext();
      const myRunId = ++loadRunId;
      const myChatId = activeChatId;
      loadingMode = mode;
      clearCacheTimer();
      if (mutTimer !== null) window.clearTimeout(mutTimer);
      mutTimer = null;
      const firstLive = currentTurns.find((t) => t.loaded && t.target)?.target ?? null;
      const scroller = findChatScrollContainer(firstLive, document);
      const savedDistFromBottom = mode === "all" && scroller ? Math.max(
        0,
        (typeof scroller.scrollHeight === "number" ? scroller.scrollHeight : 0) - (typeof scroller.scrollTop === "number" ? scroller.scrollTop : 0)
      ) : null;
      const restoreReadingPosition = () => {
        if (mode !== "all" || !scroller || savedDistFromBottom === null) return;
        if (loadingMode !== "idle" || currentChatId() !== myChatId) return;
        const nextHeight = typeof scroller.scrollHeight === "number" ? scroller.scrollHeight : 0;
        scroller.scrollTop = Math.max(0, nextHeight - savedDistFromBottom);
        updateActiveDot(true);
      };
      if (!scroller) {
        loadingMode = "idle";
        flushCache();
        setStatus("未检测到可滚动的对话区域", 2200);
        syncActionControls();
        return;
      }
      if (mode === "all") {
        setStatus("正在向上滚动载入更早历史…");
      } else if (targetInfo) {
        setStatus(`正在向上加载以定位 #${targetInfo.displayNum}…`);
      }
      syncActionControls();
      const isAborted = () => myRunId !== loadRunId || !deps.isEnabled() || !hostEl || currentChatId() !== myChatId;
      const tryJumpToTarget = (liveTurns) => {
        if (mode !== "target" || !targetInfo) return false;
        const liveIdx = findIndexByKeyFromBottom(
          liveTurns,
          targetInfo.key,
          targetInfo.rankFromBottom
        );
        if (liveIdx < 0) return false;
        const targetEl = liveTurns[liveIdx].target;
        scrollToLiveElement(targetEl);
        setStatus(`已定位到 #${targetInfo.displayNum}`, 2e3);
        syncActionControls();
        return true;
      };
      try {
        if (mode === "target") {
          const initial = readOutline(document, queryCache);
          renderOutline(false, initial);
          if (isAborted() || tryJumpToTarget(initial)) return;
        }
        for (let round = 0; round < MAX_LOAD_ROUNDS; round += 1) {
          if (isAborted()) {
            restoreReadingPosition();
            return;
          }
          const before = scroller.querySelectorAll(QUERY_SELECTOR);
          const headText = before[0]?.textContent ?? null;
          await nudgeScrollTop(scroller, myRunId);
          const grew = !isAborted() && await waitForHistory(scroller, before, headText, isAborted);
          if (isAborted()) {
            restoreReadingPosition();
            return;
          }
          const afterLive = readOutline(document, queryCache);
          if (!grew) {
            reachedTopChatId = myChatId;
            loadingMode = "idle";
            renderOutline(true, afterLive);
            if (mode === "target") {
              if (tryJumpToTarget(afterLive)) return;
              setStatus("已到达顶部，该条历史可能已被编辑或删除", 3200);
              syncActionControls();
              return;
            }
            restoreReadingPosition();
            setStatus(`已载入全部 ${currentTurns.length} 条历史`, 2600);
            syncActionControls();
            return;
          }
          renderOutline(false, afterLive);
          if (tryJumpToTarget(afterLive)) return;
          if (mode === "all") setStatus(`正在载入更早历史… 已载入 ${afterLive.length} 条`);
          await sleep(HISTORY_SETTLE_MS);
        }
        if (!isAborted()) {
          loadingMode = "idle";
          restoreReadingPosition();
          setStatus(`已分批载入 ${currentTurns.length} 条（可再次点击继续）`, 3e3);
          syncActionControls();
        }
      } catch {
        if (myRunId === loadRunId) {
          loadingMode = "idle";
          restoreReadingPosition();
          setStatus("载入中断，请稍后重试", 2400);
          syncActionControls();
        }
      } finally {
        if (myRunId === loadRunId) {
          loadingMode = "idle";
          flushCache();
          syncActionControls();
          if (currentChatId() !== myChatId) scheduleRefreshRef?.();
        }
      }
    }
    function handleLoadButtonClick() {
      if (loadingMode !== "idle") {
        renderOutline();
        const liveCount = currentTurns.filter((t) => t.loaded).length;
        cancelHistoryLoad(false);
        setStatus(`已停止，当前已载入 ${liveCount} 条`, 2200);
        syncActionControls();
        return;
      }
      void runHistoryLoader("all");
    }
    function scrollToTarget(turnIndex) {
      const turn = currentTurns[turnIndex];
      if (!turn) return;
      if (turn.loaded && turn.target?.isConnected) {
        scrollToLiveElement(turn.target);
        return;
      }
      const matchInfo = countFromBottomByKey(currentTurns, turnIndex);
      if (!matchInfo) return;
      const displayNum = String(turn.index).padStart(2, "0");
      void runHistoryLoader("target", {
        key: matchInfo.key,
        rankFromBottom: matchInfo.rankFromBottom,
        displayNum
      });
    }
    function renderOutline(authoritative = false, afterLive) {
      if (!hostEl || !railEl || !popoverEl) return;
      syncChatContext();
      applyAnchorPosition();
      if (!deps.isEnabled()) {
        hostEl.style.display = "none";
        if (tocObserver && observedBody) {
          tocObserver.disconnect();
          observedBody = null;
        }
        resetOutline();
        return;
      }
      attachListeners();
      const liveTurns = afterLive ?? readOutline(document, queryCache);
      if (liveTurns.length === 0) {
        hostEl.style.display = "none";
        resetOutline();
        return;
      }
      if (staleNodesFromPrevChat.size > 0) {
        const allStale = liveTurns.every((t) => staleNodesFromPrevChat.has(t.target));
        if (allStale) return;
        staleNodesFromPrevChat.clear();
      }
      lastLiveTargets = liveTurns.map((t) => t.target);
      scrollAncestors = /* @__PURE__ */ new WeakSet();
      for (const target of lastLiveTargets) {
        let parent = target.parentElement;
        while (parent && !scrollAncestors.has(parent)) {
          scrollAncestors.add(parent);
          parent = parent.parentElement;
        }
      }
      const merged = mergeConversationTurns(cachedTurnsForChat, liveTurns, { authoritative });
      const turns = merged.turns;
      cachedTurnsForChat = merged.cacheTurns;
      queueCacheSave(authoritative);
      hostEl.style.display = "block";
      const sig = turns.map((t) => `${t.index}:${t.loaded ? 1 : 0}:${t.label}:${t.fullText}`).join("|");
      currentTurns = turns;
      if (previewIndex >= 0) {
        if (currentTurns[previewIndex]) showPreview(previewIndex);
        else hidePreview(true);
      }
      if (sig === lastSignature) {
        syncActionControls();
        updateActiveDot();
        return;
      }
      lastSignature = sig;
      dotEls = [];
      itemEls = [];
      railEl.textContent = "";
      popoverEl.textContent = "";
      badgeEl = el(
        "button",
        {
          class: "toc-badge",
          title: "悬浮或点击展开对话目录大纲",
          onClick: () => {
            pinned = !pinned;
            syncWrapClasses();
          }
        },
        [`≡${turns.length}`]
      );
      railEl.appendChild(badgeEl);
      headerTitleEl = el("span", { class: "toc-header-title" }, [`对话目录 (${turns.length})`]);
      loadBtnEl = el(
        "button",
        {
          class: "toc-load-btn",
          onClick: () => handleLoadButtonClick()
        },
        ["载入全部"]
      );
      statusEl = el("div", { class: "toc-status" });
      const listEl = el("div", { class: "toc-list" });
      popoverEl.append(
        el("div", { class: "toc-header" }, [headerTitleEl, loadBtnEl]),
        statusEl,
        listEl
      );
      turns.forEach((turn, idx) => {
        const dot = el("button", {
          class: getDotClass(idx, idx === activeIndex),
          title: turn.loaded ? `${turn.index}. ${turn.label}` : `${turn.index}. ${turn.label}（历史缓存，点击自动加载并定位）`,
          onClick: () => scrollToTarget(idx)
        });
        dotEls.push(dot);
        railEl?.appendChild(dot);
        const numStr = String(turn.index).padStart(2, "0");
        const children = [
          el("span", { class: "toc-num" }, [numStr]),
          el("span", { class: "toc-text" }, [turn.label])
        ];
        if (!turn.loaded) {
          children.push(el("span", { class: "toc-tag" }, ["历史"]));
        }
        const itemBtn = el(
          "button",
          {
            class: getItemClass(idx, idx === activeIndex),
            onClick: () => scrollToTarget(idx),
            onMouseenter: () => showPreview(idx),
            onMouseleave: () => hidePreview(false),
            onFocus: () => showPreview(idx),
            onBlur: () => hidePreview(false)
          },
          children
        );
        itemEls.push(itemBtn);
        listEl.appendChild(itemBtn);
      });
      syncActionControls();
      updateActiveDot(true);
    }
    function attachListeners() {
      if (!scheduleRefreshRef) {
        scheduleRefreshRef = () => {
          if (mutTimer !== null || !deps.isEnabled() || loadingMode !== "idle") return;
          mutTimer = window.setTimeout(() => {
            mutTimer = null;
            if (loadingMode === "idle") renderOutline();
          }, 520);
        };
      }
      if (deps.isEnabled() && document.body && document.body !== observedBody) {
        observedBody = document.body;
        const scheduleRefresh = scheduleRefreshRef;
        if (!tocObserver) {
          tocObserver = new MutationObserver((mutations) => {
            if (!deps.isEnabled()) return;
            let changed = false;
            for (const mutation of mutations) {
              if (inspectMutation(mutation, queryCache)) changed = true;
            }
            if (changed && loadingMode === "idle") scheduleRefresh();
          });
        }
        tocObserver.observe(document.body, { childList: true, characterData: true, subtree: true });
      }
      if (windowListenersAttached) return;
      windowListenersAttached = true;
      window.addEventListener("pagehide", flushCache);
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) flushCache();
      });
      let scrollTimer = null;
      window.addEventListener(
        "scroll",
        (event) => {
          if (scrollTimer !== null || !deps.isEnabled()) return;
          const target = event.target;
          if (!target || target !== document && target !== window && !scrollAncestors.has(target)) return;
          scrollTimer = window.setTimeout(() => {
            scrollTimer = null;
            updateActiveDot();
          }, 90);
        },
        true
      );
      window.addEventListener("popstate", () => scheduleRefreshRef?.());
      window.addEventListener("hashchange", () => scheduleRefreshRef?.());
      window.addEventListener(
        "pointerdown",
        (e) => {
          if (!pinned || !hostEl) return;
          const path = typeof e.composedPath === "function" ? e.composedPath() : [];
          if (path.includes(hostEl) || e.target instanceof Node && hostEl.contains(e.target)) {
            return;
          }
          pinned = false;
          hidePreview(true);
          syncWrapClasses();
        },
        true
      );
      if (typeof window.setInterval === "function") {
        window.setInterval(() => {
          if (document.hidden || !deps.isEnabled()) return;
          if (window.location.href !== lastHref) {
            lastHref = window.location.href;
            scheduleRefreshRef?.();
          }
        }, 2e3);
      }
    }
    function mount() {
      if (!document.body) return;
      if (document.getElementById(TOC_HOST_ID)) {
        attachListeners();
        return;
      }
      resetOutline();
      const host = el("div", {
        id: TOC_HOST_ID,
        style: {
          position: "fixed",
          top: "78px",
          right: "10px",
          zIndex: "2147483635",
          pointerEvents: "none",
          display: "none"
        }
      });
      hostEl = host;
      const shadow = host.attachShadow({ mode: "open" });
      styleEl = el("style", {}, [buildTocCss(deps.getConfig())]);
      railEl = el("div", { class: "toc-rail" });
      popoverEl = el("div", { class: "toc-popover" });
      previewHeaderEl = el("div", { class: "toc-preview-header" });
      previewBodyEl = el("div", { class: "toc-preview-body" });
      previewEl = el(
        "div",
        {
          class: "toc-preview",
          role: "tooltip",
          onMouseenter: () => cancelHidePreview(),
          onMouseleave: () => hidePreview(false)
        },
        [el("div", { class: "toc-preview-card" }, [previewHeaderEl, previewBodyEl])]
      );
      wrapEl = el(
        "div",
        {
          class: "toc-wrap",
          onMouseleave: () => hidePreview(true)
        },
        [previewEl, popoverEl, railEl]
      );
      shadow.append(styleEl, wrapEl);
      document.body.appendChild(host);
      attachListeners();
      renderOutline();
    }
    function refresh() {
      if (!hostEl) {
        if (document.body) {
          mount();
        }
        return;
      }
      renderOutline();
    }
    function refreshTheme() {
      if (styleEl) {
        styleEl.textContent = buildTocCss(deps.getConfig());
      }
      applyAnchorPosition();
    }
    return { mount, refresh, refreshTheme };
  }

  // src/main.ts
  function bootstrap() {
    const initial = loadConfigAndMigrateWallpaper();
    let config = initial.config;
    let wallpaperDataUrl = initial.syncWallpaper;
    let galleryState = {
      presets: [],
      activeId: null,
      themeBindings: {},
      auroraMode: false
    };
    let libraryHydrated = false;
    const shouldHideTopDistractions = () => config.enabled && config.zenPreset !== "off";
    const shouldGlowActiveConv = () => config.enabled && config.glowHalo;
    const shouldTrackStreaming = () => config.enabled && (config.streamingGlow || config.rainbowText);
    const shouldShowToc = () => config.enabled && config.miniToc;
    const toc = createTocController({
      isEnabled: shouldShowToc,
      getConfig: () => config
    });
    const power = createPowerSaveController();
    const syncSpotlight = createWallpaperSpotlightSync();
    const syncBackground = () => {
      const bg = ensureBackgroundLayer(config.enabled);
      if (bg) syncBackgroundWallpaperImage(bg, wallpaperDataUrl);
      const active = config.enabled && wallpaperDataUrl && config.wallpaperDim > 0;
      syncSpotlight(bg, active ? config.zenPreset : null, config.chatWidth);
    };
    const applyWallpaperLayer = (opts) => {
      const bg = ensureBackgroundLayer(config.enabled);
      const finishFade = opts?.crossfade && config.enabled ? startBackgroundCrossfade(bg) : null;
      if (bg) syncBackgroundWallpaperImage(bg, wallpaperDataUrl);
      const active = config.enabled && wallpaperDataUrl && config.wallpaperDim > 0;
      syncSpotlight(bg, active ? config.zenPreset : null, config.chatWidth);
      injectWallpaperStyle(buildWallpaperCss(config, wallpaperDataUrl, { externalImageVar: true }));
      finishFade?.();
    };
    const applyStyleOnly = () => {
      injectStyle(buildThemeCss(config, "", { externalWallpaperLayer: true }));
    };
    const applyDomState = () => {
      syncCleanUiVisibility(shouldHideTopDistractions());
      syncActiveConversationTag(shouldGlowActiveConv());
      syncStreamingTag(shouldTrackStreaming(), document, true);
      power.sync();
      toc.refreshTheme();
      toc.refresh();
    };
    const applyTheme = (opts) => {
      if (opts?.styleDirty !== false) {
        applyStyleOnly();
      }
      if (opts?.wallpaperDirty !== false) {
        applyWallpaperLayer({ crossfade: opts?.wallpaperCrossfade });
      }
      if (opts?.domDirty !== false) {
        applyDomState();
      }
    };
    let saveConfigTimer = null;
    const saveCurrentConfig = (defer = false) => {
      if (saveConfigTimer !== null) {
        window.clearTimeout(saveConfigTimer);
        saveConfigTimer = null;
      }
      if (defer && typeof window !== "undefined" && typeof window.setTimeout === "function") {
        saveConfigTimer = window.setTimeout(flushPendingConfigSave, 180);
      } else {
        saveConfig(config);
      }
    };
    const flushPendingConfigSave = () => {
      if (saveConfigTimer !== null) saveCurrentConfig();
    };
    let autoSwitchTimer = null;
    let lastAutoSwitchAt = Date.now();
    let hiddenSince = document.hidden ? lastAutoSwitchAt : null;
    const restartAutoSwitch = () => {
      lastAutoSwitchAt = hiddenSince ?? Date.now();
      resetAutoSwitchTimer();
    };
    const clearAutoSwitchTimer = () => {
      if (autoSwitchTimer !== null && typeof window !== "undefined") {
        window.clearTimeout(autoSwitchTimer);
        autoSwitchTimer = null;
      }
    };
    const persistLibraryChange = async (nextLib, nextUrl) => {
      const imageChanged = nextUrl !== wallpaperDataUrl;
      galleryState = nextLib;
      wallpaperDataUrl = nextUrl;
      applyWallpaperLayer({ crossfade: imageChanged });
      const [, libRes] = await Promise.all([
        saveWallpaper(nextUrl),
        saveWallpaperLibrary(nextLib)
      ]);
      return { ok: libRes.ok, via: libRes.via };
    };
    const commitConfigUpdate = (patch, syncPanelUi = false, deferSave = false) => {
      const prev = config;
      config = sanitizeConfig({ ...config, ...patch });
      const themeChanged = config.theme !== prev.theme;
      let wallpaperUrlChanged = false;
      if (themeChanged && libraryHydrated) {
        const synced = syncLibraryForTheme(galleryState, config.theme);
        if (synced.changed || synced.activeUrl !== wallpaperDataUrl) {
          wallpaperUrlChanged = synced.activeUrl !== wallpaperDataUrl;
          galleryState = synced.library;
          wallpaperDataUrl = synced.activeUrl;
          void saveWallpaper(synced.activeUrl);
          void saveWallpaperLibrary(synced.library);
        }
      }
      const wallpaperDirty = config.enabled !== prev.enabled || themeChanged || wallpaperUrlChanged || config.wallpaperDim !== prev.wallpaperDim || config.wallpaperReadingGuard !== prev.wallpaperReadingGuard;
      const wallpaperCrossfade = prev.enabled && config.enabled && (themeChanged || wallpaperUrlChanged);
      const styleDirty = Object.keys(patch).some(
        (key) => key !== "wallpaperDim" && key !== "wallpaperReadingGuard" && key !== "autoSwitch" && config[key] !== prev[key]
      );
      const domDirty = config.enabled !== prev.enabled || themeChanged || config.zenPreset !== prev.zenPreset || config.glowHalo !== prev.glowHalo || config.streamingGlow !== prev.streamingGlow || config.rainbowText !== prev.rainbowText || config.miniToc !== prev.miniToc || config.fabTopPct !== prev.fabTopPct;
      saveCurrentConfig(deferSave);
      if (config.enabled !== prev.enabled || config.typingFx !== prev.typingFx || config.mouseTrail !== prev.mouseTrail || config.streamingGlow !== prev.streamingGlow) {
        syncEnabledEffects?.();
      }
      if (config.enabled !== prev.enabled || config.zenPreset !== prev.zenPreset || config.glowHalo !== prev.glowHalo) {
        syncDomCleanupObserver?.();
      }
      if (config.enabled !== prev.enabled || config.streamingGlow !== prev.streamingGlow || config.rainbowText !== prev.rainbowText) {
        syncStreamingObserver?.();
      }
      applyTheme({ wallpaperDirty, wallpaperCrossfade, styleDirty, domDirty });
      if (!wallpaperDirty && (config.zenPreset !== prev.zenPreset || config.chatWidth !== prev.chatWidth)) {
        syncBackground();
      }
      if (syncPanelUi || config.blurPx !== prev.blurPx) {
        panel.refreshTheme();
      }
      if (!domDirty && config.blurPx !== prev.blurPx) {
        toc.refreshTheme();
      }
      if (syncPanelUi) {
        panel.refreshConfig();
      } else if (themeChanged) {
        panel.refreshWallpaperStatus();
      }
      const autoChanged = config.enabled !== prev.enabled || config.autoSwitch.enabled !== prev.autoSwitch.enabled || config.autoSwitch.intervalSec !== prev.autoSwitch.intervalSec || config.autoSwitch.order.join(",") !== prev.autoSwitch.order.join(",");
      if (themeChanged || autoChanged) restartAutoSwitch();
    };
    const stepAutoSwitch = () => {
      const nextTheme = getNextAutoSwitchTheme(config.theme, config.autoSwitch.order);
      if (nextTheme) {
        commitConfigUpdate({ theme: nextTheme }, true);
      } else {
        restartAutoSwitch();
      }
    };
    function resetAutoSwitchTimer() {
      clearAutoSwitchTimer();
      if (typeof window === "undefined" || typeof document === "undefined") return;
      if (!config.enabled || !config.autoSwitch.enabled || document.hidden) return;
      const canCycle = config.autoSwitch.order.length > 1 || config.autoSwitch.order.length === 1 && config.autoSwitch.order[0] !== config.theme;
      if (!canCycle) return;
      const intervalMs = Math.max(CONFIG_LIMITS.autoSwitchIntervalSec.min, config.autoSwitch.intervalSec) * 1e3;
      const elapsed = Math.max(0, Date.now() - lastAutoSwitchAt);
      const delayMs = Math.max(0, intervalMs - elapsed);
      autoSwitchTimer = window.setTimeout(() => {
        autoSwitchTimer = null;
        if (typeof document !== "undefined" && document.hidden) return;
        if (!config.enabled || !config.autoSwitch.enabled) return;
        stepAutoSwitch();
      }, delayMs);
    }
    const panel = createPanelController({
      getConfig: () => config,
      updateConfig: (patch, opts) => commitConfigUpdate(patch, false, Boolean(opts?.deferSave)),
      getWallpaper: () => wallpaperDataUrl,
      getWallpaperLibrary: () => galleryState,
      addWallpaperToLibrary: async (input) => {
        await libraryReady;
        const added = upsertWallpaperPreset(galleryState, input);
        if (!added.ok) {
          return { ok: false, reason: added.reason };
        }
        const res = await persistLibraryChange(added.library, added.activeUrl);
        return { ok: res.ok, via: res.via };
      },
      backfillWallpaperThumb: async (presetId, thumbDataUrl) => {
        await libraryReady;
        const patched = patchWallpaperThumb(galleryState, presetId, thumbDataUrl);
        if (!patched.changed) return;
        galleryState = patched.library;
        await saveWallpaperLibrary(patched.library);
      },
      selectWallpaperFromLibrary: async (id) => {
        await libraryReady;
        const next = selectWallpaperPreset(galleryState, id);
        return persistLibraryChange(next.library, next.activeUrl);
      },
      bindWallpaperTheme: async (presetId, themeId) => {
        await libraryReady;
        const next = bindWallpaperToTheme(galleryState, presetId, themeId, config.theme);
        return persistLibraryChange(next.library, next.activeUrl);
      },
      activatePresetWallpaperMode: async () => {
        await libraryReady;
        const synced = syncLibraryForTheme(galleryState, config.theme, true);
        if (!synced.changed && synced.activeUrl === wallpaperDataUrl) {
          return { ok: true, via: "memory" };
        }
        return persistLibraryChange(synced.library, synced.activeUrl);
      },
      removeWallpaperFromLibrary: async (id) => {
        await libraryReady;
        const next = removeWallpaperPreset(galleryState, id);
        return persistLibraryChange(next.library, next.activeUrl);
      },
      triggerNextThemeNow: () => {
        stepAutoSwitch();
      }
    });
    const hydrateLibrary = async () => {
      let seedUrl = wallpaperDataUrl;
      if (!seedUrl) {
        const legacyUrl = await loadWallpaperAsync();
        if (legacyUrl) {
          seedUrl = legacyUrl;
          wallpaperDataUrl = legacyUrl;
          applyWallpaperLayer();
        }
      }
      const loadedLib = await loadWallpaperLibrary(seedUrl);
      const synced = syncLibraryForTheme(loadedLib, config.theme);
      galleryState = synced.library;
      libraryHydrated = true;
      if (synced.changed) {
        void saveWallpaperLibrary(synced.library);
      }
      if (synced.activeUrl !== wallpaperDataUrl) {
        wallpaperDataUrl = synced.activeUrl;
        void saveWallpaper(synced.activeUrl);
        applyWallpaperLayer();
      }
      panel.refreshWallpaperStatus();
    };
    const libraryReady = hydrateLibrary();
    applyTheme();
    observeDomIntegrity(
      () => {
        applyWallpaperLayer();
        applyStyleOnly();
      },
      () => {
        syncBackground();
        panel.mount();
        toc.mount();
      }
    );
    const syncDomCleanupObserver = observeDomCleanup(shouldHideTopDistractions, shouldGlowActiveConv);
    const syncStreamingObserver = observeStreamingState(shouldTrackStreaming);
    power.start();
    resetAutoSwitchTimer();
    if (typeof window !== "undefined") {
      window.addEventListener("pagehide", flushPendingConfigSave);
    }
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) {
          hiddenSince ??= Date.now();
          flushPendingConfigSave();
          clearAutoSwitchTimer();
          return;
        }
        if (hiddenSince !== null) {
          lastAutoSwitchAt += Date.now() - hiddenSince;
          hiddenSince = null;
        }
        resetAutoSwitchTimer();
      });
    }
    const syncEnabledEffects = startTypingFxEngine({
      isEnabled: () => config.enabled && config.typingFx,
      isMouseTrailEnabled: () => config.enabled && config.mouseTrail,
      isStreamingGlowEnabled: () => config.streamingGlow,
      getPalette: () => config.fxPalette,
      shouldPause: () => power.getSnapshot().paused,
      getFrameIntervalMs: () => power.getFrameIntervalMs(),
      onPowerSubscribe: (listener) => power.subscribe((snap) => listener(snap.paused))
    });
    try {
      if (typeof GM_registerMenuCommand === "function") {
        GM_registerMenuCommand("打开/关闭 Aurora 美化面板", () => {
          panel.toggleDrawer();
        });
      }
    } catch {
    }
  }
  bootstrap();
})();
