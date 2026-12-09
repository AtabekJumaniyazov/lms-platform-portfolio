import { getPublicEnv } from "@/lib/env";

export class UploadError extends Error {
  constructor(
    readonly status: number,
    readonly kind: "too_large" | "type" | "network" | "aborted" | "failed",
  ) {
    super(kind);
  }
}

function classify(status: number, body: string): UploadError["kind"] {
  if (status === 413 || /maximum allowed size|too large/i.test(body)) return "too_large";
  if (status === 415 || /mime type|content type/i.test(body)) return "type";
  return "failed";
}

/**
 * Faylni serverdan olingan imzolangan havola orqali toʻgʻridan-toʻgʻri Supabase
 * Storage'ga yuklaydi (supabase-js uploadToSignedUrl bilan bir xil soʻrov).
 * XMLHttpRequest — yuklash foizini koʻrsatish uchun (fetch buni bermaydi).
 */
export function uploadToSignedUrl(
  signedUrl: string,
  file: File,
  onProgress: (percent: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", signedUrl);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.setRequestHeader("apikey", getPublicEnv().key);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new UploadError(xhr.status, classify(xhr.status, xhr.responseText ?? "")));
    };
    xhr.onerror = () => reject(new UploadError(0, "network"));
    xhr.onabort = () => reject(new UploadError(0, "aborted"));
    signal?.addEventListener("abort", () => xhr.abort(), { once: true });

    const body = new FormData();
    body.append("cacheControl", "3600");
    body.append("", file);
    xhr.send(body);
  });
}
