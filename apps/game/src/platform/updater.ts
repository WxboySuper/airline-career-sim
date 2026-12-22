/** A newer build that can be installed over the running one. */
export interface AvailableUpdate {
  version: string;
  /** Downloads and installs the build, then reopens the game. */
  install(onProgress: (percent: number) => void): Promise<void>;
}

/**
 * Asks GitHub whether a newer desktop build exists.
 *
 * @returns The update, or undefined in a browser or when the game is current.
 * @throws When the update server cannot be reached.
 */
export async function findUpdate(): Promise<AvailableUpdate | undefined> {
  if (!("__TAURI_INTERNALS__" in globalThis)) return undefined;
  const { check } = await import("@tauri-apps/plugin-updater");
  const update = await check();
  if (!update) return undefined;

  return {
    version: update.version,
    async install(onProgress) {
      let total = 0;
      let received = 0;
      await update.downloadAndInstall((event) => {
        if (event.event === "Started") total = event.data.contentLength ?? 0;
        if (event.event !== "Progress") return;
        received += event.data.chunkLength;
        if (total > 0) onProgress(Math.min(100, Math.round((received / total) * 100)));
      });
      // Windows closes the app for the installer, which reopens it; other systems restart here.
      const { relaunch } = await import("@tauri-apps/plugin-process");
      await relaunch();
    }
  };
}
