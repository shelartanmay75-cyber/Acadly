import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Download,
  File,
  FileImage,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Pencil,
  Presentation,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { Button } from "../../components/common/Button";
import { ConfirmDialog } from "../../components/common/ConfirmDialog";
import { EmptyState } from "../../components/common/EmptyState";
import { IconButton } from "../../components/common/IconButton";
import { PageHeader } from "../../components/common/PageHeader";
import { Skeleton } from "../../components/common/Skeleton";
import { StatusBadge } from "../../components/common/StatusBadge";
import { ResourceDetailDrawer } from "../../components/resources/ResourceDetailDrawer";
import { ResourceFormModal } from "../../components/resources/ResourceFormModal";
import {
  deleteResourceApi,
  fetchResourceOptions,
  fetchResources,
  getResourceDownloadUrlApi,
} from "../../services/resources.api";
import type {
  ResourceItem,
  ResourceOptions,
  ResourcePagination,
  ResourceType,
} from "../../types/resource";

const PAGE_SIZE_OPTIONS = [10, 15, 25, 50] as const;
const DEFAULT_PAGE_SIZE = 15;
type ResourceSortValue = "createdAt:desc" | "createdAt:asc" | "title:asc" | "title:desc";

function formatFileSize(bytes: number): string {
  if (bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function renderFileTypeIcon(type: ResourceType) {
  switch (type) {
    case "SLIDES":
      return <Presentation className="h-4 w-4 shrink-0" style={{ color: "var(--mgr-warning)" }} />;
    case "SPREADSHEET":
      return <FileSpreadsheet className="h-4 w-4 shrink-0" style={{ color: "var(--mgr-success)" }} />;
    case "IMAGE":
      return <FileImage className="h-4 w-4 shrink-0" style={{ color: "var(--mgr-rose)" }} />;
    case "PDF":
    case "DOCUMENT":
      return <FileText className="h-4 w-4 shrink-0" style={{ color: "var(--mgr-blue)" }} />;
    default:
      return <File className="h-4 w-4 shrink-0" style={{ color: "var(--mgr-text-secondary)" }} />;
  }
}

export function ResourcesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [options, setOptions] = useState<ResourceOptions | null>(null);
  const [searchInput, setSearchInput] = useState(() => searchParams.get("search") ?? "");
  const [debouncedSearch, setDebouncedSearch] = useState(
    () => (searchParams.get("search") ?? "").trim()
  );
  const [subjectId, setSubjectId] = useState(() => searchParams.get("subjectId") ?? "");
  const [divisionId, setDivisionId] = useState(() => searchParams.get("divisionId") ?? "");
  const [category, setCategory] = useState<ResourceType | "">(
    () => (searchParams.get("category") as ResourceType | "") || ""
  );
  const [sort, setSort] = useState<ResourceSortValue>(
    () => (searchParams.get("sort") as ResourceSortValue) || "createdAt:desc"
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

  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [pagination, setPagination] = useState<ResourcePagination>({
    page: 1,
    pageSize: DEFAULT_PAGE_SIZE,
    total: 0,
    totalPages: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<ResourceItem | null>(null);
  const [detailTarget, setDetailTarget] = useState<ResourceItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ResourceItem | null>(null);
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
    if (debouncedSearch) next.set("search", debouncedSearch);
    if (subjectId) next.set("subjectId", subjectId);
    if (divisionId) next.set("divisionId", divisionId);
    if (category) next.set("category", category);
    if (sort !== "createdAt:desc") next.set("sort", sort);
    if (page > 1) next.set("page", String(page));
    if (pageSize !== DEFAULT_PAGE_SIZE) next.set("pageSize", String(pageSize));
    setSearchParams(next, { replace: true });
  }, [debouncedSearch, subjectId, divisionId, category, sort, page, pageSize, setSearchParams]);

  useEffect(() => {
    let active = true;
    void fetchResourceOptions().then((res) => {
      if (!active) return;
      if (res.error || !res.data) {
        setError(res.error?.message ?? "Unable to load resource options.");
        setIsLoading(false);
        return;
      }
      setOptions(res.data);
    });
    return () => {
      active = false;
    };
  }, []);

  const loadResources = useCallback(async () => {
    if (!options) return;
    setIsLoading(true);
    setError(null);
    const [sortBy, sortOrder] = sort.split(":") as ["createdAt" | "title", "asc" | "desc"];
    const res = await fetchResources({
      subjectId: subjectId || undefined,
      divisionId: divisionId || undefined,
      category: category || undefined,
      search: debouncedSearch || undefined,
      sortBy,
      sortOrder,
      page,
      pageSize,
    });
    setIsLoading(false);
    if (res.error || !res.data) {
      setError(res.error?.message ?? "Unable to load resources.");
      return;
    }
    setResources(res.data.resources);
    setPagination(res.data.pagination);
  }, [options, subjectId, divisionId, category, debouncedSearch, sort, page, pageSize]);

  const hasFilters = Boolean(
    searchInput || subjectId || divisionId || category || sort !== "createdAt:desc"
  );
  const clearFilters = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setSubjectId("");
    setDivisionId("");
    setCategory("");
    setSort("createdAt:desc");
    setPage(1);
  };

  useEffect(() => {
    if (options) {
      void loadResources();
    }
  }, [options, loadResources]);

  const canUpload =
    (options?.subjects.length ?? 0) > 0 &&
    (options?.divisions.length ?? 0) > 0;

  const handleQuickDownload = async (item: ResourceItem) => {
    setError(null);
    const res = await getResourceDownloadUrlApi(item.id);
    if (res.error || !res.data?.url) {
      setError(res.error?.message ?? "Unable to open download link.");
      return;
    }
    window.open(res.data.url, "_blank", "noopener,noreferrer");
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    const res = await deleteResourceApi(deleteTarget.id);
    setIsDeleting(false);
    const targetId = deleteTarget.id;
    setDeleteTarget(null);

    if (res.error) {
      setError(res.error.message);
      return;
    }
    if (detailTarget?.id === targetId) {
      setDetailTarget(null);
    }
    void loadResources();
  };

  const audienceText = (item: ResourceItem) => {
    if (item.visibility === "INSTITUTION") return "Institution";
    if (item.visibility === "DEPARTMENT") return `${item.subject.department.code} Dept`;
    if (item.visibility === "PRIVATE") return "Private";
    return item.divisions.length > 0
      ? item.divisions.map((d) => `Div ${d.name}`).join(", ")
      : "Division";
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        title="Resources"
        description="Upload and organise lecture notes, slides, PDFs, and study materials in private storage."
        actions={
          <Button
            variant="primary"
            size="sm"
            disabled={!canUpload}
            leftIcon={<Upload className="h-3.5 w-3.5" />}
            onClick={() => {
              setEditTarget(null);
              setFormOpen(true);
            }}
          >
            Upload Resource
          </Button>
        }
      />

      {/* Search & Filter Toolbar */}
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
            placeholder="Search by title or filename…"
            aria-label="Search resources"
            className="h-9 w-full rounded-lg border pl-9 pr-3 text-sm outline-none focus:border-[var(--mgr-blue)]"
            style={{
              backgroundColor: "var(--mgr-surface)",
              borderColor: "var(--mgr-border)",
              color: "var(--mgr-text-primary)",
            }}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter by subject"
            value={subjectId}
            onChange={(e) => {
              setSubjectId(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-lg border px-3 text-xs outline-none focus:border-[var(--mgr-blue)] sm:text-sm"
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
                {d.department.code} • Div {d.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value as ResourceType | "");
              setPage(1);
            }}
            className="h-9 rounded-lg border px-3 text-xs outline-none focus:border-[var(--mgr-blue)] sm:text-sm"
            style={{
              backgroundColor: "var(--mgr-surface)",
              borderColor: "var(--mgr-border)",
              color: "var(--mgr-text-primary)",
            }}
          >
            <option value="">All categories</option>
            {(options?.resourceTypes ?? []).map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort resources"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as ResourceSortValue);
              setPage(1);
            }}
            className="h-9 rounded-lg border px-3 text-xs outline-none focus:border-[var(--mgr-blue)] sm:text-sm"
            style={{
              backgroundColor: "var(--mgr-surface)",
              borderColor: "var(--mgr-border)",
              color: "var(--mgr-text-primary)",
            }}
          >
            <option value="createdAt:desc">Newest first</option>
            <option value="createdAt:asc">Oldest first</option>
            <option value="title:asc">Title (A–Z)</option>
            <option value="title:desc">Title (Z–A)</option>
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
            onClick={() => void loadResources()}
          >
            Retry
          </Button>
        </div>
      )}

      {/* Minimal Resource Table */}
      <div
        className="overflow-hidden rounded-xl border"
        style={{
          backgroundColor: "var(--mgr-surface)",
          borderColor: "var(--mgr-border)",
        }}
      >
        {isLoading ? (
          <div className="space-y-3 p-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-11 rounded-lg" />
            ))}
          </div>
        ) : resources.length === 0 ? (
          <EmptyState
            icon={<FolderOpen className="h-5 w-5" />}
            title="No resources found"
            description={
              debouncedSearch || subjectId || divisionId || category
                ? "Try adjusting your search or filter selections."
                : "Upload your first lecture note, PDF, or presentation to get started."
            }
            action={
              canUpload && !debouncedSearch && !subjectId && !divisionId && !category ? (
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Upload className="h-3.5 w-3.5" />}
                  onClick={() => {
                    setEditTarget(null);
                    setFormOpen(true);
                  }}
                >
                  Upload Resource
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-sm">
              <thead>
                <tr
                  className="border-b text-[11px] font-semibold uppercase tracking-wider"
                  style={{
                    borderColor: "var(--mgr-border)",
                    backgroundColor: "var(--mgr-surface-subtle)",
                    color: "var(--mgr-text-muted)",
                  }}
                >
                  <th className="px-4 py-3">Resource</th>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3">Audience</th>
                  <th className="px-4 py-3">Size</th>
                  <th className="px-4 py-3">Uploaded</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: "var(--mgr-border)" }}>
                {resources.map((item) => (
                  <tr
                    key={item.id}
                    className="transition-colors hover:bg-[var(--mgr-surface-subtle)]"
                  >
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => setDetailTarget(item)}
                        className="flex max-w-[300px] cursor-pointer items-center gap-2.5 text-left"
                      >
                        {renderFileTypeIcon(item.resourceType)}
                        <div className="min-w-0">
                          <p
                            className="truncate font-medium"
                            style={{ color: "var(--mgr-text-primary)" }}
                          >
                            {item.title}
                          </p>
                          <p
                            className="truncate text-[11px]"
                            style={{ color: "var(--mgr-text-muted)" }}
                          >
                            {item.fileName ?? item.resourceType}
                          </p>
                        </div>
                      </button>
                    </td>
                    <td className="px-4 py-3 text-xs" style={{ color: "var(--mgr-text-secondary)" }}>
                      <span className="font-medium" style={{ color: "var(--mgr-text-primary)" }}>
                        {item.subject.code}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge tone="neutral">{audienceText(item)}</StatusBadge>
                    </td>
                    <td
                      className="px-4 py-3 text-xs tabular-nums"
                      style={{ color: "var(--mgr-text-secondary)" }}
                    >
                      {formatFileSize(item.fileSizeBytes)}
                    </td>
                    <td className="px-4 py-3 text-xs" style={{ color: "var(--mgr-text-secondary)" }}>
                      <p className="tabular-nums">{formatDate(item.createdAt)}</p>
                      <p className="truncate text-[11px]" style={{ color: "var(--mgr-text-muted)" }}>
                        {item.uploadedBy}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-0.5">
                        {item.hasFile && (
                          <IconButton
                            label="Download resource"
                            size="sm"
                            onClick={() => void handleQuickDownload(item)}
                          >
                            <Download className="h-3.5 w-3.5" />
                          </IconButton>
                        )}
                        <IconButton
                          label="Edit metadata"
                          size="sm"
                          onClick={() => {
                            setEditTarget(item);
                            setFormOpen(true);
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </IconButton>
                        <IconButton
                          label="Delete resource"
                          size="sm"
                          disabled={item.attachmentUsageCount > 0}
                          onClick={() => setDeleteTarget(item)}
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

        {/* Pagination Footer */}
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
                {pagination.total === 1 ? "file" : "files"})
              </span>
              <select
                aria-label="Resources per page"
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
      </div>

      <ResourceFormModal
        open={formOpen}
        resource={editTarget}
        subjects={options?.subjects ?? []}
        divisions={options?.divisions ?? []}
        resourceTypes={options?.resourceTypes ?? []}
        visibilities={options?.visibilities ?? []}
        onClose={() => setFormOpen(false)}
        onSaved={() => void loadResources()}
      />

      <ResourceDetailDrawer
        resource={detailTarget}
        onClose={() => setDetailTarget(null)}
        onEdit={(res) => {
          setDetailTarget(null);
          setEditTarget(res);
          setFormOpen(true);
        }}
        onDelete={(res) => setDeleteTarget(res)}
        onReplaced={(updated) => {
          setDetailTarget(updated);
          void loadResources();
        }}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete resource?"
        description={`Permanently delete "${deleteTarget?.title ?? "this resource"}" and remove its stored file? This action cannot be undone.`}
        confirmLabel="Delete"
        danger
        isBusy={isDeleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}

export default ResourcesPage;
