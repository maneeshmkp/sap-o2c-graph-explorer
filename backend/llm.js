const OpenAI = require("openai");
const { getSchema } = require("./db");

/**
 * Multi-provider LLM client.
 * All providers expose OpenAI-compatible chat completions endpoints.
 * The system auto-detects which API key is set and configures accordingly.
 */

const PROVIDERS = {
  groq: {
    envKey: "GROQ_API_KEY",
    baseURL: "https://api.groq.com/openai/v1",
    // llama3-8b-8192 was decommissioned; see https://console.groq.com/docs/models
    model: process.env.GROQ_MODEL?.trim() || "llama-3.1-8b-instant",
    name: "Groq",
  },
  gemini: {
    envKey: "GEMINI_API_KEY",
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
    model: "gemini-2.0-flash",
    name: "Google Gemini",
  },
  openrouter: {
    envKey: "OPENROUTER_API_KEY",
    baseURL: "https://openrouter.ai/api/v1",
    model: "meta-llama/llama-3-8b-instruct:free",
    name: "OpenRouter",
  },
  huggingface: {
    envKey: "HUGGINGFACE_API_KEY",
    baseURL: "https://api-inference.huggingface.co/v1/",
    model: "meta-llama/Llama-3.1-8B-Instruct",
    name: "HuggingFace",
  },
  cohere: {
    envKey: "COHERE_API_KEY",
    baseURL: "https://api.cohere.com/compatibility/v1",
    model: "command-r",
    name: "Cohere",
  },
};

let client = null;
let activeProvider = null;

/**
 * Picks which provider to use. If LLM_PROVIDER is set (groq|gemini|openrouter|huggingface|cohere),
 * that provider is used when its key is present; otherwise the first provider with a non-empty key wins.
 */
function pickProviderConfig() {
  const preferred = process.env.LLM_PROVIDER?.trim()?.toLowerCase();
  if (preferred && PROVIDERS[preferred]) {
    const cfg = PROVIDERS[preferred];
    if (process.env[cfg.envKey]?.trim()) return cfg;
  }
  for (const config of Object.values(PROVIDERS)) {
    if (process.env[config.envKey]?.trim()) return config;
  }
  return null;
}

function hasLlmApiKey() {
  return pickProviderConfig() !== null;
}

/** For health/status endpoints — does not create the OpenAI client. */
function getLlmStatus() {
  const cfg = pickProviderConfig();
  if (!cfg) {
    return { configured: false };
  }
  return {
    configured: true,
    provider: cfg.name,
    model: cfg.model,
    preference: process.env.LLM_PROVIDER?.trim() || null,
  };
}

function getClient() {
  if (client) return { client, provider: activeProvider };

  const config = pickProviderConfig();
  if (!config) {
    throw new Error(
      "No LLM API key configured. Set one of: GROQ_API_KEY, GEMINI_API_KEY, OPENROUTER_API_KEY, HUGGINGFACE_API_KEY, or COHERE_API_KEY in your .env file."
    );
  }

  client = new OpenAI({
    apiKey: process.env[config.envKey].trim(),
    baseURL: config.baseURL,
  });
  activeProvider = config;
  console.log(`LLM Provider: ${config.name} (${config.model})`);
  return { client, provider: activeProvider };
}

