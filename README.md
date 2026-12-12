# Gemini Aurora Beautify

为 Gemini 网页版与 Edge PWA 打造的模块化界面美化油猴脚本项目（TypeScript + esbuild，零运行时依赖）。

## 目录结构

```text
src/
├── constants.ts        # 存储键名、DOM ID、默认配置与边界限制
├── env.d.ts            # Tampermonkey GM_* API 类型声明
├── main.ts             # 脚本入口与生命周期协调
├── types.ts            # 核心配置与主题类型定义
├── core/               # 样式注入、DOM 清理与 Canvas 打字/拖尾特效引擎
├── storage/            # 分层持久化（GM_storage + localStorage + IndexedDB 壁纸库）
├── styles/             # 主题/沉浸模式/流光 CSS 生成器与 rgba 透明度动态缩放
├── themes/             # 7 套高区分度内置审美主题预设（深色 + 浅色）
└── ui/                 # 零 innerHTML 安全控制台（Shadow DOM + 主题联动 + 壁纸压缩）
scripts/
├── build.mjs           # 打包单文件 dist/gemini-aurora-beautify.user.js
└── test.mjs            # 编译并运行 Node 单元测试
tests/                  # 样式生成、透明度缩放、配置迁移、DOM 清理与特效单元测试
```

## 常用命令

```bash
npm install      # 安装开发依赖（TypeScript + esbuild）
npm run typecheck # TypeScript 类型检查
npm run test      # 运行单元测试
npm run build     # 生成 dist/gemini-aurora-beautify.user.js
npm run watch     # 监听源码改动并自动重编
```

## 安装使用

执行 `npm run build` 后，将生成的 `dist/gemini-aurora-beautify.user.js` 拖入或导入 Tampermonkey / Violentmonkey 即可在 `https://gemini.google.com/*`（含 Edge PWA）生效。
