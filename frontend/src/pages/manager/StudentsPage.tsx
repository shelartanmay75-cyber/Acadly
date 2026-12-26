import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Plus,
  Search,
  Upload,
  Users,
  X,
} from "lucide-react";
import { Button } from "../../components/common/Button";
import { Card } from "../../components/common/Card";
import { EmptyState } from "../../components/common/EmptyState";
import { PageHeader } from "../../components/common/PageHeader";
import { Skeleton } from "../../components/common/Skeleton";
import { StatusBadge, type BadgeTone } from "../../components/common/StatusBadge";
import { AddStudentModal } from "../../components/students/AddStudentModal";
import { ImportStudentsModal } from "../../components/students/ImportStudentsModal";
import { StudentDetailDrawer } from "../../components/students/StudentDetailDrawer";
import {
  fetchStudentScopeOptions,
  fetchStudents,
} from "../../services/students.api";
import type {
  StudentPagination,
  StudentRecord,
  StudentScopeOptions,
  StudentStatus,
} from "../../types/student";

const PAGE_SIZE_OPTIONS = [10, 15, 25, 50] as const;
const DEFAULT_PAGE_SIZE = 15;
type StudentSortValue =
  | "academicYear:desc"
  | "fullName:asc"
  | "fullName:desc"
  | "rollNumber:asc"
  | "createdAt:desc";
const STATUS_OPTIONS: StudentStatus[] = [
  "PENDING",
  "ACTIVE",
  "INACTIVE",
  "SUSPENDED",
  "GRADUATED",
  "TRANSFERRED",
];

function getStatusTone(status: StudentStatus): BadgeTone {
  switch (status) {
    case "ACTIVE":
      return "success";
    case "PENDING":
      return "blue";
    case "INACTIVE":
    case "SUSPENDED":
      return "rose";
    default:
      return "neutral";
  }
}

const CONTROL_CLASS =
  "h-9 rounded-lg border px-3 text-xs sm:text-sm outline-none transition-colors focus:border-[var(--mgr-blue)]";

