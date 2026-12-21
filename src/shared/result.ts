// Every IPC call answers with a Result instead of throwing, so the renderer can
// show the error message without parsing Electron's "Error invoking remote method..." text.
export type Result<T> = { ok: true; data: T } | { ok: false; error: string }
