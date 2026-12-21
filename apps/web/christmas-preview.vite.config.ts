import { DatabaseSync } from "node:sqlite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { createPreviewStore, previewResident, PreviewRuleError } from "./src/christmas/preview-store";

export default defineConfig({
  plugins: [
    react(),
    {
      name: "christmas-preview-local-store",
      configureServer(server) {
        const db = new DatabaseSync(process.env.CHRISTMAS_PREVIEW_DB ?? ":memory:");
        const store = createPreviewStore(db);
        server.httpServer?.once("close", () => db.close());
        server.middlewares.use("/api/christmas-preview", (request, response) => {
          const respond = (status: number, value: unknown) => {
            response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
            response.end(JSON.stringify(value));
          };
          void (async () => {
            try {
              const url = new URL(request.url ?? "/", "http://127.0.0.1");
              const resident = previewResident(url.searchParams.get("resident"));
              if (request.method === "GET") {
                respond(200, store.view(resident));
              } else if (request.method === "POST") {
                const chunks: Buffer[] = [];
                for await (const chunk of request) chunks.push(Buffer.from(chunk));
                respond(200, store.act(resident, JSON.parse(Buffer.concat(chunks).toString("utf8"))));
              } else {
                respond(405, { error: "请选择读取或提交。" });
              }
            } catch (error) {
              if (error instanceof PreviewRuleError || error instanceof SyntaxError) {
                respond(400, { error: error instanceof PreviewRuleError ? error.message : "无法读取提交内容。" });
              } else {
                server.config.logger.error(String(error));
                respond(500, { error: "本地存档暂时无法处理这个操作。" });
              }
            }
          })();
        });
      },
    },
  ],
  server: { host: "127.0.0.1", port: 5179, strictPort: true },
});