export function StudentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [options, setOptions] = useState<StudentScopeOptions | null>(null);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [pageSize, setPageSize] = useState<number>(() => {
    const raw = Number(searchParams.get("pageSize"));
    return PAGE_SIZE_OPTIONS.includes(raw as (typeof PAGE_SIZE_OPTIONS)[number])
      ? raw
      : DEFAULT_PAGE_SIZE;
  });
  const [pagination, setPagination] = useState<StudentPagination>({
    page: 1,
    pageSize: DEFAULT_PAGE_SIZE,
    totalCount: 0,
    totalPages: 0,
  });

  const [searchInput, setSearchInput] = useState(() => searchParams.get("search") ?? "");
  const [debouncedSearch, setDebouncedSearch] = useState(
    () => (searchParams.get("search") ?? "").trim()
  );
  const [departmentId, setDepartmentId] = useState(() => searchParams.get("departmentId") ?? "");
  const [divisionId, setDivisionId] = useState(() => searchParams.get("divisionId") ?? "");
  const [academicYear, setAcademicYear] = useState(() => searchParams.get("academicYear") ?? "");
  const [status, setStatus] = useState<StudentStatus | "">(() => {
    const raw = (searchParams.get("status") ?? "").toUpperCase();
    return STATUS_OPTIONS.includes(raw as StudentStatus) ? (raw as StudentStatus) : "";
  });
  const [sort, setSort] = useState<StudentSortValue>(
    () => (searchParams.get("sort") as StudentSortValue) || "academicYear:desc"
  );
  const [page, setPage] = useState<number>(() => {
    const raw = Number(searchParams.get("page"));
    return Number.isInteger(raw) && raw >= 1 ? raw : 1;
  });

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(
    null
  );

  // Debounce search input by 300ms for smooth backend querying.
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === debouncedSearch) return;
    const timer = window.setTimeout(() => {
      setDebouncedSearch(trimmed);
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput, debouncedSearch]);

  // Persist filters, sort, and pagination in URL query parameters.
  useEffect(() => {
    const next = new URLSearchParams();
    if (debouncedSearch) next.set("search", debouncedSearch);
    if (departmentId) next.set("departmentId", departmentId);
    if (divisionId) next.set("divisionId", divisionId);
    if (academicYear) next.set("academicYear", academicYear);
    if (status) next.set("status", status);
    if (sort !== "academicYear:desc") next.set("sort", sort);
    if (page > 1) next.set("page", String(page));
    if (pageSize !== DEFAULT_PAGE_SIZE) next.set("pageSize", String(pageSize));
    setSearchParams(next, { replace: true });
  }, [debouncedSearch, departmentId, divisionId, academicYear, status, sort, page, pageSize, setSearchParams]);

  useEffect(() => {
    let active = true;
    void fetchStudentScopeOptions().then((res) => {
      if (active && res.data) {
        setOptions(res.data);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const loadStudents = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    const [sortBy, sortOrder] = sort.split(":") as [
      "academicYear" | "fullName" | "rollNumber" | "createdAt",
      "asc" | "desc",
    ];

    const res = await fetchStudents({
      search: debouncedSearch || undefined,
      departmentId: departmentId || undefined,
      divisionId: divisionId || undefined,
      academicYear: academicYear || undefined,
      status: status || undefined,
      sortBy,
      sortOrder,
      page,
      pageSize,
    });

    setIsLoading(false);

    if (res.error || !res.data) {
      setError(res.error?.message ?? "Unable to load students.");
      return;
    }

    setStudents(res.data.students);
    setPagination(res.data.pagination);
  }, [debouncedSearch, departmentId, divisionId, academicYear, status, sort, page, pageSize]);

  useEffect(() => {
    void loadStudents();
  }, [loadStudents]);

  const filteredDivisions = useMemo(() => {
    const list = options?.divisions ?? [];
    if (!departmentId) return list;
    return list.filter((d) => d.departmentId === departmentId);
  }, [options, departmentId]);

  const hasFilters = Boolean(
    searchInput || departmentId || divisionId || academicYear || status || sort !== "academicYear:desc"
  );

  const clearFilters = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setDepartmentId("");
    setDivisionId("");
    setAcademicYear("");
    setStatus("");
    setSort("academicYear:desc");
    setPage(1);
  };

  const controlStyle = {
    backgroundColor: "var(--mgr-surface-subtle)",
    borderColor: "var(--mgr-border)",
    color: "var(--mgr-text-primary)",
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        title="Students"
        description="Manage pre-registered and active student rosters within your authorised scope."
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Upload className="h-3.5 w-3.5" />}
              onClick={() => setImportOpen(true)}
            >
              Import CSV
            </Button>
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => setAddOpen(true)}
            >
              Add Student
            </Button>
          </>
        }
      />

      {/* Search & Filter Toolbar */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-12">
          <div className="relative lg:col-span-4">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
              style={{ color: "var(--mgr-text-muted)" }}
            />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search name, email, or roll no…"
              aria-label="Search students by name, email, or roll number"
              className={`${CONTROL_CLASS} w-full pl-9`}
              style={controlStyle}
            />
          </div>

          <select
            value={departmentId}
            aria-label="Filter by department"
            onChange={(e) => {
              setDepartmentId(e.target.value);
              setDivisionId("");
              setPage(1);
            }}
            className={`${CONTROL_CLASS} lg:col-span-2`}
            style={controlStyle}
          >
            <option value="">All Departments</option>
            {options?.departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>

          <select
            value={divisionId}
            aria-label="Filter by division"
            onChange={(e) => {
              setDivisionId(e.target.value);
              setPage(1);
            }}
            className={`${CONTROL_CLASS} lg:col-span-2`}
            style={controlStyle}
          >
            <option value="">All Divisions</option>
            {filteredDivisions.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.academicYear})
              </option>
            ))}
          </select>

          <select
            value={academicYear}
            aria-label="Filter by academic year"
            onChange={(e) => {
              setAcademicYear(e.target.value);
              setPage(1);
            }}
            className={`${CONTROL_CLASS} lg:col-span-2`}
            style={controlStyle}
          >
            <option value="">All Years</option>
            {options?.academicYears.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>

          <select
            value={status}
            aria-label="Filter by registration status"
            onChange={(e) => {
              setStatus(e.target.value as StudentStatus | "");
              setPage(1);
            }}
            className={`${CONTROL_CLASS} lg:col-span-2`}
            style={controlStyle}
          >
            <option value="">All Statuses</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Sort students"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value as StudentSortValue);
                setPage(1);
              }}
              className="h-8 rounded-lg border px-2.5 text-xs outline-none focus:border-[var(--mgr-blue)]"
              style={controlStyle}
            >
              <option value="academicYear:desc">Sort: Year &amp; Roll</option>
              <option value="fullName:asc">Sort: Name (A–Z)</option>
              <option value="fullName:desc">Sort: Name (Z–A)</option>
              <option value="rollNumber:asc">Sort: Roll No (Asc)</option>
              <option value="createdAt:desc">Sort: Recently Added</option>
            </select>

            <select
              aria-label="Students per page"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="h-8 rounded-lg border px-2.5 text-xs outline-none focus:border-[var(--mgr-blue)]"
              style={controlStyle}
            >
              {PAGE_SIZE_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {n} / page
                </option>
              ))}
            </select>
          </div>

          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium hover:underline"
              style={{ color: "var(--mgr-text-secondary)" }}
            >
              <X className="h-3 w-3" />
              Clear filters
            </button>
          )}
        </div>
      </Card>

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
            onClick={() => void loadStudents()}
          >
            Retry
          </Button>
        </div>
      )}

      {/* Student Roster Table */}
      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="space-y-3 p-5">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div key={idx} className="grid grid-cols-6 gap-4 py-2">
                <Skeleton className="col-span-2 h-4 rounded" />
                <Skeleton className="h-4 rounded" />
                <Skeleton className="h-4 rounded" />
                <Skeleton className="h-4 rounded" />
                <Skeleton className="h-5 rounded-full" />
              </div>
            ))}
          </div>
        ) : students.length === 0 ? (
          <EmptyState
            icon={<Users className="h-5 w-5" strokeWidth={1.8} />}
            title={
              hasFilters
                ? "No students match your filters"
                : "No students registered yet"
            }
            description={
              hasFilters
                ? "Try adjusting your search query or clearing active filters."
                : "Pre-register an individual student or upload a CSV roster to get started."
            }
            action={
              hasFilters ? (
                <Button variant="secondary" size="sm" onClick={clearFilters}>
                  Clear filters
                </Button>
              ) : (
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                  onClick={() => setAddOpen(true)}
                >
                  Add Student
                </Button>
              )
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left">
                <thead>
                  <tr
                    className="border-b text-[11px] font-medium uppercase tracking-wider"
                    style={{
                      borderColor: "var(--mgr-border)",
                      backgroundColor: "var(--mgr-surface-subtle)",
                      color: "var(--mgr-text-muted)",
                    }}
                  >
                    <th className="px-5 py-3 font-medium">Student</th>
                    <th className="px-4 py-3 font-medium">Roll No.</th>
                    <th className="px-4 py-3 font-medium">Official Email</th>
                    <th className="px-4 py-3 font-medium">Department</th>
                    <th className="px-4 py-3 font-medium">Division</th>
                    <th className="px-4 py-3 font-medium">Academic Year</th>
                    <th className="px-5 py-3 text-right font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((student, idx) => (
                    <tr
                      key={student.id}
                      onClick={() => setSelectedStudentId(student.id)}
                      className="cursor-pointer transition-colors hover:bg-[var(--mgr-surface-hover)]"
                      style={
                        idx < students.length - 1
                          ? { borderBottom: "1px solid var(--mgr-border)" }
                          : undefined
                      }
                    >
                      <td
                        className="px-5 py-3.5 text-sm font-medium"
                        style={{ color: "var(--mgr-text-primary)" }}
                      >
                        {student.user.fullName}
                      </td>
                      <td
                        className="px-4 py-3.5 text-xs font-medium tabular-nums sm:text-sm"
                        style={{ color: "var(--mgr-text-secondary)" }}
                      >
                        {student.rollNumber}
                      </td>
                      <td
                        className="px-4 py-3.5 text-xs sm:text-sm"
                        style={{ color: "var(--mgr-text-secondary)" }}
                      >
                        {student.user.email}
                      </td>
                      <td
                        className="px-4 py-3.5 text-xs sm:text-sm"
                        style={{ color: "var(--mgr-text-secondary)" }}
                        title={student.department.name}
                      >
                        {student.department.code}
                      </td>
                      <td
                        className="px-4 py-3.5 text-xs sm:text-sm"
                        style={{ color: "var(--mgr-text-secondary)" }}
                      >
                        {student.division.name}
                      </td>
                      <td
                        className="px-4 py-3.5 text-xs tabular-nums sm:text-sm"
                        style={{ color: "var(--mgr-text-secondary)" }}
                      >
                        {student.currentAcademicYear ??
                          student.division.academicYear}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <StatusBadge tone={getStatusTone(student.status)}>
                          {student.status}
                        </StatusBadge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div
              className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3 text-xs"
              style={{
                borderColor: "var(--mgr-border)",
                color: "var(--mgr-text-secondary)",
              }}
            >
              <span className="tabular-nums">
                Showing{" "}
                <strong>
                  {(pagination.page - 1) * pagination.pageSize + 1}
                </strong>
                –
                <strong>
                  {Math.min(
                    pagination.page * pagination.pageSize,
                    pagination.totalCount
                  )}
                </strong>{" "}
                of <strong>{pagination.totalCount}</strong>
              </span>

              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pagination.page <= 1}
                  leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <span className="tabular-nums px-1">
                  Page {pagination.page} of {Math.max(1, pagination.totalPages)}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>

      <AddStudentModal
        open={addOpen}
        options={options}
        onClose={() => setAddOpen(false)}
        onSuccess={() => {
          setPage(1);
          void loadStudents();
        }}
      />

      <ImportStudentsModal
        open={importOpen}
        options={options}
        onClose={() => setImportOpen(false)}
        onImported={() => {
          setPage(1);
          void loadStudents();
        }}
      />

      <StudentDetailDrawer
        studentId={selectedStudentId}
        options={options}
        onClose={() => setSelectedStudentId(null)}
        onUpdated={(updated) => {
          setStudents((prev) =>
            prev.map((row) => (row.id === updated.id ? updated : row))
          );
        }}
      />
    </div>
  );
}

export default StudentsPage;
