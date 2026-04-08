export interface ExpenseFormValues {
  expenseDate: string;
  category: string;
  amount: number;
  paymentMethod: "cash" | "card" | "upi" | "bank_transfer";
  note: string;
}

export interface ExpenseRecord extends ExpenseFormValues {
  id: number;
}

interface ExpenseRow {
  id: number;
  expense_date: string;
  category: string;
  amount: number;
  payment_method: "cash" | "card" | "upi" | "bank_transfer";
  note: string | null;
}

interface SqlDatabase {
  select<T>(query: string, bindValues?: unknown[]): Promise<T[]>;
  execute(query: string, bindValues?: unknown[]): Promise<unknown>;
}

const DATABASE_PATH = "sqlite:fire-retail-desk.db";
const STORAGE_KEY = "fire-retail-desk.expenses";

export const emptyExpenseForm: ExpenseFormValues = {
  expenseDate: new Date().toISOString().slice(0, 10),
  category: "rent",
  amount: 0,
  paymentMethod: "cash",
  note: "",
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

function readLocalExpenses(): ExpenseRecord[] {
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw ? (JSON.parse(raw) as ExpenseRecord[]) : [];
}

function writeLocalExpenses(expenses: ExpenseRecord[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(expenses));
}

export async function listExpenses(): Promise<ExpenseRecord[]> {
  const db = await loadDatabase();
  if (!db) {
    return readLocalExpenses();
  }

  const rows = await db.select<ExpenseRow>(
    `SELECT id, expense_date, category, amount, payment_method, note
     FROM expenses
     ORDER BY expense_date DESC, id DESC`,
  );

  return rows.map((row) => ({
    id: row.id,
    expenseDate: row.expense_date,
    category: row.category,
    amount: Number(row.amount),
    paymentMethod: row.payment_method,
    note: row.note ?? "",
  }));
}

export async function createExpense(values: ExpenseFormValues): Promise<void> {
  if (values.amount <= 0) {
    throw new Error("Expense amount must be greater than zero.");
  }

  const db = await loadDatabase();
  if (!db) {
    const expenses = readLocalExpenses();
    expenses.unshift({
      id: expenses.length + 1,
      ...values,
      note: values.note.trim(),
    });
    writeLocalExpenses(expenses);
    return;
  }

  await db.execute(
    `INSERT INTO expenses (expense_date, category, amount, payment_method, note, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
    [values.expenseDate, values.category, values.amount, values.paymentMethod, values.note.trim() || null],
  );
}
