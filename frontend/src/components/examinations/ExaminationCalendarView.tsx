import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { Button } from "../common/Button";
import { Card } from "../common/Card";
import { IconButton } from "../common/IconButton";
import type {
  ExaminationItem,
  ExaminationTypeOption,
} from "../../types/examination";

interface ExaminationCalendarViewProps {
  examinations: ExaminationItem[];
  examTypes: ExaminationTypeOption[];
  onSelectExam: (exam: ExaminationItem) => void;
  onCreateOnDate: (dateIso: string) => void;
  canCreate: boolean;
}

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

function toIsoDate(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${year}-${m}-${d}`;
}

export function ExaminationCalendarView({
  examinations,
  examTypes,
  onSelectExam,
  onCreateOnDate,
  canCreate,
}: ExaminationCalendarViewProps) {
  const today = new Date();
  const todayIso = toIsoDate(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  );

  const [cursor, setCursor] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1)
  );

  const year = cursor.getFullYear();
  const month = cursor.getMonth();

  const shortLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of examTypes) {
      map.set(t.value, t.shortLabel);
    }
    return map;
  }, [examTypes]);

  const examsByDate = useMemo(() => {
    const map = new Map<string, ExaminationItem[]>();
    for (const item of examinations) {
      const list = map.get(item.examDate) ?? [];
      list.push(item);
      map.set(item.examDate, list);
    }
    for (const [k, list] of map.entries()) {
      list.sort((a, b) => a.startTime.localeCompare(b.startTime));
      map.set(k, list);
    }
    return map;
  }, [examinations]);

  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const totalCells = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;

  const cells = Array.from({ length: totalCells }, (_, idx) => {
    const dayNum = idx - firstWeekday + 1;
    if (dayNum < 1 || dayNum > daysInMonth) return null;
    const iso = toIsoDate(year, month, dayNum);
    return { dayNum, iso, items: examsByDate.get(iso) ?? [] };
  });

  const monthTitle = cursor.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

  return (
    <Card className="overflow-hidden">
      <div
        className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3"
        style={{
          borderColor: "var(--mgr-border)",
          backgroundColor: "var(--mgr-surface-subtle)",
        }}
      >
        <div className="flex items-center gap-2">
          <IconButton
            label="Previous month"
            size="sm"
            onClick={() => setCursor(new Date(year, month - 1, 1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </IconButton>
          <h2
            className="min-w-[140px] text-center text-sm font-semibold tracking-tight"
            style={{ color: "var(--mgr-text-primary)" }}
          >
            {monthTitle}
          </h2>
          <IconButton
            label="Next month"
            size="sm"
            onClick={() => setCursor(new Date(year, month + 1, 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </IconButton>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden items-center gap-3 text-[11px] sm:flex">
            <span
              className="inline-flex items-center gap-1.5"
              style={{ color: "var(--mgr-text-secondary)" }}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: "var(--mgr-blue)" }}
              />
              Upcoming
            </span>
            <span
              className="inline-flex items-center gap-1.5"
              style={{ color: "var(--mgr-text-secondary)" }}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: "var(--mgr-text-muted)" }}
              />
              Completed
            </span>
            <span
              className="inline-flex items-center gap-1.5"
              style={{ color: "var(--mgr-text-secondary)" }}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: "var(--mgr-rose)" }}
              />
              Cancelled
            </span>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              setCursor(new Date(today.getFullYear(), today.getMonth(), 1))
            }
          >
            Today
          </Button>
        </div>
      </div>

      {/* Desktop / Tablet Month Grid */}
      <div className="hidden overflow-x-auto sm:block">
        <div className="grid min-w-[680px] grid-cols-7">
          {WEEKDAY_LABELS.map((day) => (
            <div
              key={day}
              className="border-b border-r px-2.5 py-2 text-[11px] font-semibold uppercase tracking-wider last:border-r-0"
              style={{
                borderColor: "var(--mgr-border)",
                color: "var(--mgr-text-muted)",
              }}
            >
              {day}
            </div>
          ))}

          {cells.map((cell, idx) => {
            const isLastCol = (idx + 1) % 7 === 0;
            if (!cell) {
              return (
                <div
                  key={`empty-${idx}`}
                  className={`min-h-[104px] border-b ${isLastCol ? "" : "border-r"}`}
                  style={{
                    borderColor: "var(--mgr-border)",
                    backgroundColor: "var(--mgr-surface-subtle)",
                    opacity: 0.45,
                  }}
                />
              );
            }

            const isToday = cell.iso === todayIso;
            return (
              <div
                key={cell.iso}
                className={`group flex min-h-[104px] flex-col gap-1.5 border-b p-2 ${isLastCol ? "" : "border-r"}`}
                style={{
                  borderColor: "var(--mgr-border)",
                  backgroundColor: isToday
                    ? "var(--mgr-blue-soft)"
                    : "transparent",
                }}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1 text-[11px] font-medium tabular-nums ${
                      isToday ? "font-semibold" : ""
                    }`}
                    style={{
                      backgroundColor: isToday
                        ? "var(--mgr-blue)"
                        : "transparent",
                      color: isToday
                        ? "#FFFFFF"
                        : "var(--mgr-text-secondary)",
                    }}
                  >
                    {cell.dayNum}
                  </span>
                  {canCreate && (
                    <button
                      type="button"
                      aria-label={`Schedule exam on ${cell.iso}`}
                      onClick={() => onCreateOnDate(cell.iso)}
                      className="cursor-pointer rounded p-0.5 opacity-0 transition-opacity hover:bg-[var(--mgr-surface-subtle)] group-hover:opacity-100 focus:opacity-100"
                      style={{ color: "var(--mgr-text-muted)" }}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="space-y-1">
                  {cell.items.slice(0, 3).map((item) => {
                    const isCancelled = item.status === "CANCELLED";
                    const isUpcoming = item.status === "UPCOMING";
                    const toneBg = isCancelled
                      ? "var(--mgr-rose-soft)"
                      : isUpcoming
                        ? "var(--mgr-blue-soft)"
                        : "var(--mgr-surface-subtle)";
                    const toneBorder = isCancelled
                      ? "var(--mgr-rose-border)"
                      : isUpcoming
                        ? "var(--mgr-blue-border)"
                        : "var(--mgr-border)";
                    const toneText = isCancelled
                      ? "var(--mgr-rose)"
                      : isUpcoming
                        ? "var(--mgr-blue)"
                        : "var(--mgr-text-secondary)";

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelectExam(item)}
                        className={`block w-full cursor-pointer rounded border px-1.5 py-1 text-left transition-colors hover:brightness-110 ${
                          isCancelled ? "line-through opacity-80" : ""
                        }`}
                        style={{
                          backgroundColor: toneBg,
                          borderColor: toneBorder,
                        }}
                        title={`${item.title} (${item.startTime}${item.endTime ? `–${item.endTime}` : ""})`}
                      >
                        <p
                          className="truncate text-[10px] font-semibold tabular-nums"
                          style={{ color: toneText }}
                        >
                          {item.startTime} ·{" "}
                          {shortLabelMap.get(item.examType) ?? item.examType}
                        </p>
                        <p
                          className="truncate text-[11px]"
                          style={{ color: "var(--mgr-text-primary)" }}
                        >
                          {item.subject.code} • {item.division.name}
                        </p>
                      </button>
                    );
                  })}
                  {cell.items.length > 3 && (
                    <p
                      className="px-1 text-[10px] font-medium"
                      style={{ color: "var(--mgr-text-muted)" }}
                    >
                      +{cell.items.length - 3} more
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Mobile Compact Month Agenda */}
      <div className="divide-y sm:hidden" style={{ borderColor: "var(--mgr-border)" }}>
        {cells.filter((c): c is NonNullable<typeof c> => c !== null && c.items.length > 0).length === 0 ? (
          <p
            className="px-4 py-8 text-center text-xs"
            style={{ color: "var(--mgr-text-muted)" }}
          >
            No examinations scheduled in {monthTitle}.
          </p>
        ) : (
          cells
            .filter(
              (c): c is NonNullable<typeof c> => c !== null && c.items.length > 0
            )
            .map((cell) => (
              <div key={cell.iso} className="space-y-2 p-3">
                <p
                  className="text-xs font-semibold tabular-nums"
                  style={{ color: "var(--mgr-text-secondary)" }}
                >
                  {cell.iso}
                </p>
                {cell.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectExam(item)}
                    className="block w-full cursor-pointer rounded-lg border p-2.5 text-left"
                    style={{
                      backgroundColor: "var(--mgr-surface-subtle)",
                      borderColor: "var(--mgr-border)",
                    }}
                  >
                    <p
                      className="text-xs font-semibold"
                      style={{ color: "var(--mgr-text-primary)" }}
                    >
                      {item.title}
                    </p>
                    <p
                      className="mt-0.5 text-[11px] tabular-nums"
                      style={{ color: "var(--mgr-text-secondary)" }}
                    >
                      {item.startTime}
                      {item.endTime ? `–${item.endTime}` : ""} ·{" "}
                      {item.subject.code} · Div {item.division.name}
                    </p>
                  </button>
                ))}
              </div>
            ))
        )}
      </div>
    </Card>
  );
}
