"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { Icon } from "@/app/components/icons";
import { goToLoginIfSignedOut } from "@/app/components/session";
import { Banner, Button, Chip, cx } from "@/app/components/ui";

type Result = { created: number; rejected: { row: number; reason: string }[] };

const TEMPLATE = "name,phone,language,discharge date,procedure\nAsha K.,98765 43210,Hindi,30/11/2026,LSCS\nMeena R.,91234 56780,Tamil,30/11/2026,LSCS\n";

function downloadTemplate() {
  const url = URL.createObjectURL(new Blob([TEMPLATE], { type: "text/csv" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: "discharge-list-template.csv" });
  a.click();
  URL.revokeObjectURL(url);
}

export function ExcelImport() {
  const id = useId();
  const [file, setFile] = useState<File | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  async function importList() {
    if (!file) return setError("Choose the Excel or CSV file first.");
    if (file.size > 1024 * 1024) return setError("The list is too large. Keep it under 1 MB (about 200 patients).");
    setPending(true);
    setError(null);
    setResult(null);
    try {
      const fd = new FormData();
      fd.append("file", file, file.name);
      const res = await fetch("/api/intake/excel", { method: "POST", body: fd });
      if (goToLoginIfSignedOut(res)) return;
      const data = (await res.json().catch(() => ({}))) as Partial<Result> & { error?: string };
      if (!res.ok) return setError(data.error ?? "Could not import the list.");
      setResult({ created: data.created ?? 0, rejected: data.rejected ?? [] });
    } catch {
      setError("Network problem. Check the connection and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mt-5 space-y-4">
      <div className="grid gap-3 text-sm sm:grid-cols-3">
        {[
          ["1", "Columns", "name · phone · discharge date (language, procedure optional)"],
          ["2", "Dates", "30/11/2026 or 2026-11-30"],
          ["3", "Limit", "200 patients · 1 MB"],
        ].map(([n, t, s]) => (
          <div key={n} className="rounded-xl bg-paper p-3">
            <p className="font-semibold">
              <span className="mr-1.5 text-brand">{n}</span>
              {t}
            </p>
            <p className="mt-0.5 text-xs text-muted">{s}</p>
          </div>
        ))}
      </div>

      <label
        htmlFor={id}
        className={cx(
          "flex min-h-28 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed p-5 text-center transition",
          file ? "border-brand bg-teal-50/40" : "border-line hover:border-brand/50 hover:bg-paper/60",
        )}
      >
        <Icon.Sheet className="text-brand" />
        <span className="max-w-full truncate font-semibold">{file ? file.name : "Choose the discharge list"}</span>
        <span className="text-xs text-muted">Excel (.xlsx) or CSV</span>
        <input
          id={id}
          type="file"
          accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="sr-only"
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            setResult(null);
          }}
        />
      </label>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" onClick={importList} disabled={pending}>
          {pending ? "Importing…" : "Import list"}
        </Button>
        <button type="button" onClick={downloadTemplate} className="h-11 rounded-xl px-3 text-sm font-semibold text-brand hover:bg-teal-50">
          Download template
        </button>
      </div>

      {error ? <Banner tone="red" title="Couldn't import the list">{error}</Banner> : null}

      {result ? (
        <div className="space-y-3 rounded-2xl border border-line bg-white p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Chip tone="green">{result.created} added as drafts</Chip>
            {result.rejected.length ? <Chip tone="amber">{result.rejected.length} rows skipped</Chip> : null}
            <Link href="/dashboard" className="ml-auto text-sm font-semibold text-brand hover:underline">
              Open dashboard →
            </Link>
          </div>
          {result.rejected.length ? (
            <ul className="divide-y divide-line text-sm">
              {result.rejected.map((r) => (
                <li key={r.row} className="flex gap-3 py-1.5">
                  <span className="w-14 shrink-0 font-mono text-xs text-muted">Row {r.row}</span>
                  {r.reason}
                </li>
              ))}
            </ul>
          ) : null}
          <p className="text-xs text-muted">Each patient still needs a plan: open the draft, then dictate or upload the summary.</p>
        </div>
      ) : null}
    </div>
  );
}
