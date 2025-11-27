// main.ts

type Message = {
  id: number;
  user: string;
  text: string;
  createdAt: string; // store as ISO for easy serialisation
};

const messages: Message[] = [];
let nextId = 1;

// Optional outgoing webhook URL (e.g. Discord, logging endpoint)
const webhookUrl = Deno.env.get("WEBHOOK_URL");

async function notifyWebhook(msg: Message) {
  if (!webhookUrl) return;
  try {
    await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        event: "new_message",
        app: "Yip Yap",
        payload: msg,
      }),
    });
  } catch (err) {
    console.error("Webhook error:", err);
  }
}

function renderLayout(body: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Yip Yap</title>
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <script src="https://unpkg.com/htmx.org@2.0.2"></script>
  <style>
    body {
      font-family: system-ui, sans-serif;
      max-width: 720px;
      margin: 0 auto;
      padding: 1rem;
      background: #f5f5f5;
    }
    header {
      text-align: center;
      margin-bottom: 1rem;
    }
    .card {
      background: white;
      border-radius: 0.75rem;
      padding: 1rem;
      box-shadow: 0 2px 6px rgba(0,0,0,0.08);
      margin-bottom: 1rem;
    }
    form label {
      font-size: 0.9rem;
      display: block;
      margin-bottom: 0.25rem;
    }
    input, textarea, button {
      width: 100%;
      box-sizing: border-box;
      margin-bottom: 0.75rem;
      padding: 0.5rem;
      border-radius: 0.5rem;
      border: 1px solid #ccc;
      font: inherit;
    }
    button {
      cursor: pointer;
      border: none;
      background: #2563eb;
      color: white;
      font-weight: 600;
    }
    button:hover {
      background: #1d4ed8;
    }
    .msg {
      padding: 0.5rem 0;
      border-bottom: 1px solid #eee;
    }
    .msg:last-child {
      border-bottom: none;
    }
    .msg-user {
      font-weight: 600;
    }
    .msg-time {
      font-size: 0.75rem;
      color: #666;
    }
    .msg-text {
      margin-top: 0.15rem;
      white-space: pre-wrap;
    }
  </style>
</head>
<body>
  <header>
    <h1>Yip Yap 💬</h1>
    <p>A tiny web corner to strike up random chats with strangers.</p>
  </header>
  ${body}
</body>
</html>`;
}

function renderMessages(): string {
  if (messages.length === 0) {
    return `<p>No yips yet. Be the first to yap! 🎉</p>`;
  }

  return messages
    .slice()
    .sort((a, b) => a.id - b.id)
    .map(
      (m) => `
      <div class="msg">
        <div class="msg-user">${escapeHtml(m.user || "Anon")}</div>
        <div class="msg-time">${new Date(m.createdAt).toLocaleString()}</div>
        <div class="msg-text">${escapeHtml(m.text)}</div>
      </div>
    `,
    )
    .join("\n");
}

// Basic HTML escaping
function escapeHtml(str: string): string {
  return str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function renderHome(): string {
  const body = `
  <div class="card">
    <form
      hx-post="/yip"
      hx-target="#messages"
      hx-swap="innerHTML"
    >
      <label for="user">Name (optional)</label>
      <input id="user" name="user" placeholder="e.g. Curious Kiwi" />

      <label for="text">Say something…</label>
      <textarea id="text" name="text" rows="3" required
        placeholder="What’s on your mind?"></textarea>

      <button type="submit">Yip it! 🚀</button>
    </form>
  </div>

  <div
    id="messages"
    class="card"
    hx-get="/messages"
    hx-trigger="load, every 2s"
    hx-swap="innerHTML"
  >
    <!-- Messages load here -->
  </div>
  `;
  return renderLayout(body);
}

async function handlePost(req: Request): Promise<Response> {
  const form = await req.formData();
  const user = (form.get("user") ?? "").toString().trim() || "Anon";
  const text = (form.get("text") ?? "").toString().trim();

  if (!text) {
    return new Response(renderMessages(), {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }

  const msg: Message = {
    id: nextId++,
    user,
    text,
    createdAt: new Date().toISOString(),
  };
  messages.push(msg);

  // Fire outgoing webhook
  await notifyWebhook(msg);

  // Return updated messages HTML (htmx will swap it into #messages)
  return new Response(renderMessages(), {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

// Shared request handler used both locally and on Deno Deploy
async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);

  if (req.method === "GET" && url.pathname === "/") {
    return new Response(renderHome(), {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }

  if (req.method === "GET" && url.pathname === "/messages") {
    return new Response(renderMessages(), {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }

  if (req.method === "POST" && url.pathname === "/yip") {
    return handlePost(req);
  }

  // Simple CORS preflight (useful if you later call /yip from another origin)
  if (req.method === "OPTIONS") {
    return new Response(null, {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      },
    });
  }

  return new Response("Not found", { status: 404 });
}

// ✅ Export for Deno Deploy (edge-style)
export default { fetch: handler };

// ✅ Local dev: only start a server when run with `deno run main.ts`
if (import.meta.main) {
  Deno.serve(handler);
}
