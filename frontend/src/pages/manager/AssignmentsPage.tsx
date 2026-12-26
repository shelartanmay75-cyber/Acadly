import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  Archive,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Paperclip,
  Pencil,
  Plus,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { AssignmentAttachmentsManager } from "../../components/assignments/AssignmentAttachmentsManager";
import { CreateAssignmentModal } from "../../components/assignments/CreateAssignmentModal";
import { EditAssignmentModal } from "../../components/assignments/EditAssignmentModal";
import { UpdateDeadlineModal } from "../../components/assignments/UpdateDeadlineModal";
import { Button } from "../../components/common/Button";
import { Card } from "../../components/common/Card";
import { ConfirmDialog } from "../../components/common/ConfirmDialog";
import { EmptyState } from "../../components/common/EmptyState";
import { IconButton } from "../../components/common/IconButton";
import { PageHeader } from "../../components/common/PageHeader";
import { Skeleton } from "../../components/common/Skeleton";
import { StatusBadge, type BadgeTone } from "../../components/common/StatusBadge";
import {
  archiveAssignmentApi,
  deleteAssignmentApi,
  fetchAssignmentOptions,
  fetchAssignmentsPaginated,
  publishAssignmentApi,
  type AssignmentListPagination,
} from "../../services/assignments.api";
import type {
  AssignmentFormOptions,
  AssignmentRecord,
  AssignmentStatus,
} from "../../types/assignment";

const STATUS_TABS: Array<{ key: AssignmentStatus | ""; label: string }> = [
  { key: "", label: "All" },
  { key: "DRAFT", label: "Draft" },
  { key: "PUBLISHED", label: "Published" },
  { key: "ARCHIVED", label: "Archived" },
];

const PAGE_SIZE_OPTIONS = [10, 15, 25, 50] as const;
const DEFAULT_PAGE_SIZE = 15;
type AssignmentDeadlineFilter = "OVERDUE" | "DUE_SOON" | "UPCOMING" | "";
type AssignmentSortValue =
  | "createdAt:desc"
  | "dueDate:asc"
  | "dueDate:desc"
  | "title:asc";

function getStatusTone(status: AssignmentStatus): BadgeTone {
  switch (status) {
    case "PUBLISHED":
      return "blue";
    case "DRAFT":
      return "neutral";
    case "CLOSED":
      return "warning";
    case "ARCHIVED":
      return "rose";
  }
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(d);
}

