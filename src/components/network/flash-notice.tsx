import { readFlash } from "@/server/ui/flash";

export async function FlashNotice() {
  const flash = await readFlash();
  if (!flash) return null;
  return (
    <p role={flash.kind === "error" ? "alert" : "status"} className={`ims-flash ims-flash-${flash.kind}`}>
      {flash.message}
    </p>
  );
}
