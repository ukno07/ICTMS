import http from "node:http";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, extname, resolve, sep } from "node:path";
import { repository, tableSQL } from "./core/store.mjs";
import { handle } from "./core/api.mjs";
import { drain, sendMail } from "./core/mail.mjs";
const root = fileURLToPath(new URL(".", import.meta.url)),
  dir = process.env.FIELDLINE_DATA || join(root, "data");
mkdirSync(dir, { recursive: true });
const db = new DatabaseSync(join(dir, "fieldline.sqlite"));
db.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;");
db.exec(tableSQL);
const store = repository(
  {
    get: () =>
      db.prepare("SELECT revision,payload FROM workspace WHERE id=1").get(),
    init: (v) =>
      db.prepare("INSERT OR IGNORE INTO workspace VALUES(1,0,?)").run(v),
    save: (rev, v) =>
      db
        .prepare(
          "UPDATE workspace SET payload=?,revision=revision+1 WHERE id=1 AND revision=?",
        )
        .run(v, rev).changes === 1,
  },
  process.env.FIELDLINE_PASSWORD,
);
const port = Number(process.env.PORT || 3000),
  host = process.env.HOST || "127.0.0.1";
const types = {
  ".html": "text/html; charset=utf-8",
  ".mjs": "text/javascript",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
};
const publicDir = join(root, "public");
// Applied to every response. The frontend uses no inline scripts, inline styles or eval.
const securityHeaders = {
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
};
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://" + req.headers.host);
    if (url.pathname.startsWith("/api/")) {
      const chunks = [];
      let n = 0;
      for await (const c of req) {
        n += c.length;
        if (n > 65536) {
          res.writeHead(413);
          res.end();
          return;
        }
        chunks.push(c);
      }
      const request = new Request(url, {
        method: req.method,
        headers: req.headers,
        ...(req.method === "POST" ? { body: Buffer.concat(chunks) } : {}),
      });
      const response = await handle(request, store, process.env);
      res.writeHead(response.status, {
        ...Object.fromEntries(response.headers),
        ...securityHeaders,
      });
      res.end(await response.text());
      return;
    }
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405);
      res.end();
      return;
    }
    let requested;
    try {
      requested = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
    } catch {
      res.writeHead(400, securityHeaders);
      res.end("Bad request");
      return;
    }
    const file = resolve(publicDir, "." + requested);
    if (!file.startsWith(publicDir + sep)) {
      res.writeHead(404, securityHeaders);
      res.end();
      return;
    }
    let body;
    try {
      body = readFileSync(file);
    } catch {
      res.writeHead(404, securityHeaders);
      res.end("Page not found");
      return;
    }
    res.writeHead(200, {
      "Content-Type": types[extname(file)] || "application/octet-stream",
      ...securityHeaders,
    });
    res.end(req.method === "HEAD" ? undefined : body);
  } catch {
    res.writeHead(500);
    res.end("Server error");
  }
});
server.listen(port, host, () =>
  console.log(
    "Fieldline is running at http://" + host + ":" + server.address().port,
  ),
);
setInterval(
  () =>
    drain(store, (m) => sendMail(m, process.env)).catch((err) =>
      console.error(err.message),
    ),
  15000,
).unref();
