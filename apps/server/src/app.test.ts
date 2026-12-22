import { afterEach, describe, expect, it, vi } from "vitest";

import { compactSaveForStorage, createNewAirlineSave } from "@airline-career-sim/game-core";
import { createInMemorySaveRepository, saveIdSchema } from "@airline-career-sim/shared";

import { createServer, isLoopbackHost } from "./app";

describe("server", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("responds to the health endpoint", async () => {
    const server = createServer(createInMemorySaveRepository());
    const response = await server.inject({
      method: "GET",
      url: "/health"
    });

    await server.close();
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      ok: true,
      service: "Airline Career Simulator"
    });
  });

  it("creates, lists, fetches, updates, and deletes saves through the dev API", async () => {
    const repository = createInMemorySaveRepository();
    const createSpy = vi.spyOn(repository, "create");
    const server = createServer(repository, { enableDevRoutes: true });

    const createResponse = await server.inject({
      method: "POST",
      url: "/dev/saves",
      payload: {
        userId: "user:server-test",
        airlineName: "Server Test Air",
        founderName: "Avery Stone",
        airlineCode: "STA",
        starterAirportId: "airport:kccy",
        starterAircraftTypeId: "aircraft-type:aster-a8-courier"
      }
    });
    expect(createResponse.statusCode).toBe(201);
    expect(createSpy).toHaveBeenCalledTimes(1);

    const created = createResponse.json() as { ok: boolean; save: { id: string } };
    expect(created.ok).toBe(true);

    const listResponse = await server.inject({
      method: "GET",
      url: "/dev/saves"
    });
    expect(listResponse.statusCode).toBe(200);
    expect((listResponse.json() as { saves: unknown[] }).saves).toHaveLength(1);

    const getResponse = await server.inject({
      method: "GET",
      url: `/dev/saves/${created.save.id}`
    });
    expect(getResponse.statusCode).toBe(200);

    const save = createNewAirlineSave({
      userId: "user:server-test",
      airlineName: "Server Test Air",
      founderName: "Avery Stone",
      airlineCode: "STA",
      starterAirportId: "airport:kccy",
      starterAircraftTypeId: "aircraft-type:aster-a8-courier"
    });
    const updateResponse = await server.inject({
      method: "PUT",
      url: `/dev/saves/${save.id}`,
      payload: compactSaveForStorage(save)
    });
    expect(updateResponse.statusCode).toBe(200);

    const deleteResponse = await server.inject({
      method: "DELETE",
      url: `/dev/saves/${save.id}`
    });
    expect(deleteResponse.statusCode).toBe(200);

    await server.close();
  });

  it("rejects a duplicate save ID without replacing the existing save", async () => {
    const repository = createInMemorySaveRepository();
    const server = createServer(repository, { enableDevRoutes: true });
    const firstResponse = await server.inject({
      method: "POST",
      url: "/dev/saves",
      payload: {
        userId: "user:review",
        airlineName: "Collision Air",
        founderName: "First Founder",
        airlineCode: "ONE",
        starterAirportId: "airport:kccy"
      }
    });
    const first = firstResponse.json() as {
      save: { id: string; founderProfile: { name: string } };
    };

    const duplicateResponse = await server.inject({
      method: "POST",
      url: "/dev/saves",
      payload: {
        userId: "user:review",
        airlineName: "Collision Air",
        founderName: "Second Founder",
        airlineCode: "TWO",
        starterAirportId: "airport:kccy"
      }
    });
    const saves = await repository.getById(saveIdSchema.parse(first.save.id));

    await server.close();
    expect(firstResponse.statusCode).toBe(201);
    expect(duplicateResponse.statusCode).toBe(409);
    expect(duplicateResponse.json()).toEqual({
      ok: false,
      error: "A save with this ID already exists."
    });
    expect(saves.ok).toBe(true);
    expect(saves.ok && saves.value.id).toBe(first.save.id);
    expect(saves.ok && saves.value.founderProfile.name).toBe(first.save.founderProfile.name);
  });

  it("rejects invalid save create payloads with flattened errors", async () => {
    const server = createServer(createInMemorySaveRepository(), { enableDevRoutes: true });
    const missingFieldsResponse = await server.inject({
      method: "POST",
      url: "/dev/saves",
      payload: {
        airlineName: "Missing Fields"
      }
    });

    expect(missingFieldsResponse.statusCode).toBe(400);
    const missingFieldsBody = missingFieldsResponse.json() as {
      ok: boolean;
      errors: { formErrors: string[]; fieldErrors: Record<string, string[]> };
    };
    expect(missingFieldsBody.ok).toBe(false);
    expect(Array.isArray(missingFieldsBody.errors.formErrors)).toBe(true);
    expect(missingFieldsBody.errors.fieldErrors.userId?.length).toBeGreaterThan(0);
    expect(missingFieldsBody.errors.fieldErrors.founderName?.length).toBeGreaterThan(0);
    expect(missingFieldsBody.errors.fieldErrors.airlineCode?.length).toBeGreaterThan(0);

    const topLevelResponse = await server.inject({
      method: "POST",
      url: "/dev/saves",
      payload: []
    });
    expect(topLevelResponse.statusCode).toBe(400);
    const topLevelBody = topLevelResponse.json() as {
      ok: boolean;
      errors: { formErrors: string[]; fieldErrors: Record<string, string[]> };
    };
    expect(topLevelBody.ok).toBe(false);
    expect(topLevelBody.errors.formErrors.length).toBeGreaterThan(0);
    expect(topLevelBody.errors.fieldErrors).toEqual({});

    await server.close();
  });

  it("returns flattened Zod errors when save creation produces an invalid SaveGame", async () => {
    const server = createServer(createInMemorySaveRepository(), { enableDevRoutes: true });
    const response = await server.inject({
      method: "POST",
      url: "/dev/saves",
      payload: {
        userId: "user:server-test",
        airlineName: "Bad Timestamp Air",
        founderName: "Avery Stone",
        airlineCode: "BTA",
        starterAirportId: "airport:kccy",
        createdAt: "2026-05-11T08:00:00",
        currentGameTime: "2026-05-11T08:00:00"
      }
    });

    await server.close();
    expect(response.statusCode).toBe(400);
    const body = response.json() as {
      ok: boolean;
      errors: { formErrors: string[]; fieldErrors: Record<string, string[]> };
    };
    expect(body.ok).toBe(false);
    expect(Array.isArray(body.errors.formErrors)).toBe(true);
    expect(body.errors.fieldErrors.currentGameTime?.length).toBeGreaterThan(0);
  });

  it("returns flattened 400 errors when replacing a save with invalid payloads", async () => {
    const save = createNewAirlineSave({
      userId: "user:server-test",
      airlineName: "Update Error Air",
      founderName: "Avery Stone",
      airlineCode: "UEA",
      starterAirportId: "airport:kccy",
      starterAircraftTypeId: "aircraft-type:aster-a8-courier"
    });
    const server = createServer(createInMemorySaveRepository(), { enableDevRoutes: true });

    const nestedResponse = await server.inject({
      method: "PUT",
      url: `/dev/saves/${save.id}`,
      payload: {
        ...compactSaveForStorage(save),
        currentGameTime: "2026-05-11T08:00:00",
        founderProfile: {
          ...save.founderProfile,
          name: ""
        }
      }
    });
    expect(nestedResponse.statusCode).toBe(400);
    const nestedBody = nestedResponse.json() as {
      ok: boolean;
      errors: { formErrors: string[]; fieldErrors: Record<string, string[]> };
    };
    expect(nestedBody.ok).toBe(false);
    expect(Array.isArray(nestedBody.errors.formErrors)).toBe(true);
    expect(nestedBody.errors.fieldErrors.currentGameTime?.length).toBeGreaterThan(0);
    expect(nestedBody.errors.fieldErrors.founderProfile?.length).toBeGreaterThan(0);

    const topLevelResponse = await server.inject({
      method: "PUT",
      url: `/dev/saves/${save.id}`,
      payload: [],
      headers: { "content-type": "application/json" }
    });
    expect(topLevelResponse.statusCode).toBe(400);
    const topLevelBody = topLevelResponse.json() as {
      ok: boolean;
      errors: { formErrors: string[]; fieldErrors: Record<string, string[]> };
    };
    expect(topLevelBody.ok).toBe(false);
    expect(topLevelBody.errors.formErrors.length).toBeGreaterThan(0);
    expect(topLevelBody.errors.fieldErrors).toEqual({});

    await server.close();
  });

  it("returns 400 when bootstrap receives unknown starter catalog IDs", async () => {
    const server = createServer(createInMemorySaveRepository(), { enableDevRoutes: true });
    const response = await server.inject({
      method: "POST",
      url: "/dev/saves",
      payload: {
        userId: "user:server-test",
        airlineName: "Invalid Starter Air",
        founderName: "Avery Stone",
        airlineCode: "INV",
        starterAirportId: "airport:does-not-exist"
      }
    });

    await server.close();
    expect(response.statusCode).toBe(400);
    expect((response.json() as { ok: boolean }).ok).toBe(false);
  });

  it("returns 404 when replacing a save that was never stored", async () => {
    const save = createNewAirlineSave({
      userId: "user:server-test",
      airlineName: "Never Stored Air",
      founderName: "Avery Stone",
      airlineCode: "NSA",
      starterAirportId: "airport:kccy",
      starterAircraftTypeId: "aircraft-type:aster-a8-courier"
    });
    const server = createServer(createInMemorySaveRepository(), { enableDevRoutes: true });
    const response = await server.inject({
      method: "PUT",
      url: `/dev/saves/${save.id}`,
      payload: compactSaveForStorage(save)
    });

    await server.close();
    expect(response.statusCode).toBe(404);
  });

  it("returns 404 for all /dev/saves endpoints by default", async () => {
    const save = createNewAirlineSave({
      userId: "user:default-off",
      airlineName: "Default Off Air",
      founderName: "Pat Canary",
      airlineCode: "DOA"
    });
    const server = createServer(createInMemorySaveRepository());

    const responses = await Promise.all([
      server.inject({
        method: "POST",
        url: "/dev/saves",
        payload: {
          userId: "user:default-off",
          airlineName: "Default Off Air",
          founderName: "Pat Canary",
          airlineCode: "DOA"
        }
      }),
      server.inject({ method: "GET", url: "/dev/saves" }),
      server.inject({ method: "GET", url: `/dev/saves/${save.id}` }),
      server.inject({
        method: "PUT",
        url: `/dev/saves/${save.id}`,
        payload: compactSaveForStorage(save)
      }),
      server.inject({ method: "DELETE", url: `/dev/saves/${save.id}` })
    ]);

    await server.close();
    for (const response of responses) {
      expect(response.statusCode).toBe(404);
    }
  });

  it("returns 404 for all /dev/saves endpoints under NODE_ENV=production even when opted in", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const save = createNewAirlineSave({
      userId: "user:prod-guard",
      airlineName: "Prod Guard Air",
      founderName: "Pat Canary",
      airlineCode: "PGA"
    });
    const server = createServer(createInMemorySaveRepository(), { enableDevRoutes: true });

    const healthResponse = await server.inject({ method: "GET", url: "/health" });
    const devResponses = await Promise.all([
      server.inject({
        method: "POST",
        url: "/dev/saves",
        payload: {
          userId: "user:prod-guard",
          airlineName: "Prod Guard Air",
          founderName: "Pat Canary",
          airlineCode: "PGA"
        }
      }),
      server.inject({ method: "GET", url: "/dev/saves" }),
      server.inject({ method: "GET", url: `/dev/saves/${save.id}` }),
      server.inject({
        method: "PUT",
        url: `/dev/saves/${save.id}`,
        payload: compactSaveForStorage(save)
      }),
      server.inject({ method: "DELETE", url: `/dev/saves/${save.id}` })
    ]);

    await server.close();
    expect(healthResponse.statusCode).toBe(200);
    for (const response of devResponses) {
      expect(response.statusCode).toBe(404);
    }
  });

  it("identifies loopback hosts accurately", () => {
    expect(isLoopbackHost("127.0.0.1")).toBe(true);
    expect(isLoopbackHost("::1")).toBe(true);
    expect(isLoopbackHost("localhost")).toBe(true);
    expect(isLoopbackHost("LOCALHOST")).toBe(true);
    expect(isLoopbackHost("0.0.0.0")).toBe(false);
    expect(isLoopbackHost("::")).toBe(false);
    expect(isLoopbackHost("192.168.1.10")).toBe(false);
    expect(isLoopbackHost("")).toBe(false);
  });
});
