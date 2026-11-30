import type { PlanFields } from "@/lib/ai/schemas";
import type { ExtractionFailure, ExtractionResult } from "@/lib/ai/extract-plan";

// Notes added to a draft plan so the nurse sees how it was read. Plain, short,
// and always ending in what to do.
export const FAILURE_NOTE = {
  ocr_fallback: "Text reader (Sarvam Vision) was unavailable, so the AI read the image directly. Check every field.",
  ocr_partial: "Some pages could not be read. Check every field against the original.",
} as const;

// What the nurse sees for each failure. Never blames the nurse; always says what to do.
export const FAILURE_MESSAGE: Record<ExtractionFailure, string> = {
  quota: "Today's AI limit is reached. Fill the plan by hand from the original.",
  refusal: "The AI declined this document. Fill the plan by hand from the original.",
  truncated: "The document was too long to read in one go. Check every field.",
  invalid: "The AI's answer didn't pass our checks. Fill the plan by hand from the original.",
  api_error: "The AI service didn't answer. Fill the plan by hand, or try again in a minute.",
  no_key: "Reading PDFs and photos needs an AI key. In demo mode, paste the text or upload a Word file.",
};

/** Fields to save on a draft: a failed extraction says why, in the notes. */
export function fieldsForDraft(result: ExtractionResult): PlanFields {
  if (result.ok) return result.fields;
  const notes = [FAILURE_MESSAGE[result.reason], result.fields.notes].filter(Boolean).join(" ");
  return { ...result.fields, notes, uncertain: result.fields.uncertain.length ? result.fields.uncertain : ["all"] };
}
