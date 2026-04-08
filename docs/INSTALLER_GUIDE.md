# Sale Suite Installer Guide

This guide explains how to create installable packages for `Sale Suite` version `1.0.0` on macOS, Windows, and Linux.

## Product Info

- Product name: `Sale Suite`
- Version: `1.0.0`
- Stack: `Tauri 2 + React + TypeScript + SQLite`

## Output Locations

Tauri places generated installers under:

`src-tauri/target/release/bundle/`

Typical bundle folders:

- macOS app bundle: `src-tauri/target/release/bundle/macos/`
- macOS DMG: `src-tauri/target/release/bundle/dmg/`
- Windows installers: `src-tauri/target/release/bundle/msi/` or `src-tauri/target/release/bundle/nsis/`
- Linux packages: `src-tauri/target/release/bundle/appimage/`, `deb/`, or `rpm/`

## Common Build Command

From the project root:

```bash
npm install
npm run tauri:build
```

This builds the installer for the current operating system.

## macOS Installer

Build on a Mac:

```bash
cd "/Users/mantt/Documents/Desktop Application/Fire"
npm install
npm run tauri:build
```

Expected macOS outputs:

- `.app` bundle in `src-tauri/target/release/bundle/macos/`
- `.dmg` installer in `src-tauri/target/release/bundle/dmg/`

Current generated macOS files in this project:

- `src-tauri/target/release/bundle/macos/Sale Suite.app`
- `src-tauri/target/release/bundle/dmg/Sale Suite_1.0.0_aarch64.dmg`

Installation flow for users:

1. Open the DMG
2. Drag `Sale Suite.app` into `Applications`
3. Open `Sale Suite` from Applications or Launchpad

## Windows Installer

Best practice: build on a Windows machine.

### Standard Windows build

On Windows:

```powershell
cd "C:\path\to\Fire"
npm install
npm run tauri:build
```

Expected Windows outputs:

- `.msi` in `src-tauri\target\release\bundle\msi\`
- or NSIS `.exe` in `src-tauri\target\release\bundle\nsis\`

### Notes for Windows

- Tauri uses WiX for `.msi` installers and NSIS for setup `.exe` installers.
- `.msi` creation is supported directly on Windows.
- If your customers may be offline, consider configuring WebView2 install mode appropriately during Windows packaging.

## Linux Installer

Build on a Linux machine:

```bash
cd /path/to/Fire
npm install
npm run tauri:build
```

Common Linux outputs:

- `.AppImage` in `src-tauri/target/release/bundle/appimage/`
- `.deb` in `src-tauri/target/release/bundle/deb/`
- `.rpm` in `src-tauri/target/release/bundle/rpm/`

### Linux notes

- `AppImage` is easiest to distribute broadly.
- `deb` is good for Debian/Ubuntu systems.
- `rpm` is good for Fedora/RHEL-based systems.
- Build Linux packages on an older compatible distro when possible to reduce `glibc` compatibility issues.

## Can Windows Be Built From macOS?

Sometimes partially, but it is not the recommended path.

For this project, the reliable path is:

- build macOS installers on macOS
- build Windows installers on Windows
- build Linux packages on Linux

That gives the fewest packaging problems and the most predictable client installer output.

## Recommended Release Process

For each release:

1. Update version in `package.json`
2. Update version in `src-tauri/Cargo.toml`
3. Update version in `src-tauri/tauri.conf.json`
4. Build on each target OS
5. Collect installers from `src-tauri/target/release/bundle/`
6. Test install on a clean machine

## Suggested Deliverables Per OS

- macOS: `.dmg`
- Windows: `.msi` and/or `.exe`
- Linux: `.AppImage` plus `.deb` if targeting Ubuntu/Debian users

## Official References

- Tauri distribute overview: https://v2.tauri.app/distribute/
- Tauri DMG guide: https://v2.tauri.app/distribute/dmg/
- Tauri Windows installer guide: https://v2.tauri.app/distribute/windows-installer/
- Tauri AppImage guide: https://v2.tauri.app/distribute/appimage/
- Tauri RPM guide: https://v2.tauri.app/distribute/rpm/
