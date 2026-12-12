declare const __APP_VERSION__: string | undefined;
declare function GM_addStyle(css: string): HTMLStyleElement | void;
declare function GM_getValue<T = unknown>(key: string, defaultValue?: T): T;
declare function GM_setValue<T = unknown>(key: string, value: T): void;
declare function GM_deleteValue(key: string): void;
declare function GM_registerMenuCommand(name: string, fn: () => void): number | void;
