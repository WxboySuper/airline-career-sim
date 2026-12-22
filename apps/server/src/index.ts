import { createServer, isLoopbackHost } from "./app";

const host = process.env.HOST ?? "127.0.0.1";
const enableDevRoutes =
  process.env.NODE_ENV !== "production" && process.env.ENABLE_DEV_ROUTES === "true";

if (enableDevRoutes && !isLoopbackHost(host)) {
  console.error(
    `Refusing to start server with ENABLE_DEV_ROUTES=true on non-loopback host "${host}". Use 127.0.0.1, ::1, or localhost.`
  );
  process.exit(1);
}

const port = parseInt(process.env.PORT ?? "3000", 10);
if (isNaN(port) || port <= 0 || port > 65535) {
  console.error(`Invalid PORT value: ${process.env.PORT}`);
  process.exit(1);
}

const server = createServer(undefined, { enableDevRoutes });

try {
  await server.listen({ host, port });
} catch (error) {
  server.log.error(error);
  process.exit(1);
}
