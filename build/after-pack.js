"use strict";

// electron-builder 在打包 node_modules 时会精简依赖，把 omp 的
// @oh-my-pi/pi-coding-agent/CHANGELOG.md（1.6MB）丢掉。但 omp 的
// src/utils/changelog.ts 在运行时用 `import ... from "../../CHANGELOG.md"
// with { type: "file" }` 加载它，缺失会报 Cannot find module 崩溃。
// 这个 afterPack hook 在打包完成后把项目根的 CHANGELOG.md 拷到产物里
// omp 期望的位置。
const { copyFileSync, mkdirSync, existsSync } = require("fs");
const { join } = require("path");

module.exports = function afterPack(context) {
  const appOutDir = context.appOutDir;
  const productName = context.packager.appInfo.productName;
  // afterPack 的 appOutDir：mac 下指向含 .app 的目录（如 dist-electron/mac-arm64），
  // app 代码在 <appOutDir>/<productName>.app/Contents/Resources/app/；
  // win/linux 下 appOutDir 直接含可执行文件，app 代码在 <appOutDir>/resources/app/。
  const macAppDir = join(appOutDir, `${productName}.app`, "Contents", "Resources", "app");
  const nixAppDir = join(appOutDir, "resources", "app");
  const appDir = existsSync(macAppDir) ? macAppDir : nixAppDir;

  const targetDir = join(
    appDir,
    "node_modules",
    "@oh-my-pi",
    "pi-coding-agent",
  );
  const targetFile = join(targetDir, "CHANGELOG.md");
  // 源文件是 npm 包自带的 CHANGELOG.md（omp 自己的 1.6M 更新日志），
  // 不是 pi-web 项目根的 CHANGELOG.md（内容不同）。
  const sourceFile = join(
    context.packager.projectDir,
    "node_modules",
    "@oh-my-pi",
    "pi-coding-agent",
    "CHANGELOG.md",
  );

  if (!existsSync(sourceFile)) {
    console.warn(`[after-pack] CHANGELOG.md not found at ${sourceFile}, skipping`);
    return;
  }
  if (!existsSync(targetDir)) {
    console.warn(`[after-pack] target dir not found: ${targetDir}, skipping`);
    return;
  }
  copyFileSync(sourceFile, targetFile);
  console.log(`[after-pack] restored CHANGELOG.md -> ${targetFile}`);
};
