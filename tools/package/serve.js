// Tiny static server for the "game" folder; only answers this computer. node serve.js [port]
const http = require("http"), fs = require("fs"), path = require("path"), root = path.join(__dirname, "game"), port = +process.argv[2] || 8095;
const T = { html: "text/html", js: "text/javascript", mjs: "text/javascript", json: "application/json", css: "text/css", png: "image/png", jpg: "image/jpeg", mp3: "audio/mpeg", ogg: "audio/ogg", wav: "audio/wav", wasm: "application/wasm" };
http.createServer((q, s) => {
  let f; try { f = path.normalize(path.join(root, decodeURIComponent(q.url.split("?")[0]))); } catch (e) { s.writeHead(400); return s.end(); }
  if (f !== root && !f.startsWith(root + path.sep)) { s.writeHead(403); return s.end(); } if (f === root || f.endsWith(path.sep)) f = path.join(f, "index.html");
  fs.readFile(f, (e, d) => { if (e) { s.writeHead(404); return s.end("Not found"); } s.writeHead(200, { "Content-Type": T[path.extname(f).slice(1).toLowerCase()] || "application/octet-stream" }); s.end(d); });
}).listen(port, "127.0.0.1", () => console.log("Final Furlong is at http://localhost:" + port + "  -  close this window to stop."));
