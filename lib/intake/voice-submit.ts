// Clear commands may end any sentence. Short words ("done", "bas", "ho gaya")
// also appear in dictation ("dressing done", "bas bukhar aaye to…"), so they
// count only as a sentence of their own: after a full stop, comma or new line.
const VOICE_SUBMIT = /(?:[\s,.]*(create (the )?draft|submit( it)?|save (it|the draft))|(?:^|[.!?\n,]\s*)(that'?s all|done|bas|ho gaya))[.!]?\s*$/i;
export const voiceSubmitAt = (v: string): number | null => {
  const m = VOICE_SUBMIT.exec(v);
  return m ? m.index : null;
};
