import { listProducts, type ProductRecord } from "./productService";

export type PaymentMethod = "cash" | "card" | "upi" | "bank_transfer";
export type PaymentStatus = "paid" | "partial" | "unpaid";

export interface BillingLineInput {
  productId: number;
  quantity: number;
}

export interface BillingDraft {
  customerName: string;
  paymentMethod: PaymentMethod;
  amountPaid: number;
  discountAmount: number;
  notes: string;
  lines: BillingLineInput[];
}

export interface BillingPreviewLine {
  productId: number;
  productName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  stockAfterSale: number;
}

export interface BillingPreview {
  lines: BillingPreviewLine[];
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  amountPaid: number;
  amountDue: number;
  paymentStatus: PaymentStatus;
}

export interface InvoiceListItem {
  id: number;
  invoiceNumber: string;
  customerName: string;
  totalAmount: number;
  paymentStatus: PaymentStatus;
  invoiceDate: string;
  amountDue: number;
}

export interface InvoiceDetail {
  id: number;
  invoiceNumber: string;
  customerName: string;
  invoiceDate: string;
  paymentStatus: PaymentStatus | "cancelled";
  paymentMethod: string;
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  amountPaid: number;
  amountDue: number;
  notes: string;
  items: Array<{
    id: number;
    productName: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
}

interface ProductStockRow {
  id: number;
  name: string;
  sku: string | null;
  purchase_price: number;
  selling_price: number;
  current_stock: number;
}

interface InvoiceHeaderRow {
  id: number;
  invoice_number: string;
  subtotal: number;
  discount_amount: number;
  total_amount: number;
  amount_paid: number;
  payment_status: PaymentStatus | "cancelled";
  invoice_date: string;
  customer_name: string | null;
  amount_due: number;
  payment_method: string | null;
  notes: string | null;
}

interface SqlDatabase {
  select<T>(query: string, bindValues?: unknown[]): Promise<T[]>;
  execute(query: string, bindValues?: unknown[]): Promise<{ lastInsertId?: number; rowsAffected: number }>;
}

const DATABASE_PATH = "sqlite:fire-retail-desk.db";
const FALLBACK_INVOICES_KEY = "fire-retail-desk.invoices";

function hasTauriRuntime() {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

async function loadDatabase(): Promise<SqlDatabase | null> {
  if (!hasTauriRuntime()) {
    return null;
  }

  const plugin = await import("@tauri-apps/plugin-sql");
  return plugin.default.load(DATABASE_PATH);
}

function toPaymentStatus(totalAmount: number, amountPaid: number): PaymentStatus {
  if (amountPaid >= totalAmount && totalAmount > 0) {
    return "paid";
  }

  if (amountPaid > 0 && amountPaid < totalAmount) {
    return "partial";
  }

  return "unpaid";
}

async function rollbackQuietly(db: SqlDatabase) {
  try {
    await db.execute("ROLLBACK");
  } catch {
    // Ignore rollback errors so we preserve the original database error.
  }
}

export async function buildBillingPreview(draft: BillingDraft): Promise<BillingPreview> {
  const products = await listProducts();
  const lines = draft.lines
    .map((line) => {
      const product = products.find((item) => item.id === line.productId);
      if (!product) {
        return null;
      }

      const quantity = Math.max(1, Number(line.quantity));
      const lineTotal = product.sellingPrice * quantity;

      return {
        productId: product.id,
        productName: product.name,
        quantity,
        unitPrice: product.sellingPrice,
        lineTotal,
        stockAfterSale: product.currentStock - quantity,
      };
    })
    .filter((line): line is BillingPreviewLine => line !== null);

  const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);
  const discountAmount = draft.discountAmount > subtotal ? subtotal : draft.discountAmount;
  const totalAmount = Math.max(subtotal - discountAmount, 0);
  const amountPaid = draft.amountPaid > totalAmount ? totalAmount : draft.amountPaid;
  const amountDue = Math.max(totalAmount - amountPaid, 0);

  return {
    lines,
    subtotal,
    discountAmount,
    totalAmount,
    amountPaid,
    amountDue,
    paymentStatus: toPaymentStatus(totalAmount, amountPaid),
  };
}

export async function listRecentInvoices(): Promise<InvoiceListItem[]> {
  const db = await loadDatabase();
  if (!db) {
    const raw = localStorage.getItem(FALLBACK_INVOICES_KEY);
    if (!raw) {
      return [];
    }

    return JSON.parse(raw) as InvoiceListItem[];
  }

  const headers = await db.select<InvoiceHeaderRow>(
    `SELECT id, invoice_number, subtotal, discount_amount, total_amount, amount_paid, payment_status, invoice_date, customer_name, amount_due, payment_method, notes
     FROM invoices
     WHERE payment_status != 'cancelled'
     ORDER BY id DESC
     LIMIT 5`,
  );

  return headers.map((header) => ({
    id: header.id,
    invoiceNumber: header.invoice_number,
    customerName: header.customer_name?.trim() || "Walk-in Customer",
    totalAmount: Number(header.total_amount),
    paymentStatus: header.payment_status as PaymentStatus,
    invoiceDate: header.invoice_date,
    amountDue: Number(header.amount_due ?? 0),
  }));
}

export async function listInvoices(): Promise<InvoiceListItem[]> {
  const db = await loadDatabase();
  if (!db) {
    const raw = localStorage.getItem(FALLBACK_INVOICES_KEY);
    if (!raw) {
      return [];
    }

    return JSON.parse(raw) as InvoiceListItem[];
  }

  const rows = await db.select<InvoiceHeaderRow>(
    `SELECT id, invoice_number, subtotal, discount_amount, total_amount, amount_paid, payment_status, invoice_date, customer_name, amount_due, payment_method, notes
     FROM invoices
     WHERE payment_status != 'cancelled'
     ORDER BY id DESC`,
  );

  return rows.map((row) => ({
    id: row.id,
    invoiceNumber: row.invoice_number,
    customerName: row.customer_name?.trim() || "Walk-in Customer",
    totalAmount: Number(row.total_amount),
    paymentStatus: row.payment_status as PaymentStatus,
    invoiceDate: row.invoice_date,
    amountDue: Number(row.amount_due ?? 0),
  }));
}

export async function getInvoiceDetail(invoiceId: number): Promise<InvoiceDetail | null> {
  const db = await loadDatabase();
  if (!db) {
    const invoices = await listInvoices();
    const invoice = invoices.find((entry) => entry.id === invoiceId);
    if (!invoice) {
      return null;
    }

    return {
      id: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      customerName: invoice.customerName,
      invoiceDate: invoice.invoiceDate,
      paymentStatus: invoice.paymentStatus,
      paymentMethod: "cash",
      subtotal: invoice.totalAmount,
      discountAmount: 0,
      totalAmount: invoice.totalAmount,
      amountPaid: invoice.totalAmount - invoice.amountDue,
      amountDue: invoice.amountDue,
      notes: "",
      items: [],
    };
  }

  const [header] = await db.select<InvoiceHeaderRow>(
    `SELECT id, invoice_number, subtotal, discount_amount, total_amount, amount_paid, payment_status, invoice_date, customer_name, amount_due, payment_method, notes
     FROM invoices
     WHERE id = ?
     LIMIT 1`,
    [invoiceId],
  );

  if (!header) {
    return null;
  }

  const items = await db.select<{
    id: number;
    product_name_snapshot: string;
    quantity: number;
    unit_price: number;
    line_total: number;
  }>(
    `SELECT id, product_name_snapshot, quantity, unit_price, line_total
     FROM invoice_items
     WHERE invoice_id = ?
     ORDER BY id ASC`,
    [invoiceId],
  );

  return {
    id: header.id,
    invoiceNumber: header.invoice_number,
    customerName: header.customer_name?.trim() || "Walk-in Customer",
    invoiceDate: header.invoice_date,
    paymentStatus: header.payment_status,
    paymentMethod: header.payment_method ?? "",
    subtotal: Number(header.subtotal),
    discountAmount: Number(header.discount_amount),
    totalAmount: Number(header.total_amount),
    amountPaid: Number(header.amount_paid),
    amountDue: Number(header.amount_due),
    notes: header.notes ?? "",
    items: items.map((item) => ({
      id: item.id,
      productName: item.product_name_snapshot,
      quantity: Number(item.quantity),
      unitPrice: Number(item.unit_price),
      lineTotal: Number(item.line_total),
    })),
  };
}

export async function cancelInvoice(invoiceId: number, reason: string): Promise<void> {
  const db = await loadDatabase();
  if (!db) {
    return;
  }

  const [invoice] = await db.select<{ id: number; invoice_number: string; payment_status: string }>(
    "SELECT id, invoice_number, payment_status FROM invoices WHERE id = ? LIMIT 1",
    [invoiceId],
  );

  if (!invoice) {
    throw new Error("Invoice could not be found.");
  }

  if (invoice.payment_status === "cancelled") {
    throw new Error("This invoice has already been cancelled.");
  }

  const items = await db.select<{ product_id: number; quantity: number }>(
    "SELECT product_id, quantity FROM invoice_items WHERE invoice_id = ?",
    [invoiceId],
  );

  await db.execute("BEGIN");

  try {
    for (const item of items) {
      const [product] = await db.select<{ id: number; name: string; current_stock: number }>(
        "SELECT id, name, current_stock FROM products WHERE id = ? LIMIT 1",
        [item.product_id],
      );

      if (!product) {
        throw new Error("A product on this invoice could not be found.");
      }

      const stockBefore = Number(product.current_stock);
      const quantity = Number(item.quantity);
      const stockAfter = stockBefore + quantity;

      await db.execute("UPDATE products SET current_stock = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", [
        stockAfter,
        product.id,
      ]);

      await db.execute(
        `INSERT INTO inventory_movements (
          product_id,
          movement_type,
          quantity_change,
          stock_before,
          stock_after,
          reference_type,
          reference_id,
          notes,
          created_at
        ) VALUES (?, 'sale_cancel', ?, ?, ?, 'invoice', ?, ?, CURRENT_TIMESTAMP)`,
        [product.id, quantity, stockBefore, stockAfter, invoiceId, reason.trim() || `Invoice ${invoice.invoice_number} cancelled`],
      );
    }

    await db.execute(
      `UPDATE invoices
       SET payment_status = 'cancelled',
           cancelled_at = CURRENT_TIMESTAMP,
           cancellation_reason = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [reason.trim() || "Cancelled from invoice detail", invoiceId],
    );

    await db.execute("COMMIT");
  } catch (error) {
    await rollbackQuietly(db);
    throw error;
  }
}

export async function createInvoice(draft: BillingDraft): Promise<{ invoiceNumber: string }> {
  if (draft.amountPaid < 0 || draft.discountAmount < 0) {
    throw new Error("Paid amount and discount cannot be negative.");
  }

  const preview = await buildBillingPreview(draft);

  if (preview.lines.length === 0) {
    throw new Error("Add at least one product to the bill.");
  }

  const db = await loadDatabase();
  if (!db) {
    const existing = localStorage.getItem(FALLBACK_INVOICES_KEY);
    const invoices = existing ? (JSON.parse(existing) as InvoiceListItem[]) : [];
    const invoiceNumber = `INV-${String(invoices.length + 1).padStart(4, "0")}`;
    invoices.unshift({
      id: invoices.length + 1,
      invoiceNumber,
      customerName: draft.customerName || "Walk-in Customer",
      totalAmount: preview.totalAmount,
      paymentStatus: preview.paymentStatus,
      invoiceDate: new Date().toISOString(),
      amountDue: preview.amountDue,
    });
    localStorage.setItem(FALLBACK_INVOICES_KEY, JSON.stringify(invoices));
    return { invoiceNumber };
  }

  const selectedIds = preview.lines.map((line) => line.productId);
  const productRows = await Promise.all(
    selectedIds.map((productId) =>
      db.select<ProductStockRow>(
        "SELECT id, name, sku, purchase_price, selling_price, current_stock FROM products WHERE id = ? LIMIT 1",
        [productId],
      ),
    ),
  );
  const productMap = new Map(productRows.flat().map((row) => [row.id, row]));

  for (const line of preview.lines) {
    const product = productMap.get(line.productId);
    if (!product) {
      throw new Error(`Product ${line.productName} could not be found.`);
    }

    if (product.current_stock < line.quantity) {
      throw new Error(`Insufficient stock for ${product.name}. Available: ${product.current_stock}.`);
    }
  }

  const today = new Date();
  const dateToken = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, "0")}${String(today.getDate()).padStart(2, "0")}`;
  const invoiceRows = await db.select<{ count: number }>(
    "SELECT COUNT(*) AS count FROM invoices WHERE invoice_date LIKE ?",
    [`${today.toISOString().slice(0, 10)}%`],
  );
  const sequence = String((invoiceRows[0]?.count ?? 0) + 1).padStart(3, "0");
  const invoiceNumber = `INV-${dateToken}-${sequence}`;

  await db.execute("BEGIN");

  try {
    const invoiceInsert = await db.execute(
      `INSERT INTO invoices (
        invoice_number,
        customer_id,
        invoice_date,
        subtotal,
        discount_amount,
        tax_amount,
        total_amount,
        amount_paid,
        amount_due,
        customer_name,
        payment_status,
        payment_method,
        notes,
        created_at,
        updated_at
      ) VALUES (?, NULL, CURRENT_TIMESTAMP, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
      [
        invoiceNumber,
        preview.subtotal,
        preview.discountAmount,
        preview.totalAmount,
        preview.amountPaid,
        preview.amountDue,
        draft.customerName.trim() || "Walk-in Customer",
        preview.paymentStatus,
        draft.paymentMethod,
        draft.notes.trim() || null,
      ],
    );

    const invoiceId = invoiceInsert.lastInsertId;

    if (!invoiceId) {
      throw new Error("Invoice was created but its local ID could not be resolved.");
    }

    for (const line of preview.lines) {
      const product = productMap.get(line.productId);
      if (!product) {
        throw new Error(`Product ${line.productName} could not be found during invoice save.`);
      }

      const stockAfter = product.current_stock - line.quantity;

      await db.execute(
        `INSERT INTO invoice_items (
          invoice_id,
          product_id,
          product_name_snapshot,
          sku_snapshot,
          purchase_price_snapshot,
          quantity,
          unit_price,
          discount_amount,
          tax_amount,
          line_total,
          created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?, CURRENT_TIMESTAMP)`,
        [invoiceId, product.id, product.name, product.sku, product.purchase_price, line.quantity, line.unitPrice, line.lineTotal],
      );

      await db.execute("UPDATE products SET current_stock = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", [stockAfter, product.id]);

      await db.execute(
        `INSERT INTO inventory_movements (
          product_id,
          movement_type,
          quantity_change,
          stock_before,
          stock_after,
          reference_type,
          reference_id,
          notes,
          created_at
        ) VALUES (?, 'sale', ?, ?, ?, 'invoice', ?, ?, CURRENT_TIMESTAMP)`,
        [product.id, -line.quantity, product.current_stock, stockAfter, invoiceId, `Sale via ${invoiceNumber}`],
      );
    }

    await db.execute("COMMIT");
    return { invoiceNumber };
  } catch (error) {
    await rollbackQuietly(db);
    throw error;
  }
}

export async function listSellableProducts(): Promise<ProductRecord[]> {
  return listProducts();
}
