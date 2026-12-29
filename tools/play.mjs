// A test server for playing while the game is being worked on.
//
//   node tools/play.mjs                       starts it at http://127.0.0.1:8123
//   node tools/play.mjs update "What is new"  puts the newest files online
//
// It serves a copy taken when it started, so half-finished edits never reach whoever is
// playing. `update` takes a new copy and makes the open game show a notice, count down
// and reload (see play-client.js). Players of the real game never get any of this: only
// this server adds that script to the page.
import { createServer } from "node:http";
import { readFileSync, readdirSync } from "node:fs";
import { extname } from "node:path";
import { fileURLToPath } from "node:url";

const PORT = 8123; // keep it: the browser stores saved games per address
const ROOT = fileURLToPath(new URL("../", import.meta.url));
const SERVED = ["src", "assets"];
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".png": "image/png", ".wav": "audio/wav", ".mp3": "audio/mpeg" };

if (process.argv[2] === "update") {
  const news = process.argv.slice(3).join(" ") || "Something new";
  const answer = await fetch(`http://127.0.0.1:${PORT}/play/update`, { method: "POST", body: news });
  console.log(await answer.text());
} else {
  serve();
}

function takeCopy() {
  const files = new Map([["/index.html", readFileSync(`${ROOT}index.html`)]]);
  for (const folder of SERVED) {
    for (const entry of readdirSync(`${ROOT}${folder}`, { recursive: true, withFileTypes: true })) {
      if (entry.isFile()) {
        const path = `${entry.parentPath}/${entry.name}`.replaceAll("\\", "/");
        files.set(path.slice(ROOT.length - 1), readFileSync(path));
      }
    }
  }
  // The helper goes right before main.js, because it wraps something main.js uses.
  const page = files.get("/index.html").toString().replace('<script src="src/main.js">', '<script src="/play/client.js"></script>\n    <script src="src/main.js">');
  files.set("/index.html", Buffer.from(page));
  files.set("/play/client.js", readFileSync(new URL("play-client.js", import.meta.url)));
  return files;
}

function serve() {
  let files = takeCopy();
  let version = { number: Date.now(), news: "" }; // the time, so a restarted server also counts as new
  createServer(async (request, response) => {
    const path = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    if (path === "/play/version") {
      send(response, 200, "application/json", JSON.stringify(version));
    } else if (path === "/play/update" && request.method === "POST") {
      let news = "";
      for await (const part of request) {
        news += part;
      }
      files = takeCopy();
      version = { number: Date.now(), news: news.slice(0, 80) };
      send(response, 200, "text/plain", `Update announced: ${version.news}`);
    } else {
      const name = path === "/" ? "/index.html" : path;
      const file = files.get(name);
      file ? sendFile(request, response, TYPES[extname(name)] ?? "application/octet-stream", file) : send(response, 404, "text/plain", "Not found");
    }
  }).listen(PORT, "127.0.0.1", () => console.log(`Playing at http://127.0.0.1:${PORT} (process ${process.pid})`));
}

function send(response, status, type, body, headers = {}) {
  response.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store", ...headers });
  response.end(body);
}

// Browsers ask for sound files in pieces, and need that to jump back to the start.
function sendFile(request, response, type, file) {
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? "");
  if (!range) {
    send(response, 200, type, file, { "Accept-Ranges": "bytes" });
    return;
  }
  const from = Number(range[1]);
  const to = Math.min(range[2] ? Number(range[2]) : file.length - 1, file.length - 1);
  send(response, 206, type, file.subarray(from, to + 1), { "Accept-Ranges": "bytes", "Content-Range": `bytes ${from}-${to}/${file.length}` });
}
