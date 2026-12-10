import { describe, expect, it } from "vitest";
import { benefitIntent } from "@/lib/benefits/intent";
import { encodeWav } from "@/app/(staff)/intake/wispr-mic";
import { isWav } from "@/lib/speech/wispr";

describe("benefitIntent", () => {
  it.each([
    ["hospital extra paise maang raha hai, ayushman card hai", "pmjay_extra_charge"],
    ["आयुष्मान कार्ड है फिर भी पैसे मांग रहे हैं", "pmjay_extra_charge"],
    ["insurance claim atka hai, discharge mein der ho rahi", "insurance_discharge_delay"],
    ["discharge ke baad ki dawai ka insurance milega?", "insurance_post_discharge"],
    ["discharge summary ki copy kaise milegi", "records_access"],
    ["dawai bahar se le sakte hain?", "pharmacy_choice"],
  ])("%s -> %s", (text, intent) => {
    expect(benefitIntent(text)).toBe(intent);
  });

  it.each(["haan bukhar hai", "dard 3 hai, tanke theek", "no fever, pain 2", "summary", "report normal hai"])("leaves check-in replies alone: %s", (t) => {
    expect(benefitIntent(t)).toBeNull();
  });
});

describe("Wispr WAV", () => {
  it("encodes 48 kHz float samples as a 16 kHz mono WAV", () => {
    const second = new Float32Array(48_000).map((_, i) => Math.sin(i / 10) * 0.5);
    const wav = encodeWav([second.subarray(0, 24_000), second.subarray(24_000)], 48_000);
    expect(isWav(wav)).toBe(true);
    const view = new DataView(wav.buffer);
    expect(view.getUint32(24, true)).toBe(16_000);
    expect(view.getUint16(22, true)).toBe(1);
    expect(wav.byteLength).toBe(44 + 16_000 * 2);
  });
  it("rejects anything that is not a WAV", () => {
    expect(isWav(new TextEncoder().encode("hello world, definitely not audio data at all here"))).toBe(false);
  });
});
