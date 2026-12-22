import { useEffect, useState } from "react";

import { findUpdate, type AvailableUpdate } from "../platform/updater";

/**
 * Title screen notice that offers a newer desktop build.
 *
 * @param props - Visibility, whether updating is blocked, and notification of an install in progress.
 * @returns The notice, or nothing while the game is current or offline.
 */
export function UpdateNotice({
  hidden,
  disabled,
  onInstalling
}: {
  hidden: boolean;
  disabled: boolean;
  onInstalling: (installing: boolean) => void;
}) {
  const [update, setUpdate] = useState<AvailableUpdate>();
  const [percent, setPercent] = useState<number>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    // Being offline is normal for this game, so a failed check stays quiet.
    findUpdate().then(setUpdate, (error: unknown) => console.warn("Update check failed", error));
  }, []);

  if (!update || hidden) return null;

  const install = () => {
    setFailed(false);
    setPercent(0);
    onInstalling(true);
    update.install(setPercent).catch((error: unknown) => {
      console.warn("Update failed", error);
      setFailed(true);
      setPercent(undefined);
      onInstalling(false);
    });
  };

  return (
    <div className="update-notice" role="status">
      <span>{failed ? "Update failed. Try again." : `Version ${update.version} is ready.`}</span>
      <button
        type="button"
        className="primary-button"
        onClick={install}
        disabled={disabled || percent !== undefined}
      >
        {percent === undefined ? "Update and restart" : `Updating… ${percent}%`}
      </button>
    </div>
  );
}
