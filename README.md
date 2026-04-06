# Graph-Based Data Modeling & LLM Query System

A production-quality, end-to-end system that ingests a SAP Order-to-Cash dataset, models it as a graph, visualizes entity relationships, and provides an AI-powered natural language interface for querying.

---

## Architecture Diagram

```
┌──────────────────────────────────────────────────────────┐
│                      Frontend (React)                     │
│  ┌─────────────────────┐  ┌────────────────────────────┐ │
│  │   Graph Visualizer  │  │     Chat Interface         │ │
│  │   (React Flow)      │  │  ┌──────────────────────┐  │ │
│  │                     │  │  │  User Query           │  │ │
│  │   • Node filtering  │  │  │  ↓                    │  │ │
│  │   • Click to expand │  │  │  Guardrails Check     │  │ │
│  │   • Entity counts   │  │  │  ↓                    │  │ │
│  │   • Highlighting    │  │  │  LLM (Groq API)      │  │ │
│  │   • Minimap         │  │  │  ↓                    │  │ │
│  └─────────────────────┘  │  │  SQL Execution        │  │ │
│                           │  │  ↓                    │  │ │
│                           │  │  Response + Highlight │  │ │
│                           │  └──────────────────────┘  │ │
│                           └────────────────────────────┘ │
└──────────────────────┬───────────────────────────────────┘
                       │ HTTP (REST API)
┌──────────────────────▼───────────────────────────────────┐
│                    Backend (Express)                       │
│  ┌──────────┐ ┌───────────┐ ┌──────┐ ┌──────────────┐   │
│  │ Graph    │ │ Guardrails│ │ LLM  │ │ SQL Engine   │   │
│  │ Builder  │ │ Module    │ │(Groq)│ │ (SQLite)     │   │
│  └──────────┘ └───────────┘ └──────┘ └──────────────┘   │
│                       │                                   │
│              ┌────────▼────────┐                          │
│              │   SQLite DB     │                          │
│              │  (16 tables)    │                          │
│              └─────────────────┘                          │
└──────────────────────────────────────────────────────────┘
```

---

## Graph Modeling Explanation

The system models the SAP Order-to-Cash (O2C) process as a directed graph with **7 entity types** as nodes and relationship edges:

### Nodes (Entities)
| Entity        | Source Table                | Count | Description                    |
|---------------|----------------------------|-------|--------------------------------|
| Customer      | business_partners          | 8     | Business partners / customers  |
| Address       | business_partner_addresses | 8     | Customer locations             |
| Product       | products + descriptions    | 69    | Materials / products           |
| SalesOrder    | sales_order_headers        | 100   | Sales orders (SO)              |
| Delivery      | outbound_delivery_headers  | 86    | Outbound delivery documents    |
| BillingDoc    | billing_document_headers   | 163   | Billing / invoice documents    |
| Payment       | payments_accounts_receivable| 120  | Customer payments              |

### Edges (Relationships)
```
Customer ──located at──→ Address
Customer ──placed──→ SalesOrder
SalesOrder ──contains──→ Product
SalesOrder ──shipped as──→ Delivery
Delivery ──billed as──→ BillingDoc
BillingDoc ──paid via──→ Payment
```

### O2C Flow
```
Customer → Sales Order → Outbound Delivery → Billing Document → Journal Entry → Payment
```

---

## Database Choice

**SQLite** was chosen for:

1. **Zero configuration** — No separate database server needed
2. **Portable** — Single file, easy to distribute
3. **Full SQL support** — Enables the LLM to generate standard SQL queries
4. **WAL mode** — Concurrent read access for performance
5. **JSONL ingestion** — Data loaded from SAP-exported JSONL part-files automatically on first startup

### Tables (16 total)
Core O2C: `sales_order_headers`, `sales_order_items`, `sales_order_schedule_lines`, `outbound_delivery_headers`, `outbound_delivery_items`, `billing_document_headers`, `billing_document_items`, `payments_accounts_receivable`, `journal_entry_items`

Master Data: `business_partners`, `business_partner_addresses`, `products`, `product_descriptions`, `plants`, `customer_company_assignments`, `customer_sales_area_assignments`

---

## LLM Prompt Strategy

### Two-Phase Approach

**Phase 1 — SQL Generation:**
- System prompt includes the complete database schema with all 16 tables
- Documents all column names, types, primary keys, and foreign key relationships
- Provides 5 example query mappings for common SAP O2C patterns
- Documents SAP status codes (A/B/C for delivery, goods movement, picking)
- Temperature: 0.1 for deterministic SQL output
- Restricted to SELECT-only for safety

**Phase 2 — Response Generation:**
- Takes user question + SQL results as context
- Translates SAP codes to human-readable text
- Formats amounts with ₹ currency symbol
- Bolds entity IDs for graph highlighting
- Temperature: 0.3 for more natural language

