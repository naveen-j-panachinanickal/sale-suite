import { startTransition, useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";
import { openPath } from "@tauri-apps/plugin-opener";
import { createBackup, listBackups, restoreBackup, type BackupRecord } from "./services/backupService";
import { expenses, kpis, lowStock, moduleSummaries, recentInvoices, topProducts, trend } from "./data/mockData";
import type { ModuleKey } from "./types";
import { getDashboardSummary, type DashboardSummary } from "./services/dashboardService";
import { createExpense, emptyExpenseForm, listExpenses, type ExpenseFormValues, type ExpenseRecord } from "./services/expenseService";
import {
  buildBillingPreview,
  cancelInvoice,
  createInvoice,
  getInvoiceDetail,
  type InvoiceDetail,
  listInvoices,
  listRecentInvoices,
  type BillingDraft,
  type BillingPreview,
  type InvoiceListItem,
  type PaymentMethod,
} from "./services/invoiceService";
import { listInventoryMovements, type InventoryMovementRecord } from "./services/inventoryService";
import {
  adjustProductStock,
  createProduct,
  emptyProductForm,
  getReferenceData,
  listProducts,
  type ProductFormValues,
  type ProductRecord,
  type ReferenceOption,
  type StockAdjustmentValues,
} from "./services/productService";
import { getReportSummary, type ReportSummary } from "./services/reportService";
import { emptyShopProfile, getShopProfile, saveShopProfile, type ShopProfile } from "./services/shopService";
import { formatCurrency } from "./utils/formatters";
import { buildInvoiceShareText } from "./utils/invoiceDocument";
import { buildInvoicePdf } from "./utils/invoicePdf";

const modules: { key: ModuleKey; label: string }[] = [
  { key: "dashboard", label: "Dashboard" },
  { key: "billing", label: "Billing" },
  { key: "invoices", label: "Invoices" },
  { key: "products", label: "Products" },
  { key: "inventory", label: "Inventory" },
  { key: "purchases", label: "Purchases" },
  { key: "customers", label: "Customers" },
  { key: "expenses", label: "Expenses" },
  { key: "reports", label: "Reports" },
  { key: "backup", label: "Backup" },
  { key: "settings", label: "Settings" }
];

const emptyBillingDraft: BillingDraft = {
  customerName: "",
  paymentMethod: "cash",
  amountPaid: 0,
  discountAmount: 0,
  notes: "",
  lines: [],
};

const emptyStockAdjustment: StockAdjustmentValues = {
  productId: 0,
  adjustmentType: "adjustment_in",
  quantity: 1,
  note: "",
};

function getErrorMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) {
    return error.message;
  }

  if (typeof error === "string" && error.trim()) {
    return error;
  }

  if (error && typeof error === "object") {
    const message = Reflect.get(error, "message");
    if (typeof message === "string" && message.trim()) {
      return message;
    }
  }

  return fallback;
}

