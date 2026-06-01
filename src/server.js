import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const DEFAULT_PORT = Number(process.env.PORT || 4173);
const MIME_TYPES = new Map([
  [".html", "text/html; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".csv", "text/csv; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".css", "text/css; charset=utf-8"]
]);

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url ?? "/", `http://${request.headers.host}`);
    const pathname = url.pathname === "/" ? "/output/dashboard.html" : url.pathname;
    const target = resolve(ROOT, `.${decodeURIComponent(pathname)}`);

    if (!target.startsWith(ROOT)) {
      response.writeHead(403);
      response.end("Forbidden");
      return;
    }

    const file = await stat(target);
    if (!file.isFile()) {
      response.writeHead(404);
      response.end("Not found");
      return;
    }

    const body = await readFile(target);
    response.writeHead(200, {
      "content-type": MIME_TYPES.get(extname(target)) ?? "application/octet-stream",
      "cache-control": "no-store"
    });
    response.end(body);
  } catch (error) {
    response.writeHead(error.code === "ENOENT" ? 404 : 500);
    response.end(error.code === "ENOENT" ? "Not found" : "Server error");
  }
});

server.listen(DEFAULT_PORT, "127.0.0.1", () => {
  console.log(`Competitive Access Monitor running at http://127.0.0.1:${DEFAULT_PORT}`);
});