### Supported Providers (Auto-Detected)
| Provider     | Model                                  | Env Variable          |
|--------------|----------------------------------------|-----------------------|
| Groq         | `llama-3.1-8b-instant` (override with `GROQ_MODEL`) | `GROQ_API_KEY`        |
| Google Gemini| `gemini-2.0-flash`                     | `GEMINI_API_KEY`      |
| OpenRouter   | `meta-llama/llama-3-8b-instruct:free`  | `OPENROUTER_API_KEY`  |
| HuggingFace  | `meta-llama/Llama-3.1-8B-Instruct`    | `HUGGINGFACE_API_KEY` |
| Cohere       | `command-r`                            | `COHERE_API_KEY`      |

All providers use OpenAI-compatible endpoints via the `openai` npm package. Set any one key and the system picks it up automatically.

---

## Guardrails

Multi-layer query filtering:

1. **Pattern matching** — Regex patterns block weather, creative writing, coding help, general knowledge queries
2. **Keyword detection** — Validates presence of SAP/O2C terms (order, delivery, billing, payment, customer, product, material, plant, journal, etc.)
3. **Length heuristic** — Short queries without dataset keywords are rejected

Blocked queries return: _"This system only answers questions related to the SAP Order-to-Cash dataset..."_

---

## Setup Instructions

### Prerequisites
- Node.js 18+ installed
- A free API key from **any one** of these providers:

| Provider        | Link                                      | Free Tier |
|-----------------|-------------------------------------------|-----------|
| Google Gemini   | https://ai.google.dev                     | Yes       |
| Groq            | https://console.groq.com                  | Yes       |
| OpenRouter      | https://openrouter.ai                     | Yes       |
| HuggingFace     | https://huggingface.co/inference-api      | Yes       |
| Cohere          | https://cohere.com                        | Yes       |

### 1. Configure API Key

Edit `backend/.env` and set **any one** key — the system auto-detects the provider:

```bash
# Set ANY ONE of these (or several — see LLM_PROVIDER below):
GROQ_API_KEY=your_key_here
GEMINI_API_KEY=your_key_here
OPENROUTER_API_KEY=your_key_here
HUGGINGFACE_API_KEY=your_key_here
COHERE_API_KEY=your_key_here

# Optional: when multiple keys are set, force a provider (groq|gemini|openrouter|huggingface|cohere)
# LLM_PROVIDER=groq

# Optional: Groq model id (default llama-3.1-8b-instant)
# GROQ_MODEL=llama-3.3-70b-versatile
```

Keys can live in `backend/.env` or the project root `.env`; `backend/.env` wins if both define the same variable.

### 2. Start Backend

```bash
cd backend
npm install
npm start
```

The backend runs on `http://localhost:3002`. The SQLite database is auto-created and seeded from the JSONL dataset on first run.

### 3. Start Frontend

```bash
cd frontend
npm install
npm run dev
```

The frontend runs on `http://localhost:5173`.

### 4. Use the Application

- **Left panel:** Interactive graph visualization of the O2C flow. Filter by entity type, click nodes to expand metadata, zoom and pan.
- **Right panel:** Chat interface. Type natural language queries or click example queries to explore the SAP data.

---

## Example Queries

| Query | What it does |
|-------|-------------|
| "Which products have the highest billing documents?" | Aggregates billing items by product |
| "Trace the full flow of sales order 740506" | Joins Customer → SO → Delivery → Billing → Payment |
| "Identify incomplete flows" | Finds orders missing deliveries, billing, or payments |
| "Show all cancelled billing documents" | Filters billing headers where cancelled = 1 |
| "Which customers have the most orders?" | Groups and counts sales orders by business partner |
| "Show deliveries where goods movement is not complete" | Filters deliveries by status A or B |
| "List top 10 products by total billed amount" | Aggregates billing amounts by material |

---

## Deployment

### Frontend → Vercel

```bash
cd frontend
npm run build
# Deploy the dist/ folder to Vercel
# Set environment variable: VITE_API_URL=https://your-backend.onrender.com
```

### Backend → Render

```bash
# Create a new Web Service on Render
# Root directory: backend/
# Build command: npm install
# Start command: npm start
# Environment variable: set one of GROQ_API_KEY, GEMINI_API_KEY, etc.
```

---

## Tech Stack

| Layer    | Technology                    |
|----------|-------------------------------|
| Frontend | React 18, Vite 6, Tailwind CSS 3 |
| Graph    | React Flow 11                 |
| Backend  | Node.js, Express 4            |
| Database | SQLite (better-sqlite3)       |
| LLM      | Groq / Gemini / OpenRouter / HuggingFace / Cohere (auto-detect) |
| Dataset  | SAP Order-to-Cash (JSONL)     |

---

## Features

- [x] SAP O2C dataset ingestion from JSONL files
- [x] 16-table relational database with full schema
- [x] Graph model with 7 entity types and 6 relationship types
- [x] Interactive graph visualization with React Flow
- [x] Node filtering by entity type with counts
- [x] Click-to-expand node metadata
- [x] Natural language chat interface
- [x] LLM-powered SQL generation with SAP schema context
- [x] Query execution and response formatting
- [x] Guardrails for off-topic queries
- [x] Graph node highlighting from query results
- [x] Conversation memory
- [x] Resizable split panels
- [x] Example query suggestions
- [x] SQL query inspection (expandable)