function hasTauriRuntime() {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function App() {
  const [activeModule, setActiveModule] = useState<ModuleKey>("dashboard");
  const [shopProfile, setShopProfile] = useState<ShopProfile>(emptyShopProfile);
  const [isHydrating, setIsHydrating] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string>("");
  const [loadError, setLoadError] = useState<string>("");
  const [setupComplete, setSetupComplete] = useState(false);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));
  const [productForm, setProductForm] = useState<ProductFormValues>(emptyProductForm);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [categories, setCategories] = useState<ReferenceOption[]>([]);
  const [units, setUnits] = useState<ReferenceOption[]>([]);
  const [productMessage, setProductMessage] = useState("");
  const [productError, setProductError] = useState("");
  const [isProductSaving, setIsProductSaving] = useState(false);
  const [billingDraft, setBillingDraft] = useState<BillingDraft>(emptyBillingDraft);
  const [billingPreview, setBillingPreview] = useState<BillingPreview | null>(null);
  const [productSearch, setProductSearch] = useState("");
  const [invoiceMessage, setInvoiceMessage] = useState("");
  const [invoiceError, setInvoiceError] = useState("");
  const [recentInvoiceData, setRecentInvoiceData] = useState<InvoiceListItem[]>([]);
  const [allInvoices, setAllInvoices] = useState<InvoiceListItem[]>([]);
  const [isInvoiceSaving, setIsInvoiceSaving] = useState(false);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<number | null>(null);
  const [selectedInvoiceDetail, setSelectedInvoiceDetail] = useState<InvoiceDetail | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [isCancellingInvoice, setIsCancellingInvoice] = useState(false);
  const [documentMessage, setDocumentMessage] = useState("");
  const [sharedInvoicePath, setSharedInvoicePath] = useState("");
  const [isSharingInvoice, setIsSharingInvoice] = useState(false);
  const [expenseForm, setExpenseForm] = useState<ExpenseFormValues>(emptyExpenseForm);
  const [expenseRecords, setExpenseRecords] = useState<ExpenseRecord[]>([]);
  const [expenseMessage, setExpenseMessage] = useState("");
  const [expenseError, setExpenseError] = useState("");
  const [isExpenseSaving, setIsExpenseSaving] = useState(false);
  const [inventoryMovements, setInventoryMovements] = useState<InventoryMovementRecord[]>([]);
  const [stockAdjustment, setStockAdjustment] = useState<StockAdjustmentValues>(emptyStockAdjustment);
  const [adjustmentMessage, setAdjustmentMessage] = useState("");
  const [adjustmentError, setAdjustmentError] = useState("");
  const [isAdjustingStock, setIsAdjustingStock] = useState(false);
  const [dashboardSummary, setDashboardSummary] = useState<DashboardSummary | null>(null);
  const [reportSummary, setReportSummary] = useState<ReportSummary | null>(null);
  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [backupMessage, setBackupMessage] = useState("");
  const [backupError, setBackupError] = useState("");
  const [isCreatingBackup, setIsCreatingBackup] = useState(false);
  const [isRestoringBackup, setIsRestoringBackup] = useState<string | null>(null);
  const [settingsMessage, setSettingsMessage] = useState("");
  const [settingsError, setSettingsError] = useState("");
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const currentModule = moduleSummaries[activeModule];
  const maxRevenue = useMemo(() => Math.max(...trend.map((point) => point.revenue)), []);

  useEffect(() => {
    function syncOnlineState() {
      setIsOnline(navigator.onLine);
    }

    window.addEventListener("online", syncOnlineState);
    window.addEventListener("offline", syncOnlineState);

    return () => {
      window.removeEventListener("online", syncOnlineState);
      window.removeEventListener("offline", syncOnlineState);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function hydrateStore() {
      setIsHydrating(true);
      setLoadError("");

      try {
        const [profile, referenceData, storedProducts, storedInvoices, invoiceHistory, storedExpenses, movementHistory, summary, reports, backupHistory] = await Promise.all([
          getShopProfile(),
          getReferenceData(),
          listProducts(),
          listRecentInvoices(),
          listInvoices(),
          listExpenses(),
          listInventoryMovements(),
          getDashboardSummary(),
          getReportSummary(),
          listBackups(),
        ]);
        if (cancelled) {
          return;
        }

        startTransition(() => {
          if (profile) {
            setShopProfile(profile);
            setSetupComplete(true);
          } else {
            setShopProfile(emptyShopProfile);
            setSetupComplete(false);
          }
          setCategories(referenceData.categories);
          setUnits(referenceData.units);
          setProducts(storedProducts);
          setStockAdjustment((current) => ({
            ...current,
            productId: current.productId || storedProducts[0]?.id || 0,
          }));
          setRecentInvoiceData(storedInvoices);
          setAllInvoices(invoiceHistory);
          setExpenseRecords(storedExpenses);
          setInventoryMovements(movementHistory);
          setDashboardSummary(summary);
          setReportSummary(reports);
          setBackups(backupHistory);
        });
      } catch (error) {
        if (!cancelled) {
          setLoadError(getErrorMessage(error, "Unable to load local store setup."));
        }
      } finally {
        if (!cancelled) {
          setIsHydrating(false);
        }
      }
    }

    hydrateStore();

    return () => {
      cancelled = true;
    };
  }, []);

  async function refreshData() {
    const [referenceData, storedProducts, storedInvoices, invoiceHistory, storedExpenses, movementHistory, summary, reports, backupHistory] = await Promise.all([
      getReferenceData(),
      listProducts(),
      listRecentInvoices(),
      listInvoices(),
      listExpenses(),
      listInventoryMovements(),
      getDashboardSummary(),
      getReportSummary(),
      listBackups(),
    ]);
    startTransition(() => {
      setCategories(referenceData.categories);
      setUnits(referenceData.units);
      setProducts(storedProducts);
      setRecentInvoiceData(storedInvoices);
      setAllInvoices(invoiceHistory);
      setExpenseRecords(storedExpenses);
      setInventoryMovements(movementHistory);
      setDashboardSummary(summary);
      setReportSummary(reports);
      setBackups(backupHistory);
    });
  }

  useEffect(() => {
    let cancelled = false;

    async function hydrateInvoiceDetail() {
      if (!selectedInvoiceId) {
        setSelectedInvoiceDetail(null);
        return;
      }

      const detail = await getInvoiceDetail(selectedInvoiceId);
      if (!cancelled) {
        setSelectedInvoiceDetail(detail);
      }
    }

    hydrateInvoiceDetail();

    return () => {
      cancelled = true;
    };
  }, [selectedInvoiceId, allInvoices]);

  useEffect(() => {
    if (!selectedInvoiceId && allInvoices.length > 0) {
      setSelectedInvoiceId(allInvoices[0].id);
    }
  }, [allInvoices, selectedInvoiceId]);

  function updateShopProfile<Key extends keyof ShopProfile>(key: Key, value: ShopProfile[Key]) {
    setShopProfile((current) => ({
      ...current,
      [key]: value,
    }));
  }

  async function handleSetupSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSaving(true);
    setSaveMessage("");
    setLoadError("");

    try {
      await saveShopProfile(shopProfile);
      startTransition(() => {
        setSetupComplete(true);
        setActiveModule("dashboard");
        setSaveMessage("Shop setup saved locally. The app is ready for product and billing workflows.");
      });
    } catch (error) {
      setLoadError(getErrorMessage(error, "Unable to save shop setup."));
    } finally {
      setIsSaving(false);
    }
  }

  function updateProductForm<Key extends keyof ProductFormValues>(key: Key, value: ProductFormValues[Key]) {
    setProductForm((current) => ({
      ...current,
      [key]: value,
    }));
  }

  async function handleProductSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsProductSaving(true);
    setProductError("");
    setProductMessage("");

    try {
      await createProduct(productForm);
      await refreshData();
      startTransition(() => {
        setProductForm(emptyProductForm);
        setProductMessage("Product saved locally with opening stock and inventory history.");
        setActiveModule("products");
      });
    } catch (error) {
      setProductError(getErrorMessage(error, "Unable to save product."));
    } finally {
      setIsProductSaving(false);
    }
  }

  useEffect(() => {
    let cancelled = false;

    async function syncPreview() {
      if (billingDraft.lines.length === 0) {
        setBillingPreview(null);
        return;
      }

      const preview = await buildBillingPreview(billingDraft);
      if (!cancelled) {
        setBillingPreview(preview);
      }
    }

    syncPreview();

    return () => {
      cancelled = true;
    };
  }, [billingDraft]);

  function updateBillingDraft<Key extends keyof BillingDraft>(key: Key, value: BillingDraft[Key]) {
    setBillingDraft((current) => ({
      ...current,
      [key]: value,
    }));
  }

  function addProductToBill(productId: number) {
    setBillingDraft((current) => {
      const product = products.find((item) => item.id === productId);
      if (!product) {
        return current;
      }

      const existingLine = current.lines.find((line) => line.productId === productId);

      if (existingLine) {
        const nextQuantity = Math.min(existingLine.quantity + 1, product.currentStock);
        return {
          ...current,
          lines: current.lines.map((line) =>
            line.productId === productId ? { ...line, quantity: nextQuantity } : line,
          ),
        };
      }

      return {
        ...current,
        lines: [...current.lines, { productId, quantity: 1 }],
      };
    });
  }

  function updateLineQuantity(productId: number, quantity: number) {
    const product = products.find((item) => item.id === productId);
    const clampedQuantity = product ? Math.min(Math.max(1, quantity), product.currentStock) : Math.max(1, quantity);

    setBillingDraft((current) => ({
      ...current,
      lines: current.lines
        .map((line) => (line.productId === productId ? { ...line, quantity: clampedQuantity } : line))
        .filter((line) => line.quantity > 0),
    }));
  }

  function removeLine(productId: number) {
    setBillingDraft((current) => ({
      ...current,
      lines: current.lines.filter((line) => line.productId !== productId),
    }));
  }

  function openInvoice(invoiceId: number) {
    setSelectedInvoiceId(invoiceId);
    setActiveModule("invoices");
    setDocumentMessage("");
    setSharedInvoicePath("");
  }

  async function handleInvoiceSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setInvoiceError("");
    setInvoiceMessage("");
    setIsInvoiceSaving(true);

    if (billingDraft.lines.length === 0) {
      setInvoiceError("Add at least one product before saving an invoice.");
      setIsInvoiceSaving(false);
      return;
    }

    try {
      const result = await createInvoice(billingDraft);
      await refreshData();
      startTransition(() => {
        setBillingDraft(emptyBillingDraft);
        setBillingPreview(null);
        setInvoiceMessage(`Invoice ${result.invoiceNumber} saved locally and stock was updated.`);
        setActiveModule("billing");
      });
    } catch (error) {
      setInvoiceError(getErrorMessage(error, "Unable to save invoice."));
    } finally {
      setIsInvoiceSaving(false);
    }
  }

  function updateExpenseForm<Key extends keyof ExpenseFormValues>(key: Key, value: ExpenseFormValues[Key]) {
    setExpenseForm((current) => ({
      ...current,
      [key]: value,
    }));
  }

  async function handleExpenseSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsExpenseSaving(true);
    setExpenseError("");
    setExpenseMessage("");

    if (expenseForm.amount <= 0) {
      setExpenseError("Enter an expense amount greater than zero.");
      setIsExpenseSaving(false);
      return;
    }

    try {
      await createExpense(expenseForm);
      await refreshData();
      startTransition(() => {
        setExpenseForm({
          ...emptyExpenseForm,
          expenseDate: new Date().toISOString().slice(0, 10),
        });
        setExpenseMessage("Expense saved locally and included in business totals.");
        setActiveModule("expenses");
      });
    } catch (error) {
      setExpenseError(getErrorMessage(error, "Unable to save expense."));
    } finally {
      setIsExpenseSaving(false);
    }
  }

  function updateStockAdjustment<Key extends keyof StockAdjustmentValues>(key: Key, value: StockAdjustmentValues[Key]) {
    setStockAdjustment((current) => ({
      ...current,
      [key]: value,
    }));
  }

  async function handleStockAdjustmentSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAdjustmentError("");
    setAdjustmentMessage("");
    setIsAdjustingStock(true);

    try {
      await adjustProductStock(stockAdjustment);
      await refreshData();
      setAdjustmentMessage("Stock adjusted locally and inventory movement recorded.");
      setStockAdjustment((current) => ({
        ...emptyStockAdjustment,
        productId: current.productId,
      }));
    } catch (error) {
      setAdjustmentError(getErrorMessage(error, "Unable to adjust stock."));
    } finally {
      setIsAdjustingStock(false);
    }
  }

  async function handleCancelSelectedInvoice() {
    if (!selectedInvoiceDetail) {
      return;
    }

    setInvoiceError("");
    setInvoiceMessage("");
    setIsCancellingInvoice(true);

    try {
      await cancelInvoice(selectedInvoiceDetail.id, cancelReason);
      await refreshData();
      setInvoiceMessage(`Invoice ${selectedInvoiceDetail.invoiceNumber} was cancelled and stock was restored.`);
      setCancelReason("");
      setSelectedInvoiceId(null);
    } catch (error) {
      setInvoiceError(getErrorMessage(error, "Unable to cancel invoice."));
    } finally {
      setIsCancellingInvoice(false);
    }
  }

  function downloadInvoiceDocument() {
    void handleInvoicePdfAction("download");
  }

  function printInvoiceDocument() {
    void handleInvoicePdfAction("print");
  }

  async function shareInvoiceDocument() {
    if (!selectedInvoiceDetail) {
      return;
    }

    setInvoiceError("");
    setDocumentMessage("");
    setIsSharingInvoice(true);

    try {
      const pdfBytes = await buildInvoicePdf(selectedInvoiceDetail, shopProfile);
      const fileName = `${selectedInvoiceDetail.invoiceNumber}.pdf`;

      if (hasTauriRuntime()) {
        const filePath = await invoke<string>("open_invoice_share_picker", {
          fileName,
          bytes: Array.from(pdfBytes),
        });
        setSharedInvoicePath(filePath);
        return;
      }

      void handleInvoicePdfAction("share");
    } catch (error) {
      setInvoiceError(getErrorMessage(error, "Unable to open the share sheet."));
    } finally {
      setIsSharingInvoice(false);
    }
  }

  async function handleInvoicePdfAction(mode: "download" | "print" | "share") {
    if (!selectedInvoiceDetail) {
      return;
    }

    try {
      setInvoiceError("");
      setDocumentMessage("");
      const pdfBytes = await buildInvoicePdf(selectedInvoiceDetail, shopProfile);
      const pdfBuffer = pdfBytes.buffer.slice(
        pdfBytes.byteOffset,
        pdfBytes.byteOffset + pdfBytes.byteLength,
      ) as ArrayBuffer;
      const fileName = `${selectedInvoiceDetail.invoiceNumber}.pdf`;

      if (hasTauriRuntime()) {
        if (mode === "download") {
          const filePath = await save({
            defaultPath: fileName,
            filters: [{ name: "PDF", extensions: ["pdf"] }],
          });

          if (!filePath) {
            return;
          }

          await invoke("save_invoice_pdf_to_path", {
            filePath,
            bytes: Array.from(pdfBytes),
          });
          setSharedInvoicePath(filePath);
          setDocumentMessage(`PDF saved to ${filePath}.`);
          return;
        }

        const filePath = await invoke<string>("save_invoice_pdf_temp", {
          fileName,
          bytes: Array.from(pdfBytes),
        });
        setSharedInvoicePath(filePath);

        if (mode === "print") {
          await openPath(filePath);
          setDocumentMessage(`Invoice opened from ${filePath}. Use the print option there and choose your POS printer.`);
          return;
        }

        if (mode === "share") {
          await openPath(filePath);
          setDocumentMessage(`Invoice PDF opened from ${filePath}. Share it from the app that opens.`);
          return;
        }
      }

      const blob = new Blob([pdfBuffer], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);

      if (mode === "print") {
        const iframe = document.createElement("iframe");
        iframe.style.position = "fixed";
        iframe.style.right = "0";
        iframe.style.bottom = "0";
        iframe.style.width = "0";
        iframe.style.height = "0";
        iframe.style.border = "0";
        iframe.src = url;
        document.body.appendChild(iframe);
        iframe.onload = () => {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
          setTimeout(() => {
            URL.revokeObjectURL(url);
            document.body.removeChild(iframe);
          }, 1500);
        };
        setDocumentMessage("PDF print flow opened. Choose your printer from the system dialog.");
        return;
      }

      if (mode === "share" && navigator.share) {
        const file = new File([pdfBuffer], fileName, { type: "application/pdf" });
        await navigator.share({
          title: selectedInvoiceDetail.invoiceNumber,
          text: buildInvoiceShareText(selectedInvoiceDetail, shopProfile),
          files: [file],
        });
        setDocumentMessage("PDF shared successfully.");
        return;
      }

      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setDocumentMessage("PDF downloaded to your browser's default download folder.");
    } catch (error) {
      setInvoiceError(getErrorMessage(error, `Unable to ${mode} invoice PDF.`));
    }
  }

  async function handleSaveSettings(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSettingsError("");
    setSettingsMessage("");
    setIsSavingSettings(true);

    if (!shopProfile.name.trim()) {
      setSettingsError("Shop name is required.");
      setIsSavingSettings(false);
      return;
    }

    try {
      await saveShopProfile(shopProfile);
      await refreshData();
      setSettingsMessage("Shop settings saved locally.");
    } catch (error) {
      setSettingsError(getErrorMessage(error, "Unable to save settings."));
    } finally {
      setIsSavingSettings(false);
    }
  }

  async function handleCreateBackup() {
    setIsCreatingBackup(true);
    setBackupError("");
    setBackupMessage("");

    try {
      const backup = await createBackup();
      await refreshData();
      setBackupMessage(`Backup created: ${backup.fileName}`);
    } catch (error) {
      setBackupError(getErrorMessage(error, "Unable to create backup."));
    } finally {
      setIsCreatingBackup(false);
    }
  }

  async function handleRestoreBackup(fileName: string) {
    setIsRestoringBackup(fileName);
    setBackupError("");
    setBackupMessage("");

    try {
      await restoreBackup(fileName);
      await refreshData();
      setBackupMessage(`Backup restored from ${fileName}. Restart the app if any screen still shows old values.`);
    } catch (error) {
      setBackupError(getErrorMessage(error, "Unable to restore backup."));
    } finally {
      setIsRestoringBackup(null);
    }
  }

  const sellableProducts = useMemo(() => products.filter((product) => product.currentStock > 0), [products]);
  const filteredSellableProducts = useMemo(() => {
    const query = productSearch.trim().toLowerCase();
    if (!query) {
      return sellableProducts;
    }

    return sellableProducts.filter((product) =>
      [product.name, product.sku, product.barcode, product.categoryName]
        .filter(Boolean)
        .some((value) => value.toLowerCase().includes(query)),
    );
  }, [productSearch, sellableProducts]);
  const dashboardKpis = useMemo(
    () =>
      dashboardSummary
        ? [
            { label: "Revenue", value: formatCurrency(dashboardSummary.monthlyRevenue, shopProfile.currencyCode), insight: `${dashboardSummary.invoiceCount} saved invoices` },
            { label: "Expenses", value: formatCurrency(dashboardSummary.monthlyExpenses, shopProfile.currencyCode), insight: "Operating costs recorded locally" },
            { label: "Average Order", value: formatCurrency(dashboardSummary.averageOrderValue, shopProfile.currencyCode), insight: "Based on saved invoices" },
            { label: "Low Stock", value: dashboardSummary.lowStockCount.toString(), insight: "Products at or below reorder level" },
          ]
        : kpis,
    [dashboardSummary, shopProfile.currencyCode],
  );

  if (isHydrating) {
    return (
      <div className="center-stage">
        <div className="loading-card">
          <p className="eyebrow">Preparing Offline Store</p>
          <h1>Loading Fire Retail Desk</h1>
          <p className="muted">Opening the local database, applying migrations, and checking whether the shop is already configured.</p>
        </div>
      </div>
    );
  }

  if (!setupComplete) {
    return (
      <div className="setup-shell">
        <section className="setup-hero">
          <div>
            <p className="eyebrow">First Run Setup</p>
            <h1>Configure the store once, then run fully offline</h1>
            <p className="hero-copy">
              This setup saves the business profile locally so invoices, stock, expenses, and reports can work on any supported desktop OS.
            </p>
          </div>
          <div className="hero-badge">
            <span className="hero-badge-label">What this unlocks</span>
            <strong>Billing, inventory, expenses, analytics, and invoice numbering</strong>
          </div>
        </section>

        <form className="setup-grid" onSubmit={handleSetupSubmit}>
          <article className="setup-card">
            <p className="eyebrow">Shop Details</p>
            <div className="field-grid">
              <label className="field">
                <span>Shop name</span>
                <input
                  required
                  value={shopProfile.name}
                  onChange={(event) => updateShopProfile("name", event.target.value)}
                  placeholder="Sunrise General Store"
                />
              </label>
              <label className="field">
                <span>Phone</span>
                <input
                  value={shopProfile.phone}
                  onChange={(event) => updateShopProfile("phone", event.target.value)}
                  placeholder="+91 98765 43210"
                />
              </label>
              <label className="field field-span-2">
                <span>Address line 1</span>
                <input
                  value={shopProfile.addressLine1}
                  onChange={(event) => updateShopProfile("addressLine1", event.target.value)}
                  placeholder="Main market road"
                />
              </label>
              <label className="field field-span-2">
                <span>Address line 2</span>
                <input
                  value={shopProfile.addressLine2}
                  onChange={(event) => updateShopProfile("addressLine2", event.target.value)}
                  placeholder="Near bus stand"
                />
              </label>
              <label className="field">
                <span>City</span>
                <input value={shopProfile.city} onChange={(event) => updateShopProfile("city", event.target.value)} />
              </label>
              <label className="field">
                <span>State</span>
                <input value={shopProfile.state} onChange={(event) => updateShopProfile("state", event.target.value)} />
              </label>
              <label className="field">
                <span>Postal code</span>
                <input
                  value={shopProfile.postalCode}
                  onChange={(event) => updateShopProfile("postalCode", event.target.value)}
                />
              </label>
              <label className="field">
                <span>Country</span>
                <input value={shopProfile.country} onChange={(event) => updateShopProfile("country", event.target.value)} />
              </label>
              <label className="field field-span-2">
                <span>Email</span>
                <input
                  type="email"
                  value={shopProfile.email}
                  onChange={(event) => updateShopProfile("email", event.target.value)}
                  placeholder="owner@shop.com"
                />
              </label>
            </div>
          </article>

          <article className="setup-card">
            <p className="eyebrow">Billing Defaults</p>
            <div className="field-grid">
              <label className="field">
                <span>Currency</span>
                <select
                  value={shopProfile.currencyCode}
                  onChange={(event) => updateShopProfile("currencyCode", event.target.value)}
                >
                  <option value="INR">INR</option>
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                  <option value="GBP">GBP</option>
                </select>
              </label>
              <label className="field">
                <span>Invoice prefix</span>
                <input
                  value={shopProfile.invoicePrefix}
                  onChange={(event) => updateShopProfile("invoicePrefix", event.target.value)}
                  placeholder="INV"
                />
              </label>
              <label className="field field-checkbox">
                <span>Enable tax</span>
                <input
                  type="checkbox"
                  checked={shopProfile.taxEnabled}
                  onChange={(event) => updateShopProfile("taxEnabled", event.target.checked)}
                />
              </label>
              <label className="field">
                <span>Tax label</span>
                <input
                  value={shopProfile.taxLabel}
                  onChange={(event) => updateShopProfile("taxLabel", event.target.value)}
                  placeholder="GST"
                  disabled={!shopProfile.taxEnabled}
                />
              </label>
              <label className="field">
                <span>Tax rate (%)</span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={shopProfile.taxRate}
                  onChange={(event) => updateShopProfile("taxRate", Number(event.target.value))}
                  disabled={!shopProfile.taxEnabled}
                />
              </label>
              <label className="field field-span-2">
                <span>Invoice footer</span>
                <textarea
                  rows={4}
                  value={shopProfile.invoiceFooter}
                  onChange={(event) => updateShopProfile("invoiceFooter", event.target.value)}
                />
              </label>
            </div>
          </article>

          <article className="setup-card setup-preview">
            <p className="eyebrow">Preview</p>
            <h2>{shopProfile.name || "Your store name will appear here"}</h2>
            <div className="preview-stack">
              <div className="preview-row">
                <span>Invoice numbering</span>
                <strong>{`${shopProfile.invoicePrefix || "INV"}-0001`}</strong>
              </div>
              <div className="preview-row">
                <span>Tax mode</span>
                <strong>{shopProfile.taxEnabled ? `${shopProfile.taxLabel || "GST"} ${shopProfile.taxRate}%` : "Disabled"}</strong>
              </div>
              <div className="preview-row">
                <span>Runs offline</span>
                <strong>Saved locally on this device</strong>
              </div>
            </div>

            {loadError ? <p className="error-text">{loadError}</p> : null}

            <div className="setup-actions">
              <button className="primary-button" disabled={isSaving} type="submit">
                {isSaving ? "Saving setup..." : "Save and continue"}
              </button>
              <p className="muted">Next we’ll test with products, inventory, invoices, and expenses against the local database.</p>
            </div>
          </article>
        </form>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-block">
          <div className="brand-mark">F</div>
          <div>
            <p className="eyebrow">Offline Retail Suite</p>
            <h1>Fire Retail Desk</h1>
          </div>
        </div>

        <nav className="nav-list" aria-label="Primary">
          {modules.map((module) => (
            <button
              key={module.key}
              className={`nav-button ${activeModule === module.key ? "active" : ""}`}
              onClick={() => setActiveModule(module.key)}
              type="button"
            >
              {module.label}
            </button>
          ))}
        </nav>

        <section className="sidebar-card">
          <p className="eyebrow">Shop Profile</p>
          <h2>{shopProfile.name}</h2>
          <p className="muted">
            {shopProfile.city || "City not set"}
            {shopProfile.state ? `, ${shopProfile.state}` : ""}
          </p>
        </section>

        <section className="sidebar-card warm">
          <p className="eyebrow">Offline Mode</p>
          <h2>{shopProfile.currencyCode} billing ready</h2>
          <p className="muted">SQLite-backed local storage for Windows, macOS, and Linux.</p>
          <div className={`network-indicator ${isOnline ? "online" : "offline"}`}>
            <span className="network-led" aria-hidden="true" />
            <span>{isOnline ? "Internet connected" : "No internet connection"}</span>
          </div>
        </section>
      </aside>

      <main className="content">
        <header className="hero">
          <div>
            <p className="eyebrow">MVP Product Foundation</p>
            <h2>{currentModule.title}</h2>
            <p className="hero-copy">{currentModule.description}</p>
            {saveMessage ? <p className="success-note">{saveMessage}</p> : null}
          </div>
          <div className="hero-actions">
            <div className="hero-badge">
              <span className="hero-badge-label">Current focus</span>
              <strong>{currentModule.goals[0]}</strong>
            </div>
            <div className="hero-badge">
              <span className="hero-badge-label">Shop defaults</span>
              <strong>{`${shopProfile.invoicePrefix}-XXXX • ${shopProfile.taxEnabled ? shopProfile.taxLabel : "No tax"}`}</strong>
            </div>
          </div>
        </header>

        {activeModule === "products" ? (
          <>
            <section className="layout-grid products-grid">
              <article className="panel">
                <div className="panel-header">
                  <div>
                    <p className="eyebrow">Add Product</p>
                    <h3>Create catalog item</h3>
                  </div>
                </div>
                <form className="field-grid" onSubmit={handleProductSubmit}>
                  <label className="field field-span-2">
                    <span>Product name</span>
                    <input
                      required
                      value={productForm.name}
                      onChange={(event) => updateProductForm("name", event.target.value)}
                      placeholder="Sunflower Oil 5L"
                    />
                  </label>
                  <label className="field">
                    <span>SKU</span>
                    <input value={productForm.sku} onChange={(event) => updateProductForm("sku", event.target.value)} />
                  </label>
                  <label className="field">
                    <span>Barcode</span>
                    <input value={productForm.barcode} onChange={(event) => updateProductForm("barcode", event.target.value)} />
                  </label>
                  <label className="field">
                    <span>Category</span>
                    <select
                      value={productForm.categoryId}
                      onChange={(event) => updateProductForm("categoryId", event.target.value ? Number(event.target.value) : "")}
                    >
                      <option value="">Select category</option>
                      {categories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    <span>Unit</span>
                    <select
                      value={productForm.unitId}
                      onChange={(event) => updateProductForm("unitId", event.target.value ? Number(event.target.value) : "")}
                    >
                      <option value="">Select unit</option>
                      {units.map((unit) => (
                        <option key={unit.id} value={unit.id}>
                          {unit.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    <span>Purchase price</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={productForm.purchasePrice}
                      onChange={(event) => updateProductForm("purchasePrice", Number(event.target.value))}
                    />
                  </label>
                  <label className="field">
                    <span>Selling price</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={productForm.sellingPrice}
                      onChange={(event) => updateProductForm("sellingPrice", Number(event.target.value))}
                    />
                  </label>
                  <label className="field">
                    <span>Opening stock</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={productForm.openingStock}
                      onChange={(event) => updateProductForm("openingStock", Number(event.target.value))}
                    />
                  </label>
                  <label className="field">
                    <span>Reorder level</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={productForm.reorderLevel}
                      onChange={(event) => updateProductForm("reorderLevel", Number(event.target.value))}
                    />
                  </label>
                  <label className="field field-span-2">
                    <span>Notes</span>
                    <textarea rows={3} value={productForm.notes} onChange={(event) => updateProductForm("notes", event.target.value)} />
                  </label>
                  {productError ? <p className="error-text field-span-2">{productError}</p> : null}
                  {productMessage ? <p className="success-note field-span-2">{productMessage}</p> : null}
                  <div className="field-span-2">
                    <button className="primary-button" disabled={isProductSaving} type="submit">
                      {isProductSaving ? "Saving product..." : "Save product"}
                    </button>
                  </div>
                </form>
              </article>

              <article className="panel panel-wide">
                <div className="panel-header">
                  <div>
                    <p className="eyebrow">Product List</p>
                    <h3>Catalog ready for billing</h3>
                  </div>
                  <span className="chip">{products.length} items</span>
                </div>
                <div className="table-list">
                  <div className="table-row table-head">
                    <span>Product</span>
                    <span>Category</span>
                    <span>Prices</span>
                    <span>Stock</span>
                  </div>
                  {products.length === 0 ? (
                    <div className="empty-state">
                      <strong>No products yet</strong>
                      <p className="muted">Add the first item with opening stock so billing and inventory workflows have real data to use.</p>
                    </div>
                  ) : (
                    products.map((product) => (
                      <div key={product.id} className="table-row">
                        <div>
                          <strong>{product.name}</strong>
                          <p className="muted">
                            {product.sku || "No SKU"}
                            {product.barcode ? ` • ${product.barcode}` : ""}
                          </p>
                        </div>
                        <div>
                          <strong>{product.categoryName}</strong>
                          <p className="muted">{product.unitName}</p>
                        </div>
                        <div>
                          <strong>Buy {product.purchasePrice.toFixed(2)}</strong>
                          <p className="muted">Sell {product.sellingPrice.toFixed(2)}</p>
                        </div>
                        <div className="right-align">
                          <strong>{product.currentStock}</strong>
                          <p className="muted">Reorder at {product.reorderLevel}</p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </article>
            </section>
          </>
        ) : activeModule === "billing" ? (
          <>
            <section className="module-summary-panel">
              <article className="module-summary-card">
                <p className="eyebrow">Billing Status</p>
                <div className="pill-list">
                  <span className="pill">{billingDraft.lines.length} items in cart</span>
                  <span className="pill">{sellableProducts.length} sellable products</span>
                  <span className="pill accent">{recentInvoiceData.length} recent invoices</span>
                </div>
              </article>
              <article className="module-summary-card">
                <p className="eyebrow">Workflow</p>
                <div className="pill-list">
                  <span className="pill accent">Select products</span>
                  <span className="pill accent">Capture payment</span>
                  <span className="pill accent">Deduct stock</span>
                </div>
              </article>
            </section>

            <section className="layout-grid billing-grid">
              <article className="panel">
                <div className="panel-header">
                  <div>
                    <p className="eyebrow">Product Picker</p>
                    <h3>Search and add items</h3>
                  </div>
                  <span className="chip">{filteredSellableProducts.length} found</span>
                </div>
                <div className="picker-tools">
                  <input
                    value={productSearch}
                    onChange={(event) => setProductSearch(event.target.value)}
                    placeholder="Search by name, SKU, barcode, or category"
                  />
                </div>
                <div className="table-list">
                  <div className="table-row table-head picker-table">
                    <span>Product</span>
                    <span>Code</span>
                    <span>Stock</span>
                    <span>Price</span>
                    <span>Action</span>
                  </div>
                  {sellableProducts.length === 0 ? (
                    <div className="empty-state">
                      <strong>No stock available</strong>
                      <p className="muted">Add products with opening stock before billing.</p>
                    </div>
                  ) : filteredSellableProducts.length === 0 ? (
                    <div className="empty-state">
                      <strong>No matching products</strong>
                      <p className="muted">Try product name, SKU, barcode, or category.</p>
                    </div>
                  ) : (
                    filteredSellableProducts.map((product) => (
                      <div key={product.id} className="table-row picker-table picker-row">
                        <div>
                          <strong>{product.name}</strong>
                          <p className="muted">
                            {product.categoryName} • {product.unitName}
                          </p>
                        </div>
                        <div>
                          <strong>{product.sku || "No SKU"}</strong>
                          <p className="muted">{product.barcode || "No barcode"}</p>
                        </div>
                        <div>
                          <strong>{product.currentStock}</strong>
                          <p className="muted">Reorder {product.reorderLevel}</p>
                        </div>
                        <div>
                          <strong>{formatCurrency(product.sellingPrice, shopProfile.currencyCode)}</strong>
                          <p className="muted">Buy {formatCurrency(product.purchasePrice, shopProfile.currencyCode)}</p>
                        </div>
                        <div className="right-align">
                          <button className="ghost-button add-button" onClick={() => addProductToBill(product.id)} type="button">
                            Add
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </article>

              <article className="panel panel-wide">
                <div className="panel-header">
                  <div>
                    <p className="eyebrow">Billing Desk</p>
                    <h3>Create invoice</h3>
                  </div>
                </div>

                <form className="billing-form" onSubmit={handleInvoiceSubmit}>
                  <div className="field-grid">
                    <div className="field field-info">
                      <span>Customer</span>
                      <div className="info-card">
                        Walk-in billing by default. Customer name is optional and can be added later if needed.
                      </div>
                    </div>
                    <label className="field">
                      <span>Payment method</span>
                      <select
                        value={billingDraft.paymentMethod}
                        onChange={(event) => updateBillingDraft("paymentMethod", event.target.value as PaymentMethod)}
                      >
                        <option value="cash">Cash</option>
                        <option value="card">Card</option>
                        <option value="upi">UPI</option>
                        <option value="bank_transfer">Bank transfer</option>
                      </select>
                    </label>
                    <label className="field">
                      <span>Discount amount</span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={billingDraft.discountAmount}
                        onChange={(event) => updateBillingDraft("discountAmount", Number(event.target.value))}
                      />
                    </label>
                    <label className="field">
                      <span>Amount paid</span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={billingDraft.amountPaid}
                        onChange={(event) => updateBillingDraft("amountPaid", Number(event.target.value))}
                      />
                    </label>
                    <label className="field field-span-2">
                      <span>Notes</span>
                      <textarea rows={2} value={billingDraft.notes} onChange={(event) => updateBillingDraft("notes", event.target.value)} />
                    </label>
                  </div>

                  <div className="table-list">
                    <div className="table-row table-head billing-head">
                      <span>Item</span>
                      <span>Qty</span>
                      <span>Total</span>
                      <span>Action</span>
                    </div>
                    {billingPreview?.lines.length ? (
                      billingPreview.lines.map((line) => (
                        <div key={line.productId} className="table-row billing-row">
                          <div>
                            <strong>{line.productName}</strong>
                            <p className="muted">{formatCurrency(line.unitPrice, shopProfile.currencyCode)} each</p>
                          </div>
                          <div>
                            <input
                              type="number"
                              min="1"
                              step="1"
                              value={line.quantity}
                              onChange={(event) => updateLineQuantity(line.productId, Number(event.target.value))}
                            />
                          </div>
                          <div>
                            <strong>{formatCurrency(line.lineTotal, shopProfile.currencyCode)}</strong>
                            <p className="muted">Stock after: {line.stockAfterSale}</p>
                          </div>
                          <div className="right-align">
                            <button className="ghost-button" onClick={() => removeLine(line.productId)} type="button">
                              Remove
                            </button>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="empty-state">
                        <strong>Cart is empty</strong>
                        <p className="muted">Choose a product from the left to start the bill.</p>
                      </div>
                    )}
                  </div>

                  <div className="billing-footer">
                    <div className="billing-summary">
                      <div className="preview-row">
                        <span>Subtotal</span>
                        <strong>{formatCurrency(billingPreview?.subtotal ?? 0, shopProfile.currencyCode)}</strong>
                      </div>
                      <div className="preview-row">
                        <span>Discount</span>
                        <strong>{formatCurrency(billingPreview?.discountAmount ?? 0, shopProfile.currencyCode)}</strong>
                      </div>
                      <div className="preview-row">
                        <span>Total</span>
                        <strong>{formatCurrency(billingPreview?.totalAmount ?? 0, shopProfile.currencyCode)}</strong>
                      </div>
                      <div className="preview-row">
                        <span>Due</span>
                        <strong>{formatCurrency(billingPreview?.amountDue ?? 0, shopProfile.currencyCode)}</strong>
                      </div>
                    </div>
                    <div className="billing-actions">
                      {invoiceError ? <p className="error-text">{invoiceError}</p> : null}
                      {invoiceMessage ? <p className="success-note">{invoiceMessage}</p> : null}
                      <button className="primary-button" disabled={isInvoiceSaving} type="submit">
                        {isInvoiceSaving ? "Saving invoice..." : "Save invoice"}
                      </button>
                    </div>
                  </div>
                </form>
              </article>
            </section>

            <section className="layout-grid">
              <article className="panel">
                <div className="panel-header">
                  <div>
                    <p className="eyebrow">Recent Invoices</p>
                    <h3>Latest saved bills</h3>
                  </div>
                </div>
                <div className="stack-list">
                  {recentInvoiceData.length === 0 ? (
                    <div className="empty-state">
                      <strong>No invoices yet</strong>
                      <p className="muted">Save the first invoice to see it here.</p>
                    </div>
                  ) : (
                    recentInvoiceData.map((invoice) => (
                      <button key={invoice.invoiceNumber} className="list-row clickable-row" onClick={() => openInvoice(invoice.id)} type="button">
                        <div>
                          <strong>{invoice.invoiceNumber}</strong>
                          <p className="muted">{invoice.customerName}</p>
                        </div>
                        <div className="right-align">
                          <strong>{formatCurrency(invoice.totalAmount, shopProfile.currencyCode)}</strong>
                          <p className="muted">{invoice.paymentStatus}</p>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </article>
            </section>
          </>
        ) : activeModule === "invoices" ? (
          <>
            <section className="module-summary-panel">
              <article className="module-summary-card">
                <p className="eyebrow">Invoice History</p>
                <div className="pill-list">
                  <span className="pill">{allInvoices.length} invoices saved</span>
                  <span className="pill">{allInvoices.filter((invoice) => invoice.paymentStatus !== "paid").length} pending collections</span>
                </div>
              </article>
            </section>
            <section className="layout-grid invoice-layout">
              <article className="panel">
                <div className="panel-header">
                  <div>
                    <p className="eyebrow">Invoice Document</p>
                    <h3>View, download, print, and share</h3>
                  </div>
                </div>
                {!selectedInvoiceDetail ? (
                  <div className="empty-state">
                    <strong>No invoice selected</strong>
                    <p className="muted">Choose an invoice from the history below to load it here.</p>
                  </div>
                ) : (
                  <div className="detail-stack">
                    <div className="invoice-actions">
                      <button className="ghost-button" onClick={downloadInvoiceDocument} type="button">
                        Download
                      </button>
                      <button className="ghost-button" onClick={printInvoiceDocument} type="button">
                        Print
                      </button>
                      <button className="ghost-button" disabled={isSharingInvoice} onClick={shareInvoiceDocument} type="button">
                        {isSharingInvoice ? "Opening share..." : "Share"}
                      </button>
                    </div>
                    {documentMessage ? <p className="success-note">{documentMessage}</p> : null}
                    <article className="invoice-sheet">
                      <div className="invoice-sheet-header">
                        <div>
                          <h3>{shopProfile.name}</h3>
                          <p className="muted">
                            {[shopProfile.addressLine1, shopProfile.addressLine2, shopProfile.city, shopProfile.state].filter(Boolean).join(", ")}
                          </p>
                        </div>
                        <div className="right-align">
                          <strong>{selectedInvoiceDetail.invoiceNumber}</strong>
                          <p className="muted">{new Date(selectedInvoiceDetail.invoiceDate).toLocaleString()}</p>
                        </div>
                      </div>
                      <div className="invoice-sheet-meta">
                        <div>
                          <p className="eyebrow">Bill To</p>
                          <strong>{selectedInvoiceDetail.customerName}</strong>
                        </div>
                        <div className="right-align">
                          <p className="eyebrow">Status</p>
                          <strong>{selectedInvoiceDetail.paymentStatus}</strong>
                        </div>
                      </div>
                      <div className="invoice-sheet-lines">
                        <div className="invoice-sheet-line invoice-sheet-line-head">
                          <span>Item</span>
                          <span>Qty</span>
                          <span>Rate</span>
                          <span>Total</span>
                        </div>
                        {selectedInvoiceDetail.items.map((item) => (
                          <div key={`sheet-${item.id}`} className="invoice-sheet-line">
                            <span>{item.productName}</span>
                            <span>{item.quantity}</span>
                            <span>{formatCurrency(item.unitPrice, shopProfile.currencyCode)}</span>
                            <span>{formatCurrency(item.lineTotal, shopProfile.currencyCode)}</span>
                          </div>
                        ))}
                      </div>
                      <div className="invoice-sheet-totals">
                        <div className="preview-row">
                          <span>Subtotal</span>
                          <strong>{formatCurrency(selectedInvoiceDetail.subtotal, shopProfile.currencyCode)}</strong>
                        </div>
                        <div className="preview-row">
                          <span>Discount</span>
                          <strong>{formatCurrency(selectedInvoiceDetail.discountAmount, shopProfile.currencyCode)}</strong>
                        </div>
                        <div className="preview-row">
                          <span>Total</span>
                          <strong>{formatCurrency(selectedInvoiceDetail.totalAmount, shopProfile.currencyCode)}</strong>
                        </div>
                        <div className="preview-row">
                          <span>Paid</span>
                          <strong>{formatCurrency(selectedInvoiceDetail.amountPaid, shopProfile.currencyCode)}</strong>
                        </div>
                        <div className="preview-row">
                          <span>Due</span>
                          <strong>{formatCurrency(selectedInvoiceDetail.amountDue, shopProfile.currencyCode)}</strong>
                        </div>
                      </div>
                    </article>
                    {selectedInvoiceDetail.paymentStatus !== "cancelled" ? (
                      <div className="field-grid">
                        <label className="field field-span-2">
                          <span>Cancellation reason</span>
                          <textarea rows={3} value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} />
                        </label>
                        <div className="field-span-2">
                          <button className="ghost-button destructive" disabled={isCancellingInvoice} onClick={handleCancelSelectedInvoice} type="button">
                            {isCancellingInvoice ? "Cancelling..." : "Cancel invoice and restore stock"}
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                )}
              </article>
              <article className="panel">
                <div className="panel-header">
                  <div>
                    <p className="eyebrow">Invoices</p>
                    <h3>Saved invoice history</h3>
                  </div>
                </div>
                <div className="table-list">
                  <div className="table-row table-head invoice-table">
                    <span>Invoice</span>
                    <span>Customer</span>
                    <span>Status</span>
                    <span>Total</span>
                    <span>Due</span>
                    <span>Open</span>
                  </div>
                  {allInvoices.length === 0 ? (
                    <div className="empty-state">
                      <strong>No invoices yet</strong>
                      <p className="muted">Bills saved from the Billing module will appear here.</p>
                    </div>
                  ) : (
                    allInvoices.map((invoice) => (
                      <div key={invoice.id} className={`table-row invoice-table ${selectedInvoiceId === invoice.id ? "selected-row" : ""}`}>
                        <div>
                          <strong>{invoice.invoiceNumber}</strong>
                          <p className="muted">{new Date(invoice.invoiceDate).toLocaleString()}</p>
                        </div>
                        <div>
                          <strong>{invoice.customerName}</strong>
                        </div>
                        <div>
                          <span className={`status-pill ${invoice.paymentStatus !== "paid" ? "warning" : ""}`}>{invoice.paymentStatus}</span>
                        </div>
                        <div>
                          <strong>{formatCurrency(invoice.totalAmount, shopProfile.currencyCode)}</strong>
                        </div>
                        <div>
                          <strong>{formatCurrency(invoice.amountDue, shopProfile.currencyCode)}</strong>
                        </div>
                        <div className="right-align">
                          <button className="ghost-button add-button" onClick={() => openInvoice(invoice.id)} type="button">
                            View
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </article>
            </section>
          </>
        ) : activeModule === "inventory" ? (
          <>
            <section className="module-summary-panel">
              <article className="module-summary-card">
                <p className="eyebrow">Inventory Snapshot</p>
                <div className="pill-list">
                  <span className="pill">{products.length} active products</span>
                  <span className="pill">{inventoryMovements.length} recent movements</span>
                  <span className="pill accent">{products.filter((product) => product.currentStock <= product.reorderLevel).length} low stock</span>
                </div>
              </article>
            </section>
            <section className="layout-grid">
              <article className="panel">
                <div className="panel-header">
                  <div>
                    <p className="eyebrow">Low Stock</p>
                    <h3>Reorder candidates</h3>
                  </div>
                </div>
                <div className="stack-list">
                  {products.filter((product) => product.currentStock <= product.reorderLevel).length === 0 ? (
                    <div className="empty-state">
                      <strong>No low-stock items</strong>
                      <p className="muted">Products at or below reorder level will appear here.</p>
                    </div>
                  ) : (
                    products
                      .filter((product) => product.currentStock <= product.reorderLevel)
                      .map((product) => (
                        <div key={product.id} className="list-row">
                          <div>
                            <strong>{product.name}</strong>
                            <p className="muted">Reorder at {product.reorderLevel}</p>
                          </div>
                          <span className="status-pill warning">{product.currentStock} left</span>
                        </div>
                      ))
                  )}
                </div>
              </article>
              <article className="panel panel-wide">
                <div className="panel-header">
                  <div>
                    <p className="eyebrow">Movement Ledger</p>
                    <h3>Recent stock changes</h3>
                  </div>
                </div>
                <div className="table-list">
                  <div className="table-row table-head movement-table">
                    <span>Product</span>
                    <span>Movement</span>
                    <span>Qty</span>
                    <span>Before</span>
                    <span>After</span>
                  </div>
                  {inventoryMovements.length === 0 ? (
                    <div className="empty-state">
                      <strong>No stock movements yet</strong>
                      <p className="muted">Opening stock and sales will create entries here.</p>
                    </div>
                  ) : (
                    inventoryMovements.map((movement) => (
                      <div key={movement.id} className="table-row movement-table">
                        <div>
                          <strong>{movement.productName}</strong>
                          <p className="muted">{new Date(movement.createdAt).toLocaleString()}</p>
                        </div>
                        <div>
                          <strong>{movement.movementType}</strong>
                          <p className="muted">{movement.notes || "No note"}</p>
                        </div>
                        <div>
                          <strong>{movement.quantityChange}</strong>
                        </div>
                        <div>{movement.stockBefore}</div>
                        <div>{movement.stockAfter}</div>
                      </div>
                    ))
                  )}
                </div>
              </article>
            </section>
            <section className="layout-grid">
              <article className="panel">
                <div className="panel-header">
                  <div>
                    <p className="eyebrow">Manual Adjustment</p>
                    <h3>Correct stock quickly</h3>
                  </div>
                </div>
                <form className="field-grid" onSubmit={handleStockAdjustmentSubmit}>
                  <label className="field field-span-2">
                    <span>Product</span>
                    <select value={stockAdjustment.productId} onChange={(event) => updateStockAdjustment("productId", Number(event.target.value))}>
                      {products.map((product) => (
                        <option key={product.id} value={product.id}>
                          {product.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    <span>Adjustment type</span>
                    <select value={stockAdjustment.adjustmentType} onChange={(event) => updateStockAdjustment("adjustmentType", event.target.value as StockAdjustmentValues["adjustmentType"])}>
                      <option value="adjustment_in">Add stock</option>
                      <option value="adjustment_out">Remove stock</option>
                    </select>
                  </label>
                  <label className="field">
                    <span>Quantity</span>
                    <input type="number" min="1" step="1" value={stockAdjustment.quantity} onChange={(event) => updateStockAdjustment("quantity", Number(event.target.value))} />
                  </label>
                  <label className="field field-span-2">
                    <span>Reason</span>
                    <textarea rows={3} value={stockAdjustment.note} onChange={(event) => updateStockAdjustment("note", event.target.value)} />
                  </label>
                  {adjustmentError ? <p className="error-text field-span-2">{adjustmentError}</p> : null}
                  {adjustmentMessage ? <p className="success-note field-span-2">{adjustmentMessage}</p> : null}
                  <div className="field-span-2">
                    <button className="primary-button" disabled={isAdjustingStock} type="submit">
                      {isAdjustingStock ? "Saving adjustment..." : "Apply stock adjustment"}
                    </button>
                  </div>
                </form>
              </article>
            </section>
          </>
        ) : activeModule === "expenses" ? (
          <>
            <section className="module-summary-panel">
              <article className="module-summary-card">
                <p className="eyebrow">Expense Tracking</p>
                <div className="pill-list">
                  <span className="pill">{expenseRecords.length} expense entries</span>
                  <span className="pill accent">
                    {formatCurrency(expenseRecords.reduce((sum, item) => sum + item.amount, 0), shopProfile.currencyCode)} total
                  </span>
                </div>
              </article>
            </section>
            <section className="layout-grid expenses-grid">
              <article className="panel">
                <div className="panel-header">
                  <div>
                    <p className="eyebrow">Add Expense</p>
                    <h3>Record operating cost</h3>
                  </div>
                </div>
                <form className="field-grid" onSubmit={handleExpenseSubmit}>
                  <label className="field">
                    <span>Date</span>
                    <input type="date" value={expenseForm.expenseDate} onChange={(event) => updateExpenseForm("expenseDate", event.target.value)} />
                  </label>
                  <label className="field">
                    <span>Category</span>
                    <select value={expenseForm.category} onChange={(event) => updateExpenseForm("category", event.target.value)}>
                      <option value="rent">Rent</option>
                      <option value="electricity">Electricity</option>
                      <option value="water">Water</option>
                      <option value="salary">Salary</option>
                      <option value="transport">Transport</option>
                      <option value="maintenance">Maintenance</option>
                      <option value="misc">Misc</option>
                    </select>
                  </label>
                  <label className="field">
                    <span>Amount</span>
                    <input type="number" min="0" step="0.01" value={expenseForm.amount} onChange={(event) => updateExpenseForm("amount", Number(event.target.value))} />
                  </label>
                  <label className="field">
                    <span>Payment method</span>
                    <select value={expenseForm.paymentMethod} onChange={(event) => updateExpenseForm("paymentMethod", event.target.value as ExpenseFormValues["paymentMethod"])}>
                      <option value="cash">Cash</option>
                      <option value="card">Card</option>
                      <option value="upi">UPI</option>
                      <option value="bank_transfer">Bank transfer</option>
                    </select>
                  </label>
                  <label className="field field-span-2">
                    <span>Note</span>
                    <textarea rows={3} value={expenseForm.note} onChange={(event) => updateExpenseForm("note", event.target.value)} />
                  </label>
                  {expenseError ? <p className="error-text field-span-2">{expenseError}</p> : null}
                  {expenseMessage ? <p className="success-note field-span-2">{expenseMessage}</p> : null}
                  <div className="field-span-2">
                    <button className="primary-button" disabled={isExpenseSaving} type="submit">
                      {isExpenseSaving ? "Saving expense..." : "Save expense"}
                    </button>
                  </div>
                </form>
              </article>
              <article className="panel panel-wide">
                <div className="panel-header">
                  <div>
                    <p className="eyebrow">Expense History</p>
                    <h3>Recorded operating costs</h3>
                  </div>
                </div>
                <div className="table-list">
                  <div className="table-row table-head expense-table">
                    <span>Date</span>
                    <span>Category</span>
                    <span>Method</span>
                    <span>Amount</span>
                    <span>Note</span>
                  </div>
                  {expenseRecords.length === 0 ? (
                    <div className="empty-state">
                      <strong>No expenses yet</strong>
                      <p className="muted">Rent, electricity, water, salary, and misc costs will show here.</p>
                    </div>
                  ) : (
                    expenseRecords.map((expense) => (
                      <div key={expense.id} className="table-row expense-table">
                        <div>{expense.expenseDate}</div>
                        <div><strong>{expense.category}</strong></div>
                        <div>{expense.paymentMethod}</div>
                        <div><strong>{formatCurrency(expense.amount, shopProfile.currencyCode)}</strong></div>
                        <div className="muted">{expense.note || "No note"}</div>
                      </div>
                    ))
                  )}
                </div>
              </article>
            </section>
          </>
        ) : activeModule === "reports" ? (
          <>
            <section className="module-summary-panel">
              <article className="module-summary-card">
                <p className="eyebrow">Business Summary</p>
                <div className="pill-list">
                  <span className="pill">{formatCurrency(reportSummary?.totalSales ?? 0, shopProfile.currencyCode)} sales</span>
                  <span className="pill">{formatCurrency(reportSummary?.totalExpenses ?? 0, shopProfile.currencyCode)} expenses</span>
                  <span className="pill accent">{formatCurrency(reportSummary?.totalDue ?? 0, shopProfile.currencyCode)} due</span>
                </div>
              </article>
            </section>
            <section className="stats-grid">
              {[
                { label: "Total Sales", value: formatCurrency(reportSummary?.totalSales ?? 0, shopProfile.currencyCode), insight: "From saved invoices" },
                { label: "Total Expenses", value: formatCurrency(reportSummary?.totalExpenses ?? 0, shopProfile.currencyCode), insight: "Operating costs recorded" },
                { label: "Customer Due", value: formatCurrency(reportSummary?.totalDue ?? 0, shopProfile.currencyCode), insight: "Outstanding collections" },
                { label: "Inventory Value", value: formatCurrency(reportSummary?.inventoryValue ?? 0, shopProfile.currencyCode), insight: "Current stock at purchase cost" },
              ].map((card) => (
                <article key={card.label} className="stat-card">
                  <p className="eyebrow">{card.label}</p>
                  <div className="stat-value">{card.value}</div>
                  <p className="muted strong">{card.insight}</p>
                </article>
              ))}
            </section>
            <section className="layout-grid">
              <article className="panel">
                <div className="panel-header">
                  <div>
                    <p className="eyebrow">Inventory Value Leaders</p>
                    <h3>Top stock positions</h3>
                  </div>
                </div>
                <div className="stack-list">
                  {(reportSummary?.topSellingEstimate ?? []).length === 0 ? (
                    <div className="empty-state">
                      <strong>No product data yet</strong>
                      <p className="muted">Add products and stock to generate product reports.</p>
                    </div>
                  ) : (
                    reportSummary?.topSellingEstimate.map((item) => (
                      <div key={item.label} className="list-row">
                        <div>
                          <strong>{item.label}</strong>
                          <p className="muted">{item.secondary}</p>
                        </div>
                        <span className="status-pill">{formatCurrency(item.value, shopProfile.currencyCode)}</span>
                      </div>
                    ))
                  )}
                </div>
              </article>
              <article className="panel">
                <div className="panel-header">
                  <div>
                    <p className="eyebrow">Expense Categories</p>
                    <h3>Where money goes</h3>
                  </div>
                </div>
                <div className="stack-list">
                  {(reportSummary?.expensesByCategory ?? []).length === 0 ? (
                    <div className="empty-state">
                      <strong>No expenses recorded</strong>
                      <p className="muted">Add shop expenses to build category reports.</p>
                    </div>
                  ) : (
                    reportSummary?.expensesByCategory.map((item) => (
                      <div key={item.label} className="list-row">
                        <div>
                          <strong>{item.label}</strong>
                          <p className="muted">{item.secondary}</p>
                        </div>
                        <span className="status-pill">{formatCurrency(item.value, shopProfile.currencyCode)}</span>
                      </div>
                    ))
                  )}
                </div>
              </article>
            </section>
          </>
        ) : activeModule === "backup" ? (
          <>
            <section className="module-summary-panel">
              <article className="module-summary-card">
                <p className="eyebrow">Backup Status</p>
                <div className="pill-list">
                  <span className="pill">{backups.length} stored backups</span>
                  <span className="pill accent">Local files only</span>
                </div>
              </article>
            </section>
            <section className="layout-grid">
              <article className="panel">
                <div className="panel-header">
                  <div>
                    <p className="eyebrow">Create Backup</p>
                    <h3>Protect the offline database</h3>
                  </div>
                </div>
                <div className="stack-list">
                  <p className="muted">This creates a local copy of the store database in the app backup folder on this device.</p>
                  {backupError ? <p className="error-text">{backupError}</p> : null}
                  {backupMessage ? <p className="success-note">{backupMessage}</p> : null}
                  <button className="primary-button" disabled={isCreatingBackup} onClick={handleCreateBackup} type="button">
                    {isCreatingBackup ? "Creating backup..." : "Create backup now"}
                  </button>
                </div>
              </article>
              <article className="panel panel-wide">
                <div className="panel-header">
                  <div>
                    <p className="eyebrow">Backup History</p>
                    <h3>Available restore points</h3>
                  </div>
                </div>
                <div className="table-list">
                  <div className="table-row table-head backup-table">
                    <span>Backup</span>
                    <span>Created</span>
                    <span>Size</span>
                    <span>Action</span>
                  </div>
                  {backups.length === 0 ? (
                    <div className="empty-state">
                      <strong>No backups yet</strong>
                      <p className="muted">Create the first backup after entering shop data.</p>
                    </div>
                  ) : (
                    backups.map((backup) => (
                      <div key={backup.fileName} className="table-row backup-table">
                        <div>
                          <strong>{backup.fileName}</strong>
                          <p className="muted">{backup.filePath}</p>
                        </div>
                        <div>{new Date(Number(backup.createdAt) * 1000 || backup.createdAt).toLocaleString()}</div>
                        <div>{Math.max(1, Math.round(backup.sizeBytes / 1024))} KB</div>
                        <div className="right-align">
                          <button className="ghost-button" disabled={isRestoringBackup === backup.fileName} onClick={() => handleRestoreBackup(backup.fileName)} type="button">
                            {isRestoringBackup === backup.fileName ? "Restoring..." : "Restore"}
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </article>
            </section>
          </>
        ) : activeModule === "settings" ? (
          <>
            <section className="module-summary-panel">
              <article className="module-summary-card">
                <p className="eyebrow">Store Settings</p>
                <div className="pill-list">
                  <span className="pill">{shopProfile.name || "Store name not set"}</span>
                  <span className="pill accent">{shopProfile.invoicePrefix}-XXXX</span>
                </div>
              </article>
            </section>
            <section className="layout-grid">
              <article className="panel panel-wide">
                <div className="panel-header">
                  <div>
                    <p className="eyebrow">Edit Settings</p>
                    <h3>Shop profile and billing defaults</h3>
                  </div>
                </div>
                <form className="field-grid" onSubmit={handleSaveSettings}>
                  <label className="field">
                    <span>Shop name</span>
                    <input value={shopProfile.name} onChange={(event) => updateShopProfile("name", event.target.value)} />
                  </label>
                  <label className="field">
                    <span>Phone</span>
                    <input value={shopProfile.phone} onChange={(event) => updateShopProfile("phone", event.target.value)} />
                  </label>
                  <label className="field field-span-2">
                    <span>Address line 1</span>
                    <input value={shopProfile.addressLine1} onChange={(event) => updateShopProfile("addressLine1", event.target.value)} />
                  </label>
                  <label className="field field-span-2">
                    <span>Address line 2</span>
                    <input value={shopProfile.addressLine2} onChange={(event) => updateShopProfile("addressLine2", event.target.value)} />
                  </label>
                  <label className="field">
                    <span>City</span>
                    <input value={shopProfile.city} onChange={(event) => updateShopProfile("city", event.target.value)} />
                  </label>
                  <label className="field">
                    <span>State</span>
                    <input value={shopProfile.state} onChange={(event) => updateShopProfile("state", event.target.value)} />
                  </label>
                  <label className="field">
                    <span>Currency</span>
                    <select value={shopProfile.currencyCode} onChange={(event) => updateShopProfile("currencyCode", event.target.value)}>
                      <option value="INR">INR</option>
                      <option value="USD">USD</option>
                      <option value="EUR">EUR</option>
                      <option value="GBP">GBP</option>
                    </select>
                  </label>
                  <label className="field">
                    <span>Invoice prefix</span>
                    <input value={shopProfile.invoicePrefix} onChange={(event) => updateShopProfile("invoicePrefix", event.target.value)} />
                  </label>
                  <label className="field field-checkbox">
                    <span>Enable tax</span>
                    <input type="checkbox" checked={shopProfile.taxEnabled} onChange={(event) => updateShopProfile("taxEnabled", event.target.checked)} />
                  </label>
                  <label className="field">
                    <span>Tax label</span>
                    <input value={shopProfile.taxLabel} disabled={!shopProfile.taxEnabled} onChange={(event) => updateShopProfile("taxLabel", event.target.value)} />
                  </label>
                  <label className="field">
                    <span>Tax rate (%)</span>
                    <input type="number" min="0" step="0.01" value={shopProfile.taxRate} disabled={!shopProfile.taxEnabled} onChange={(event) => updateShopProfile("taxRate", Number(event.target.value))} />
                  </label>
                  <label className="field field-span-2">
                    <span>Invoice footer</span>
                    <textarea rows={4} value={shopProfile.invoiceFooter} onChange={(event) => updateShopProfile("invoiceFooter", event.target.value)} />
                  </label>
                  {settingsError ? <p className="error-text field-span-2">{settingsError}</p> : null}
                  {settingsMessage ? <p className="success-note field-span-2">{settingsMessage}</p> : null}
                  <div className="field-span-2">
                    <button className="primary-button" disabled={isSavingSettings} type="submit">
                      {isSavingSettings ? "Saving settings..." : "Save settings"}
                    </button>
                  </div>
                </form>
              </article>
            </section>
          </>
        ) : activeModule === "dashboard" ? (
          <>
        <section className="stats-grid">
          {dashboardKpis.map((card) => (
            <article key={card.label} className="stat-card">
              <p className="eyebrow">{card.label}</p>
              <div className="stat-value">{card.value}</div>
              <p className="muted strong">{card.insight}</p>
            </article>
          ))}
        </section>

        <section className="layout-grid">
          <article className="panel panel-wide">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Revenue vs Expense</p>
                <h3>Monthly trend</h3>
              </div>
              <span className="chip">Analytics MVP</span>
            </div>
            <div className="chart">
              {trend.map((point) => {
                const revenueHeight = Math.round((point.revenue / maxRevenue) * 180) + 20;
                const expenseHeight = Math.round((point.expenses / maxRevenue) * 180) + 20;

                return (
                  <div key={point.month} className="chart-group">
                    <div className="chart-bars">
                      <div className="bar revenue" style={{ height: `${revenueHeight}px` }} />
                      <div className="bar expense" style={{ height: `${expenseHeight}px` }} />
                    </div>
                    <span className="chart-label">{point.month}</span>
                  </div>
                );
              })}
            </div>
          </article>

          <article className="panel">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Low Stock Watch</p>
                <h3>Reorder soon</h3>
              </div>
            </div>
            <div className="stack-list">
              {(products.filter((product) => product.currentStock <= product.reorderLevel).length ? products.filter((product) => product.currentStock <= product.reorderLevel) : lowStock).map((item) => (
                <div key={item.name} className="list-row">
                  <div>
                    <strong>{item.name}</strong>
                    <p className="muted">
                      {"stock" in item ? `${item.stock} left, reorder at ${item.reorderAt}` : `${item.currentStock} left, reorder at ${item.reorderLevel}`}
                    </p>
                  </div>
                  <span className="status-pill warning">Low stock</span>
                </div>
              ))}
            </div>
          </article>
        </section>

        <section className="layout-grid">
          <article className="panel">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Top Products</p>
                <h3>Best sellers</h3>
              </div>
            </div>
            <div className="stack-list">
              {topProducts.map((item) => (
                <div key={item.name} className="list-row">
                  <div>
                    <strong>{item.name}</strong>
                    <p className="muted">{item.unitsSold} units sold</p>
                  </div>
                  <span className="status-pill">{item.revenue}</span>
                </div>
              ))}
            </div>
          </article>

          <article className="panel">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Expenses</p>
                <h3>Monthly overhead</h3>
              </div>
            </div>
            <div className="stack-list">
              {(expenseRecords.length ? expenseRecords.slice(0, 4).map((expense) => ({ category: expense.category, amount: formatCurrency(expense.amount, shopProfile.currencyCode), share: expense.paymentMethod })) : expenses).map((expense) => (
                <div key={expense.category + expense.amount} className="list-row">
                  <div>
                    <strong>{expense.category}</strong>
                    <p className="muted">{expense.share}</p>
                  </div>
                  <span className="status-pill">{expense.amount}</span>
                </div>
              ))}
            </div>
          </article>

          <article className="panel">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Recent Invoices</p>
                <h3>Latest activity</h3>
              </div>
            </div>
            <div className="stack-list">
              {(recentInvoiceData.length
                ? recentInvoiceData.map((invoice) => ({
                    id: invoice.id,
                    invoiceNumber: invoice.invoiceNumber,
                    customer: invoice.customerName,
                    total: formatCurrency(invoice.totalAmount, shopProfile.currencyCode),
                    status: invoice.paymentStatus,
                  }))
                : recentInvoices.map((invoice, index) => ({
                    id: index + 1,
                    invoiceNumber: invoice.invoiceNumber,
                    customer: invoice.customer,
                    total: invoice.total,
                    status: invoice.status,
                  }))).map((invoice) => (
                <button
                  key={invoice.invoiceNumber}
                  className="list-row clickable-row"
                  onClick={() => {
                    if (recentInvoiceData.length) {
                      openInvoice(invoice.id);
                    }
                  }}
                  type="button"
                >
                  <div>
                    <strong>{invoice.invoiceNumber}</strong>
                    <p className="muted">{invoice.customer}</p>
                  </div>
                  <div className="right-align">
                    <strong>{invoice.total}</strong>
                    <p className="muted">{invoice.status}</p>
                  </div>
                </button>
              ))}
            </div>
          </article>
        </section>
          </>
        ) : (
          <>
        <section className="module-summary-panel">
          <article className="module-summary-card">
            <p className="eyebrow">Goals</p>
            <div className="pill-list">
              {currentModule.goals.map((goal) => (
                <span key={goal} className="pill">
                  {goal}
                </span>
              ))}
            </div>
          </article>
          <article className="module-summary-card">
            <p className="eyebrow">Next Deliverables</p>
            <div className="pill-list">
              {currentModule.nextDeliverables.map((item) => (
                <span key={item} className="pill accent">
                  {item}
                </span>
              ))}
            </div>
          </article>
        </section>

        <section className="stats-grid">
          {kpis.map((card) => (
            <article key={card.label} className="stat-card">
              <p className="eyebrow">{card.label}</p>
              <div className="stat-value">{card.value}</div>
              <p className="muted strong">{card.insight}</p>
            </article>
          ))}
        </section>
          </>
        )}
      </main>
    </div>
  );
}

export default App;
