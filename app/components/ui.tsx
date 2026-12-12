import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Icon } from "@/app/components/icons";
import { TIMING } from "@/lib/config/constants";

// One system for the whole staff app: one card style, one radius scale, one
// button pair, and status shown as colour + icon + word (never colour alone).

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

// ---------- Layout ----------

export function PageHeader({
  eyebrow,
  title,
  meta,
  action,
}: {
  eyebrow?: string;
  title: string;
  meta?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow ? <p className="text-xs font-semibold tracking-wider text-muted uppercase">{eyebrow}</p> : null}
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-balance sm:text-3xl">{title}</h1>
        {meta ? <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">{meta}</div> : null}
      </div>
      {action}
    </div>
  );
}

export function Card({ className, ...rest }: ComponentProps<"div">) {
  return <div className={cx("rounded-2xl border border-line bg-white shadow-xs", className)} {...rest} />;
}

export function SectionTitle({ icon, children, count }: { icon?: ReactNode; children: ReactNode; count?: number }) {
  return (
    <h2 className="flex items-center gap-2 text-base font-semibold">
      {icon ? <span className="text-muted">{icon}</span> : null}
      {children}
      {count !== undefined ? (
        <span className="rounded-full bg-paper px-2 py-0.5 text-xs font-semibold text-muted tabular-nums">{count}</span>
      ) : null}
    </h2>
  );
}

// ---------- Buttons ----------

const buttonBase =
  "inline-flex h-11 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold transition " +
  "active:translate-y-px disabled:pointer-events-none disabled:opacity-60";
const buttonKinds = {
  primary: "bg-brand text-white shadow-sm hover:bg-brand-dark hover:-translate-y-px",
  secondary: "border border-line bg-white text-ink hover:-translate-y-px hover:border-ink/25",
  danger: "bg-red-flag text-white hover:-translate-y-px hover:brightness-95",
} as const;

export function Button({
  kind = "primary",
  className,
  ...rest
}: ComponentProps<"button"> & { kind?: keyof typeof buttonKinds }) {
  return <button className={cx(buttonBase, buttonKinds[kind], className)} {...rest} />;
}

/** Small inline spinner for buttons that are working. */
export function Spinner({ className }: { className?: string }) {
  return <span aria-hidden className={cx("inline-block size-4 animate-spin rounded-full border-2 border-current border-r-transparent", className)} />;
}

/** Full-screen "working on it" layer for slow steps (AI draft, card). */
export function LoadingOverlay({ show, title, detail }: { show: boolean; title: string; detail?: string }) {
  if (!show) return null;
  return (
    <div role="status" aria-live="polite" className="fixed inset-0 z-50 grid place-items-center bg-paper/80 backdrop-blur-sm print:hidden">
      <div className="flex max-w-sm flex-col items-center gap-3 rounded-2xl bg-white px-8 py-7 text-center shadow-xl ring-1 ring-line">
        <Spinner className="size-9 border-[3px] text-brand" />
        <p className="text-lg font-bold">{title}</p>
        {detail ? <p className="text-sm text-muted">{detail}</p> : null}
      </div>
    </div>
  );
}

export function ButtonLink({
  kind = "primary",
  className,
  ...rest
}: ComponentProps<typeof Link> & { kind?: keyof typeof buttonKinds }) {
  return <Link className={cx(buttonBase, buttonKinds[kind], className)} {...rest} />;
}

// ---------- Status ----------

export type Tone = "red" | "amber" | "green" | "neutral" | "brand";

const toneClasses: Record<Tone, string> = {
  red: "bg-red-50 text-red-flag ring-red-flag/20",
  amber: "bg-amber-50 text-amber-flag ring-amber-flag/25",
  green: "bg-emerald-50 text-green-flag ring-green-flag/20",
  neutral: "bg-paper text-muted ring-line",
  brand: "bg-teal-50 text-brand ring-brand/20",
};

const toneIcon: Record<Tone, ReactNode> = {
  red: <Icon.Alert size={14} />,
  amber: <Icon.Clock size={14} />,
  green: <Icon.CheckCircle size={14} />,
  neutral: null,
  brand: null,
};

export function Chip({ tone = "neutral", icon, children }: { tone?: Tone; icon?: ReactNode; children: ReactNode }) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ring-1 ring-inset",
        toneClasses[tone],
      )}
    >
      {icon === undefined ? toneIcon[tone] : icon}
      {children}
    </span>
  );
}

