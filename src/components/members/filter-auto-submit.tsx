"use client";

import { useEffect } from "react";

/**
 * Applies directory filters as soon as a choice changes (selects and checkboxes).
 * Text fields still apply on Enter or with the Apply button, so typing never reloads mid-word.
 * Without JavaScript the form keeps working through its submit button.
 */
export function FilterAutoSubmit({ formId }: { formId: string }) {
  useEffect(() => {
    const form = document.getElementById(formId);
    if (!(form instanceof HTMLFormElement)) return;
    function onChange(event: Event) {
      const field = event.target;
      if (field instanceof HTMLSelectElement || (field instanceof HTMLInputElement && field.type === "checkbox")) {
        (form as HTMLFormElement).requestSubmit();
      }
    }
    form.addEventListener("change", onChange);
    return () => form.removeEventListener("change", onChange);
  }, [formId]);
  return null;
}
