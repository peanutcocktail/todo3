const http = require("http");
const fs = require("fs");
const fsp = fs.promises;
const path = require("path");
const { URL } = require("url");

const HOST = process.env.HOST || "127.0.0.1";
const PORT = Number(process.env.PORT) || 4173;
const DATA_DIR = path.join(__dirname, "data");
const DATA_FILE = path.join(DATA_DIR, "todos.json");
const PUBLIC_DIR = path.join(__dirname, "public");
const MAX_BODY = 1024 * 1024; // 1MB payload cap

const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

async function ensureStore() {
  await fsp.mkdir(DATA_DIR, { recursive: true });
  try {
    await fsp.access(DATA_FILE);
  } catch {
    await fsp.writeFile(DATA_FILE, "[]", "utf8");
  }
}

async function readTodos() {
  try {
    const raw = await fsp.readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
  } catch (_) {
    // fall through and reset store
  }
  await fsp.writeFile(DATA_FILE, "[]", "utf8");
  return [];
}

async function writeTodos(todos) {
  await fsp.writeFile(DATA_FILE, JSON.stringify(todos, null, 2), "utf8");
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "content-type",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
  });
  res.end(JSON.stringify(payload));
}

function sendText(res, status, text, contentType = "text/plain; charset=utf-8") {
  res.writeHead(status, { "Content-Type": contentType });
  res.end(text);
}

async function readBody(req) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY) {
        reject(new Error("Payload too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      const buffer = Buffer.concat(chunks);
      resolve(buffer.toString("utf8"));
    });
    req.on("error", reject);
  });
}

function notFound(res) {
  sendText(res, 404, "Not found");
}

async function handleApi(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts[0] !== "api" || parts[1] !== "todos") return false;

  if (req.method === "OPTIONS") {
    res.writeHead(200, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "content-type",
      "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
    });
    res.end();
    return true;
  }

  await ensureStore();
  const todos = await readTodos();

  // GET /api/todos
  if (req.method === "GET" && parts.length === 2) {
    sendJson(res, 200, { todos });
    return true;
  }

  // POST /api/todos
  if (req.method === "POST" && parts.length === 2) {
    try {
      const body = req.headers["content-type"]?.includes("application/json")
        ? JSON.parse(await readBody(req) || "{}")
        : {};
      const title = String(body.title || "").trim();
      const note = String(body.note || "").trim();
      if (!title) {
        sendJson(res, 400, { error: "Title is required." });
        return true;
      }
      const now = new Date().toISOString();
      const todo = {
        id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        title,
        note: note || "",
        completed: false,
        createdAt: now,
        updatedAt: now,
      };
      todos.unshift(todo);
      await writeTodos(todos);
      sendJson(res, 201, { todo });
    } catch (error) {
      sendJson(res, 400, { error: error.message || "Invalid JSON payload." });
    }
    return true;
  }

  // PATCH /api/todos/:id
  if (req.method === "PATCH" && parts.length === 3) {
    const id = parts[2];
    const index = todos.findIndex((item) => item.id === id);
    if (index === -1) {
      sendJson(res, 404, { error: "Todo not found." });
      return true;
    }
    try {
      const body = req.headers["content-type"]?.includes("application/json")
        ? JSON.parse(await readBody(req) || "{}")
        : {};
      const current = todos[index];
      const title = body.title !== undefined ? String(body.title || "").trim() : current.title;
      const note = body.note !== undefined ? String(body.note || "").trim() : current.note;
      const completed = body.completed !== undefined ? Boolean(body.completed) : current.completed;
      if (body.title !== undefined && !title) {
        sendJson(res, 400, { error: "Title cannot be empty." });
        return true;
      }
      todos[index] = {
        ...current,
        title,
        note,
        completed,
        updatedAt: new Date().toISOString(),
      };
      await writeTodos(todos);
      sendJson(res, 200, { todo: todos[index] });
    } catch (error) {
      sendJson(res, 400, { error: error.message || "Invalid JSON payload." });
    }
    return true;
  }

  // DELETE /api/todos/:id
  if (req.method === "DELETE" && parts.length === 3) {
    const id = parts[2];
    const next = todos.filter((item) => item.id !== id);
    if (next.length === todos.length) {
      sendJson(res, 404, { error: "Todo not found." });
      return true;
    }
    await writeTodos(next);
    sendJson(res, 200, { removed: id });
    return true;
  }

  // POST /api/todos/import
  if (req.method === "POST" && parts.length === 3 && parts[2] === "import") {
    try {
      const body = req.headers["content-type"]?.includes("application/json")
        ? JSON.parse(await readBody(req) || "{}")
        : {};
      const incoming = Array.isArray(body.todos) ? body.todos : [];
      const normalized = incoming
        .map((item) => {
          if (!item || typeof item !== "object") return null;
          const title = String(item.title || "").trim();
          if (!title) return null;
          return {
            id: item.id && typeof item.id === "string"
              ? item.id
              : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
            title,
            note: item.note ? String(item.note) : "",
            completed: Boolean(item.completed),
            createdAt: item.createdAt || new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
        })
        .filter(Boolean);
      await writeTodos(normalized);
      sendJson(res, 200, { todos: normalized });
    } catch (error) {
      sendJson(res, 400, { error: error.message || "Invalid JSON payload." });
    }
    return true;
  }

  sendJson(res, 405, { error: "Unsupported method or path." });
  return true;
}

async function serveStatic(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  let pathname = url.pathname;
  if (pathname === "/") pathname = "/index.html";

  const rawPath = path.join(PUBLIC_DIR, decodeURIComponent(pathname));
  const filePath = path.normalize(rawPath);
  if (!filePath.startsWith(PUBLIC_DIR)) {
    sendText(res, 403, "Forbidden");
    return;
  }

  try {
    const stat = await fsp.stat(filePath);
    if (stat.isDirectory()) {
      return serveStatic({ ...req, url: path.join(pathname, "index.html") }, res);
    }
    const ext = path.extname(filePath).toLowerCase();
    const type = mime[ext] || "application/octet-stream";
    const stream = fs.createReadStream(filePath);
    res.writeHead(200, { "Content-Type": type });
    stream.pipe(res);
    stream.on("error", () => sendText(res, 500, "File stream error"));
  } catch {
    notFound(res);
  }
}

const server = http.createServer(async (req, res) => {
  if (req.url.startsWith("/api/")) {
    const handled = await handleApi(req, res);
    if (handled) return;
  }
  if (req.method === "GET" || req.method === "HEAD") {
    return serveStatic(req, res);
  }
  notFound(res);
});

server.listen(PORT, HOST, () => {
  console.log(`Server running at http://${HOST}:${PORT}`);
});
