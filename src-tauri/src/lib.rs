use serde::Serialize;
use std::{
    fs,
    path::{Path, PathBuf},
    process::Command,
    time::UNIX_EPOCH,
};
use tauri::{AppHandle, Manager};
use tauri_plugin_sql::{Migration, MigrationKind};

#[derive(Serialize)]
struct BackupRecord {
    file_name: String,
    file_path: String,
    created_at: String,
    size_bytes: u64,
}

fn app_data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_data_dir()
        .map_err(|error| format!("Could not resolve app data directory: {error}"))
}

fn database_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app_data_dir(app)?.join("fire-retail-desk.db"))
}

fn backup_dir(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app_data_dir(app)?.join("backups"))
}

fn invoice_export_dir(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app_data_dir(app)?.join("invoice-exports"))
}

fn ensure_directory(path: &Path) -> Result<(), String> {
    fs::create_dir_all(path).map_err(|error| format!("Could not create directory {}: {error}", path.display()))
}

fn write_invoice_pdf_temp(app: &AppHandle, file_name: &str, bytes: Vec<u8>) -> Result<String, String> {
    let export_dir = invoice_export_dir(app)?;
    ensure_directory(&export_dir)?;

    let timestamp = std::time::SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_secs())
        .unwrap_or(0);

    let safe_file_name = file_name.replace(['/', '\\'], "-");
    let destination = export_dir.join(format!("{timestamp}-{safe_file_name}"));

    fs::write(&destination, bytes).map_err(|error| {
        format!(
            "Could not save invoice PDF to {}: {error}",
            destination.display()
        )
    })?;

    Ok(destination.display().to_string())
}

#[tauri::command]
fn save_invoice_pdf_temp(app: AppHandle, file_name: String, bytes: Vec<u8>) -> Result<String, String> {
    write_invoice_pdf_temp(&app, &file_name, bytes)
}

#[tauri::command]
fn save_invoice_pdf_to_path(file_path: String, bytes: Vec<u8>) -> Result<(), String> {
    fs::write(&file_path, bytes)
        .map_err(|error| format!("Could not save invoice PDF to {}: {error}", file_path))
}

#[cfg(target_os = "macos")]
fn macos_open_share_picker_for_file(path: &str) -> Result<(), String> {
    let script = r#"
import AppKit
import Foundation
let path = CommandLine.arguments[1]
let url = URL(fileURLWithPath: path)
final class Delegate: NSObject, NSApplicationDelegate, NSSharingServicePickerDelegate, NSWindowDelegate {
    var window: NSWindow!
    var picker: NSSharingServicePicker?
    var hasScheduledExit = false
    let url: URL

    init(url: URL) {
        self.url = url
    }

    func scheduleExit(after delay: TimeInterval = 0.2) {
        guard !hasScheduledExit else { return }
        hasScheduledExit = true
        DispatchQueue.main.asyncAfter(deadline: .now() + delay) {
            NSApp.terminate(nil)
        }
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        let button = NSButton(frame: NSRect(x: 40, y: 40, width: 120, height: 32))
        button.title = "Share"
        window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 220, height: 120),
            styleMask: [.titled, .closable],
            backing: .buffered,
            defer: false
        )
        window.title = "Share Invoice"
        window.delegate = self
        window.center()
        window.makeKeyAndOrderFront(nil)
        window.contentView?.addSubview(button)

        picker = NSSharingServicePicker(items: [url])
        picker?.delegate = self
        picker?.show(relativeTo: button.bounds, of: button, preferredEdge: .minY)
    }

    func sharingServicePicker(_ sharingServicePicker: NSSharingServicePicker, didChoose service: NSSharingService?) {
        window.orderOut(nil)
        scheduleExit(after: 0.1)
    }

    func applicationDidResignActive(_ notification: Notification) {
        window.orderOut(nil)
        scheduleExit()
    }

    func windowDidResignKey(_ notification: Notification) {
        window.orderOut(nil)
        scheduleExit()
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        true
    }
}

let app = NSApplication.shared
let delegate = Delegate(url: url)
app.setActivationPolicy(.regular)
app.delegate = delegate
app.activate(ignoringOtherApps: true)
app.run()
"#;

    let output = Command::new("swift")
        .arg("-e")
        .arg(script)
        .arg(path)
        .output()
        .map_err(|error| format!("Could not query macOS share services: {error}"))?;

    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).trim().to_string());
    }

    Ok(())
}

