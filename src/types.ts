export type ModuleKey =
  | "dashboard"
  | "billing"
  | "invoices"
  | "products"
  | "inventory"
  | "purchases"
  | "customers"
  | "expenses"
  | "reports"
  | "backup"
  | "settings";

export interface KpiCard {
  label: string;
  value: string;
  insight: string;
}

export interface RevenuePoint {
  month: string;
  revenue: number;
  expenses: number;
}

export interface ProductHighlight {
  name: string;
  unitsSold: number;
  revenue: string;
}

export interface ExpenseEntry {
  category: string;
  amount: string;
  share: string;
}

export interface LowStockItem {
  name: string;
  stock: number;
  reorderAt: number;
}

export interface InvoicePreview {
  invoiceNumber: string;
  customer: string;
  total: string;
  status: "Paid" | "Partial" | "Unpaid";
}

export interface ModuleSummary {
  title: string;
  description: string;
  goals: string[];
  nextDeliverables: string[];
}
