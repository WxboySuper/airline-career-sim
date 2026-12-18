import { readdir, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));

/** Removes generated TypeScript output before running the root typecheck. */
async function removeBuildOutputs(directory) {
  const entries = await readdir(directory, { withFileTypes: true });

  for (const entry of entries) {
    const path = join(directory, entry.name);

    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === ".git") continue;
      if (entry.name === "dist") {
        await rm(path, { recursive: true, force: true });
        continue;
      }
      await removeBuildOutputs(path);
    } else if (entry.isFile() && entry.name.endsWith(".tsbuildinfo")) {
      await rm(path, { force: true });
    }
  }
}

await removeBuildOutputs(root);

const result = spawnSync("pnpm", ["typecheck"], {
  cwd: root,
  stdio: "inherit",
  shell: process.platform === "win32",
});

if (result.error) throw result.error;
process.exit(result.status ?? 1);
