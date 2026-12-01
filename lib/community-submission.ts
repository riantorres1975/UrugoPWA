import { createHmac } from "node:crypto";
import { getAdminSupabaseConfig } from "@/lib/supabase/config";

let warnedMissingSecret = false;

export function hashSubmitter(ip: string): string | null {
  if (ip === "unknown") return null;
  let secret = process.env.REPORTER_HASH_SECRET?.trim();
  if (!secret) {
    // Nunca reutilizamos la service key como secreto HMAC en producción.
    if (process.env.NODE_ENV === "production") {
      throw new Error("Falta REPORTER_HASH_SECRET en producción");
    }
    if (!warnedMissingSecret && process.env.NODE_ENV !== "test") {
      warnedMissingSecret = true;
      console.warn("[community-submission] REPORTER_HASH_SECRET no definido; fallback solo para desarrollo.");
    }
    secret = getAdminSupabaseConfig()?.secretKey;
  }
  if (!secret) return null;

  return createHmac("sha256", secret).update(ip).digest("hex").slice(0, 32);
}

export function getSafeSourcePath(request: Request, submittedPath: string | null): string | null {
  if (!submittedPath) return null;
  try {
    return new URL(submittedPath, new URL(request.url).origin).pathname.slice(0, 300);
  } catch {
    return null;
  }
}
