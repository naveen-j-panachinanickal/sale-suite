import { listExpenses } from "./expenseService";
import { listInvoices } from "./invoiceService";
import { listProducts } from "./productService";

export interface ReportSummary {
  totalSales: number;
  totalExpenses: number;
  totalDue: number;
  inventoryValue: number;
  topSellingEstimate: Array<{
    label: string;
    value: number;
    secondary: string;
  }>;
  expensesByCategory: Array<{
    label: string;
    value: number;
    secondary: string;
  }>;
}

export async function getReportSummary(): Promise<ReportSummary> {
  const [invoices, expenses, products] = await Promise.all([listInvoices(), listExpenses(), listProducts()]);

  const totalSales = invoices.reduce((sum, invoice) => sum + invoice.totalAmount, 0);
  const totalExpenses = expenses.reduce((sum, expense) => sum + expense.amount, 0);
  const totalDue = invoices.reduce((sum, invoice) => sum + invoice.amountDue, 0);
  const inventoryValue = products.reduce((sum, product) => sum + product.currentStock * product.purchasePrice, 0);

  const topSellingEstimate = [...products]
    .sort((left, right) => right.sellingPrice * right.currentStock - left.sellingPrice * left.currentStock)
    .slice(0, 5)
    .map((product) => ({
      label: product.name,
      value: product.sellingPrice * product.currentStock,
      secondary: `${product.currentStock} in stock`,
    }));

  const expenseMap = new Map<string, number>();
  for (const expense of expenses) {
    expenseMap.set(expense.category, (expenseMap.get(expense.category) ?? 0) + expense.amount);
  }

  const expensesByCategory = [...expenseMap.entries()]
    .sort((left, right) => right[1] - left[1])
    .map(([label, value]) => ({
      label,
      value,
      secondary: "Recorded operating cost",
    }));

  return {
    totalSales,
    totalExpenses,
    totalDue,
    inventoryValue,
    topSellingEstimate,
    expensesByCategory,
  };
}
