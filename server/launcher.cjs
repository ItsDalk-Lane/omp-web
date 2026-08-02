"use strict";

// 独立服务启动器需要在 CommonJS 入口中加载 TypeScript 运行器。
const { createJiti } = require("jiti");

const jiti = createJiti(__filename, {
  interopDefault: true,
  tsconfigPaths: true,
  // omp 的 @oh-my-pi/* 包以 TypeScript 源码直发，且 pi-natives 是 Bun-only。
  // 让 jiti 把这些包穿透给 bun 的原生加载器，而不是自己编译成 data URL——
  // 否则打包态下 jiti 会全量编译所有 provider（如 131KB 的 gitlab-duo-workflow.ts），
  // 生成的 base64 data URL 超过 bun 的模块名长度限制，报 NameTooLong 崩溃。
  // bun 原生能直接加载这些 .ts ESM，开发态本就走这条路径。
  nativeModules: [
    "@oh-my-pi/pi-ai",
    "@oh-my-pi/pi-agent-core",
    "@oh-my-pi/pi-coding-agent",
    "@oh-my-pi/pi-utils",
    "@oh-my-pi/pi-tui",
    "@oh-my-pi/pi-natives",
    "@oh-my-pi/pi-catalog",
    "@oh-my-pi/pi-wire",
    "@oh-my-pi/snapcompact",
  ],
});

jiti.import("./index.ts")
  .then(({ startServer }) => startServer())
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
