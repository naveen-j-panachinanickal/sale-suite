export interface ProductFormValues {
  name: string;
  sku: string;
  barcode: string;
  categoryId: number | "";
  unitId: number | "";
  purchasePrice: number;
  sellingPrice: number;
  openingStock: number;
  reorderLevel: number;
  notes: string;
}

export interface ProductRecord {
  id: number;
  name: string;
  sku: string;
  barcode: string;
  categoryName: string;
  unitName: string;
  purchasePrice: number;
  sellingPrice: number;
  currentStock: number;
  reorderLevel: number;
  notes: string;
}

export interface ReferenceOption {
  id: number;
  name: string;
}

export interface StockAdjustmentValues {
  productId: number;
  adjustmentType: "adjustment_in" | "adjustment_out";
  quantity: number;
  note: string;
}

interface ProductRow {
  id: number;
  name: string;
  sku: string | null;
  barcode: string | null;
  category_name: string | null;
  unit_name: string | null;
  purchase_price: number;
  selling_price: number;
  current_stock: number;
  reorder_level: number;
  notes: string | null;
}

interface ReferenceRow {
  id: number;
  name: string;
}

interface SqlDatabase {
  select<T>(query: string, bindValues?: unknown[]): Promise<T[]>;
  execute(query: string, bindValues?: unknown[]): Promise<{ lastInsertId?: number; rowsAffected: number }>;
}

const DATABASE_PATH = "sqlite:fire-retail-desk.db";
const PRODUCTS_KEY = "fire-retail-desk.products";

export const emptyProductForm: ProductFormValues = {
  name: "",
  sku: "",
  barcode: "",
  categoryId: "",
  unitId: "",
  purchasePrice: 0,
  sellingPrice: 0,
  openingStock: 0,
  reorderLevel: 0,
  notes: "",
};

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

function readLocalProducts(): ProductRecord[] {
  const raw = localStorage.getItem(PRODUCTS_KEY);
  if (!raw) {
    return [];
  }

  return JSON.parse(raw) as ProductRecord[];
}

function writeLocalProducts(products: ProductRecord[]) {
  localStorage.setItem(PRODUCTS_KEY, JSON.stringify(products));
}

function getLocalCategoryName(categoryId: number | "") {
  if (categoryId === 2) return "Beverages";
  if (categoryId === 3) return "Home Care";
  if (categoryId === 4) return "Stationery";
  return "Groceries";
}

function getLocalUnitName(unitId: number | "") {
  if (unitId === 2) return "Kilogram";
  if (unitId === 3) return "Litre";
  if (unitId === 4) return "Pack";
  if (unitId === 5) return "Box";
  return "Piece";
}

async function rollbackQuietly(db: SqlDatabase) {
  try {
    await db.execute("ROLLBACK");
  } catch {
    // Ignore rollback failures so the original error still reaches the UI.
  }
}

export async function getReferenceData() {
  const db = await loadDatabase();
  if (!db) {
    return {
      categories: [
        { id: 1, name: "Groceries" },
        { id: 2, name: "Beverages" },
        { id: 3, name: "Home Care" },
        { id: 4, name: "Stationery" },
      ],
      units: [
        { id: 1, name: "Piece" },
        { id: 2, name: "Kilogram" },
        { id: 3, name: "Litre" },
        { id: 4, name: "Pack" },
        { id: 5, name: "Box" },
      ],
    };
  }

  const [categories, units] = await Promise.all([
    db.select<ReferenceRow>("SELECT id, name FROM categories ORDER BY name"),
    db.select<ReferenceRow>("SELECT id, name FROM units ORDER BY name"),
  ]);

  return { categories, units };
}

export async function listProducts(): Promise<ProductRecord[]> {
  const db = await loadDatabase();
  if (!db) {
    return readLocalProducts();
  }

  const rows = await db.select<ProductRow>(
    `SELECT
      p.id,
      p.name,
      p.sku,
      p.barcode,
      c.name AS category_name,
      u.name AS unit_name,
      p.purchase_price,
      p.selling_price,
      p.current_stock,
      p.reorder_level,
      p.notes
    FROM products p
    LEFT JOIN categories c ON c.id = p.category_id
    LEFT JOIN units u ON u.id = p.unit_id
    WHERE p.is_active = 1
    ORDER BY p.name ASC`,
  );

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    sku: row.sku ?? "",
    barcode: row.barcode ?? "",
    categoryName: row.category_name ?? "Uncategorized",
    unitName: row.unit_name ?? "Unit not set",
    purchasePrice: Number(row.purchase_price),
    sellingPrice: Number(row.selling_price),
    currentStock: Number(row.current_stock),
    reorderLevel: Number(row.reorder_level),
    notes: row.notes ?? "",
  }));
}

