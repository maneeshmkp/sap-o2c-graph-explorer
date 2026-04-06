const path = require("path");
// Root .env first, then backend/.env overrides (so local backend secrets win)
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
require("dotenv").config({ path: path.join(__dirname, ".env"), override: true });

const express = require("express");
const cors = require("cors");
const { initializeDatabase, executeQuery } = require("./db");
const { buildGraph } = require("./graphBuilder");
const { applyGuardrails, REJECTION_MESSAGE } = require("./guardrails");
const { generateSQL, generateResponse, getLlmStatus, hasLlmApiKey } = require("./llm");

const app = express();
const PORT = process.env.PORT || 3002;

app.use(cors());
app.use(express.json());

// Initialize database on startup
initializeDatabase();
console.log("Database initialized.");

// In-memory conversation history per session (simple approach)
const conversationStore = new Map();

// GET / — API landing (browser shows "Cannot GET /" without this)
app.get("/", (req, res) => {
  if (req.query.format === "json") {
    return res.json({
      service: "SAP O2C Explorer API",
      endpoints: {
        health: "GET /health",
        graph: "GET /graph",
        llmStatus: "GET /llm/status",
        query: "POST /query",
        queryClear: "POST /query/clear",
      },
    });
  }
  res.type("html").send(`<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"/><title>O2C API</title>
<style>body{font-family:system-ui,sans-serif;max-width:40rem;margin:2rem auto;padding:0 1rem;line-height:1.5;color:#1e293b}
code{background:#f1f5f9;padding:0.1em 0.35em;border-radius:4px}a{color:#4f46e5}</style></head><body>
<h1>SAP Order-to-Cash API</h1>
<p>This is the <strong>JSON API</strong> for the explorer. Open the app UI from the Vite dev server (usually <a href="http://localhost:5173">http://localhost:5173</a>), not this port.</p>
<h2>Try these URLs</h2>
<ul>
<li><a href="/health"><code>/health</code></a> — status &amp; LLM config</li>
<li><a href="/graph"><code>/graph</code></a> — full graph (large JSON)</li>
<li><a href="/llm/status"><code>/llm/status</code></a> — provider info</li>
</ul>
<p><code>POST /query</code> with JSON body <code>{"query":"..."}</code> is used by the chat panel.</p>
<p><a href="/?format=json">Machine-readable index</a> (<code>?format=json</code>)</p>
</body></html>`);
});

// GET /graph — return the full graph model
app.get("/graph", (req, res) => {
  try {
    const graph = buildGraph();
    res.json(graph);
  } catch (err) {
    console.error("Graph build error:", err);
    res.status(500).json({ error: "Failed to build graph." });
  }
});

// POST /query — process a natural language query
app.post("/query", async (req, res) => {
  const { query, sessionId = "default" } = req.body;

  if (!query || typeof query !== "string") {
    return res.status(400).json({ error: "Query is required." });
  }

  // Step 1: Apply guardrails
  const guardrailResult = applyGuardrails(query);
  if (!guardrailResult.allowed) {
    return res.json({
      response: guardrailResult.reason || REJECTION_MESSAGE,
      blocked: true,
    });
  }

  // Step 2: Check for at least one API key (respects LLM_PROVIDER preference)
  if (!hasLlmApiKey()) {
    return res.status(500).json({
      error: "No LLM API key configured. Set one of GROQ_API_KEY, GEMINI_API_KEY, OPENROUTER_API_KEY, HUGGINGFACE_API_KEY, or COHERE_API_KEY in backend/.env",
    });
  }

  try {
    // Step 3: Generate SQL from natural language
    const sql = await generateSQL(query);
    console.log("Generated SQL:", sql);

    // Step 4: Execute the SQL query
    let results;
    try {
      results = executeQuery(sql);
    } catch (sqlErr) {
      console.error("SQL execution error:", sqlErr.message);
      return res.json({
        response: `I generated a query but it failed to execute. Let me try to help differently. Error: ${sqlErr.message}`,
        sql,
        error: true,
      });
    }

    // Step 5: Get conversation history
    if (!conversationStore.has(sessionId)) {
      conversationStore.set(sessionId, []);
    }
    const history = conversationStore.get(sessionId);

    // Step 6: Generate natural language response
    const response = await generateResponse(query, sql, results, history);

    // Step 7: Update conversation history
    history.push({ role: "user", content: query });
    history.push({ role: "assistant", content: response });

    // Keep history manageable
    if (history.length > 20) {
      conversationStore.set(sessionId, history.slice(-10));
    }

    // Step 8: Extract entity IDs for graph highlighting
    const highlightIds = extractEntityIds(results);

    res.json({
      response,
      sql,
      resultCount: results.length,
      highlightIds,
      data: results.slice(0, 20),
    });
  } catch (err) {
    console.error("Query processing error:", err);
    const message =
      err?.message ||
      err?.error?.message ||
      "Failed to process query. Please try again.";
    res.status(500).json({
      error: message,
    });
  }
});

// POST /query/clear — clear conversation history
app.post("/query/clear", (req, res) => {
  const { sessionId = "default" } = req.body;
  conversationStore.delete(sessionId);
  res.json({ message: "Conversation history cleared." });
});

// Health check
app.get("/health", (req, res) => {
  const llm = getLlmStatus();
  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    llm: llm.configured
      ? { configured: true, provider: llm.provider, model: llm.model }
      : { configured: false },
  });
});

// Which LLM provider will be used (no secrets)
app.get("/llm/status", (req, res) => {
  res.json(getLlmStatus());
});

function extractEntityIds(results) {
  const ids = new Set();
  const idColumns = [
    "salesOrder", "businessPartner", "soldToParty", "customer",
    "product", "material", "deliveryDocument", "billingDocument",
    "accountingDocument", "plant",
  ];

  for (const row of results) {
    for (const col of idColumns) {
      if (row[col]) ids.add(String(row[col]));
    }
  }

  // Also add PAY- prefixed IDs for payment nodes in graph
  for (const row of results) {
    if (row.paymentDoc) ids.add(`PAY-${row.paymentDoc}`);
    if (row.accountingDocument && !row.billingDocument) {
      ids.add(`PAY-${row.accountingDocument}`);
    }
  }

  return [...ids];
}

const server = app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(
      `\nPort ${PORT} is already in use (e.g. another \`npm start\` is still running).\n` +
        `Stop the other process (Ctrl+C) or set a different PORT in backend/.env, then try again.\n`
    );
    process.exit(1);
  }
  throw err;
});
