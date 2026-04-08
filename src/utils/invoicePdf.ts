import { jsPDF } from "jspdf";
import type { InvoiceDetail } from "../services/invoiceService";
import type { ShopProfile } from "../services/shopService";
import { formatCurrency } from "./formatters";

export async function buildInvoicePdf(invoice: InvoiceDetail, shop: ShopProfile): Promise<Uint8Array> {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const left = 42;
  const right = pageWidth - 42;
  const currency = shop.currencyCode || "INR";
  let y = 48;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text(shop.name || "Store", left, y);
  doc.setFontSize(18);
  doc.text("INVOICE", right, y, { align: "right" });

  y += 20;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  const address = [shop.addressLine1, shop.addressLine2, shop.city, shop.state, shop.postalCode, shop.country]
    .filter(Boolean)
    .join(", ");
  doc.text(address || "Address not set", left, y);
  doc.text(invoice.invoiceNumber, right, y, { align: "right" });
  if (shop.phone) {
    y += 14;
    doc.text(shop.phone, left, y);
  }

  y += 20;
  doc.setDrawColor(220, 220, 220);
  doc.line(left, y, right, y);
  y += 22;

  doc.setFont("helvetica", "bold");
  doc.text("Bill To", left, y);
  doc.text("Date / Status", right - 180, y);
  y += 16;

  doc.setFont("helvetica", "normal");
  doc.text(invoice.customerName || "Walk-in Customer", left, y);
  doc.text(new Date(invoice.invoiceDate).toLocaleString(), right - 180, y);
  y += 14;
  doc.text(`Payment: ${invoice.paymentMethod || "cash"}`, right - 180, y);
  y += 14;
  doc.text(`Status: ${invoice.paymentStatus}`, right - 180, y);

  y += 24;
  doc.setFillColor(245, 247, 250);
  doc.rect(left, y, right - left, 24, "F");
  doc.setFont("helvetica", "bold");
  doc.text("Item", left + 8, y + 16);
  doc.text("Qty", left + 290, y + 16);
  doc.text("Rate", left + 360, y + 16);
  doc.text("Total", right - 8, y + 16, { align: "right" });
  y += 36;

  doc.setFont("helvetica", "normal");
  invoice.items.forEach((item) => {
    doc.text(item.productName, left + 8, y);
    doc.text(String(item.quantity), left + 290, y);
    doc.text(formatCurrency(item.unitPrice, currency), left + 360, y);
    doc.text(formatCurrency(item.lineTotal, currency), right - 8, y, { align: "right" });
    y += 18;
  });

  y += 10;
  doc.line(left, y, right, y);
  y += 22;
  const totalsX = right - 220;
  [
    ["Subtotal", formatCurrency(invoice.subtotal, currency)],
    ["Discount", formatCurrency(invoice.discountAmount, currency)],
    ["Total", formatCurrency(invoice.totalAmount, currency)],
    ["Paid", formatCurrency(invoice.amountPaid, currency)],
    ["Due", formatCurrency(invoice.amountDue, currency)],
  ].forEach(([label, value]) => {
    doc.text(label, totalsX, y);
    doc.text(value, right - 8, y, { align: "right" });
    y += 16;
  });

  y += 18;
  doc.setFontSize(10);
  doc.text(shop.invoiceFooter || "Thank you for your business.", left, y);

  return new Uint8Array(doc.output("arraybuffer"));
}
