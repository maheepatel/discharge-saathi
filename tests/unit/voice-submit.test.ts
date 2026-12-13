import { describe, expect, it } from "vitest";
import { voiceSubmitAt } from "@/lib/intake/voice-submit";

describe("voice end-words", () => {
  it.each(["…follow up after 7 days. Create draft", "…five days, submit.", "…warning signs explained. Bas.", "…follow-up on Monday, done", "…sab likh diya.\nHo gaya"])("%s submits", (t) => {
    expect(voiceSubmitAt(t)).not.toBeNull();
  });
  it.each(["…CBC done", "…dressing done", "…if fever comes back, bas bukhar aaye to wapas aana", "…plan is done yesterday and ok"])("%s does not", (t) => {
    expect(voiceSubmitAt(t)).toBeNull();
  });
});
