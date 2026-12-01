import "server-only";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { AccountAccessError } from "@/server/account-state/errors";
import { redirectRestrictedAccount } from "@/server/account-state/routing";
import { AuthenticationRequiredError } from "@/server/auth/session";
import { NetworkActionError } from "@/server/network/relations";

import { setFlash } from "./flash";

/**
 * Runs a form action, stores a short feedback message and returns to a FIXED
 * internal path chosen by the server (never a user-supplied URL).
 */
export async function runFormAction<T>(path: `/${string}`, operation: () => Promise<T>, success: string | ((result: T) => string)) {
  try {
    const result = await operation();
    await setFlash("success", typeof success === "string" ? success : success(result));
  } catch (error) {
    if (error instanceof NetworkActionError) {
      await setFlash("error", error.message);
    } else if (error instanceof AuthenticationRequiredError) {
      redirect("/sign-in");
    } else if (error instanceof AccountAccessError) {
      if (error.code === "ACCOUNT_NOT_ACTIVE") redirectRestrictedAccount(error.accountStatus);
      await setFlash("error", "You do not have access to this action.");
    } else {
      throw error;
    }
  }
  revalidatePath(path);
  redirect(path);
}

export const field = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : null;
};
