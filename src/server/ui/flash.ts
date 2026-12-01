import "server-only";
import { cookies } from "next/headers";

// Short-lived feedback after a form action. The message is set by server code
// only (never from the URL), so it cannot be used to inject text into a page.
const NAME = "ims_flash";

export type Flash = { kind: "success" | "error"; message: string };

export async function setFlash(kind: Flash["kind"], message: string) {
  (await cookies()).set(NAME, JSON.stringify({ kind, message: message.slice(0, 300) }), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 15,
  });
}

export async function readFlash(): Promise<Flash | null> {
  const raw = (await cookies()).get(NAME)?.value;
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Flash;
    return (value.kind === "success" || value.kind === "error") && typeof value.message === "string" ? value : null;
  } catch {
    return null;
  }
}