export function StatTile({
  label,
  value,
  tone = "neutral",
  icon,
  hint,
}: {
  label: string;
  value: number;
  tone?: Tone;
  icon: ReactNode;
  hint?: string;
}) {
  const valueColour =
    tone === "red" && value > 0
      ? "text-red-flag"
      : tone === "amber" && value > 0
        ? "text-amber-flag"
        : tone === "brand"
          ? "text-brand"
          : "text-ink";
  return (
    <Card className="flex items-center gap-4 p-4">
      <span className={cx("grid size-11 shrink-0 place-items-center rounded-xl ring-1 ring-inset", toneClasses[tone])}>
        {icon}
      </span>
      <div className="min-w-0">
        <p className={cx("text-3xl leading-none font-bold tabular-nums", valueColour)}>{value}</p>
        <p className="mt-1 truncate text-sm text-muted">{label}</p>
        {hint ? <p className="truncate text-xs text-muted/80">{hint}</p> : null}
      </div>
    </Card>
  );
}

export function EmptyState({ icon, title, hint }: { icon: ReactNode; title: string; hint?: string }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line bg-white/60 px-6 py-10 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-emerald-50 text-green-flag">{icon}</span>
      <p className="font-semibold">{title}</p>
      {hint ? <p className="max-w-sm text-sm text-muted">{hint}</p> : null}
    </div>
  );
}

export function Banner({ tone, title, children }: { tone: "amber" | "red" | "brand"; title: string; children?: ReactNode }) {
  return (
    <div role="status" className={cx("flex gap-3 rounded-2xl p-4 ring-1 ring-inset", toneClasses[tone])}>
      <span className="mt-0.5 shrink-0">{tone === "brand" ? <Icon.Sparkle size={18} /> : <Icon.Alert size={18} />}</span>
      <div className="text-sm">
        <p className="font-semibold">{title}</p>
        {children ? <div className="mt-0.5 opacity-90">{children}</div> : null}
      </div>
    </div>
  );
}

// ---------- Steps ----------

/** The intake journey, shown the same on every screen. */
export const STEPS = ["Plan", "Patient", "Review", "Approve"] as const;

export function Stepper({ steps, current }: { steps: readonly string[]; current: number }) {
  return (
    <ol className="flex flex-wrap items-center gap-2 text-sm" aria-label="Progress">
      {steps.map((s, i) => {
        const state = i < current ? "done" : i === current ? "now" : "next";
        return (
          <li key={s} className="flex items-center gap-2">
            <span
              aria-current={state === "now" ? "step" : undefined}
              className={cx(
                "flex items-center gap-2 rounded-full py-1 pr-3 pl-1 font-medium",
                state === "now" ? "bg-brand text-white" : state === "done" ? "bg-teal-50 text-brand" : "bg-paper text-muted",
              )}
            >
              <span
                className={cx(
                  "grid size-6 place-items-center rounded-full text-xs font-bold",
                  state === "now" ? "bg-white/20" : state === "done" ? "bg-brand text-white" : "bg-white ring-1 ring-line",
                )}
              >
                {state === "done" ? <Icon.Check size={14} /> : i + 1}
              </span>
              {s}
            </span>
            {i < steps.length - 1 ? <span className="h-px w-4 bg-line" aria-hidden /> : null}
          </li>
        );
      })}
    </ol>
  );
}

/** The check-in days as dots: done, today and upcoming, at a glance. */
export function CheckinDots({ day, days = TIMING.checkinDays }: { day: number; days?: readonly number[] }) {
  return (
    <span className="inline-flex items-center gap-1" aria-label={`Day ${day}; check-ins on days ${days.join(", ")}`}>
      {days.map((d) => (
        <span
          key={d}
          title={`Day ${d}`}
          className={cx(
            "grid h-5 min-w-5 place-items-center rounded-full px-1 text-[10px] font-bold tabular-nums",
            day > d ? "bg-brand text-white" : day === d ? "bg-teal-50 text-brand ring-1 ring-brand" : "bg-paper text-muted",
          )}
        >
          {d}
        </span>
      ))}
    </span>
  );
}

export function Initials({ name }: { name: string }) {
  const letters = name
    .replace(/\(.*?\)/g, "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join("");
  return (
    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-teal-50 text-sm font-bold text-brand" aria-hidden>
      {letters || "?"}
    </span>
  );
}
