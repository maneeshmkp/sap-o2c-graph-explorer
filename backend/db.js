const Database = require("better-sqlite3");
const path = require("path");
const fs = require("fs");

const DB_PATH = path.join(__dirname, "data", "database.sqlite");
const DATA_DIR = path.join(__dirname, "data");

let db;

function getDb() {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma("journal_mode = WAL");
    db.pragma("foreign_keys = ON");
  }
  return db;
}

/**
 * Reads all JSONL part-files from a subdirectory and returns parsed rows.
 * Each file contains one JSON object per line.
 */
function loadJsonlDir(dirName) {
  const dirPath = path.join(DATA_DIR, dirName);
  if (!fs.existsSync(dirPath)) return [];

  const files = fs.readdirSync(dirPath).filter((f) => f.endsWith(".jsonl")).sort();
  const rows = [];

  for (const file of files) {
    const lines = fs.readFileSync(path.join(dirPath, file), "utf-8").split("\n");
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        rows.push(JSON.parse(trimmed));
      } catch {
        // skip malformed lines
      }
    }
  }

  return rows;
}

function initializeDatabase() {
  const conn = getDb();

  conn.exec(`
    CREATE TABLE IF NOT EXISTS business_partners (
      businessPartner TEXT PRIMARY KEY,
      customer TEXT,
      businessPartnerCategory TEXT,
      businessPartnerFullName TEXT,
      businessPartnerGrouping TEXT,
      businessPartnerName TEXT,
      correspondenceLanguage TEXT,
      createdByUser TEXT,
      creationDate TEXT,
      firstName TEXT,
      formOfAddress TEXT,
      industry TEXT,
      lastChangeDate TEXT,
      lastName TEXT,
      organizationBpName1 TEXT,
      organizationBpName2 TEXT,
      businessPartnerIsBlocked INTEGER DEFAULT 0,
      isMarkedForArchiving INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS business_partner_addresses (
      businessPartner TEXT,
      addressId TEXT,
      validityStartDate TEXT,
      validityEndDate TEXT,
      addressTimeZone TEXT,
      cityName TEXT,
      country TEXT,
      postalCode TEXT,
      region TEXT,
      streetName TEXT,
      PRIMARY KEY (businessPartner, addressId)
    );

    CREATE TABLE IF NOT EXISTS products (
      product TEXT PRIMARY KEY,
      productType TEXT,
      crossPlantStatus TEXT,
      creationDate TEXT,
      createdByUser TEXT,
      lastChangeDate TEXT,
      isMarkedForDeletion INTEGER DEFAULT 0,
      productOldId TEXT,
      grossWeight TEXT,
      weightUnit TEXT,
      netWeight TEXT,
      productGroup TEXT,
      baseUnit TEXT,
      division TEXT,
      industrySector TEXT
    );

    CREATE TABLE IF NOT EXISTS product_descriptions (
      product TEXT,
      language TEXT,
      productDescription TEXT,
      PRIMARY KEY (product, language)
    );

    CREATE TABLE IF NOT EXISTS plants (
      plant TEXT PRIMARY KEY,
      plantName TEXT,
      valuationArea TEXT,
      plantCustomer TEXT,
      plantSupplier TEXT,
      factoryCalendar TEXT,
      salesOrganization TEXT,
      addressId TEXT,
      distributionChannel TEXT,
      division TEXT,
      language TEXT
    );

    CREATE TABLE IF NOT EXISTS sales_order_headers (
      salesOrder TEXT PRIMARY KEY,
      salesOrderType TEXT,
      salesOrganization TEXT,
      distributionChannel TEXT,
      organizationDivision TEXT,
      salesGroup TEXT,
      salesOffice TEXT,
      soldToParty TEXT,
      creationDate TEXT,
      createdByUser TEXT,
      lastChangeDateTime TEXT,
      totalNetAmount REAL,
      overallDeliveryStatus TEXT,
      transactionCurrency TEXT,
      pricingDate TEXT,
      requestedDeliveryDate TEXT,
      headerBillingBlockReason TEXT,
      deliveryBlockReason TEXT,
      incotermsClassification TEXT,
      incotermsLocation1 TEXT,
      customerPaymentTerms TEXT,
      totalCreditCheckStatus TEXT
    );

    CREATE TABLE IF NOT EXISTS sales_order_items (
      salesOrder TEXT,
      salesOrderItem TEXT,
      salesOrderItemCategory TEXT,
      material TEXT,
      requestedQuantity REAL,
      requestedQuantityUnit TEXT,
      transactionCurrency TEXT,
      netAmount REAL,
      materialGroup TEXT,
      productionPlant TEXT,
      storageLocation TEXT,
      salesDocumentRjcnReason TEXT,
      itemBillingBlockReason TEXT,
      PRIMARY KEY (salesOrder, salesOrderItem)
    );

    CREATE TABLE IF NOT EXISTS sales_order_schedule_lines (
      salesOrder TEXT,
      salesOrderItem TEXT,
      scheduleLine TEXT,
      confirmedDeliveryDate TEXT,
      orderQuantityUnit TEXT,
      confdOrderQtyByMatlAvailCheck REAL,
      PRIMARY KEY (salesOrder, salesOrderItem, scheduleLine)
    );

    CREATE TABLE IF NOT EXISTS outbound_delivery_headers (
      deliveryDocument TEXT PRIMARY KEY,
      actualGoodsMovementDate TEXT,
      creationDate TEXT,
      deliveryBlockReason TEXT,
      hdrGeneralIncompletionStatus TEXT,
      headerBillingBlockReason TEXT,
      lastChangeDate TEXT,
      overallGoodsMovementStatus TEXT,
      overallPickingStatus TEXT,
      shippingPoint TEXT
    );

    CREATE TABLE IF NOT EXISTS outbound_delivery_items (
      deliveryDocument TEXT,
      deliveryDocumentItem TEXT,
      actualDeliveryQuantity REAL,
      batch TEXT,
      deliveryQuantityUnit TEXT,
      itemBillingBlockReason TEXT,
      lastChangeDate TEXT,
      plant TEXT,
      referenceSdDocument TEXT,
      referenceSdDocumentItem TEXT,
      storageLocation TEXT,
      PRIMARY KEY (deliveryDocument, deliveryDocumentItem)
    );

    CREATE TABLE IF NOT EXISTS billing_document_headers (
      billingDocument TEXT PRIMARY KEY,
      billingDocumentType TEXT,
      creationDate TEXT,
      lastChangeDateTime TEXT,
      billingDocumentDate TEXT,
      billingDocumentIsCancelled INTEGER DEFAULT 0,
      cancelledBillingDocument TEXT,
      totalNetAmount REAL,
      transactionCurrency TEXT,
      companyCode TEXT,
      fiscalYear TEXT,
      accountingDocument TEXT,
      soldToParty TEXT
    );

    CREATE TABLE IF NOT EXISTS billing_document_items (
      billingDocument TEXT,
      billingDocumentItem TEXT,
      material TEXT,
      billingQuantity REAL,
      billingQuantityUnit TEXT,
      netAmount REAL,
      transactionCurrency TEXT,
      referenceSdDocument TEXT,
      referenceSdDocumentItem TEXT,
      PRIMARY KEY (billingDocument, billingDocumentItem)
    );

    CREATE TABLE IF NOT EXISTS payments_accounts_receivable (
      companyCode TEXT,
      fiscalYear TEXT,
      accountingDocument TEXT,
      accountingDocumentItem TEXT,
      clearingDate TEXT,
      clearingAccountingDocument TEXT,
      clearingDocFiscalYear TEXT,
      amountInTransactionCurrency REAL,
      transactionCurrency TEXT,
      amountInCompanyCodeCurrency REAL,
      companyCodeCurrency TEXT,
      customer TEXT,
      postingDate TEXT,
      documentDate TEXT,
      glAccount TEXT,
      financialAccountType TEXT,
      profitCenter TEXT,
      PRIMARY KEY (companyCode, fiscalYear, accountingDocument, accountingDocumentItem)
    );

    CREATE TABLE IF NOT EXISTS journal_entry_items (
      companyCode TEXT,
      fiscalYear TEXT,
      accountingDocument TEXT,
      accountingDocumentItem TEXT,
      glAccount TEXT,
      referenceDocument TEXT,
      costCenter TEXT,
      profitCenter TEXT,
      transactionCurrency TEXT,
      amountInTransactionCurrency REAL,
      companyCodeCurrency TEXT,
      amountInCompanyCodeCurrency REAL,
      postingDate TEXT,
      documentDate TEXT,
      accountingDocumentType TEXT,
      assignmentReference TEXT,
      lastChangeDateTime TEXT,
      customer TEXT,
      financialAccountType TEXT,
      clearingDate TEXT,
      clearingAccountingDocument TEXT,
      clearingDocFiscalYear TEXT,
      PRIMARY KEY (companyCode, fiscalYear, accountingDocument, accountingDocumentItem)
    );

    CREATE TABLE IF NOT EXISTS customer_company_assignments (
      customer TEXT,
      companyCode TEXT,
      reconciliationAccount TEXT,
      deletionIndicator INTEGER DEFAULT 0,
      customerAccountGroup TEXT,
      paymentTerms TEXT,
      PRIMARY KEY (customer, companyCode)
    );

    CREATE TABLE IF NOT EXISTS customer_sales_area_assignments (
      customer TEXT,
      salesOrganization TEXT,
      distributionChannel TEXT,
      division TEXT,
      currency TEXT,
      customerPaymentTerms TEXT,
      incotermsClassification TEXT,
      incotermsLocation1 TEXT,
      shippingCondition TEXT,
      PRIMARY KEY (customer, salesOrganization, distributionChannel, division)
    );
  `);

  seedData(conn);
  return conn;
}

