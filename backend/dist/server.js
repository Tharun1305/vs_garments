import { createApp } from "./app.js";
import { db } from "./config/database.js";
import { env } from "./config/env.js";
import { mongo } from "./config/mongo.js";
async function bootstrap() {
    await Promise.all([db.init(), mongo.init()]);
    const app = createApp();
    const server = app.listen(env.port, "0.0.0.0", () => {
        console.log(`VS GARMENTS HRMS Backend running on http://0.0.0.0:${env.port} (cache: ${db.getBackendType()}, mongo: ${mongo.getBackendType()})`);
    });
    const shutdown = async () => {
        server.close(async () => {
            await Promise.all([db.close(), mongo.close()]);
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
