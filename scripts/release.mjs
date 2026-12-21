// Release helpers used by .github/workflows: version numbers and the updater manifest.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const VERSION = /^(\d+)\.(\d+)\.(\d+)(?:-dev\.(\d+))?$/;

/** Splits `X.Y.Z` or `X.Y.Z-dev.N` into numbers; a stable version sorts after its dev builds. */
function parse(version) {
  const match = VERSION.exec(version);
  if (!match) throw new Error(`Unsupported version "${version}". Use X.Y.Z or X.Y.Z-dev.N.`);
  const [, major, minor, patch, dev] = match;
  return [Number(major), Number(minor), Number(patch), dev === undefined ? Infinity : Number(dev)];
}

/** True when `candidate` is a later build than `current`. */
export function isNewer(candidate, current) {
  const a = parse(candidate);
  const b = parse(current);
  const index = a.findIndex((part, i) => part !== b[i]);
  return index !== -1 && a[index] > b[index];
}

/**
 * Version for a dev build: ahead of every stable release, so installed apps always move forward.
 *
 * @param configVersion - Version in tauri.conf.json.
 * @param tags - Git tags in the repository.
 * @param build - Ever-increasing build number.
 */
export function devVersion(configVersion, tags, build) {
  let base = configVersion.replace(/-dev\.\d+$/, "");
  for (const tag of tags) {
    const stable = /^v(\d+)\.(\d+)\.(\d+)$/.exec(tag);
    if (!stable) continue;
    const next = `${stable[1]}.${stable[2]}.${Number(stable[3]) + 1}`;
    if (isNewer(next, base)) base = next;
  }
  return `${base}-dev.${build}`;
}

const INSTALLER = "airline-career-sim-setup.exe";

/** True when a GitHub release already holds a complete signed installer, which must not change. */
export function isPublished(release) {
  return [INSTALLER, `${INSTALLER}.sig`].every((name) =>
    release.assets.some((asset) => asset.name === name && asset.state === "uploaded")
  );
}

/**
 * Tag of the newest signed build among all releases, so publishing order does not matter.
 *
 * @param releases - Releases as the GitHub REST API returns them.
 */
export function newestRelease(releases) {
  let newest;
  for (const release of releases) {
    const version = release.tag_name.slice(1);
    if (release.draft || !release.tag_name.startsWith("v") || !VERSION.test(version)) continue;
    if (!isPublished(release)) continue;
    if (!newest || isNewer(version, newest)) newest = version;
  }
  return newest && `v${newest}`;
}

/** The `latest.json` file the in-app updater reads. */
export function updaterManifest({ version, signature, url, date }) {
  parse(version);
  return {
    version,
    pub_date: date,
    platforms: { "windows-x86_64": { signature, url } }
  };
}

const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));

/**
 * CLI: `dev-version <build>`, `check-tag <tag>`, `is-published <release.json>`,
 * `newest <releases.json>` and `manifest <version> <sig> <url>`.
 */
function main([command, ...args]) {
  if (command === "dev-version") {
    const config = readJson("apps/desktop/src-tauri/tauri.conf.json");
    const tags = execFileSync("git", ["tag", "-l", "v*"], { encoding: "utf8" }).split(/\s+/);
    console.log(devVersion(config.version, tags, Number(args[0])));
  } else if (command === "check-tag") {
    if (!args[0].startsWith("v"))
      throw new Error(`Release tags look like v1.2.3, not "${args[0]}".`);
    parse(args[0].slice(1));
  } else if (command === "is-published") {
    process.exitCode = isPublished(readJson(args[0])) ? 0 : 1;
  } else if (command === "newest") {
    // Pages from `gh api --paginate --slurp` arrive as an array of arrays.
    const tag = newestRelease(readJson(args[0]).flat());
    if (!tag) throw new Error("No release has a signed installer.");
    console.log(tag);
  } else if (command === "manifest") {
    const [version, signaturePath, url] = args;
    const signature = readFileSync(signaturePath, "utf8").trim();
    const manifest = updaterManifest({ version, signature, url, date: new Date().toISOString() });
    writeFileSync("latest.json", `${JSON.stringify(manifest, null, 2)}\n`);
  } else {
    throw new Error(`Unknown command "${command}".`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main(process.argv.slice(2));
