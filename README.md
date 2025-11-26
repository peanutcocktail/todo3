# FocusList

Local-first todo desk with a tiny REST API. Tasks live in `app/data/todos.json` so you can run offline, sync the JSON elsewhere, or script against the endpoints directly.

## Quick start (Pinokio)
- `install.js`: runs `npm install` inside `app`.
- `start.js`: launches the server at `http://127.0.0.1:<port>` (port auto-selected by Pinokio) and exposes the web UI.
- `update.js`: reruns install and pulls the repo when `.git` is present.
- `reset.js`: wipes `node_modules`, `package-lock.json`, and `app/data/todos.json`.

## Features
- Add titles and notes, filter (all/active/done), search, and clear completed tasks.
- Persistent storage on disk; import/export ready.
- No external dependencies or cloud calls.

## REST API
Base URL: `http://127.0.0.1:<port>` (shown in Pinokio when `start.js` runs)

| Method | Path | Body | Notes |
| --- | --- | --- | --- |
| GET | `/api/todos` | — | List all todos. |
| POST | `/api/todos` | `{ "title": "Task", "note": "Optional" }` | Creates and returns `{ todo }`. |
| PATCH | `/api/todos/:id` | `{ "title"?, "note"?, "completed"? }` | Updates one todo. Empty title is rejected. |
| DELETE | `/api/todos/:id` | — | Removes a todo by id. |
| POST | `/api/todos/import` | `{ "todos": [ { "title": "...", "note": "...", "completed": false } ] }` | Replaces the store with the provided list. |

## Programmatic access
### JavaScript (fetch)
```js
const base = "http://127.0.0.1:4173"; // use the port shown in Pinokio
const create = await fetch(`${base}/api/todos`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ title: "Write docs", note: "Keep it tight" })
}).then((r) => r.json());

const updated = await fetch(`${base}/api/todos/${create.todo.id}`, {
  method: "PATCH",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ completed: true })
}).then((r) => r.json());
```

### Python (requests)
```python
import requests

base = "http://127.0.0.1:4173"  # replace with your port
todo = requests.post(f"{base}/api/todos", json={"title": "Ship release"}).json()["todo"]
todo = requests.patch(f"{base}/api/todos/{todo['id']}", json={"note": "Add changelog"}).json()["todo"]
todos = requests.get(f"{base}/api/todos").json()["todos"]
```

### curl
```bash
# create
curl -s -X POST "http://127.0.0.1:4173/api/todos" \
  -H "Content-Type: application/json" \
  -d '{"title":"Check backups","note":"weekly"}'

# list
curl -s "http://127.0.0.1:4173/api/todos"

# complete
curl -s -X PATCH "http://127.0.0.1:4173/api/todos/<id>" \
  -H "Content-Type: application/json" \
  -d '{"completed":true}'
```

## Storage and reset
- Data: `app/data/todos.json` (created on first write). Back it up or sync as needed.
- Resetting: run `reset.js` if you want to clear dependencies and stored todos.
- Port/IP: bound to `127.0.0.1` with an auto-assigned port to avoid conflicts.