#[tauri::command]
fn open_invoice_share_picker(app: AppHandle, file_name: String, bytes: Vec<u8>) -> Result<String, String> {
    let file_path = write_invoice_pdf_temp(&app, &file_name, bytes)?;

    #[cfg(target_os = "macos")]
    {
        macos_open_share_picker_for_file(&file_path)?;
        return Ok(file_path);
    }

    #[cfg(not(target_os = "macos"))]
    {
        let _ = file_path;
        Err("Native app sharing is not configured yet on this operating system.".into())
    }
}

#[tauri::command]
fn list_backups(app: AppHandle) -> Result<Vec<BackupRecord>, String> {
    let backup_dir = backup_dir(&app)?;
    ensure_directory(&backup_dir)?;

    let mut backups = Vec::new();
    let entries = fs::read_dir(&backup_dir)
        .map_err(|error| format!("Could not read backup directory {}: {error}", backup_dir.display()))?;

    for entry in entries {
        let entry = entry.map_err(|error| format!("Could not read a backup entry: {error}"))?;
        let metadata = entry
            .metadata()
            .map_err(|error| format!("Could not read backup metadata: {error}"))?;

        if !metadata.is_file() {
            continue;
        }

        let modified = metadata.modified().unwrap_or(UNIX_EPOCH);
        let created_at = modified
            .duration_since(UNIX_EPOCH)
            .map(|duration| duration.as_secs().to_string())
            .unwrap_or_else(|_| "0".to_string());

        backups.push(BackupRecord {
            file_name: entry.file_name().to_string_lossy().to_string(),
            file_path: entry.path().display().to_string(),
            created_at,
            size_bytes: metadata.len(),
        });
    }

    backups.sort_by(|left, right| right.created_at.cmp(&left.created_at));
    Ok(backups)
}

#[tauri::command]
fn create_backup(app: AppHandle) -> Result<BackupRecord, String> {
    let database_path = database_path(&app)?;
    let backup_dir = backup_dir(&app)?;
    ensure_directory(&backup_dir)?;

    if !database_path.exists() {
      return Err("Database file was not found yet. Use the app first so the local database is created.".into());
    }

    let timestamp = std::time::SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_secs())
        .unwrap_or(0);
    let file_name = format!("fire-retail-desk-backup-{timestamp}.db");
    let destination = backup_dir.join(&file_name);

    fs::copy(&database_path, &destination).map_err(|error| {
        format!(
            "Could not create backup from {} to {}: {error}",
            database_path.display(),
            destination.display()
        )
    })?;

    let metadata = fs::metadata(&destination)
        .map_err(|error| format!("Could not read backup metadata {}: {error}", destination.display()))?;

    Ok(BackupRecord {
        file_name,
        file_path: destination.display().to_string(),
        created_at: timestamp.to_string(),
        size_bytes: metadata.len(),
    })
}

#[tauri::command]
fn restore_backup(app: AppHandle, file_name: String) -> Result<(), String> {
    let database_path = database_path(&app)?;
    let backup_file = backup_dir(&app)?.join(file_name);

    if !backup_file.exists() {
        return Err("Selected backup file was not found.".into());
    }

    fs::copy(&backup_file, &database_path).map_err(|error| {
        format!(
            "Could not restore backup from {} to {}: {error}",
            backup_file.display(),
            database_path.display()
        )
    })?;

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let migrations = vec![
        Migration {
            version: 1,
            description: "initial_schema",
            sql: include_str!("../migrations/0001_initial_schema.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "seed_reference_data",
            sql: include_str!("../migrations/0002_seed_reference_data.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 3,
            description: "seed_demo_products",
            sql: include_str!("../migrations/0003_seed_demo_products.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 4,
            description: "add_invoice_customer_name",
            sql: include_str!("../migrations/0004_add_invoice_customer_name.sql"),
            kind: MigrationKind::Up,
        },
    ];

    tauri::Builder::default()
        .setup(|app| {
            let _app_handle = app.handle();
            Ok(())
        })
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations("sqlite:fire-retail-desk.db", migrations)
                .build(),
        )
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            list_backups,
            create_backup,
            restore_backup,
            save_invoice_pdf_temp,
            save_invoice_pdf_to_path,
            open_invoice_share_picker
        ])
        .run(tauri::generate_context!())
        .expect("error while running Fire Retail Desk");
}
