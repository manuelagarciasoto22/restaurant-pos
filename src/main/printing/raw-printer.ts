import { execFile } from 'child_process'
import { randomUUID } from 'crypto'
import { mkdtemp, rm, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { AppError } from '../errors'

// Sends bytes to a Windows printer as a "RAW" job: the spooler passes them to the
// printer untouched, without the driver rendering a page. This is how ESC/POS
// commands reach a thermal printer (the same thing POS systems and QZ Tray do).
// It uses the Windows printing API (winspool.drv) through PowerShell, which comes
// with Windows 10 and 11, so the app needs no native module.
const SCRIPT = String.raw`
param([string]$Printer, [string]$DataFile, [switch]$CheckOnly)
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @"
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;

public static class PosRawPrinter {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public class DocInfo {
    [MarshalAs(UnmanagedType.LPWStr)] public string DocName;
    [MarshalAs(UnmanagedType.LPWStr)] public string OutputFile;
    [MarshalAs(UnmanagedType.LPWStr)] public string DataType;
  }

  [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern bool OpenPrinter(string name, out IntPtr handle, IntPtr defaults);
  [DllImport("winspool.drv", SetLastError = true)]
  static extern bool ClosePrinter(IntPtr handle);
  [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern int StartDocPrinter(IntPtr handle, int level, [In] DocInfo info);
  [DllImport("winspool.drv", SetLastError = true)]
  static extern bool EndDocPrinter(IntPtr handle);
  [DllImport("winspool.drv", SetLastError = true)]
  static extern bool StartPagePrinter(IntPtr handle);
  [DllImport("winspool.drv", SetLastError = true)]
  static extern bool EndPagePrinter(IntPtr handle);
  [DllImport("winspool.drv", SetLastError = true)]
  static extern bool WritePrinter(IntPtr handle, byte[] bytes, int count, out int written);

  static Exception Fail(string step) {
    return new Exception(step + ": " + new Win32Exception(Marshal.GetLastWin32Error()).Message);
  }

  public static void Check(string printer) {
    IntPtr handle;
    if (!OpenPrinter(printer, out handle, IntPtr.Zero)) throw Fail("OpenPrinter");
    ClosePrinter(handle);
  }

  public static void Send(string printer, byte[] bytes) {
    IntPtr handle;
    if (!OpenPrinter(printer, out handle, IntPtr.Zero)) throw Fail("OpenPrinter");
    try {
      DocInfo info = new DocInfo();
      info.DocName = "Factura";
      info.DataType = "RAW";
      if (StartDocPrinter(handle, 1, info) == 0) throw Fail("StartDocPrinter");
      try {
        if (!StartPagePrinter(handle)) throw Fail("StartPagePrinter");
        int written;
        bool ok = WritePrinter(handle, bytes, bytes.Length, out written);
        EndPagePrinter(handle);
        if (!ok || written != bytes.Length) throw Fail("WritePrinter");
      } finally {
        EndDocPrinter(handle);
      }
    } finally {
      ClosePrinter(handle);
    }
  }
}
"@
if ($CheckOnly) { [PosRawPrinter]::Check($Printer); exit 0 }
[PosRawPrinter]::Send($Printer, [System.IO.File]::ReadAllBytes($DataFile))
`

function runPowerShell(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', ...args],
      { windowsHide: true, timeout: 30_000 },
      (error, _stdout, stderr) => {
        if (!error) resolve()
        else reject(new Error(stderr.trim() || error.message))
      }
    )
  })
}

async function withScript<T>(work: (dir: string, script: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), 'pos-print-'))
  try {
    const script = join(dir, 'raw-print.ps1')
    // UTF-8 with BOM so Windows PowerShell 5.1 reads it correctly.
    await writeFile(script, '﻿' + SCRIPT, 'utf-8')
    return await work(dir, script)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

export async function printRaw(printerName: string, bytes: Uint8Array): Promise<void> {
  await withScript(async (dir, script) => {
    const file = join(dir, `${randomUUID()}.bin`)
    await writeFile(file, bytes)
    try {
      await runPowerShell(['-File', script, '-Printer', printerName, '-DataFile', file])
    } catch (error) {
      console.error('Raw printing failed:', error)
      throw new AppError(
        `No se pudo imprimir en "${printerName}". Revisa que esté encendida y conectada. Si no es una impresora térmica, en Configuración → Impresión escoge "Por Windows".`
      )
    }
  })
}

// For tests and diagnostics: opens and closes the printer without printing.
export async function checkRawPrinter(printerName: string): Promise<void> {
  await withScript((_dir, script) =>
    runPowerShell(['-File', script, '-Printer', printerName, '-CheckOnly'])
  )
}