function seedData(conn) {
  const count = conn.prepare("SELECT COUNT(*) as cnt FROM business_partners").get();
  if (count.cnt > 0) return;

  console.log("Seeding database from JSONL files...");

  const tableConfigs = [
    {
      dir: "business_partners",
      table: "business_partners",
      cols: ["businessPartner", "customer", "businessPartnerCategory", "businessPartnerFullName", "businessPartnerGrouping", "businessPartnerName", "correspondenceLanguage", "createdByUser", "creationDate", "firstName", "formOfAddress", "industry", "lastChangeDate", "lastName", "organizationBpName1", "organizationBpName2", "businessPartnerIsBlocked", "isMarkedForArchiving"],
    },
    {
      dir: "business_partner_addresses",
      table: "business_partner_addresses",
      cols: ["businessPartner", "addressId", "validityStartDate", "validityEndDate", "addressTimeZone", "cityName", "country", "postalCode", "region", "streetName"],
    },
    {
      dir: "products",
      table: "products",
      cols: ["product", "productType", "crossPlantStatus", "creationDate", "createdByUser", "lastChangeDate", "isMarkedForDeletion", "productOldId", "grossWeight", "weightUnit", "netWeight", "productGroup", "baseUnit", "division", "industrySector"],
    },
    {
      dir: "product_descriptions",
      table: "product_descriptions",
      cols: ["product", "language", "productDescription"],
    },
    {
      dir: "plants",
      table: "plants",
      cols: ["plant", "plantName", "valuationArea", "plantCustomer", "plantSupplier", "factoryCalendar", "salesOrganization", "addressId", "distributionChannel", "division", "language"],
    },
    {
      dir: "sales_order_headers",
      table: "sales_order_headers",
      cols: ["salesOrder", "salesOrderType", "salesOrganization", "distributionChannel", "organizationDivision", "salesGroup", "salesOffice", "soldToParty", "creationDate", "createdByUser", "lastChangeDateTime", "totalNetAmount", "overallDeliveryStatus", "transactionCurrency", "pricingDate", "requestedDeliveryDate", "headerBillingBlockReason", "deliveryBlockReason", "incotermsClassification", "incotermsLocation1", "customerPaymentTerms", "totalCreditCheckStatus"],
    },
    {
      dir: "sales_order_items",
      table: "sales_order_items",
      cols: ["salesOrder", "salesOrderItem", "salesOrderItemCategory", "material", "requestedQuantity", "requestedQuantityUnit", "transactionCurrency", "netAmount", "materialGroup", "productionPlant", "storageLocation", "salesDocumentRjcnReason", "itemBillingBlockReason"],
    },
    {
      dir: "sales_order_schedule_lines",
      table: "sales_order_schedule_lines",
      cols: ["salesOrder", "salesOrderItem", "scheduleLine", "confirmedDeliveryDate", "orderQuantityUnit", "confdOrderQtyByMatlAvailCheck"],
    },
    {
      dir: "outbound_delivery_headers",
      table: "outbound_delivery_headers",
      cols: ["deliveryDocument", "actualGoodsMovementDate", "creationDate", "deliveryBlockReason", "hdrGeneralIncompletionStatus", "headerBillingBlockReason", "lastChangeDate", "overallGoodsMovementStatus", "overallPickingStatus", "shippingPoint"],
    },
    {
      dir: "outbound_delivery_items",
      table: "outbound_delivery_items",
      cols: ["deliveryDocument", "deliveryDocumentItem", "actualDeliveryQuantity", "batch", "deliveryQuantityUnit", "itemBillingBlockReason", "lastChangeDate", "plant", "referenceSdDocument", "referenceSdDocumentItem", "storageLocation"],
    },
    {
      dir: "billing_document_headers",
      table: "billing_document_headers",
      cols: ["billingDocument", "billingDocumentType", "creationDate", "lastChangeDateTime", "billingDocumentDate", "billingDocumentIsCancelled", "cancelledBillingDocument", "totalNetAmount", "transactionCurrency", "companyCode", "fiscalYear", "accountingDocument", "soldToParty"],
    },
    {
      dir: "billing_document_items",
      table: "billing_document_items",
      cols: ["billingDocument", "billingDocumentItem", "material", "billingQuantity", "billingQuantityUnit", "netAmount", "transactionCurrency", "referenceSdDocument", "referenceSdDocumentItem"],
    },
    {
      dir: "payments_accounts_receivable",
      table: "payments_accounts_receivable",
      cols: ["companyCode", "fiscalYear", "accountingDocument", "accountingDocumentItem", "clearingDate", "clearingAccountingDocument", "clearingDocFiscalYear", "amountInTransactionCurrency", "transactionCurrency", "amountInCompanyCodeCurrency", "companyCodeCurrency", "customer", "postingDate", "documentDate", "glAccount", "financialAccountType", "profitCenter"],
    },
    {
      dir: "journal_entry_items_accounts_receivable",
      table: "journal_entry_items",
      cols: ["companyCode", "fiscalYear", "accountingDocument", "accountingDocumentItem", "glAccount", "referenceDocument", "costCenter", "profitCenter", "transactionCurrency", "amountInTransactionCurrency", "companyCodeCurrency", "amountInCompanyCodeCurrency", "postingDate", "documentDate", "accountingDocumentType", "assignmentReference", "lastChangeDateTime", "customer", "financialAccountType", "clearingDate", "clearingAccountingDocument", "clearingDocFiscalYear"],
    },
    {
      dir: "customer_company_assignments",
      table: "customer_company_assignments",
      cols: ["customer", "companyCode", "reconciliationAccount", "deletionIndicator", "customerAccountGroup", "paymentTerms"],
    },
    {
      dir: "customer_sales_area_assignments",
      table: "customer_sales_area_assignments",
      cols: ["customer", "salesOrganization", "distributionChannel", "division", "currency", "customerPaymentTerms", "incotermsClassification", "incotermsLocation1", "shippingCondition"],
    },
  ];

  const insertAll = conn.transaction(() => {
    for (const { dir, table, cols } of tableConfigs) {
      const rows = loadJsonlDir(dir);
      if (rows.length === 0) continue;

      const placeholders = cols.map(() => "?").join(", ");
      const stmt = conn.prepare(
        `INSERT OR IGNORE INTO ${table} (${cols.join(", ")}) VALUES (${placeholders})`
      );

      for (const row of rows) {
        const values = cols.map((c) => {
          const val = row[c];
          if (val === null || val === undefined) return null;
          if (typeof val === "boolean") return val ? 1 : 0;
          if (typeof val === "object") return JSON.stringify(val);
          return val;
        });
        stmt.run(...values);
      }

      console.log(`  ${table}: ${rows.length} rows loaded`);
    }
  });

  insertAll();

  // Also load billing_document_cancellations into billing_document_headers (they share schema)
  const cancellations = loadJsonlDir("billing_document_cancellations");
  if (cancellations.length > 0) {
    const cancelCols = ["billingDocument", "billingDocumentType", "creationDate", "lastChangeDateTime", "billingDocumentDate", "billingDocumentIsCancelled", "cancelledBillingDocument", "totalNetAmount", "transactionCurrency", "companyCode", "fiscalYear", "accountingDocument", "soldToParty"];
    const stmt = conn.prepare(
      `INSERT OR REPLACE INTO billing_document_headers (${cancelCols.join(", ")}) VALUES (${cancelCols.map(() => "?").join(", ")})`
    );

    const tx = conn.transaction(() => {
      for (const row of cancellations) {
        const values = cancelCols.map((c) => {
          const val = row[c];
          if (val === null || val === undefined) return null;
          if (typeof val === "boolean") return val ? 1 : 0;
          if (typeof val === "object") return JSON.stringify(val);
          return val;
        });
        stmt.run(...values);
      }
    });
    tx();
    console.log(`  billing_document_cancellations: ${cancellations.length} rows merged`);
  }

  console.log("Database seeded successfully.");
}

