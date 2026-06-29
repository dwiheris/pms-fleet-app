import { differenceInDays, parseISO } from "date-fns";

export type Bucket = "overdue" | "due_soon" | "upcoming" | "ok" | "unknown";

export function bucketFromDate(nextDate?: string | null, now = new Date()): Bucket {
  if (!nextDate) return "unknown";
  let d: Date;
  try {
    d = parseISO(nextDate);
  } catch {
    return "unknown";
  }
  const days = differenceInDays(d, now);
  if (days < 0) return "overdue";
  if (days <= 90) return "due_soon";
  if (days <= 180) return "upcoming";
  return "ok";
}

export const bucketLabel: Record<Bucket, string> = {
  overdue: "Overdue",
  due_soon: "Due ≤ 90 days",
  upcoming: "Due ≤ 180 days",
  ok: "OK",
  unknown: "No date",
};

export const bucketStyles: Record<Bucket, string> = {
  overdue: "bg-destructive text-destructive-foreground",
  due_soon: "bg-warning text-warning-foreground",
  upcoming: "bg-info text-info-foreground",
  ok: "bg-success text-success-foreground",
  unknown: "bg-muted text-muted-foreground",
};
