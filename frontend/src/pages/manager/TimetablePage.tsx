import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  CalendarDays,
  MapPin,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { Button } from "../../components/common/Button";
import { Card } from "../../components/common/Card";
import { ConfirmDialog } from "../../components/common/ConfirmDialog";
import { EmptyState } from "../../components/common/EmptyState";
import { IconButton } from "../../components/common/IconButton";
import { PageHeader } from "../../components/common/PageHeader";
import { Skeleton } from "../../components/common/Skeleton";
import { TimetableEntryModal } from "../../components/timetable/TimetableEntryModal";
import {
  deleteTimetableEntryApi,
  fetchTimetableEntries,
  fetchTimetableOptions,
} from "../../services/timetable.api";
import type {
  DayOfWeek,
  TimetableEntry,
  TimetableOptions,
} from "../../types/timetable";

const DISPLAY_DAYS: readonly DayOfWeek[] = [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
];

function shortDay(day: DayOfWeek): string {
  return day.slice(0, 3);
}

function fullDay(day: DayOfWeek): string {
  return day.charAt(0) + day.slice(1).toLowerCase();
}

export function TimetablePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [options, setOptions] = useState<TimetableOptions | null>(null);
  const [selectedYear, setSelectedYear] = useState(() => searchParams.get("year") ?? "");
  const [selectedDivisionId, setSelectedDivisionId] = useState(
    () => searchParams.get("divisionId") ?? ""
  );
  const [selectedDay, setSelectedDay] = useState<DayOfWeek | "ALL">(() => {
    const raw = (searchParams.get("day") ?? "ALL").toUpperCase();
    return DISPLAY_DAYS.includes(raw as DayOfWeek) ? (raw as DayOfWeek) : "ALL";
  });
  const [entries, setEntries] = useState<TimetableEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<TimetableEntry | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TimetableEntry | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const availableYears = useMemo(() => {
    const set = new Set<string>();
    for (const d of options?.divisions ?? []) {
      set.add(d.academicYear);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [options]);

  const filteredDivisions = useMemo(() => {
    const list = options?.divisions ?? [];
    if (!selectedYear) return list;
    return list.filter((d) => d.academicYear === selectedYear);
  }, [options, selectedYear]);

  useEffect(() => {
    let active = true;
    void fetchTimetableOptions().then((res) => {
      if (!active) return;
      if (res.error || !res.data) {
        setError(res.error?.message ?? "Unable to load divisions.");
        setIsLoading(false);
        return;
      }
      setOptions(res.data);
      const urlDiv = searchParams.get("divisionId") ?? "";
      const validUrlDiv = res.data.divisions.find((d) => d.id === urlDiv);
      const firstDiv = validUrlDiv?.id ?? res.data.divisions[0]?.id ?? "";
      setSelectedDivisionId(firstDiv);
      if (!firstDiv) {
        setIsLoading(false);
      }
    });
    return () => {
      active = false;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!options) return;
    const next = new URLSearchParams();
    if (selectedYear) next.set("year", selectedYear);
    if (selectedDivisionId) next.set("divisionId", selectedDivisionId);
    if (selectedDay !== "ALL") next.set("day", selectedDay);
    setSearchParams(next, { replace: true });
  }, [options, selectedYear, selectedDivisionId, selectedDay, setSearchParams]);

  const activeDivision = useMemo(
    () =>
      filteredDivisions.find((d) => d.id === selectedDivisionId) ??
      filteredDivisions[0] ??
      null,
    [filteredDivisions, selectedDivisionId]
  );

  const matchingSubjects = useMemo(() => {
    if (!activeDivision) return [];
    return (options?.subjects ?? []).filter(
      (s) =>
        s.institutionId === activeDivision.institutionId &&
        s.departmentId === activeDivision.departmentId
    );
  }, [options, activeDivision]);

  const loadEntries = useCallback(async () => {
    if (!activeDivision) return;
    setIsLoading(true);
    setError(null);
    const res = await fetchTimetableEntries(
      activeDivision.id,
      activeDivision.academicYear
    );
    setIsLoading(false);
    if (res.error || !res.data) {
      setError(res.error?.message ?? "Unable to load timetable.");
      return;
    }
    setEntries(res.data);
  }, [activeDivision]);

  useEffect(() => {
    if (activeDivision) {
      void loadEntries();
    }
  }, [activeDivision, loadEntries]);

  const groupedByDay = useMemo(() => {
    const map = new Map<DayOfWeek, TimetableEntry[]>();
    for (const day of DISPLAY_DAYS) {
      map.set(day, []);
    }
    for (const entry of entries) {
      const list = map.get(entry.dayOfWeek) ?? [];
      list.push(entry);
      map.set(entry.dayOfWeek, list);
    }
    for (const [day, list] of map.entries()) {
      list.sort((a, b) => a.startTime.localeCompare(b.startTime));
      map.set(day, list);
    }
    return map;
  }, [entries]);

  const visibleDays =
    selectedDay === "ALL" ? DISPLAY_DAYS : ([selectedDay] as const);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    const res = await deleteTimetableEntryApi(deleteTarget.id);
    setIsDeleting(false);
    setDeleteTarget(null);

    if (res.error) {
      setError(res.error.message);
      return;
    }
    void loadEntries();
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        title="Timetable"
        description="Manage weekly class schedules by division with automatic overlap prevention."
        actions={
          <Button
            variant="primary"
            size="sm"
            disabled={!activeDivision || matchingSubjects.length === 0}
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={() => {
              setEditTarget(null);
              setModalOpen(true);
            }}
          >
            Add Entry
          </Button>
        }
      />

      {/* Division Selector & Weekday Tabs */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          {availableYears.length > 1 && (
            <select
              value={selectedYear}
              aria-label="Filter by academic year"
              onChange={(e) => {
                const yr = e.target.value;
                setSelectedYear(yr);
                const firstMatch = (options?.divisions ?? []).find(
                  (d) => !yr || d.academicYear === yr
                );
                if (firstMatch) setSelectedDivisionId(firstMatch.id);
              }}
              className="h-9 rounded-lg border px-3 text-sm outline-none focus:border-[var(--mgr-blue)]"
              style={{
                backgroundColor: "var(--mgr-surface)",
                borderColor: "var(--mgr-border)",
                color: "var(--mgr-text-primary)",
              }}
            >
              <option value="">All years</option>
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          )}

          <select
            value={activeDivision?.id ?? ""}
            aria-label="Select division"
            onChange={(e) => setSelectedDivisionId(e.target.value)}
            className="h-9 rounded-lg border px-3 text-sm outline-none focus:border-[var(--mgr-blue)]"
            style={{
              backgroundColor: "var(--mgr-surface)",
              borderColor: "var(--mgr-border)",
              color: "var(--mgr-text-primary)",
            }}
          >
            {filteredDivisions.length === 0 ? (
              <option value="">No divisions in scope</option>
            ) : (
              filteredDivisions.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.department.code} • Division {d.name} ({d.academicYear})
                </option>
              ))
            )}
          </select>

          {activeDivision && (
            <span
              className="rounded-md border px-2.5 py-1 text-xs font-medium tabular-nums"
              style={{
                backgroundColor: "var(--mgr-surface-subtle)",
                borderColor: "var(--mgr-border)",
                color: "var(--mgr-text-secondary)",
              }}
            >
              {activeDivision.academicYear}
            </span>
          )}
        </div>

        <div
          role="tablist"
          aria-label="Filter timetable by weekday"
          className="inline-flex flex-wrap gap-1 rounded-xl border p-1"
          style={{
            backgroundColor: "var(--mgr-surface-subtle)",
            borderColor: "var(--mgr-border)",
          }}
        >
          {(["ALL", ...DISPLAY_DAYS] as const).map((day) => {
            const isActive = selectedDay === day;
            return (
              <button
                key={day}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setSelectedDay(day)}
                className="mgr-press cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium"
                style={{
                  backgroundColor: isActive
                    ? "var(--mgr-surface)"
                    : "transparent",
                  color: isActive
                    ? "var(--mgr-text-primary)"
                    : "var(--mgr-text-secondary)",
                  border: isActive
                    ? "1px solid var(--mgr-border-hover)"
                    : "1px solid transparent",
                }}
              >
                {day === "ALL" ? "All" : shortDay(day)}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs sm:text-sm"
          style={{
            backgroundColor: "var(--mgr-rose-soft)",
            borderColor: "var(--mgr-rose-border)",
            color: "var(--mgr-text-primary)",
          }}
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              style={{ color: "var(--mgr-rose)" }}
            />
            <span>{error}</span>
          </div>
          {activeDivision && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void loadEntries()}
            >
              Retry
            </Button>
          )}
        </div>
      )}

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((idx) => (
            <Card key={idx} className="space-y-3 p-4">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-16 rounded-lg" />
              <Skeleton className="h-16 rounded-lg" />
            </Card>
          ))}
        </div>
      ) : !activeDivision ? (
        <Card>
          <EmptyState
            icon={<CalendarDays className="h-5 w-5" />}
            title="No divisions available"
            description="Create or assign a division in your authorised scope to manage weekly timetables."
          />
        </Card>
      ) : entries.length === 0 ? (
        <Card>
          <EmptyState
            icon={<CalendarDays className="h-5 w-5" />}
            title="No timetable entries yet"
            description={`Start adding class slots for Division ${activeDivision.name} (${activeDivision.academicYear}).`}
            action={
              matchingSubjects.length > 0 ? (
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                  onClick={() => {
                    setEditTarget(null);
                    setModalOpen(true);
                  }}
                >
                  Add First Entry
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <div
          className={`grid grid-cols-1 gap-4 ${
            selectedDay === "ALL" ? "md:grid-cols-2 xl:grid-cols-3" : ""
          }`}
        >
          {visibleDays.map((day) => {
            const dayEntries = groupedByDay.get(day) ?? [];
            return (
              <Card key={day} className="flex flex-col overflow-hidden">
                <div
                  className="flex items-center justify-between border-b px-4 py-3"
                  style={{
                    borderColor: "var(--mgr-border)",
                    backgroundColor: "var(--mgr-surface-subtle)",
                  }}
                >
                  <h2
                    className="text-xs font-semibold uppercase tracking-wider"
                    style={{ color: "var(--mgr-text-primary)" }}
                  >
                    {fullDay(day)}
                  </h2>
                  <span
                    className="text-[11px] tabular-nums"
                    style={{ color: "var(--mgr-text-muted)" }}
                  >
                    {dayEntries.length}{" "}
                    {dayEntries.length === 1 ? "slot" : "slots"}
                  </span>
                </div>

                {dayEntries.length === 0 ? (
                  <p
                    className="px-4 py-6 text-center text-xs"
                    style={{ color: "var(--mgr-text-muted)" }}
                  >
                    No classes scheduled.
                  </p>
                ) : (
                  <div className="space-y-2.5 p-3">
                    {dayEntries.map((item) => (
                      <article
                        key={item.id}
                        className="group rounded-lg border p-3 transition-colors hover:border-[var(--mgr-border-hover)]"
                        style={{
                          backgroundColor: "var(--mgr-surface-subtle)",
                          borderColor: "var(--mgr-border)",
                        }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p
                              className="text-[11px] font-semibold tabular-nums"
                              style={{ color: "var(--mgr-blue)" }}
                            >
                              {item.startTime} – {item.endTime}
                            </p>
                            <h3
                              className="mt-1 truncate text-sm font-medium"
                              style={{ color: "var(--mgr-text-primary)" }}
                            >
                              {item.subject.name}
                            </h3>
                            <p
                              className="text-[11px]"
                              style={{ color: "var(--mgr-text-secondary)" }}
                            >
                              {item.subject.code}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-0.5">
                            <IconButton
                              label="Edit entry"
                              size="sm"
                              onClick={() => {
                                setEditTarget(item);
                                setModalOpen(true);
                              }}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </IconButton>
                            <IconButton
                              label="Delete entry"
                              size="sm"
                              onClick={() => setDeleteTarget(item)}
                            >
                              <Trash2
                                className="h-3.5 w-3.5"
                                style={{ color: "var(--mgr-rose)" }}
                              />
                            </IconButton>
                          </div>
                        </div>

                        {item.room && (
                          <div
                            className="mt-2 inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px]"
                            style={{
                              backgroundColor: "var(--mgr-surface)",
                              borderColor: "var(--mgr-border)",
                              color: "var(--mgr-text-secondary)",
                            }}
                          >
                            <MapPin className="h-3 w-3" />
                            <span>{item.room}</span>
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <TimetableEntryModal
        open={modalOpen}
        entry={editTarget}
        division={activeDivision}
        subjects={matchingSubjects}
        defaultDay={selectedDay === "ALL" ? "MONDAY" : selectedDay}
        onClose={() => setModalOpen(false)}
        onSaved={() => void loadEntries()}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete timetable entry?"
        description={`Remove ${deleteTarget?.subject.code ?? "this entry"} (${deleteTarget?.startTime ?? ""}–${deleteTarget?.endTime ?? ""}) on ${deleteTarget ? fullDay(deleteTarget.dayOfWeek) : ""}?`}
        confirmLabel="Delete"
        danger
        isBusy={isDeleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}

export default TimetablePage;
