export interface ShopProfile {
  name: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  phone: string;
  email: string;
  currencyCode: string;
  taxEnabled: boolean;
  taxLabel: string;
  taxRate: number;
  invoicePrefix: string;
  invoiceFooter: string;
}

interface ShopRow {
  id: number;
  name: string;
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  country: string | null;
  phone: string | null;
  email: string | null;
  currency_code: string;
  tax_enabled: number;
  tax_label: string | null;
  tax_rate: number;
  invoice_prefix: string;
  invoice_footer: string | null;
}

interface SqlDatabase {
  select<T>(query: string, bindValues?: unknown[]): Promise<T[]>;
  execute(query: string, bindValues?: unknown[]): Promise<unknown>;
}

const DATABASE_PATH = "sqlite:fire-retail-desk.db";
const STORAGE_KEY = "fire-retail-desk.shop-profile";

export const emptyShopProfile: ShopProfile = {
  name: "",
  addressLine1: "",
  addressLine2: "",
  city: "",
  state: "",
  postalCode: "",
  country: "India",
  phone: "",
  email: "",
  currencyCode: "INR",
  taxEnabled: false,
  taxLabel: "GST",
  taxRate: 0,
  invoicePrefix: "INV",
  invoiceFooter: "Thank you for shopping with us.",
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

function mapRowToProfile(row: ShopRow): ShopProfile {
  return {
    name: row.name,
    addressLine1: row.address_line1 ?? "",
    addressLine2: row.address_line2 ?? "",
    city: row.city ?? "",
    state: row.state ?? "",
    postalCode: row.postal_code ?? "",
    country: row.country ?? "",
    phone: row.phone ?? "",
    email: row.email ?? "",
    currencyCode: row.currency_code,
    taxEnabled: row.tax_enabled === 1,
    taxLabel: row.tax_label ?? "GST",
    taxRate: Number(row.tax_rate ?? 0),
    invoicePrefix: row.invoice_prefix,
    invoiceFooter: row.invoice_footer ?? "",
  };
}

function saveToLocalStorage(profile: ShopProfile) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
}

function loadFromLocalStorage(): ShopProfile | null {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return null;
  }

  return {
    ...emptyShopProfile,
    ...JSON.parse(raw),
  } as ShopProfile;
}

export async function getShopProfile(): Promise<ShopProfile | null> {
  const db = await loadDatabase();
  if (!db) {
    return loadFromLocalStorage();
  }

  const rows = await db.select<ShopRow>("SELECT * FROM shops ORDER BY id LIMIT 1");
  if (rows.length === 0) {
    return null;
  }

  return mapRowToProfile(rows[0]);
}

export async function saveShopProfile(profile: ShopProfile): Promise<void> {
  const normalized: ShopProfile = {
    ...profile,
    invoicePrefix: profile.invoicePrefix.trim().toUpperCase() || "INV",
    taxLabel: profile.taxLabel.trim() || "GST",
    invoiceFooter: profile.invoiceFooter.trim() || emptyShopProfile.invoiceFooter,
    country: profile.country.trim() || "India",
    currencyCode: profile.currencyCode.trim().toUpperCase() || "INR",
  };

  const db = await loadDatabase();
  if (!db) {
    saveToLocalStorage(normalized);
    return;
  }

  await db.execute(
    `INSERT INTO shops (
      id,
      name,
      address_line1,
      address_line2,
      city,
      state,
      postal_code,
      country,
      phone,
      email,
      currency_code,
      tax_enabled,
      tax_label,
      tax_rate,
      invoice_prefix,
      invoice_footer,
      created_at,
      updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      address_line1 = excluded.address_line1,
      address_line2 = excluded.address_line2,
      city = excluded.city,
      state = excluded.state,
      postal_code = excluded.postal_code,
      country = excluded.country,
      phone = excluded.phone,
      email = excluded.email,
      currency_code = excluded.currency_code,
      tax_enabled = excluded.tax_enabled,
      tax_label = excluded.tax_label,
      tax_rate = excluded.tax_rate,
      invoice_prefix = excluded.invoice_prefix,
      invoice_footer = excluded.invoice_footer,
      updated_at = CURRENT_TIMESTAMP`,
    [
      1,
      normalized.name.trim(),
      normalized.addressLine1.trim(),
      normalized.addressLine2.trim(),
      normalized.city.trim(),
      normalized.state.trim(),
      normalized.postalCode.trim(),
      normalized.country.trim(),
      normalized.phone.trim(),
      normalized.email.trim(),
      normalized.currencyCode,
      normalized.taxEnabled ? 1 : 0,
      normalized.taxLabel,
      normalized.taxRate,
      normalized.invoicePrefix,
      normalized.invoiceFooter,
    ],
  );

  await db.execute(
    `INSERT INTO app_settings (key, value, updated_at)
     VALUES (?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`,
    ["setup_complete", "true"],
  );
}
