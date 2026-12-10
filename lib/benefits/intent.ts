import type { BenefitIntent } from "@/lib/benefits/lookup";

// Billing and scheme questions on WhatsApp ("hospital extra paise maang raha
// hai", "Ayushman card", "insurance claim atka hai") picked out by code, not a
// model. Conservative: a word pair must match, otherwise the message is a
// normal check-in reply. The answer itself always comes from the reviewed
// table in content/benefits/benefits.json.

const has = (t: string, re: RegExp) => re.test(t);

const SCHEME = /\b(ayushman|pm-?jay|pmjay|golden card|abha card)\b|आयुष्मान|ஆயுஷ்மான்|ಆಯುಷ್ಮಾನ್/i;
const MONEY = /\b(paise?|paisa|money|charge[sd]?|extra|fees?|bill|maang|rupees?|rs)\b|पैसे|पैसा|फीस|बिल|पணம்|ಹಣ/i;
const INSURANCE = /\b(insurance|bima|beema|tpa|claim|policy|mediclaim)\b|बीमा|காப்பீடு|ವಿಮೆ/i;
const DELAY = /\b(delay|der|late|wait|waiting|ruk|atka|pending|approval|approve)\b|देर|रुका|अटका/i;
const AFTER = /\b(after|baad|post|reimburse\w*|medicines?|dawai|dava)\b|बाद|दवा/i;
const RECORDS = /\b(reports?|records?|discharge summary|case ?sheet)\b|रिपोर्ट|रिकॉर्ड/i;
const GET = /\b(copy|chahiye|need|want|get|milegi|milega|kaise|how)\b|चाहिए|कैसे|मिलेगी/i;
const PHARMACY = /\b(pharmacy|medical store|chemist|bahar se|outside|hospital ki dukaan)\b|बाहर से/i;
const GOVT = /\b(sarkari|government|govt)\b|सरकारी/i;
const FREE = /\b(free|muft|paise?|paisa|charge)\b|मुफ्त|पैसे/i;

export function benefitIntent(text: string): BenefitIntent | null {
  const t = text.slice(0, 600);
  if (has(t, SCHEME) && has(t, MONEY)) return "pmjay_extra_charge";
  if (has(t, INSURANCE) && has(t, DELAY)) return "insurance_discharge_delay";
  if (has(t, INSURANCE) && has(t, AFTER)) return "insurance_post_discharge";
  if (has(t, RECORDS) && has(t, GET)) return "records_access";
  if (has(t, PHARMACY)) return "pharmacy_choice";
  if (has(t, GOVT) && has(t, FREE)) return "govt_csection_free";
  if (has(t, SCHEME)) return "pmjay_extra_charge";
  return null;
}
