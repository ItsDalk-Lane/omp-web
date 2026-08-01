# Desktop Release Checklist

This fork publishes Windows and macOS desktop artifacts to GitHub Releases. npm publishing is disabled unless a maintainer deliberately changes the package ownership and release policy.

Use this checklist from a clean `main` checkout. The workflow in `.github/workflows/release.yml` is the source of truth for hosted releases.

## 1. Preflight

```bash
git status --short --branch
git log --oneline --decorate -5
node --version
node -e "const p=require('./package.json'); console.log(p.version,p.engines.node)"
git ls-remote --tags origin v<version>
gh auth status
```

Requirements:

- `main` is aligned with `origin/main` and contains only the intended release changes.
- The tag and GitHub Release do not already exist unless this is an explicitly planned recovery.
- Node satisfies the version in `package.json`.
- GitHub CLI is authenticated if you intend to use the verification and release-note commands below. Without `gh`, use the corresponding GitHub Actions and Releases pages.

## 2. Set the target version

Use a plain semantic version such as `1.1.0`. Do not use a prerelease-shaped fork suffix; it makes the desktop updater derive the wrong update channel.

```bash
npm version <version> --no-git-tag-version
node -e "const p=require('./package.json'); const l=require('./package-lock.json'); if (p.version !== l.version) process.exit(1); console.log(p.version)"
git diff -- package.json package-lock.json
```

This changes both package files without creating a commit or tag. Confirm that only the intended version fields changed before continuing.

## 3. Run the local quality gate

```bash
npm ci
npm run release
```

`npm run release` runs the full check and creates the Vite production bundle in `web/dist`. It deliberately stops after validation; it does not publish an npm package.

The hosted workflow installs dependencies and builds each platform, but it does not run `npm run check`. The local gate is therefore a required maintainer step, not a duplicate convenience check.

## 4. Commit the version bump

```bash
git diff -- package.json package-lock.json
git add package.json package-lock.json
git commit -m "release: v<version>"
git push origin main
```

Keep release notes grounded in the commits between tags:

```bash
git log --oneline --decorate v<previous>..HEAD
git diff --stat v<previous>..HEAD
```

## 5. Tag and trigger the workflow

```bash
git tag -a v<version> -m "v<version>"
git push origin v<version>
```

Pushing the tag starts `Release Desktop App`. Do not manually create the GitHub Release first: the workflow owns release creation, artifact upload, and final publication.

The workflow intentionally runs in this order:

1. Windows verifies that the tag matches `package.json`, installs dependencies, and pre-creates the Release when needed.
2. Windows builds and uploads the NSIS installer and update metadata.
3. macOS starts only after Windows succeeds, then builds and uploads one universal DMG plus update metadata.
4. macOS explicitly changes the Release from draft to published.

The pre-create and serial job order prevent concurrent publishers from racing to create the same Release. The final undraft step is required because the desktop packager can leave a pre-existing Release as a draft.

## 6. Verify the published release

```bash
gh run list --workflow release.yml --limit 5
gh release view v<version> --repo ItsDalk-Lane/pi-web
git status --short --branch
git rev-parse HEAD
git rev-list -n 1 v<version>
```

Confirm all of the following:

- Both workflow jobs succeeded.
- The Release is visible and is not a draft.
- Windows assets include the installer, its blockmap, and `latest.yml`.
- macOS assets include the universal DMG, its blockmap, and `latest-mac.yml`.
- The tag points at the intended version commit. If `main` moved after the tag, record that difference instead of claiming current `HEAD` was released.
- Windows update metadata and the installer version match the tag.

Release notes may be edited after the workflow has created the Release:

```bash
gh release edit v<version> \
  --repo ItsDalk-Lane/pi-web \
  --notes-file release-notes.md
```

## Platform constraints

- Windows artifacts are unsigned, so SmartScreen warnings are expected. Windows clients can still use the normal update flow.
- The macOS app is intentionally unsigned (`identity: null`). First launch requires right-clicking the app and choosing **Open**, or removing quarantine manually.
- macOS automatic updates require a signed app. Until signing and notarization are configured, Mac users must download the new DMG themselves.
- The universal DMG keeps `mac.x64ArchFiles: "**/node_modules/**"`. This is required for dependency-native files that are byte-identical between the two packaged architectures. Some optional helpers may consequently remain unavailable on Intel Macs; do not narrow this rule without rebuilding both architectures and retesting the merge.

## Recovery-only local publishing

Use local publishing only when the hosted workflow is unavailable and the maintainer has deliberately chosen the recovery path:

```bash
# Run on Windows
GH_TOKEN=<token> npm run release:win

# Run on macOS
GH_TOKEN=<token> npm run release:mac
```

Before retrying a partial release, inspect its existing assets and draft state. Do not delete or overwrite a Release simply to make the command pass; first determine whether any uploaded artifact is the only recoverable copy.