export async function createProduct(values: ProductFormValues): Promise<void> {
  const normalized = {
    ...values,
    name: values.name.trim(),
    sku: values.sku.trim(),
    barcode: values.barcode.trim(),
    notes: values.notes.trim(),
  };

  if (!normalized.name) {
    throw new Error("Product name is required.");
  }

  if (normalized.sellingPrice <= 0) {
    throw new Error("Selling price must be greater than zero.");
  }

  if (normalized.purchasePrice < 0 || normalized.openingStock < 0 || normalized.reorderLevel < 0) {
    throw new Error("Price and stock values cannot be negative.");
  }

  const db = await loadDatabase();
  if (!db) {
    const localProducts = readLocalProducts();
    const nextId = localProducts.length === 0 ? 1 : Math.max(...localProducts.map((item) => item.id)) + 1;
    localProducts.unshift({
      id: nextId,
      name: normalized.name,
      sku: normalized.sku,
      barcode: normalized.barcode,
      categoryName: getLocalCategoryName(normalized.categoryId),
      unitName: getLocalUnitName(normalized.unitId),
      purchasePrice: normalized.purchasePrice,
      sellingPrice: normalized.sellingPrice,
      currentStock: normalized.openingStock,
      reorderLevel: normalized.reorderLevel,
      notes: normalized.notes,
    });
    writeLocalProducts(localProducts);
    return;
  }

  await db.execute("BEGIN");

  try {
    const productInsert = await db.execute(
      `INSERT INTO products (
        name,
        sku,
        barcode,
        category_id,
        unit_id,
        purchase_price,
        selling_price,
        reorder_level,
        current_stock,
        notes,
        created_at,
        updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
      [
        normalized.name,
        normalized.sku || null,
        normalized.barcode || null,
        normalized.categoryId === "" ? null : normalized.categoryId,
        normalized.unitId === "" ? null : normalized.unitId,
        normalized.purchasePrice,
        normalized.sellingPrice,
        normalized.reorderLevel,
        normalized.openingStock,
        normalized.notes || null,
      ],
    );

    const createdProductId = productInsert.lastInsertId;

    if (!createdProductId) {
      throw new Error("Product was created but its local ID could not be resolved.");
    }

    if (normalized.openingStock > 0) {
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
        ) VALUES (?, 'opening_stock', ?, 0, ?, 'manual_adjustment', NULL, ?, CURRENT_TIMESTAMP)`,
        [createdProductId, normalized.openingStock, normalized.openingStock, "Opening stock at product creation"],
      );
    }

    await db.execute("COMMIT");
  } catch (error) {
    await rollbackQuietly(db);
    throw error;
  }
}

export async function adjustProductStock(values: StockAdjustmentValues): Promise<void> {
  if (!values.productId) {
    throw new Error("Choose a product for the stock adjustment.");
  }

  if (values.quantity <= 0) {
    throw new Error("Adjustment quantity must be greater than zero.");
  }

  const db = await loadDatabase();
  if (!db) {
    const products = readLocalProducts();
    const updated = products.map((product) => {
      if (product.id !== values.productId) {
        return product;
      }

      const nextStock =
        values.adjustmentType === "adjustment_in"
          ? product.currentStock + values.quantity
          : Math.max(0, product.currentStock - values.quantity);

      return {
        ...product,
        currentStock: nextStock,
      };
    });
    writeLocalProducts(updated);
    return;
  }

  const [product] = await db.select<{ id: number; name: string; current_stock: number }>(
    "SELECT id, name, current_stock FROM products WHERE id = ? LIMIT 1",
    [values.productId],
  );

  if (!product) {
    throw new Error("Selected product could not be found.");
  }

  const stockBefore = Number(product.current_stock);
  const stockAfter =
    values.adjustmentType === "adjustment_in"
      ? stockBefore + values.quantity
      : stockBefore - values.quantity;

  if (stockAfter < 0) {
    throw new Error(`Cannot reduce ${product.name} below zero stock.`);
  }

  await db.execute("BEGIN");

  try {
    await db.execute("UPDATE products SET current_stock = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", [
      stockAfter,
      values.productId,
    ]);

    const quantityChange = values.adjustmentType === "adjustment_in" ? values.quantity : -values.quantity;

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
      ) VALUES (?, ?, ?, ?, ?, 'manual_adjustment', NULL, ?, CURRENT_TIMESTAMP)`,
      [values.productId, values.adjustmentType, quantityChange, stockBefore, stockAfter, values.note.trim() || "Manual stock adjustment"],
    );

    await db.execute("COMMIT");
  } catch (error) {
    await rollbackQuietly(db);
    throw error;
  }
}
