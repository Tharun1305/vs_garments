import { createApp } from "./app.js";
import { db } from "./config/database.js";
import { env } from "./config/env.js";

async function bootstrap() {
  await db.init();
  const app = createApp();

  const server = app.listen(env.port, () => {
    console.log(
      `VS GARMENTS HRMS Backend running on http://localhost:${env.port} (cache: ${db.getBackendType()})`
    );
  });

  const shutdown = async () => {
    server.close(async () => {
      await db.close();
      process.exit(0);
    });
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

bootstrap().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
