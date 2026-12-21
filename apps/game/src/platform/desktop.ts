/** The part of Tauri's injected bridge the game uses. */
interface TauriBridge {
  invoke(command: string, args: Record<string, unknown>): Promise<unknown>;
}

/**
 * Finds a way to close the game window.
 *
 * @returns A function that closes the desktop window, or undefined in a browser.
 */
export function desktopQuit(): (() => void) | undefined {
  const bridge = (globalThis as { __TAURI_INTERNALS__?: TauriBridge }).__TAURI_INTERNALS__;
  if (!bridge) return undefined;
  return () => void bridge.invoke("plugin:window|close", { label: "main" });
}
