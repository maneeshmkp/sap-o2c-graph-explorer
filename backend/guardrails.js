const BLOCKED_PATTERNS = [
  /what is the (capital|population|meaning)/i,
  /write (me )?(a |an )?(poem|story|essay|song|code|script|function)/i,
  /how (do i|to) (cook|bake|fix|learn|play)/i,
  /what('s| is) the weather/i,
  /tell me (a joke|about yourself)/i,
  /who (is|was|won) /i,
  /translate .+ (to|into)/i,
  /explain (quantum|relativity|philosophy|history of)/i,
  /help me (code|program|debug|write code)/i,
  /what('s| is) (your|the) (name|purpose|favorite)/i,
  /generate (code|html|css|javascript|python)/i,
  /(recipe|workout|diet|horoscope)/i,
  /can you (sing|dance|draw)/i,
];

const DATASET_KEYWORDS = [
  // SAP O2C entities
  "order", "orders", "sales order", "sales_order", "so ",
  "delivery", "deliveries", "outbound", "shipment", "shipped",
  "billing", "invoice", "invoices", "billing document",
  "payment", "payments", "receivable", "clearing",
  "customer", "customers", "business partner", "partner", "sold to",
  "product", "products", "material", "item", "items",
  "address", "addresses", "city", "region", "street",
  "plant", "plants", "shipping point", "storage",
  "journal", "journal entry", "accounting",
  // SAP-specific terms
  "sap", "o2c", "order to cash", "order-to-cash",
  "goods movement", "picking", "incoterms",
  "document", "documents", "cancelled", "cancellation",
  // Analytical terms
  "total", "amount", "quantity", "status", "date", "flow", "trace",
  "incomplete", "overdue", "pending", "blocked", "cancelled",
  "highest", "lowest", "most", "least", "average", "count", "sum",
  "revenue", "net amount", "currency", "transaction",
  "top", "bottom", "which", "how many", "list", "show", "find",
  "between", "before", "after", "during", "month", "year",
];

const REJECTION_MESSAGE =
  "This system only answers questions related to the SAP Order-to-Cash dataset (Sales Orders, Deliveries, Billing Documents, Payments, Customers, Products, Addresses, Plants, and Journal Entries). Please ask a question about the data.";

function applyGuardrails(query) {
  if (!query || typeof query !== "string" || query.trim().length === 0) {
    return { allowed: false, reason: "Empty query provided." };
  }

  const cleaned = query.trim().toLowerCase();

  for (const pattern of BLOCKED_PATTERNS) {
    if (pattern.test(cleaned)) {
      return { allowed: false, reason: REJECTION_MESSAGE };
    }
  }

  const hasDatasetKeyword = DATASET_KEYWORDS.some((kw) => cleaned.includes(kw));

  if (!hasDatasetKeyword) {
    const words = cleaned.split(/\s+/);
    if (words.length < 3) {
      return { allowed: false, reason: REJECTION_MESSAGE };
    }
    if (words.length < 6) {
      return { allowed: false, reason: REJECTION_MESSAGE };
    }
  }

  return { allowed: true };
}

module.exports = { applyGuardrails, REJECTION_MESSAGE };
