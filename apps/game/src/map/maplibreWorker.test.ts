import { setWorkerUrl } from "maplibre-gl";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { configureMaplibreWorker, MAPLIBRE_WORKER_URL } from "./maplibreWorker";

vi.mock("maplibre-gl", () => ({ setWorkerUrl: vi.fn() }));

describe("MapLibre worker configuration", () => {
  beforeEach(() => {
    vi.mocked(setWorkerUrl).mockClear();
  });

  it("points MapLibre at a local bundled worker URL", () => {
    expect(MAPLIBRE_WORKER_URL).toMatch(/maplibre-gl-worker/);
    expect(MAPLIBRE_WORKER_URL).not.toMatch(/^https?:\/\//);

    configureMaplibreWorker();

    expect(setWorkerUrl).toHaveBeenCalledTimes(1);
    expect(setWorkerUrl).toHaveBeenCalledWith(MAPLIBRE_WORKER_URL);
  });
});
