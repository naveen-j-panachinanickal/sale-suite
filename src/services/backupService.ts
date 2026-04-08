import { invoke } from "@tauri-apps/api/core";

export interface BackupRecord {
  fileName: string;
  filePath: string;
  createdAt: string;
  sizeBytes: number;
}

interface BackupRecordPayload {
  file_name?: string;
  file_path?: string;
  created_at?: string;
  size_bytes?: number;
  fileName?: string;
  filePath?: string;
  createdAt?: string;
  sizeBytes?: number;
}

const STORAGE_KEY = "fire-retail-desk.backups";

function hasTauriRuntime() {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function readLocalBackups(): BackupRecord[] {
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw ? (JSON.parse(raw) as BackupRecord[]) : [];
}

function writeLocalBackups(backups: BackupRecord[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(backups));
}

function normalizeBackupRecord(record: BackupRecordPayload): BackupRecord {
  return {
    fileName: record.fileName ?? record.file_name ?? "",
    filePath: record.filePath ?? record.file_path ?? "",
    createdAt: record.createdAt ?? record.created_at ?? "",
    sizeBytes: Number(record.sizeBytes ?? record.size_bytes ?? 0),
  };
}

export async function listBackups(): Promise<BackupRecord[]> {
  if (!hasTauriRuntime()) {
    return readLocalBackups();
  }

  const records = await invoke<BackupRecordPayload[]>("list_backups");
  return records.map(normalizeBackupRecord);
}

export async function createBackup(): Promise<BackupRecord> {
  if (!hasTauriRuntime()) {
    const record: BackupRecord = {
      fileName: `fire-retail-desk-backup-${Date.now()}.json`,
      filePath: "browser-local-storage",
      createdAt: new Date().toISOString(),
      sizeBytes: 0,
    };
    const backups = readLocalBackups();
    backups.unshift(record);
    writeLocalBackups(backups);
    return record;
  }

  const record = await invoke<BackupRecordPayload>("create_backup");
  return normalizeBackupRecord(record);
}

export async function restoreBackup(fileName: string): Promise<void> {
  if (!hasTauriRuntime()) {
    return;
  }

  await invoke("restore_backup", { fileName });
}