const SYSTEM_PROMPT = `You are a data assistant that converts natural language queries into SQL queries using only the SAP Order-to-Cash dataset schema provided. Do not generate answers without querying the dataset.

IMPORTANT RULES:
1. ONLY generate SELECT queries. Never generate INSERT, UPDATE, DELETE, DROP, or any data-modifying statements.
2. Use only the tables and columns defined in the schema below.
3. Return ONLY a valid SQL query — no explanations, no markdown, no code fences.
4. Use standard SQLite syntax.
5. Always use correct column names exactly as shown in the schema (camelCase).
6. For date filtering, dates are stored as ISO strings like "2025-03-31T00:00:00.000Z" — use substr or LIKE for date comparisons.
7. Boolean fields like billingDocumentIsCancelled use 1/0 integers.

DATABASE SCHEMA:
${getSchema()}

EXAMPLE QUERIES:

- "Which products have the highest billing documents" →
SELECT pd.productDescription, bi.material, COUNT(DISTINCT bi.billingDocument) as billingDocCount, SUM(bi.netAmount) as totalBilled FROM billing_document_items bi LEFT JOIN product_descriptions pd ON bi.material = pd.product AND pd.language = 'EN' GROUP BY bi.material ORDER BY billingDocCount DESC LIMIT 20;

- "Trace full flow of sales order 740506" →
SELECT soh.salesOrder, soh.soldToParty, bp.businessPartnerName, soh.totalNetAmount, soh.overallDeliveryStatus, odi.deliveryDocument, odh.overallGoodsMovementStatus, bdi.billingDocument, bdh.totalNetAmount as billingAmount, bdh.billingDocumentIsCancelled, je.accountingDocument as journalDoc, par.accountingDocument as paymentDoc, par.amountInTransactionCurrency as paymentAmount FROM sales_order_headers soh LEFT JOIN business_partners bp ON soh.soldToParty = bp.businessPartner LEFT JOIN outbound_delivery_items odi ON soh.salesOrder = odi.referenceSdDocument LEFT JOIN outbound_delivery_headers odh ON odi.deliveryDocument = odh.deliveryDocument LEFT JOIN billing_document_items bdi ON odi.deliveryDocument = bdi.referenceSdDocument LEFT JOIN billing_document_headers bdh ON bdi.billingDocument = bdh.billingDocument LEFT JOIN journal_entry_items je ON bdh.accountingDocument = je.accountingDocument LEFT JOIN payments_accounts_receivable par ON je.clearingAccountingDocument = par.accountingDocument WHERE soh.salesOrder = '740506';

- "Identify incomplete flows" →
SELECT soh.salesOrder, soh.soldToParty, soh.totalNetAmount, soh.overallDeliveryStatus, odi.deliveryDocument, bdi.billingDocument, par.accountingDocument as paymentDoc FROM sales_order_headers soh LEFT JOIN outbound_delivery_items odi ON soh.salesOrder = odi.referenceSdDocument LEFT JOIN billing_document_items bdi ON odi.deliveryDocument = bdi.referenceSdDocument LEFT JOIN billing_document_headers bdh ON bdi.billingDocument = bdh.billingDocument LEFT JOIN journal_entry_items je ON bdh.accountingDocument = je.accountingDocument LEFT JOIN payments_accounts_receivable par ON je.clearingAccountingDocument = par.accountingDocument WHERE odi.deliveryDocument IS NULL OR bdi.billingDocument IS NULL OR par.accountingDocument IS NULL;

- "Show all cancelled billing documents" →
SELECT billingDocument, billingDocumentDate, totalNetAmount, transactionCurrency, soldToParty FROM billing_document_headers WHERE billingDocumentIsCancelled = 1;

- "List all customers and their total order amounts" →
SELECT bp.businessPartner, bp.businessPartnerName, COUNT(soh.salesOrder) as orderCount, SUM(soh.totalNetAmount) as totalOrderAmount, soh.transactionCurrency FROM business_partners bp LEFT JOIN sales_order_headers soh ON bp.businessPartner = soh.soldToParty GROUP BY bp.businessPartner ORDER BY totalOrderAmount DESC;

Return ONLY the SQL query.`;

const RESPONSE_SYSTEM_PROMPT = `You are a helpful data analyst assistant for an SAP Order-to-Cash system. Given a user's question and the SQL query results, provide a clear, well-formatted answer.

RULES:
1. Summarize the data in natural language.
2. Use bullet points or numbered lists for multiple results.
3. Include specific numbers, IDs, and values from the results.
4. If the results are empty, say so clearly and explain what it might mean.
5. When mentioning entity IDs, wrap them in **bold** (e.g., **740506**, **80737721**). These may be highlighted in the graph.
6. Keep the response concise but informative.
7. Use INR currency symbol ₹ when displaying amounts.
8. For status codes, translate to human-readable: A=Not Started/Not Delivered, B=Partial, C=Complete/Fully Delivered.`;

async function generateSQL(userQuery) {
  const { client, provider } = getClient();

  const completion = await client.chat.completions.create({
    model: provider.model,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: userQuery },
    ],
    temperature: 0.1,
    max_tokens: 500,
  });

  let sql = completion.choices[0]?.message?.content?.trim() || "";

  sql = sql.replace(/```sql\n?/gi, "").replace(/```\n?/g, "").trim();
  sql = sql.replace(/;+\s*$/, "").trim() + ";";

  return sql;
}

async function generateResponse(userQuery, sqlQuery, queryResults, conversationHistory = []) {
  const { client, provider } = getClient();

  const contextMessage = `
User Question: ${userQuery}

SQL Query Executed:
${sqlQuery}

Query Results (${queryResults.length} rows):
${JSON.stringify(queryResults.slice(0, 50), null, 2)}
${queryResults.length > 50 ? `\n... and ${queryResults.length - 50} more rows` : ""}
  `.trim();

  const messages = [
    { role: "system", content: RESPONSE_SYSTEM_PROMPT },
    ...conversationHistory.slice(-6),
    { role: "user", content: contextMessage },
  ];

  const completion = await client.chat.completions.create({
    model: provider.model,
    messages,
    temperature: 0.3,
    max_tokens: 1000,
  });

  return completion.choices[0]?.message?.content?.trim() || "Unable to generate response.";
}

module.exports = { generateSQL, generateResponse, getLlmStatus, hasLlmApiKey };
