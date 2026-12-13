import { describe, expect, it } from "vitest";
import { replyLanguage } from "@/lib/agent/reply-language";

describe("reply in the family's language", () => {
  it("Kannada script in a Hindi chat → Kannada", () => {
    expect(replyLanguage("ನನಗೆ ಜ್ವರ ಇದೆ, ಊಟ ಮಾಡಬಹುದಾ?", "hi-IN")).toBe("kn-IN");
  });
  it("Tamil and Hindi scripts", () => {
    expect(replyLanguage("எனக்கு காய்ச்சல் இருக்கு", "kn-IN")).toBe("ta-IN");
    expect(replyLanguage("दवा कब लेनी है?", "en-IN")).toBe("hi-IN");
  });
  it("Sarvam's heard language wins for Latin-letter transcripts", () => {
    expect(replyLanguage("nanage swalpa novu ide", "hi-IN", "kn-IN")).toBe("kn-IN");
  });
  it("Latin-letter Kannada and Tamil words", () => {
    expect(replyLanguage("nanage jvara ide, oota maadbahuda?", "hi-IN")).toBe("kn-IN");
    expect(replyLanguage("enakku kaichal irukku, saapadu sapdalama", "hi-IN")).toBe("ta-IN");
  });
  it("English question switches; short answers don't", () => {
    expect(replyLanguage("when can I take a bath after the surgery?", "hi-IN")).toBe("en-IN");
    expect(replyLanguage("no fever, pain 2", "hi-IN")).toBe("hi-IN");
    expect(replyLanguage("ok", "ta-IN")).toBe("ta-IN");
  });
});
