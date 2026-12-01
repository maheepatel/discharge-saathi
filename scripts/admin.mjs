// Go-live admin: create the real hospital and real staff accounts.
// Run in YOUR terminal (it prints one-time passwords on screen only):
//
//   node --env-file=.env.local scripts/admin.mjs hospital --name "Your Hospital" --whatsapp +919876543210 --ward +918012345678 --city Bengaluru
//   node --env-file=.env.local scripts/admin.mjs staff --hospital <hospital-id> --email nurse@yourhospital.in --name "Sister Priya" --role nurse [--phone +91…] [--alerts]
//   node --env-file=.env.local scripts/admin.mjs list
//   Add --google to a staff command for a Google-only login (no password; they
//   sign in with "Continue with Google" using that exact email).
//
// Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local.
// The secret key bypasses row-level security: never paste it anywhere else.

import { randomInt } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

// Origin only: a pasted ".../rest/v1/" suffix gives "Invalid path specified in request URL".
const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const url = rawUrl && URL.canParse(rawUrl) ? new URL(rawUrl).origin : rawUrl;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY. Run with: node --env-file=.env.local scripts/admin.mjs …");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const [, , command, ...rest] = process.argv;
const args = {};
for (let i = 0; i < rest.length; i++) {
  const k = rest[i];
  if (!k?.startsWith("--")) continue;
  const next = rest[i + 1];
  if (next === undefined || next.startsWith("--")) args[k.slice(2)] = true;
  else args[k.slice(2)] = rest[++i];
}

const E164 = /^\+[1-9]\d{7,14}$/;
const need = (name, test, msg) => {
  const v = args[name];
  if (typeof v !== "string" || (test && !test(v))) {
    console.error(`--${name}: ${msg}`);
    process.exit(1);
  }
  return v;
};
function password() {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#%";
  return Array.from({ length: 18 }, () => chars[randomInt(chars.length)]).join("");
}

async function main() {
  if (command === "hospital") {
    const name = need("name", (v) => v.length >= 3, "hospital name, at least 3 characters");
    const whatsapp = need("whatsapp", (v) => E164.test(v), "the hospital WhatsApp number in +91XXXXXXXXXX form");
    const ward = args.ward ? need("ward", (v) => E164.test(v), "ward phone in +91XXXXXXXXXX form") : null;
    const { data, error } = await db
      .from("hospitals")
      .insert({ name, whatsapp_display_e164: whatsapp, ward_phone_e164: ward, city: typeof args.city === "string" ? args.city : null })
      .select("id")
      .single();
    if (error) throw new Error(`Could not create the hospital: ${error.message}`);
    console.log(`Hospital created. Its id (use it for staff):\n  ${data.id}`);
  } else if (command === "staff") {
    const hospitalId = need("hospital", (v) => /^[0-9a-f-]{36}$/i.test(v), "the hospital id printed by the hospital command");
    const email = need("email", (v) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), "a real work email");
    const name = need("name", (v) => v.length >= 2, "staff display name");
    const role = need("role", (v) => ["nurse", "doctor", "admin"].includes(v), "nurse, doctor or admin");
    const phone = args.phone ? need("phone", (v) => E164.test(v), "phone in +91XXXXXXXXXX form") : null;
    const googleOnly = Boolean(args.google);
    // --password is only for public demo accounts (demo data only); real staff get a random one.
    const given = typeof args.password === "string" && args.password.length >= 10 ? args.password : null;
    const temp = googleOnly ? null : (given ?? password());
    const { data: user, error } = await db.auth.admin.createUser({ email, email_confirm: true, ...(temp ? { password: temp } : {}) });
    if (error) throw new Error(`Could not create the login: ${error.message}`);
    const { error: staffError } = await db.from("staff").insert({
      user_id: user.user.id,
      hospital_id: hospitalId,
      role,
      display_name: name,
      phone_e164: phone,
      receives_escalations: Boolean(args.alerts),
    });
    if (staffError) {
      await db.auth.admin.deleteUser(user.user.id); // don't leave a login without a staff row
      throw new Error(`Could not add the staff row: ${staffError.message}`);
    }
    console.log(`Staff account ready: ${email} (${role})`);
    if (given) {
      console.log("Password set from --password (demo account).");
    } else if (temp) {
      console.log(`One-time password (shown once, share it in person): ${temp}`);
      console.log("They should change it after first sign-in (Supabase → Authentication → Users → Send password recovery).");
    } else {
      console.log("Google-only login: they click 'Continue with Google' and pick this exact email.");
    }
  } else if (command === "list") {
    const { data: hs, error } = await db.from("hospitals").select("id, name, whatsapp_display_e164, city").limit(50);
    if (error) throw new Error(error.message);
    const { data: st } = await db.from("staff").select("hospital_id, role, display_name, receives_escalations").limit(200);
    for (const h of hs ?? []) {
      console.log(`${h.name}  ${h.city ?? ""}  WhatsApp ${h.whatsapp_display_e164 ?? "(not set)"}\n  id ${h.id}`);
      for (const s of (st ?? []).filter((x) => x.hospital_id === h.id)) console.log(`    · ${s.display_name} (${s.role})${s.receives_escalations ? " · gets alerts" : ""}`);
    }
  } else {
    console.log("Commands: hospital | staff | list   (see the top of scripts/admin.mjs)");
  }
}

try {
  await main();
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
}
