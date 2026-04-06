const { getDb } = require("./db");

function buildGraph() {
  const db = getDb();

  const customers = db.prepare("SELECT * FROM business_partners").all();
  const addresses = db.prepare("SELECT * FROM business_partner_addresses").all();
  const products = db.prepare(`
    SELECT p.*, pd.productDescription
    FROM products p
    LEFT JOIN product_descriptions pd ON p.product = pd.product AND pd.language = 'EN'
  `).all();
  const salesOrders = db.prepare("SELECT * FROM sales_order_headers").all();
  const deliveries = db.prepare("SELECT * FROM outbound_delivery_headers").all();
  const billingDocs = db.prepare("SELECT * FROM billing_document_headers").all();
  const payments = db.prepare(`
    SELECT accountingDocument, customer, SUM(amountInTransactionCurrency) as totalAmount,
           transactionCurrency, postingDate, clearingDate, glAccount
    FROM payments_accounts_receivable
    GROUP BY accountingDocument
  `).all();

  // Linking tables for edges
  const deliveryItems = db.prepare(`
    SELECT DISTINCT deliveryDocument, referenceSdDocument FROM outbound_delivery_items
    WHERE referenceSdDocument IS NOT NULL AND referenceSdDocument != ''
  `).all();
  const billingItems = db.prepare(`
    SELECT DISTINCT billingDocument, referenceSdDocument FROM billing_document_items
    WHERE referenceSdDocument IS NOT NULL AND referenceSdDocument != ''
  `).all();
  const journalEntries = db.prepare(`
    SELECT DISTINCT accountingDocument, referenceDocument, customer
    FROM journal_entry_items
    WHERE referenceDocument IS NOT NULL AND referenceDocument != ''
  `).all();

  const nodes = [];
  const edges = [];

  const typeConfig = {
    Customer: { color: "#6366f1", icon: "🏢" },
    Address: { color: "#8b5cf6", icon: "📍" },
    Product: { color: "#f59e0b", icon: "📦" },
    SalesOrder: { color: "#3b82f6", icon: "🛒" },
    Delivery: { color: "#10b981", icon: "🚚" },
    BillingDoc: { color: "#ef4444", icon: "🧾" },
    Payment: { color: "#06b6d4", icon: "💰" },
  };

  const colPositions = {
    Customer: 0,
    Address: 1,
    SalesOrder: 2,
    Product: 3,
    Delivery: 4,
    BillingDoc: 5,
    Payment: 6,
  };

  /** Wider lanes + grid within each lane so nodes are not one endless vertical strip */
  const LANE_STRIDE = 640;
  const CELL_W = 205;
  const CELL_H = 108;
  const gridColsForType = (type) =>
    type === "Customer" || type === "Address" ? 2 : 3;

  const rowCounters = {};

  function addNode(id, type, label, metadata) {
    const col = colPositions[type] || 0;
    if (!rowCounters[type]) rowCounters[type] = 0;
    const i = rowCounters[type]++;
    const gc = gridColsForType(type);
    const gx = i % gc;
    const gy = Math.floor(i / gc);
    const x = col * LANE_STRIDE + gx * CELL_W;
    const y = gy * CELL_H;

    nodes.push({
      id,
      type: "custom",
      position: { x, y },
      data: {
        label,
        entityType: type,
        metadata,
        color: typeConfig[type].color,
        icon: typeConfig[type].icon,
      },
    });
  }

  function addEdge(source, target, label) {
    if (!source || !target) return;
    const id = `${source}->${target}`;
    edges.push({
      id,
      source,
      target,
      label,
      type: "smoothstep",
      animated: true,
      style: { stroke: "#64748b", strokeWidth: 1.5 },
      labelStyle: { fontSize: 10, fill: "#94a3b8" },
    });
  }

  // -- Nodes --

  for (const c of customers) {
    addNode(c.businessPartner, "Customer", c.businessPartnerName, {
      id: c.businessPartner,
      fullName: c.businessPartnerFullName,
      category: c.businessPartnerCategory,
      createdBy: c.createdByUser,
      created: c.creationDate?.split("T")[0] || "",
      blocked: c.businessPartnerIsBlocked ? "Yes" : "No",
    });
  }

  for (const a of addresses) {
    const label = [a.cityName, a.region].filter(Boolean).join(", ") || `Address ${a.addressId}`;
    addNode(`ADDR-${a.businessPartner}-${a.addressId}`, "Address", label, {
      partner: a.businessPartner,
      street: a.streetName,
      city: a.cityName,
      region: a.region,
      postalCode: a.postalCode,
      country: a.country,
    });
  }

  for (const p of products) {
    const label = p.productDescription || p.productOldId || p.product;
    addNode(p.product, "Product", label, {
      id: p.product,
      oldId: p.productOldId,
      type: p.productType,
      group: p.productGroup,
      weight: `${p.netWeight || "?"} ${p.weightUnit || ""}`,
      baseUnit: p.baseUnit,
    });
  }

  const deliveryStatusMap = { A: "Not Delivered", B: "Partially", C: "Fully Delivered" };
  for (const so of salesOrders) {
    addNode(so.salesOrder, "SalesOrder", `SO ${so.salesOrder}`, {
      id: so.salesOrder,
      customer: so.soldToParty,
      date: so.creationDate?.split("T")[0] || "",
      amount: `${so.totalNetAmount} ${so.transactionCurrency}`,
      deliveryStatus: deliveryStatusMap[so.overallDeliveryStatus] || so.overallDeliveryStatus,
      paymentTerms: so.customerPaymentTerms,
      incoterms: so.incotermsClassification,
    });
  }

  const gmStatusMap = { A: "Not Started", B: "Partial", C: "Complete" };
  for (const d of deliveries) {
    addNode(d.deliveryDocument, "Delivery", `DLV ${d.deliveryDocument}`, {
      id: d.deliveryDocument,
      date: d.creationDate?.split("T")[0] || "",
      goodsMovement: gmStatusMap[d.overallGoodsMovementStatus] || d.overallGoodsMovementStatus,
      picking: d.overallPickingStatus,
      shippingPoint: d.shippingPoint,
      gmDate: d.actualGoodsMovementDate?.split("T")[0] || "Pending",
    });
  }

  for (const b of billingDocs) {
    const cancelled = b.billingDocumentIsCancelled === 1 || b.billingDocumentIsCancelled === true;
    addNode(b.billingDocument, "BillingDoc", `${cancelled ? "❌ " : ""}INV ${b.billingDocument}`, {
      id: b.billingDocument,
      type: b.billingDocumentType,
      date: b.billingDocumentDate?.split("T")[0] || "",
      amount: `${b.totalNetAmount} ${b.transactionCurrency}`,
      cancelled: cancelled ? "Yes" : "No",
      customer: b.soldToParty,
      accountingDoc: b.accountingDocument,
    });
  }

  for (const p of payments) {
    addNode(`PAY-${p.accountingDocument}`, "Payment", `PAY ${p.accountingDocument}`, {
      accountingDoc: p.accountingDocument,
      customer: p.customer,
      amount: `${p.totalAmount} ${p.transactionCurrency}`,
      postingDate: p.postingDate?.split("T")[0] || "",
      clearingDate: p.clearingDate?.split("T")[0] || "",
    });
  }

  // -- Edges --

  // Customer -> Address
  for (const a of addresses) {
    addEdge(a.businessPartner, `ADDR-${a.businessPartner}-${a.addressId}`, "located at");
  }

  // Customer -> Sales Order
  for (const so of salesOrders) {
    if (so.soldToParty) addEdge(so.soldToParty, so.salesOrder, "placed");
  }

  // Sales Order -> Product (via items, deduplicated)
  const soItems = db.prepare("SELECT DISTINCT salesOrder, material FROM sales_order_items WHERE material IS NOT NULL").all();
  for (const item of soItems) {
    addEdge(item.salesOrder, item.material, "contains");
  }

  // Sales Order -> Delivery (via delivery items referencing sales orders)
  const soToDelivery = new Set();
  for (const di of deliveryItems) {
    const key = `${di.referenceSdDocument}->${di.deliveryDocument}`;
    if (!soToDelivery.has(key)) {
      soToDelivery.add(key);
      addEdge(di.referenceSdDocument, di.deliveryDocument, "shipped as");
    }
  }

  // Delivery -> Billing Document (via billing items referencing deliveries)
  const dlvToBilling = new Set();
  for (const bi of billingItems) {
    const key = `${bi.referenceSdDocument}->${bi.billingDocument}`;
    if (!dlvToBilling.has(key)) {
      dlvToBilling.add(key);
      addEdge(bi.referenceSdDocument, bi.billingDocument, "billed as");
    }
  }

  // Billing Document -> Payment (via journal entries linking billing doc to accounting doc)
  const billingToAccDoc = new Map();
  for (const b of billingDocs) {
    if (b.accountingDocument) {
      billingToAccDoc.set(b.accountingDocument, b.billingDocument);
    }
  }

  const paymentNodes = new Set(payments.map((p) => p.accountingDocument));
  const billingToPayment = new Set();

  for (const je of journalEntries) {
    const billingDoc = billingToAccDoc.get(je.accountingDocument) || je.referenceDocument;
    if (billingDoc && je.clearingAccountingDocument) {
      // Check if clearing doc is a payment
      if (paymentNodes.has(je.clearingAccountingDocument)) {
        const key = `${billingDoc}->PAY-${je.clearingAccountingDocument}`;
        if (!billingToPayment.has(key)) {
          billingToPayment.add(key);
          addEdge(billingDoc, `PAY-${je.clearingAccountingDocument}`, "paid via");
        }
      }
    }
  }

  const NODE_W = 220;
  const NODE_H = 112;
  let maxX = 0;
  let maxY = 0;
  for (const n of nodes) {
    maxX = Math.max(maxX, n.position.x + NODE_W);
    maxY = Math.max(maxY, n.position.y + NODE_H);
  }

  return {
    nodes,
    edges,
    bounds: {
      width: Math.ceil(maxX + 120),
      height: Math.ceil(maxY + 120),
    },
  };
}

module.exports = { buildGraph };
