import Fastify, { type FastifyInstance } from "fastify";
import { z } from "zod";

import {
  createCompactSaveRepository,
  createNewAirlineSave,
  type CreateNewAirlineSaveOptions
} from "@airline-career-sim/game-core";
import {
  createInMemorySaveRepository,
  productName,
  saveGameSchema,
  saveIdSchema,
  type HealthResponse,
  type SaveRepository
} from "@airline-career-sim/shared";

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "::1", "localhost"]);

/**
 * Configuration options for creating the Fastify server instance.
 */
export interface CreateServerOptions {
  /**
   * Explicitly enables unauthenticated `/dev/saves` CRUD routes outside production.
   * Defaults to `false`.
   */
  enableDevRoutes?: boolean;
}

/**
 * Checks whether a host string refers to a local loopback interface.
 *
 * @param host - Hostname or IP address to validate.
 * @returns `true` when `host` is `127.0.0.1`, `::1`, or `localhost`.
 */
export function isLoopbackHost(host: string): boolean {
  return LOOPBACK_HOSTS.has(host.trim().toLowerCase());
}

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
 * Registers unauthenticated `/dev/saves` CRUD endpoints for local development.
 *
 * @param server - Fastify instance receiving the routes.
 * @param repository - Development save repository implementation.
 */
function registerDevSaveRoutes(server: FastifyInstance, repository: SaveRepository) {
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
}

/** Largest request body the server accepts. Sized for one full save with every reviewed airport. */
const SAVE_BODY_LIMIT_BYTES = 8 * 1024 * 1024;

/**
 * Creates and configures the Fastify server instance.
 *
 * @param repository - Development save repository implementation.
 * @param options - Optional server configuration flags.
 * @returns The configured Fastify server instance.
 */
export function createServer(
  repository: SaveRepository = createInMemorySaveRepository(),
  options: CreateServerOptions = {}
) {
  // A save embeds the reviewed airport catalog (about 1.5 MB). Fastify's 1 MiB default would refuse it.
  const server = Fastify({
    logger: true,
    bodyLimit: SAVE_BODY_LIMIT_BYTES
  });

  server.get<{ Reply: HealthResponse }>("/health", () => ({
    ok: true,
    service: productName
  }));

  if (options.enableDevRoutes === true && process.env.NODE_ENV !== "production") {
    registerDevSaveRoutes(server, createCompactSaveRepository(repository));
  }

  return server;
}
