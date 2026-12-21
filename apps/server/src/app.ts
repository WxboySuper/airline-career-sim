import Fastify from "fastify";
import { z } from "zod";

import {
  createNewAirlineSave,
  type CreateNewAirlineSaveOptions
} from "@airline-career-sim/game-core";
import {
  productName,
  saveGameSchema,
  saveIdSchema,
  type HealthResponse,
  type SaveRepository
} from "@airline-career-sim/shared";

import { createInMemorySaveRepository } from "@airline-career-sim/shared";

const saveIdParamsSchema = z.object({ saveId: saveIdSchema });

const createSaveRequestSchema = z.object({
  userId: z.string().min(1),
  airlineName: z.string().min(1),
  founderName: z.string().min(1),
  airlineCode: z.string().min(2).max(6),
  starterAirportId: z.string().optional(),
  starterAircraftTypeId: z.string().optional(),
  simulationPaceId: z.string().optional(),
  difficulty: z.enum(["easy", "standard", "challenging", "hard"]).optional(),
  createdAt: z.string().optional(),
  currentGameTime: z.string().optional(),
  paused: z.boolean().optional(),
  airlineShortName: z.string().optional(),
  airlineCallsign: z.string().optional(),
  primaryMarketArea: z.string().optional(),
  brandingSeed: z.string().optional(),
  founderBackgroundArchetype: z.string().optional(),
  founderReputationModifier: z.number().optional(),
  founderFinanceModifier: z.number().optional(),
  aircraftRegistration: z.string().optional(),
  saveId: z.string().optional()
});

/**
 * Maps bootstrap or schema validation failures to a 400 response payload.
 *
 * @param error - Error raised while creating or validating a save.
 * @returns A client-safe error body when the failure is a validation issue.
 */
const toSaveCreationErrorBody = (error: unknown) => {
  if (error instanceof z.ZodError) {
    return { ok: false as const, errors: z.flattenError(error) };
  }
  if (error instanceof Error) {
    return { ok: false as const, error: error.message };
  }
  return { ok: false as const, error: "Save creation failed." };
};

/**
 * Creates and configures the Fastify server instance.
 *
 * @param repository - Development save repository implementation.
 * @returns The configured Fastify server instance.
 */
export function createServer(repository: SaveRepository = createInMemorySaveRepository()) {
  const server = Fastify({
    logger: true
  });

  server.get<{ Reply: HealthResponse }>("/health", () => ({
    ok: true,
    service: productName
  }));

  server.post("/dev/saves", async (request, reply) => {
    const parsed = createSaveRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        ok: false,
        errors: z.flattenError(parsed.error)
      });
    }

    const saveOptions = parsed.data as CreateNewAirlineSaveOptions;
    try {
      const save = saveGameSchema.parse(createNewAirlineSave(saveOptions));
      const result = await repository.create(save);
      if (!result.ok) {
        return reply.code(409).send({ ok: false, error: "A save with this ID already exists." });
      }
      return reply.code(201).send({ ok: true, save: result.value });
    } catch (error) {
      return reply.code(400).send(toSaveCreationErrorBody(error));
    }
  });

  server.get("/dev/saves", async () => {
    const metadata = await repository.list();
    const loaded = await Promise.all(metadata.map(({ id }) => repository.getById(id)));
    return { ok: true, saves: loaded.flatMap((result) => (result.ok ? [result.value] : [])) };
  });

  server.get("/dev/saves/:saveId", async (request, reply) => {
    const params = saveIdParamsSchema.safeParse(request.params);
    if (!params.success) {
      return reply.code(400).send({ ok: false, error: "Invalid save ID." });
    }

    const result = await repository.getById(params.data.saveId);
    if (!result.ok) {
      return reply.code(404).send({ ok: false, error: "Save not found." });
    }

    return { ok: true, save: result.value };
  });

  server.put("/dev/saves/:saveId", async (request, reply) => {
    const params = saveIdParamsSchema.safeParse(request.params);
    if (!params.success) {
      return reply.code(400).send({ ok: false, error: "Invalid save ID." });
    }

    const parsedSave = saveGameSchema.safeParse(request.body);
    if (!parsedSave.success) {
      return reply.code(400).send({
        ok: false,
        errors: z.flattenError(parsedSave.error)
      });
    }

    if (parsedSave.data.id !== params.data.saveId) {
      return reply.code(400).send({
        ok: false,
        error: "Save ID in the path must match the save payload."
      });
    }

    const result = await repository.replace(parsedSave.data);
    if (!result.ok) {
      return reply.code(404).send({ ok: false, error: "Save not found." });
    }

    return { ok: true, save: result.value };
  });

  server.delete("/dev/saves/:saveId", async (request, reply) => {
    const params = saveIdParamsSchema.safeParse(request.params);
    if (!params.success) {
      return reply.code(400).send({ ok: false, error: "Invalid save ID." });
    }

    const result = await repository.delete(params.data.saveId);
    if (!result.ok) {
      return reply.code(404).send({ ok: false, error: "Save not found." });
    }

    return { ok: true };
  });

  return server;
}
