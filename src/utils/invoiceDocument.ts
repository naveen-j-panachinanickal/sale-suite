import type { InvoiceDetail } from "../services/invoiceService";
import type { ShopProfile } from "../services/shopService";
import { formatCurrency } from "./formatters";

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function buildInvoiceHtml(invoice: InvoiceDetail, shop: ShopProfile) {
  const currency = shop.currencyCode || "INR";
  const address = [shop.addressLine1, shop.addressLine2, shop.city, shop.state, shop.postalCode, shop.country]
    .filter(Boolean)
    .join(", ");

  const itemsHtml = invoice.items
    .map(
      (item) => `
        <tr>
          <td>${escapeHtml(item.productName)}</td>
          <td>${item.quantity}</td>
          <td>${formatCurrency(item.unitPrice, currency)}</td>
          <td>${formatCurrency(item.lineTotal, currency)}</td>
        </tr>
      `,
    )
    .join("");

  return `
    <!doctype html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>${escapeHtml(invoice.invoiceNumber)}</title>
        <style>
          body {
            margin: 0;
            padding: 24px;
            background: #ffffff;
            color: #111827;
            font-family: Arial, Helvetica, sans-serif;
          }
          .invoice {
            max-width: 760px;
            margin: 0 auto;
            border: 1px solid #e5e7eb;
            padding: 28px;
          }
          .header, .meta, .totals {
            display: flex;
            justify-content: space-between;
            gap: 16px;
          }
          .header {
            border-bottom: 2px solid #111827;
            padding-bottom: 18px;
            margin-bottom: 18px;
          }
          h1, h2, h3, p {
            margin: 0;
          }
          .muted {
            color: #6b7280;
            margin-top: 6px;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            margin: 20px 0;
          }
          th, td {
            border-bottom: 1px solid #e5e7eb;
            text-align: left;
            padding: 10px 8px;
            font-size: 14px;
          }
          .totals {
            margin-top: 18px;
            justify-content: flex-end;
          }
          .totals-card {
            width: 260px;
          }
          .total-row {
            display: flex;
            justify-content: space-between;
            padding: 8px 0;
            border-bottom: 1px solid #e5e7eb;
          }
          .footer {
            margin-top: 24px;
            border-top: 1px solid #e5e7eb;
            padding-top: 16px;
            color: #6b7280;
            font-size: 13px;
          }
          @media print {
            body {
              padding: 0;
            }
            .invoice {
              border: 0;
            }
          }
        </style>
      </head>
      <body>
        <div class="invoice">
          <div class="header">
            <div>
              <h1>${escapeHtml(shop.name || "Store")}</h1>
              <p class="muted">${escapeHtml(address || "Address not set")}</p>
              <p class="muted">${escapeHtml(shop.phone || "")}</p>
            </div>
            <div>
              <h2>Invoice</h2>
              <p class="muted">${escapeHtml(invoice.invoiceNumber)}</p>
            </div>
          </div>

          <div class="meta">
            <div>
              <h3>Bill To</h3>
              <p class="muted">${escapeHtml(invoice.customerName || "Walk-in Customer")}</p>
            </div>
            <div>
              <p><strong>Date:</strong> ${new Date(invoice.invoiceDate).toLocaleString()}</p>
              <p><strong>Payment:</strong> ${escapeHtml(invoice.paymentMethod || "cash")}</p>
              <p><strong>Status:</strong> ${escapeHtml(invoice.paymentStatus)}</p>
            </div>
          </div>

          <table>
            <thead>
              <tr>
                <th>Item</th>
                <th>Qty</th>
                <th>Unit Price</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              ${itemsHtml}
            </tbody>
          </table>

          <div class="totals">
            <div class="totals-card">
              <div class="total-row"><span>Subtotal</span><strong>${formatCurrency(invoice.subtotal, currency)}</strong></div>
              <div class="total-row"><span>Discount</span><strong>${formatCurrency(invoice.discountAmount, currency)}</strong></div>
              <div class="total-row"><span>Total</span><strong>${formatCurrency(invoice.totalAmount, currency)}</strong></div>
              <div class="total-row"><span>Paid</span><strong>${formatCurrency(invoice.amountPaid, currency)}</strong></div>
              <div class="total-row"><span>Due</span><strong>${formatCurrency(invoice.amountDue, currency)}</strong></div>
            </div>
          </div>

          <div class="footer">
            <p>${escapeHtml(shop.invoiceFooter || "Thank you for your business.")}</p>
          </div>
        </div>
      </body>
    </html>
  `;
}

export function buildInvoiceShareText(invoice: InvoiceDetail, shop: ShopProfile) {
  const currency = shop.currencyCode || "INR";
  return [
    `${shop.name || "Store"} Invoice`,
    `Invoice: ${invoice.invoiceNumber}`,
    `Customer: ${invoice.customerName || "Walk-in Customer"}`,
    `Date: ${new Date(invoice.invoiceDate).toLocaleString()}`,
    `Total: ${formatCurrency(invoice.totalAmount, currency)}`,
    `Due: ${formatCurrency(invoice.amountDue, currency)}`,
  ].join("\n");
}
