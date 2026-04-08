import type {
  ExpenseEntry,
  InvoicePreview,
  KpiCard,
  LowStockItem,
  ModuleSummary,
  ProductHighlight,
  RevenuePoint
} from "../types";
import { formatCurrency } from "../utils/formatters";

export const kpis: KpiCard[] = [
  {
    label: "Month Revenue",
    value: formatCurrency(248650),
    insight: "14% higher than last month"
  },
  {
    label: "Net Profit",
    value: formatCurrency(62140),
    insight: "After operating expenses"
  },
  {
    label: "Invoices",
    value: "184",
    insight: "12 invoices recorded today"
  },
  {
    label: "Average Order",
    value: formatCurrency(1351),
    insight: "Healthy basket size"
  }
];

export const trend: RevenuePoint[] = [
  { month: "Jan", revenue: 168000, expenses: 122000 },
  { month: "Feb", revenue: 181500, expenses: 127500 },
  { month: "Mar", revenue: 194300, expenses: 131200 },
  { month: "Apr", revenue: 205200, expenses: 138600 },
  { month: "May", revenue: 219900, expenses: 146300 },
  { month: "Jun", revenue: 248650, expenses: 186510 }
];

export const topProducts: ProductHighlight[] = [
  { name: "Premium Rice 25kg", unitsSold: 42, revenue: formatCurrency(52500) },
  { name: "Sunflower Oil 5L", unitsSold: 58, revenue: formatCurrency(40600) },
  { name: "Detergent Pack", unitsSold: 91, revenue: formatCurrency(27300) },
  { name: "Tea Box Family Pack", unitsSold: 66, revenue: formatCurrency(23100) }
];

export const expenses: ExpenseEntry[] = [
  { category: "Rent", amount: formatCurrency(30000), share: "29% of overhead" },
  { category: "Salaries", amount: formatCurrency(54000), share: "52% of overhead" },
  { category: "Electricity", amount: formatCurrency(7800), share: "8% of overhead" },
  { category: "Transport", amount: formatCurrency(6500), share: "6% of overhead" }
];

export const lowStock: LowStockItem[] = [
  { name: "Sugar 1kg", stock: 8, reorderAt: 20 },
  { name: "Masala Combo", stock: 6, reorderAt: 15 },
  { name: "Soft Drink Crate", stock: 4, reorderAt: 10 },
  { name: "Notebook Pack", stock: 11, reorderAt: 25 }
];

export const recentInvoices: InvoicePreview[] = [
  { invoiceNumber: "INV-2048", customer: "Arjun Traders", total: formatCurrency(8450), status: "Paid" },
  { invoiceNumber: "INV-2047", customer: "Meera Stores", total: formatCurrency(3160), status: "Unpaid" },
  { invoiceNumber: "INV-2046", customer: "Walk-in Customer", total: formatCurrency(1290), status: "Paid" },
  { invoiceNumber: "INV-2045", customer: "Shiv Market", total: formatCurrency(5780), status: "Partial" }
];

export const moduleSummaries: Record<string, ModuleSummary> = {
  dashboard: {
    title: "Dashboard",
    description: "A compact business overview for sales, profit, expenses, top products, and low-stock risk.",
    goals: ["Give the owner a same-screen health check", "Surface actions that need immediate attention", "Support daily and monthly trend review"],
    nextDeliverables: ["Live KPI queries from SQLite", "Date filters", "Printable summary snapshot"]
  },
  billing: {
    title: "Billing / POS",
    description: "Fast invoice creation with stock deduction, payment capture, and print-ready output.",
    goals: ["Search items quickly", "Handle walk-in or saved customers", "Finalize an invoice in one flow"],
    nextDeliverables: ["Invoice form", "Payment panel", "Transactional stock updates"]
  },
  invoices: {
    title: "Invoices",
    description: "Invoice history, detail view, payment updates, and cancellation audit trail.",
    goals: ["Find invoices by date or customer", "Reprint invoices", "Track paid and due balances"],
    nextDeliverables: ["Invoice list grid", "Invoice detail page", "Cancel and reverse stock flow"]
  },
  products: {
    title: "Products",
    description: "Central catalog for product identity, prices, barcode, units, and reorder control.",
    goals: ["Keep product data clean", "Support fast search", "Show stock and price together"],
    nextDeliverables: ["CRUD forms", "Category and unit filters", "Archive flow"]
  },
  inventory: {
    title: "Inventory",
    description: "Stock movement history and low-stock oversight across the full product catalog.",
    goals: ["Prevent stock mistakes", "Track adjustments and purchases", "Show valuation and stock risk"],
    nextDeliverables: ["Movement ledger", "Adjustment form", "Valuation report"]
  },
  purchases: {
    title: "Purchases",
    description: "Restock from suppliers with quantity and cost capture that updates stock accurately.",
    goals: ["Track inward stock", "Preserve supplier purchase history", "Improve cost visibility"],
    nextDeliverables: ["Purchase entry", "Supplier integration", "Stock-in transactions"]
  },
  customers: {
    title: "Customers",
    description: "Customer records with history, dues, and invoice lookup.",
    goals: ["Make repeat billing easier", "Track outstanding balances", "Preserve purchase history"],
    nextDeliverables: ["Customer profile", "Outstanding summary", "Quick add from billing"]
  },
  expenses: {
    title: "Expenses",
    description: "Operating cost tracking for rent, electricity, water, salary, transport, and misc spend.",
    goals: ["Capture overhead in one place", "Improve net profit visibility", "Support monthly reporting"],
    nextDeliverables: ["Expense form", "Category rollups", "Recurring expense helper"]
  },
  reports: {
    title: "Reports",
    description: "Filterable sales, inventory, profit, and due reports for the store owner.",
    goals: ["Answer common business questions quickly", "Allow export and print later", "Reduce manual bookkeeping"],
    nextDeliverables: ["Date range filters", "Table exports", "Report print templates"]
  },
  backup: {
    title: "Backup & Restore",
    description: "Protect the offline store database with local backups and restore points.",
    goals: ["Keep business data safe", "Allow recovery after device issues", "Make offline operation dependable"],
    nextDeliverables: ["Create backup action", "Restore selected backup", "Backup history with timestamps"]
  },
  settings: {
    title: "Settings",
    description: "Shop profile, tax behavior, invoice numbering, backup preferences, and reference data.",
    goals: ["Keep the product reusable for any store", "Centralize business identity", "Control invoice defaults"],
    nextDeliverables: ["Setup wizard persistence", "Tax toggles", "Backup settings"]
  }
};