function executeQuery(sql) {
  const conn = getDb();
  const trimmed = sql.trim().toUpperCase();

  if (!trimmed.startsWith("SELECT")) {
    throw new Error("Only SELECT queries are allowed.");
  }

  return conn.prepare(sql).all();
}

function getSchema() {
  return `
Tables and their columns (SAP Order-to-Cash dataset):

1. business_partners (businessPartner TEXT PK, customer TEXT, businessPartnerCategory TEXT, businessPartnerFullName TEXT, businessPartnerName TEXT, createdByUser TEXT, creationDate TEXT, industry TEXT, lastChangeDate TEXT, organizationBpName1 TEXT, businessPartnerIsBlocked INT, isMarkedForArchiving INT)

2. business_partner_addresses (businessPartner TEXT, addressId TEXT, cityName TEXT, country TEXT, postalCode TEXT, region TEXT, streetName TEXT, PK: businessPartner+addressId)

3. products (product TEXT PK, productType TEXT, creationDate TEXT, isMarkedForDeletion INT, productOldId TEXT, grossWeight TEXT, weightUnit TEXT, netWeight TEXT, productGroup TEXT, baseUnit TEXT, division TEXT)

4. product_descriptions (product TEXT, language TEXT, productDescription TEXT, PK: product+language)

5. plants (plant TEXT PK, plantName TEXT, salesOrganization TEXT, distributionChannel TEXT, division TEXT)

6. sales_order_headers (salesOrder TEXT PK, salesOrderType TEXT, salesOrganization TEXT, distributionChannel TEXT, soldToParty TEXT FK->business_partners.businessPartner, creationDate TEXT, totalNetAmount REAL, overallDeliveryStatus TEXT [A=not delivered, B=partially, C=fully], transactionCurrency TEXT, requestedDeliveryDate TEXT, headerBillingBlockReason TEXT, deliveryBlockReason TEXT, incotermsClassification TEXT, customerPaymentTerms TEXT)

7. sales_order_items (salesOrder TEXT FK->sales_order_headers, salesOrderItem TEXT, material TEXT FK->products.product, requestedQuantity REAL, requestedQuantityUnit TEXT, netAmount REAL, materialGroup TEXT, productionPlant TEXT, PK: salesOrder+salesOrderItem)

8. outbound_delivery_headers (deliveryDocument TEXT PK, actualGoodsMovementDate TEXT, creationDate TEXT, overallGoodsMovementStatus TEXT [A=not started, B=partial, C=complete], overallPickingStatus TEXT [A/B/C], shippingPoint TEXT)

9. outbound_delivery_items (deliveryDocument TEXT FK->outbound_delivery_headers, deliveryDocumentItem TEXT, actualDeliveryQuantity REAL, plant TEXT, referenceSdDocument TEXT FK->sales_order_headers.salesOrder, referenceSdDocumentItem TEXT, storageLocation TEXT, PK: deliveryDocument+deliveryDocumentItem)

10. billing_document_headers (billingDocument TEXT PK, billingDocumentType TEXT, creationDate TEXT, billingDocumentDate TEXT, billingDocumentIsCancelled INT, totalNetAmount REAL, transactionCurrency TEXT, companyCode TEXT, fiscalYear TEXT, accountingDocument TEXT, soldToParty TEXT FK->business_partners.businessPartner)

11. billing_document_items (billingDocument TEXT FK->billing_document_headers, billingDocumentItem TEXT, material TEXT FK->products.product, billingQuantity REAL, netAmount REAL, referenceSdDocument TEXT FK->outbound_delivery_headers.deliveryDocument, PK: billingDocument+billingDocumentItem)

12. payments_accounts_receivable (companyCode TEXT, fiscalYear TEXT, accountingDocument TEXT, accountingDocumentItem TEXT, clearingDate TEXT, clearingAccountingDocument TEXT, amountInTransactionCurrency REAL, transactionCurrency TEXT, customer TEXT FK->business_partners.businessPartner, postingDate TEXT, documentDate TEXT, glAccount TEXT, financialAccountType TEXT, PK: companyCode+fiscalYear+accountingDocument+accountingDocumentItem)

13. journal_entry_items (companyCode TEXT, fiscalYear TEXT, accountingDocument TEXT, accountingDocumentItem TEXT, glAccount TEXT, referenceDocument TEXT FK->billing_document_headers.billingDocument, customer TEXT, amountInTransactionCurrency REAL, postingDate TEXT, accountingDocumentType TEXT, clearingDate TEXT, clearingAccountingDocument TEXT, PK: companyCode+fiscalYear+accountingDocument+accountingDocumentItem)

14. customer_company_assignments (customer TEXT, companyCode TEXT, reconciliationAccount TEXT, customerAccountGroup TEXT, PK: customer+companyCode)

15. customer_sales_area_assignments (customer TEXT, salesOrganization TEXT, distributionChannel TEXT, division TEXT, currency TEXT, customerPaymentTerms TEXT, incotermsClassification TEXT, PK: customer+salesOrganization+distributionChannel+division)

KEY RELATIONSHIPS (Order-to-Cash flow):
- business_partners.businessPartner = sales_order_headers.soldToParty (Customer places Sales Order)
- sales_order_headers.salesOrder = sales_order_items.salesOrder (Order has Items)
- sales_order_items.material = products.product (Item references Product)
- outbound_delivery_items.referenceSdDocument = sales_order_headers.salesOrder (Delivery fulfills Order)
- billing_document_items.referenceSdDocument = outbound_delivery_headers.deliveryDocument (Billing references Delivery)
- billing_document_headers.soldToParty = business_partners.businessPartner (Billing for Customer)
- billing_document_headers.accountingDocument = journal_entry_items.accountingDocument (Billing creates Journal Entry)
- payments_accounts_receivable.customer = business_partners.businessPartner (Payment from Customer)
- business_partners.businessPartner = business_partner_addresses.businessPartner (Customer Address)

O2C FLOW: Customer → Sales Order → Outbound Delivery → Billing Document → Journal Entry → Payment

Status codes:
- overallDeliveryStatus: A=Not Delivered, B=Partially Delivered, C=Fully Delivered
- overallGoodsMovementStatus: A=Not Started, B=Partial, C=Complete
- overallPickingStatus: A=Not Picked, B=Partially Picked, C=Fully Picked
- billingDocumentIsCancelled: 0=Active, 1=Cancelled
  `.trim();
}

module.exports = { initializeDatabase, getDb, executeQuery, getSchema };
