import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  Ban,
  Calendar,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  List,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "../../components/common/Button";
import { Card } from "../../components/common/Card";
import { ConfirmDialog } from "../../components/common/ConfirmDialog";
import { EmptyState } from "../../components/common/EmptyState";
import { IconButton } from "../../components/common/IconButton";
import { PageHeader } from "../../components/common/PageHeader";
import { Skeleton } from "../../components/common/Skeleton";
import { StatusBadge, type BadgeTone } from "../../components/common/StatusBadge";
import { ExaminationCalendarView } from "../../components/examinations/ExaminationCalendarView";
import {
  ExaminationModal,
  type ExaminationModalMode,
} from "../../components/examinations/ExaminationModal";
import {
  cancelExaminationApi,
  deleteExaminationApi,
  fetchExaminationOptions,
  fetchExaminationsPaginated,
  restoreExaminationApi,
  type ExaminationPagination,
} from "../../services/examinations.api";
import type {
  ExaminationItem,
  ExaminationOptions,
  ExaminationStatus,
  ExaminationStatusFilter,
  ExaminationType,
} from "../../types/examination";

const STATUS_TABS: readonly { value: ExaminationStatusFilter; label: string }[] = [
  { value: "UPCOMING", label: "Upcoming" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
  { value: "ALL", label: "All" },
];
const PAGE_SIZE_OPTIONS = [10, 15, 25, 50] as const;
const DEFAULT_PAGE_SIZE = 15;

function getStatusBadgeTone(status: ExaminationStatus): BadgeTone {
  switch (status) {
    case "UPCOMING":
      return "blue";
    case "COMPLETED":
      return "success";
    case "CANCELLED":
      return "rose";
  }
}

function getStatusLabel(status: ExaminationStatus): string {
  switch (status) {
    case "UPCOMING":
      return "Upcoming";
    case "COMPLETED":
      return "Completed";
    case "CANCELLED":
      return "Cancelled";
  }
}

function formatReadableDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function ExaminationsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [options, setOptions] = useState<ExaminationOptions | null>(null);
  const [searchInput, setSearchInput] = useState(() => searchParams.get("search") ?? "");
  const [debouncedSearch, setDebouncedSearch] = useState(
    () => (searchParams.get("search") ?? "").trim()
  );
  const [selectedDivisionId, setSelectedDivisionId] = useState(
    () => searchParams.get("divisionId") ?? ""
  );
  const [selectedSubjectId, setSelectedSubjectId] = useState(
    () => searchParams.get("subjectId") ?? ""
  );
  const [selectedExamType, setSelectedExamType] = useState<ExaminationType | "">(
    () => (searchParams.get("examType") as ExaminationType | "") || ""
  );
  const [statusFilter, setStatusFilter] = useState<ExaminationStatusFilter>(
    () => (searchParams.get("status") as ExaminationStatusFilter) || "UPCOMING"
  );
  const [sortOrder, setSortOrder] = useState<"asc" | "desc" | "">(
    () => (searchParams.get("sortOrder") as "asc" | "desc" | "") || ""
  );
  const [viewMode, setViewMode] = useState<"list" | "calendar">(
    () => (searchParams.get("view") === "calendar" ? "calendar" : "list")
  );
  const [page, setPage] = useState<number>(() => {
    const raw = Number(searchParams.get("page"));
    return Number.isInteger(raw) && raw >= 1 ? raw : 1;
  });
  const [pageSize, setPageSize] = useState<number>(() => {
    const raw = Number(searchParams.get("pageSize"));
    return PAGE_SIZE_OPTIONS.includes(raw as (typeof PAGE_SIZE_OPTIONS)[number])
      ? raw
      : DEFAULT_PAGE_SIZE;
  });

  const [examinations, setExaminations] = useState<ExaminationItem[]>([]);
  const [pagination, setPagination] = useState<ExaminationPagination>({
    page: 1,
    pageSize: DEFAULT_PAGE_SIZE,
    total: 0,
    totalPages: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<ExaminationModalMode>("create");
  const [modalTarget, setModalTarget] = useState<ExaminationItem | null>(null);
  const [modalDefaultDate, setModalDefaultDate] = useState<string | undefined>(undefined);

  const [cancelTarget, setCancelTarget] = useState<ExaminationItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ExaminationItem | null>(null);
  const [isActionBusy, setIsActionBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void fetchExaminationOptions().then((res) => {
      if (!active) return;
      if (res.error || !res.data) {
        setError(res.error?.message ?? "Unable to load examination configuration.");
        setIsLoading(false);
        return;
      }
      setOptions(res.data);
      if (res.data.divisions.length === 0) {
        setIsLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === debouncedSearch) return;
    const timer = window.setTimeout(() => {
      setDebouncedSearch(trimmed);
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput, debouncedSearch]);

  useEffect(() => {
    const next = new URLSearchParams();
    if (debouncedSearch) next.set("search", debouncedSearch);
    if (selectedDivisionId) next.set("divisionId", selectedDivisionId);
    if (selectedSubjectId) next.set("subjectId", selectedSubjectId);
    if (selectedExamType) next.set("examType", selectedExamType);
    if (statusFilter !== "UPCOMING") next.set("status", statusFilter);
    if (sortOrder) next.set("sortOrder", sortOrder);
    if (viewMode === "calendar") next.set("view", "calendar");
    if (page > 1) next.set("page", String(page));
    if (pageSize !== DEFAULT_PAGE_SIZE) next.set("pageSize", String(pageSize));
    setSearchParams(next, { replace: true });
  }, [debouncedSearch, selectedDivisionId, selectedSubjectId, selectedExamType, statusFilter, sortOrder, viewMode, page, pageSize, setSearchParams]);

  const loadExaminations = useCallback(async () => {
    if (!options) return;
    setIsLoading(true);
    setError(null);
    const res = await fetchExaminationsPaginated({
      divisionId: selectedDivisionId || undefined,
      subjectId: selectedSubjectId || undefined,
      examType: selectedExamType || undefined,
      search: debouncedSearch || undefined,
      sortOrder: sortOrder || undefined,
      status: viewMode === "calendar" ? "ALL" : statusFilter,
      page: viewMode === "calendar" ? 1 : page,
      pageSize: viewMode === "calendar" ? 100 : pageSize,
    });
    setIsLoading(false);
    if (res.error || !res.data) {
      setError(res.error?.message ?? "Unable to load examinations.");
      return;
    }
    setExaminations(res.data.examinations);
    setPagination(res.data.pagination);
  }, [options, selectedDivisionId, selectedSubjectId, selectedExamType, debouncedSearch, sortOrder, statusFilter, viewMode, page, pageSize]);

  const hasFilters = Boolean(
    searchInput || selectedDivisionId || selectedSubjectId || selectedExamType || sortOrder
  );
  const clearFilters = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setSelectedDivisionId("");
    setSelectedSubjectId("");
    setSelectedExamType("");
    setSortOrder("");
    setPage(1);
  };

  useEffect(() => {
    if (options) {
      void loadExaminations();
    }
  }, [options, loadExaminations]);

  const canCreate = useMemo(
    () =>
      (options?.divisions.length ?? 0) > 0 &&
      (options?.subjects.length ?? 0) > 0,
    [options]
  );

  const openCreateModal = (dateIso?: string) => {
    setModalMode("create");
    setModalTarget(null);
    setModalDefaultDate(dateIso);
    setModalOpen(true);
  };

  const openEditModal = (exam: ExaminationItem) => {
    setModalMode("edit");
    setModalTarget(exam);
    setModalDefaultDate(undefined);
    setModalOpen(true);
  };

  const openRescheduleModal = (exam: ExaminationItem) => {
    setModalMode("reschedule");
    setModalTarget(exam);
    setModalDefaultDate(undefined);
    setModalOpen(true);
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setIsActionBusy(true);
    const res = await cancelExaminationApi(cancelTarget.id);
    setIsActionBusy(false);
    setCancelTarget(null);
    if (res.error) {
      setError(res.error.message);
      return;
    }
    void loadExaminations();
  };

  const handleRestore = async (exam: ExaminationItem) => {
    setIsActionBusy(true);
    const res = await restoreExaminationApi(exam.id);
    setIsActionBusy(false);
    if (res.error) {
      setError(res.error.message);
      return;
    }
    void loadExaminations();
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsActionBusy(true);
    const res = await deleteExaminationApi(deleteTarget.id);
    setIsActionBusy(false);
    setDeleteTarget(null);
    if (res.error) {
      setError(res.error.message);
      return;
    }
    void loadExaminations();
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        title="Examinations & CAs"
        description="Schedule Class Assessments, practicals, and semester examinations within your authorised divisions."
        actions={
          <Button
            variant="primary"
            size="sm"
            disabled={!canCreate}
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={() => openCreateModal()}
          >
            Schedule Exam
          </Button>
        }
      />

      {/* Toolbar: Status Tabs / Filters / View Toggle */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          {viewMode === "list" && (
            <div
              role="tablist"
              aria-label="Filter examinations by status"
              className="inline-flex flex-wrap gap-1 rounded-xl border p-1"
              style={{
                backgroundColor: "var(--mgr-surface-subtle)",
                borderColor: "var(--mgr-border)",
              }}
            >
              {STATUS_TABS.map((tab) => {
                const active = statusFilter === tab.value;
                return (
                  <button
                    key={tab.value}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setStatusFilter(tab.value)}
                    className="mgr-press cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium"
                    style={{
                      backgroundColor: active
                        ? "var(--mgr-surface)"
                        : "transparent",
                      color: active
                        ? "var(--mgr-text-primary)"
                        : "var(--mgr-text-secondary)",
                      border: active
                        ? "1px solid var(--mgr-border-hover)"
                        : "1px solid transparent",
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          )}

          <select
            aria-label="Filter by division"
            value={selectedDivisionId}
            onChange={(e) => setSelectedDivisionId(e.target.value)}
            className="h-9 rounded-lg border px-3 text-xs outline-none focus:border-[var(--mgr-blue)] sm:text-sm"
            style={{
              backgroundColor: "var(--mgr-surface)",
              borderColor: "var(--mgr-border)",
              color: "var(--mgr-text-primary)",
            }}
          >
            <option value="">All divisions</option>
            {(options?.divisions ?? []).map((d) => (
              <option key={d.id} value={d.id}>
                {d.department.code} • Div {d.name} ({d.academicYear})
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by examination type"
            value={selectedExamType}
            onChange={(e) =>
              setSelectedExamType(e.target.value as ExaminationType | "")
            }
            className="h-9 rounded-lg border px-3 text-xs outline-none focus:border-[var(--mgr-blue)] sm:text-sm"
            style={{
              backgroundColor: "var(--mgr-surface)",
              borderColor: "var(--mgr-border)",
              color: "var(--mgr-text-primary)",
            }}
          >
            <option value="">All types</option>
            {(options?.examTypes ?? []).map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>

        <div
          role="group"
          aria-label="Switch view mode"
          className="inline-flex self-start rounded-xl border p-1"
          style={{
            backgroundColor: "var(--mgr-surface-subtle)",
            borderColor: "var(--mgr-border)",
          }}
        >
          <button
            type="button"
            onClick={() => setViewMode("list")}
            className="mgr-press inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium"
            style={{
              backgroundColor:
                viewMode === "list" ? "var(--mgr-surface)" : "transparent",
              color:
                viewMode === "list"
                  ? "var(--mgr-text-primary)"
                  : "var(--mgr-text-secondary)",
              border:
                viewMode === "list"
                  ? "1px solid var(--mgr-border-hover)"
                  : "1px solid transparent",
            }}
          >
            <List className="h-3.5 w-3.5" />
            List
          </button>
          <button
            type="button"
            onClick={() => setViewMode("calendar")}
            className="mgr-press inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium"
            style={{
              backgroundColor:
                viewMode === "calendar" ? "var(--mgr-surface)" : "transparent",
              color:
                viewMode === "calendar"
                  ? "var(--mgr-text-primary)"
                  : "var(--mgr-text-secondary)",
              border:
                viewMode === "calendar"
                  ? "1px solid var(--mgr-border-hover)"
                  : "1px solid transparent",
            }}
          >
            <Calendar className="h-3.5 w-3.5" />
            Calendar
          </button>
        </div>
      </div>

      {/* Search & Additional Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
            style={{ color: "var(--mgr-text-muted)" }}
          />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search examination title or subject…"
            aria-label="Search examinations"
            className="h-9 w-full rounded-lg border pl-9 pr-3 text-sm outline-none focus:border-[var(--mgr-blue)]"
            style={{
              backgroundColor: "var(--mgr-surface)",
              borderColor: "var(--mgr-border)",
              color: "var(--mgr-text-primary)",
            }}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by subject"
            value={selectedSubjectId}
            onChange={(e) => {
              setSelectedSubjectId(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-lg border px-2.5 text-xs outline-none focus:border-[var(--mgr-blue)]"
            style={{
              backgroundColor: "var(--mgr-surface)",
              borderColor: "var(--mgr-border)",
              color: "var(--mgr-text-primary)",
            }}
          >
            <option value="">All subjects</option>
            {(options?.subjects ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} — {s.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort examinations by date"
            value={sortOrder}
            onChange={(e) => {
              setSortOrder(e.target.value as "asc" | "desc" | "");
              setPage(1);
            }}
            className="h-9 rounded-lg border px-2.5 text-xs outline-none focus:border-[var(--mgr-blue)]"
            style={{
              backgroundColor: "var(--mgr-surface)",
              borderColor: "var(--mgr-border)",
              color: "var(--mgr-text-primary)",
            }}
          >
            <option value="">Default date order</option>
            <option value="asc">Date (Earliest first)</option>
            <option value="desc">Date (Latest first)</option>
          </select>

          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium hover:underline"
              style={{ color: "var(--mgr-text-secondary)" }}
            >
              <X className="h-3 w-3" />
              Clear
            </button>
          )}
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
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void loadExaminations()}
          >
            Retry
          </Button>
        </div>
      )}

      {isLoading ? (
        <Card className="space-y-3 p-4">
          {[0, 1, 2].map((idx) => (
            <Skeleton key={idx} className="h-16 rounded-lg" />
          ))}
        </Card>
      ) : viewMode === "calendar" ? (
        <ExaminationCalendarView
          examinations={examinations}
          examTypes={options?.examTypes ?? []}
          canCreate={canCreate}
          onCreateOnDate={(iso) => openCreateModal(iso)}
          onSelectExam={(exam) => openEditModal(exam)}
        />
      ) : !canCreate && examinations.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ClipboardList className="h-5 w-5" />}
            title="No divisions or subjects in scope"
            description="Ensure at least one active division and subject are assigned to your scope before scheduling examinations."
          />
        </Card>
      ) : examinations.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ClipboardList className="h-5 w-5" />}
            title={
              statusFilter === "ALL"
                ? "No examinations scheduled"
                : `No ${statusFilter.toLowerCase()} examinations`
            }
            description="Adjust your filters or schedule a new Class Assessment or examination."
            action={
              canCreate ? (
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                  onClick={() => openCreateModal()}
                >
                  Schedule Exam
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <>
          <div className="space-y-3">
          {examinations.map((exam) => {
            const isCancelled = exam.status === "CANCELLED";
            const isCompleted = exam.status === "COMPLETED";

            return (
              <Card
                key={exam.id}
                className="p-4 transition-colors hover:border-[var(--mgr-border-hover)]"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3
                        className={`text-sm font-semibold tracking-tight ${
                          isCancelled ? "line-through opacity-75" : ""
                        }`}
                        style={{ color: "var(--mgr-text-primary)" }}
                      >
                        {exam.title}
                      </h3>
                      <StatusBadge tone={getStatusBadgeTone(exam.status)}>
                        {getStatusLabel(exam.status)}
                      </StatusBadge>
                      <StatusBadge tone="neutral">
                        {exam.examTypeLabel}
                      </StatusBadge>
                    </div>

                    <div
                      className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs"
                      style={{ color: "var(--mgr-text-secondary)" }}
                    >
                      <span className="font-medium">
                        {exam.subject.code} — {exam.subject.name}
                      </span>
                      <span>
                        {exam.division.department.code} • Div {exam.division.name}
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Calendar className="h-3.5 w-3.5" />
                        {formatReadableDate(exam.examDate)}
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Clock className="h-3.5 w-3.5" />
                        {exam.startTime}
                        {exam.endTime ? ` – ${exam.endTime}` : ""}
                      </span>
                      {exam.venue && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5" />
                          {exam.venue}
                        </span>
                      )}
                    </div>

                    {exam.instructions && (
                      <p
                        className="line-clamp-2 text-xs"
                        style={{ color: "var(--mgr-text-muted)" }}
                      >
                        {exam.instructions}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {!isCancelled && (
                      <IconButton
                        label="Reschedule examination"
                        size="sm"
                        onClick={() => openRescheduleModal(exam)}
                      >
                        <CalendarClock className="h-3.5 w-3.5" />
                      </IconButton>
                    )}
                    <IconButton
                      label="Edit examination"
                      size="sm"
                      onClick={() => openEditModal(exam)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </IconButton>
                    {isCancelled ? (
                      <IconButton
                        label="Restore examination"
                        size="sm"
                        disabled={isActionBusy}
                        onClick={() => void handleRestore(exam)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </IconButton>
                    ) : (
                      <IconButton
                        label="Cancel examination"
                        size="sm"
                        onClick={() => setCancelTarget(exam)}
                      >
                        <Ban
                          className="h-3.5 w-3.5"
                          style={{ color: "var(--mgr-warning)" }}
                        />
                      </IconButton>
                    )}
                    {!isCompleted && (
                      <IconButton
                        label="Delete examination"
                        size="sm"
                        onClick={() => setDeleteTarget(exam)}
                      >
                        <Trash2
                          className="h-3.5 w-3.5"
                          style={{ color: "var(--mgr-rose)" }}
                        />
                      </IconButton>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
          </div>

          {pagination.total > 0 && (
            <div
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs"
              style={{
                backgroundColor: "var(--mgr-surface)",
                borderColor: "var(--mgr-border)",
                color: "var(--mgr-text-secondary)",
              }}
            >
              <div className="flex items-center gap-3">
                <span className="tabular-nums">
                  Page {pagination.page} of {Math.max(1, pagination.totalPages)} ({pagination.total}{" "}
                  {pagination.total === 1 ? "exam" : "exams"})
                </span>
                <select
                  aria-label="Examinations per page"
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  className="h-7 rounded-md border px-2 text-xs outline-none focus:border-[var(--mgr-blue)]"
                  style={{
                    backgroundColor: "var(--mgr-surface-subtle)",
                    borderColor: "var(--mgr-border)",
                    color: "var(--mgr-text-primary)",
                  }}
                >
                  {PAGE_SIZE_OPTIONS.map((n) => (
                    <option key={n} value={n}>
                      {n} / page
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-1">
                <IconButton
                  label="Previous page"
                  size="sm"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-4 w-4" />
                </IconButton>
                <IconButton
                  label="Next page"
                  size="sm"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() =>
                    setPage((p) => Math.min(pagination.totalPages, p + 1))
                  }
                >
                  <ChevronRight className="h-4 w-4" />
                </IconButton>
              </div>
            </div>
          )}
        </>
      )}

      <ExaminationModal
        open={modalOpen}
        mode={modalMode}
        exam={modalTarget}
        divisions={options?.divisions ?? []}
        subjects={options?.subjects ?? []}
        examTypes={options?.examTypes ?? []}
        defaultDivisionId={selectedDivisionId || undefined}
        defaultDate={modalDefaultDate}
        onClose={() => setModalOpen(false)}
        onSaved={() => void loadExaminations()}
      />

      <ConfirmDialog
        open={cancelTarget !== null}
        title="Cancel examination?"
        description={`Mark "${cancelTarget?.title ?? "this examination"}" as cancelled? The record will be preserved under the Cancelled tab and can be restored later.`}
        confirmLabel="Cancel Exam"
        danger
        isBusy={isActionBusy}
        onCancel={() => setCancelTarget(null)}
        onConfirm={() => void handleConfirmCancel()}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete examination?"
        description={`Permanently delete "${deleteTarget?.title ?? "this examination"}" scheduled for ${deleteTarget?.examDate ?? ""}? This action cannot be undone.`}
        confirmLabel="Delete"
        danger
        isBusy={isActionBusy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}

export default ExaminationsPage;
