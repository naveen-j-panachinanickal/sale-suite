export interface InventoryMovementRecord {
  id: number;
  productName: string;
  movementType: string;
  quantityChange: number;
  stockBefore: number;
  stockAfter: number;
  createdAt: string;
  notes: string;
}

interface MovementRow {
  id: number;
  product_name: string;
  movement_type: string;
  quantity_change: number;
  stock_before: number;
  stock_after: number;
  created_at: string;
  notes: string | null;
}

interface SqlDatabase {
  select<T>(query: string, bindValues?: unknown[]): Promise<T[]>;
}

const DATABASE_PATH = "sqlite:fire-retail-desk.db";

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

export async function listInventoryMovements(): Promise<InventoryMovementRecord[]> {
  const db = await loadDatabase();
  if (!db) {
    return [];
  }

  const rows = await db.select<MovementRow>(
    `SELECT
      m.id,
      p.name AS product_name,
      m.movement_type,
      m.quantity_change,
      m.stock_before,
      m.stock_after,
      m.created_at,
      m.notes
     FROM inventory_movements m
     JOIN products p ON p.id = m.product_id
     ORDER BY m.id DESC
     LIMIT 25`,
  );

  return rows.map((row) => ({
    id: row.id,
    productName: row.product_name,
    movementType: row.movement_type,
    quantityChange: Number(row.quantity_change),
    stockBefore: Number(row.stock_before),
    stockAfter: Number(row.stock_after),
    createdAt: row.created_at,
    notes: row.notes ?? "",
  }));
}