export function AssignmentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [options, setOptions] = useState<AssignmentFormOptions | null>(null);
  const [assignments, setAssignments] = useState<AssignmentRecord[]>([]);
  const [pagination, setPagination] = useState<AssignmentListPagination>({
    page: 1,
    pageSize: DEFAULT_PAGE_SIZE,
    total: 0,
    totalPages: 0,
  });

  const [statusFilter, setStatusFilter] = useState<AssignmentStatus | "">(
    () => (searchParams.get("status") as AssignmentStatus | "") || ""
  );
  const [searchInput, setSearchInput] = useState(() => searchParams.get("search") ?? "");
  const [debouncedSearch, setDebouncedSearch] = useState(
    () => (searchParams.get("search") ?? "").trim()
  );
  const [subjectId, setSubjectId] = useState(() => searchParams.get("subjectId") ?? "");
  const [divisionId, setDivisionId] = useState(() => searchParams.get("divisionId") ?? "");
  const [deadlineStatus, setDeadlineStatus] = useState<AssignmentDeadlineFilter>(
    () => (searchParams.get("deadlineStatus") as AssignmentDeadlineFilter) || ""
  );
  const [sort, setSort] = useState<AssignmentSortValue>(
    () => (searchParams.get("sort") as AssignmentSortValue) || "createdAt:desc"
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

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<AssignmentRecord | null>(null);
  const [attachmentsTarget, setAttachmentsTarget] =
    useState<AssignmentRecord | null>(null);
  const [deadlineTarget, setDeadlineTarget] = useState<AssignmentRecord | null>(
    null
  );
  const [publishTarget, setPublishTarget] = useState<AssignmentRecord | null>(
    null
  );
  const [archiveTarget, setArchiveTarget] = useState<AssignmentRecord | null>(
    null
  );
  const [deleteTarget, setDeleteTarget] = useState<AssignmentRecord | null>(
    null
  );
  const [isPublishing, setIsPublishing] = useState(false);
  const [isArchiving, setIsArchiving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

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
    if (statusFilter) next.set("status", statusFilter);
    if (debouncedSearch) next.set("search", debouncedSearch);
    if (subjectId) next.set("subjectId", subjectId);
    if (divisionId) next.set("divisionId", divisionId);
    if (deadlineStatus) next.set("deadlineStatus", deadlineStatus);
    if (sort !== "createdAt:desc") next.set("sort", sort);
    if (page > 1) next.set("page", String(page));
    if (pageSize !== DEFAULT_PAGE_SIZE) next.set("pageSize", String(pageSize));
    setSearchParams(next, { replace: true });
  }, [statusFilter, debouncedSearch, subjectId, divisionId, deadlineStatus, sort, page, pageSize, setSearchParams]);

  const loadAssignments = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    const [sortBy, sortOrder] = sort.split(":") as [
      "createdAt" | "dueDate" | "title",
      "asc" | "desc",
    ];

    const res = await fetchAssignmentsPaginated({
      status: statusFilter,
      search: debouncedSearch || undefined,
      subjectId: subjectId || undefined,
      divisionId: divisionId || undefined,
      deadlineStatus: deadlineStatus || undefined,
      sortBy,
      sortOrder,
      page,
      pageSize,
    });
    setIsLoading(false);

    if (res.error || !res.data) {
      setError(res.error?.message ?? "Unable to load assignments.");
      return;
    }

    setAssignments(res.data.assignments);
    setPagination(res.data.pagination);
  }, [statusFilter, debouncedSearch, subjectId, divisionId, deadlineStatus, sort, page, pageSize]);

  const hasFilters = Boolean(
    statusFilter || searchInput || subjectId || divisionId || deadlineStatus || sort !== "createdAt:desc"
  );
  const clearFilters = () => {
    setStatusFilter("");
    setSearchInput("");
    setDebouncedSearch("");
    setSubjectId("");
    setDivisionId("");
    setDeadlineStatus("");
    setSort("createdAt:desc");
    setPage(1);
  };

  useEffect(() => {
    void loadAssignments();
  }, [loadAssignments]);

  useEffect(() => {
    let active = true;
    void fetchAssignmentOptions().then((res) => {
      if (active && res.data) {
        setOptions(res.data);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleConfirmPublish = async () => {
    if (!publishTarget) return;
    setError(null);
    setSuccessMsg(null);
    setIsPublishing(true);

    const res = await publishAssignmentApi(publishTarget.id);
    setIsPublishing(false);
    setPublishTarget(null);

    if (res.error || !res.data) {
      setError(res.error?.message ?? "Unable to publish assignment.");
      return;
    }

    setSuccessMsg(`"${res.data.title}" has been published.`);
    void loadAssignments();
  };

  const handleConfirmArchive = async () => {
    if (!archiveTarget) return;
    setError(null);
    setSuccessMsg(null);
    setIsArchiving(true);

    const res = await archiveAssignmentApi(archiveTarget.id);
    setIsArchiving(false);
    setArchiveTarget(null);

    if (res.error || !res.data) {
      setError(res.error?.message ?? "Unable to archive assignment.");
      return;
    }

    setSuccessMsg(
      `"${res.data.title}" was archived. Existing completion records were preserved.`
    );
    void loadAssignments();
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setError(null);
    setSuccessMsg(null);
    setIsDeleting(true);

    const res = await deleteAssignmentApi(deleteTarget.id);
    setIsDeleting(false);
    const title = deleteTarget.title;
    setDeleteTarget(null);

    if (res.error) {
      setError(res.error.message);
      return;
    }

    setSuccessMsg(`"${title}" was deleted.`);
    void loadAssignments();
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        title="Assignments"
        description="Create draft assignments and publish academic tasks to authorised divisions."
        actions={
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={() => {
              setSuccessMsg(null);
              setCreateOpen(true);
            }}
          >
            Create Assignment
          </Button>
        }
      />

      {/* Status Filters */}
      <div
        role="tablist"
        aria-label="Filter assignments by status"
        className="inline-flex flex-wrap gap-1 rounded-xl border p-1"
        style={{
          backgroundColor: "var(--mgr-surface-subtle)",
          borderColor: "var(--mgr-border)",
        }}
      >
        {STATUS_TABS.map((tab) => {
          const isActive = statusFilter === tab.key;
          return (
            <button
              key={tab.label}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setStatusFilter(tab.key)}
              className="mgr-press cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-medium"
              style={{
                backgroundColor: isActive ? "var(--mgr-surface)" : "transparent",
                color: isActive
                  ? "var(--mgr-text-primary)"
                  : "var(--mgr-text-secondary)",
                border: isActive
                  ? "1px solid var(--mgr-border-hover)"
                  : "1px solid transparent",
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Search, Filter & Sort Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
            style={{ color: "var(--mgr-text-muted)" }}
          />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search assignment title…"
            aria-label="Search assignments by title"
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
            value={subjectId}
            onChange={(e) => {
              setSubjectId(e.target.value);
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
            aria-label="Filter by division"
            value={divisionId}
            onChange={(e) => {
              setDivisionId(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-lg border px-2.5 text-xs outline-none focus:border-[var(--mgr-blue)]"
            style={{
              backgroundColor: "var(--mgr-surface)",
              borderColor: "var(--mgr-border)",
              color: "var(--mgr-text-primary)",
            }}
          >
            <option value="">All divisions</option>
            {(options?.divisions ?? []).map((d) => (
              <option key={d.id} value={d.id}>
                {d.department.code} • Div {d.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by deadline status"
            value={deadlineStatus}
            onChange={(e) => {
              setDeadlineStatus(e.target.value as AssignmentDeadlineFilter);
              setPage(1);
            }}
            className="h-9 rounded-lg border px-2.5 text-xs outline-none focus:border-[var(--mgr-blue)]"
            style={{
              backgroundColor: "var(--mgr-surface)",
              borderColor: "var(--mgr-border)",
              color: "var(--mgr-text-primary)",
            }}
          >
            <option value="">Any deadline</option>
            <option value="OVERDUE">Overdue</option>
            <option value="DUE_SOON">Due in 72h</option>
            <option value="UPCOMING">Upcoming</option>
          </select>

          <select
            aria-label="Sort assignments"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as AssignmentSortValue);
              setPage(1);
            }}
            className="h-9 rounded-lg border px-2.5 text-xs outline-none focus:border-[var(--mgr-blue)]"
            style={{
              backgroundColor: "var(--mgr-surface)",
              borderColor: "var(--mgr-border)",
              color: "var(--mgr-text-primary)",
            }}
          >
            <option value="createdAt:desc">Newest created</option>
            <option value="dueDate:asc">Due date (Soonest)</option>
            <option value="dueDate:desc">Due date (Latest)</option>
            <option value="title:asc">Title (A–Z)</option>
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

      {successMsg && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border px-4 py-3 text-xs sm:text-sm"
          style={{
            backgroundColor: "var(--mgr-blue-soft)",
            borderColor: "var(--mgr-blue-border)",
            color: "var(--mgr-text-primary)",
          }}
        >
          <CheckCircle2
            className="h-4 w-4 shrink-0"
            style={{ color: "var(--mgr-blue)" }}
          />
          <span>{successMsg}</span>
        </div>
      )}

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
            onClick={() => void loadAssignments()}
          >
            Retry
          </Button>
        </div>
      )}

      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="space-y-3 p-5">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-9 rounded-lg" />
            ))}
          </div>
        ) : assignments.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="h-5 w-5" strokeWidth={1.8} />}
            title={
              statusFilter
                ? `No ${statusFilter.toLowerCase()} assignments`
                : "No assignments created yet"
            }
            description="Create a draft assignment or publish a task directly to your divisions."
            action={
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => setCreateOpen(true)}
              >
                Create Assignment
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse text-left">
              <thead>
                <tr
                  className="border-b text-[11px] font-medium uppercase tracking-wider"
                  style={{
                    borderColor: "var(--mgr-border)",
                    backgroundColor: "var(--mgr-surface-subtle)",
                    color: "var(--mgr-text-muted)",
                  }}
                >
                  <th className="px-5 py-3 font-medium">Title</th>
                  <th className="px-4 py-3 font-medium">Subject</th>
                  <th className="px-4 py-3 font-medium">Target Division(s)</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Due Date</th>
                  <th className="px-4 py-3 font-medium">Created</th>
                  <th className="px-5 py-3 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody>
                {assignments.map((a, idx) => (
                  <tr
                    key={a.id}
                    style={
                      idx < assignments.length - 1
                        ? { borderBottom: "1px solid var(--mgr-border)" }
                        : undefined
                    }
                  >
                    <td
                      className="px-5 py-3.5 text-sm font-medium"
                      style={{ color: "var(--mgr-text-primary)" }}
                    >
                      {a.title}
                    </td>
                    <td
                      className="px-4 py-3.5 text-xs sm:text-sm"
                      style={{ color: "var(--mgr-text-secondary)" }}
                      title={a.subject.name}
                    >
                      {a.subject.code}
                    </td>
                    <td
                      className="px-4 py-3.5 text-xs sm:text-sm"
                      style={{ color: "var(--mgr-text-secondary)" }}
                    >
                      {a.divisions.map((d) => d.name).join(", ") || "—"}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge tone={getStatusTone(a.status)}>
                        {a.status}
                      </StatusBadge>
                    </td>
                    <td
                      className="whitespace-nowrap px-4 py-3.5 text-xs tabular-nums sm:text-sm"
                      style={{ color: "var(--mgr-text-secondary)" }}
                    >
                      {formatDate(a.dueDate)}
                    </td>
                    <td
                      className="whitespace-nowrap px-4 py-3.5 text-xs tabular-nums sm:text-sm"
                      style={{ color: "var(--mgr-text-muted)" }}
                    >
                      {formatDate(a.createdAt)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        {a.status === "DRAFT" && (
                          <Button
                            variant="secondary"
                            size="sm"
                            leftIcon={<Send className="h-3 w-3" />}
                            onClick={() => setPublishTarget(a)}
                          >
                            Publish
                          </Button>
                        )}
                        <IconButton
                          label="Manage attachments"
                          size="sm"
                          onClick={() => setAttachmentsTarget(a)}
                        >
                          <Paperclip className="h-3.5 w-3.5" />
                        </IconButton>
                        {a.status !== "ARCHIVED" && (
                          <>
                            <IconButton
                              label="Edit assignment"
                              size="sm"
                              onClick={() => setEditTarget(a)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </IconButton>
                            <IconButton
                              label="Update deadline"
                              size="sm"
                              onClick={() => setDeadlineTarget(a)}
                            >
                              <CalendarClock className="h-3.5 w-3.5" />
                            </IconButton>
                            <IconButton
                              label="Archive assignment"
                              size="sm"
                              onClick={() => setArchiveTarget(a)}
                            >
                              <Archive className="h-3.5 w-3.5" />
                            </IconButton>
                          </>
                        )}
                        <IconButton
                          label="Delete assignment"
                          size="sm"
                          onClick={() => setDeleteTarget(a)}
                        >
                          <Trash2
                            className="h-3.5 w-3.5"
                            style={{ color: "var(--mgr-rose)" }}
                          />
                        </IconButton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {pagination.total > 0 && (
          <div
            className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5 text-xs"
            style={{
              borderColor: "var(--mgr-border)",
              color: "var(--mgr-text-secondary)",
            }}
          >
            <div className="flex items-center gap-3">
              <span className="tabular-nums">
                Page {pagination.page} of {Math.max(1, pagination.totalPages)} ({pagination.total}{" "}
                {pagination.total === 1 ? "assignment" : "assignments"})
              </span>
              <select
                aria-label="Assignments per page"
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
      </Card>

      <CreateAssignmentModal
        open={createOpen}
        options={options}
        onClose={() => setCreateOpen(false)}
        onCreated={(created) => {
          setSuccessMsg(
            created.status === "PUBLISHED"
              ? `Assignment "${created.title}" published successfully.`
              : `Draft "${created.title}" saved successfully.`
          );
          void loadAssignments();
        }}
      />

      <ConfirmDialog
        open={publishTarget !== null}
        title="Publish assignment?"
        description={`"${publishTarget?.title ?? ""}" will become visible to students in ${publishTarget?.divisions.map((d) => d.name).join(", ") ?? "the selected divisions"}.`}
        confirmLabel="Publish"
        isBusy={isPublishing}
        onCancel={() => setPublishTarget(null)}
        onConfirm={() => void handleConfirmPublish()}
      />

      <EditAssignmentModal
        assignment={editTarget}
        options={options}
        onClose={() => setEditTarget(null)}
        onUpdated={(updated) => {
          setSuccessMsg(`Updated "${updated.title}".`);
          void loadAssignments();
        }}
      />

      {attachmentsTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="attachments-modal-title"
        >
          <div
            className="mgr-backdrop absolute inset-0"
            style={{ backgroundColor: "var(--mgr-overlay)" }}
            onClick={() => setAttachmentsTarget(null)}
          />
          <div
            className="mgr-dialog relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border p-6 shadow-2xl shadow-black/40"
            style={{
              backgroundColor: "var(--mgr-surface)",
              borderColor: "var(--mgr-border-hover)",
            }}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2
                  id="attachments-modal-title"
                  className="text-base font-semibold tracking-tight"
                  style={{ color: "var(--mgr-text-primary)" }}
                >
                  Attachments
                </h2>
                <p
                  className="mt-0.5 text-xs"
                  style={{ color: "var(--mgr-text-secondary)" }}
                >
                  {attachmentsTarget.title}
                </p>
              </div>
              <IconButton
                label="Close dialog"
                size="sm"
                onClick={() => setAttachmentsTarget(null)}
              >
                <X className="h-4 w-4" />
              </IconButton>
            </div>
            <AssignmentAttachmentsManager
              assignmentId={attachmentsTarget.id}
              readOnly={attachmentsTarget.status === "ARCHIVED"}
              onChange={(count) => {
                setAssignments((prev) =>
                  prev.map((row) =>
                    row.id === attachmentsTarget.id
                      ? { ...row, attachmentCount: count }
                      : row
                  )
                );
              }}
            />
          </div>
        </div>
      )}

      <UpdateDeadlineModal
        assignment={deadlineTarget}
        onClose={() => setDeadlineTarget(null)}
        onUpdated={(result) => {
          setSuccessMsg(
            `Deadline for "${result.assignment.title}" updated from ${formatDate(result.previousDueDate)} to ${formatDate(result.newDueDate)}.`
          );
          void loadAssignments();
        }}
      />

      <ConfirmDialog
        open={archiveTarget !== null}
        title="Archive assignment?"
        description={`"${archiveTarget?.title ?? ""}" will no longer appear as an active assignment. All completion records and attachments will be preserved.`}
        confirmLabel="Archive"
        isBusy={isArchiving}
        onCancel={() => setArchiveTarget(null)}
        onConfirm={() => void handleConfirmArchive()}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete assignment?"
        description={
          (deleteTarget?.completionCount ?? 0) > 0
            ? `"${deleteTarget?.title ?? ""}" has ${deleteTarget?.completionCount} student completion record(s). Deletion is blocked to protect academic history — please archive this assignment instead.`
            : `Are you sure you want to permanently delete "${deleteTarget?.title ?? ""}"? Any related completion records or history cannot be recovered.`
        }
        confirmLabel="Delete"
        danger
        isBusy={isDeleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}

export default AssignmentsPage;
