import { existsSync } from "fs";
import { createRequire } from "module";
import { dirname, join } from "path";
import type { SettingsManager } from "@earendil-works/pi-coding-agent";
import { piSubagentsSpec } from "./subagents";

export interface BundledExtensionSpec {
  packageName: string;
  setup?(context: { cwd: string }): void;
}

export const bundledExtensionSpecs: readonly BundledExtensionSpec[] = [
  piSubagentsSpec,
];

const cachedExtensionDirs = new Map<string, string | null>();

export function resolveBundledExtensionDir(packageName: string): string | null {
  if (cachedExtensionDirs.has(packageName)) {
    return cachedExtensionDirs.get(packageName) ?? null;
  }

  try {
    const req = createRequire(join(process.cwd(), "noop.js"));
    const entry = req.resolve(packageName);
    const extensionDir = dirname(entry);
    cachedExtensionDirs.set(packageName, extensionDir);
    return extensionDir;
  } catch { /* fall through to manual walk */ }

  let dir = process.cwd();
  for (;;) {
    const candidate = join(dir, "node_modules", packageName);
    if (existsSync(join(candidate, "package.json"))) {
      cachedExtensionDirs.set(packageName, candidate);
      return candidate;
    }
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }

  console.warn(`[pi-web] bundled ${packageName} not found; ${packageName} support disabled for new sessions`);
  cachedExtensionDirs.set(packageName, null);
  return null;
}

type PackageSourceLike = string | { source: string };

function packageSourceMatchesExtension(entry: PackageSourceLike, packageName: string): boolean {
  const source = typeof entry === "string" ? entry : entry.source;
  const escapedPackageName = packageName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const packagePattern = new RegExp(`(^|[/:@\\\\])${escapedPackageName}(@|$|[/\\\\])`);
  return packagePattern.test(source) || source === packageName;
}

export function isExtensionInstalledAsPackage(
  settingsManager: SettingsManager,
  packageName: string,
): boolean {
  const globalPackages = (settingsManager.getGlobalSettings().packages ?? []) as PackageSourceLike[];
  const projectPackages = (settingsManager.getProjectSettings().packages ?? []) as PackageSourceLike[];
  return [...globalPackages, ...projectPackages].some((entry) =>
    packageSourceMatchesExtension(entry, packageName));
}
