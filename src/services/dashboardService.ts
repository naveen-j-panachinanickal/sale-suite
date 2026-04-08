import { listExpenses } from "./expenseService";
import { listRecentInvoices } from "./invoiceService";
import { listProducts } from "./productService";

export interface DashboardSummary {
  monthlyRevenue: number;
  monthlyExpenses: number;
  invoiceCount: number;
  averageOrderValue: number;
  lowStockCount: number;
}

export async function getDashboardSummary(): Promise<DashboardSummary> {
  const [invoices, expenses, products] = await Promise.all([listRecentInvoices(), listExpenses(), listProducts()]);

  const monthlyRevenue = invoices.reduce((sum, invoice) => sum + invoice.totalAmount, 0);
  const monthlyExpenses = expenses.reduce((sum, expense) => sum + expense.amount, 0);
  const invoiceCount = invoices.length;
  const averageOrderValue = invoiceCount > 0 ? monthlyRevenue / invoiceCount : 0;
  const lowStockCount = products.filter((product) => product.currentStock <= product.reorderLevel).length;

  return {
    monthlyRevenue,
    monthlyExpenses,
    invoiceCount,
    averageOrderValue,
    lowStockCount,
  };
}
