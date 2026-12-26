import { useEffect, useState } from "react";
import { AlertCircle, X } from "lucide-react";
import { IconButton } from "../common/IconButton";
import { Skeleton } from "../common/Skeleton";
import { StatusBadge } from "../common/StatusBadge";
import {
  fetchDepartmentDetail,
  fetchDivisionDetail,
} from "../../services/academics.api";
import type { DepartmentDetail, DivisionDetail } from "../../types/academics";

interface AcademicDetailDrawerProps {
  target: { type: "department" | "division"; id: string } | null;
  onClose: () => void;
}

export function AcademicDetailDrawer({
  target,
  onClose,
}: AcademicDetailDrawerProps) {
  const [dept, setDept] = useState<DepartmentDetail | null>(null);
  const [div, setDiv] = useState<DivisionDetail | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!target) return;
    let active = true;
    setIsLoading(true);
    setError(null);
    setDept(null);
    setDiv(null);

    if (target.type === "department") {
      void fetchDepartmentDetail(target.id).then((res) => {
        if (!active) return;
        setIsLoading(false);
        if (res.error || !res.data) {
          setError(res.error?.message ?? "Unable to load department.");
          return;
        }
        setDept(res.data);
      });
    } else {
      void fetchDivisionDetail(target.id).then((res) => {
        if (!active) return;
        setIsLoading(false);
        if (res.error || !res.data) {
          setError(res.error?.message ?? "Unable to load division.");
          return;
        }
        setDiv(res.data);
      });
    }

    return () => {
      active = false;
    };
  }, [target]);

  useEffect(() => {
    if (!target) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [target, onClose]);

  if (!target) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
    >
      <div
        className="mgr-backdrop fixed inset-0"
        style={{ backgroundColor: "var(--mgr-overlay)" }}
        onClick={onClose}
      />

      <aside
        className="relative z-10 flex h-full w-full max-w-md flex-col border-l shadow-2xl shadow-black/40"
        style={{
          backgroundColor: "var(--mgr-surface)",
          borderColor: "var(--mgr-border-hover)",
        }}
      >
        <div
          className="flex items-center justify-between border-b px-6 py-4"
          style={{ borderColor: "var(--mgr-border)" }}
        >
          <h2
            className="text-base font-semibold tracking-tight"
            style={{ color: "var(--mgr-text-primary)" }}
          >
            {target.type === "department"
              ? "Department Details"
              : "Division Details"}
          </h2>
          <IconButton label="Close drawer" size="sm" onClick={onClose}>
            <X className="h-4 w-4" />
          </IconButton>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {isLoading ? (
            <div className="space-y-4">
              <Skeleton className="h-6 w-48" />
              <Skeleton className="h-4 w-64" />
              <Skeleton className="mt-4 h-36 rounded-xl" />
            </div>
          ) : error ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs"
              style={{
                backgroundColor: "var(--mgr-rose-soft)",
                borderColor: "var(--mgr-rose-border)",
                color: "var(--mgr-text-primary)",
              }}
            >
              <AlertCircle
                className="mt-0.5 h-3.5 w-3.5 shrink-0"
                style={{ color: "var(--mgr-rose)" }}
              />
              <span>{error}</span>
            </div>
          ) : target.type === "department" && dept ? (
            <div className="space-y-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3
                    className="text-lg font-semibold"
                    style={{ color: "var(--mgr-text-primary)" }}
                  >
                    {dept.name}
                  </h3>
                  <p
                    className="text-xs mt-0.5"
                    style={{ color: "var(--mgr-text-secondary)" }}
                  >
                    {dept.code} • {dept.institution.name}
                  </p>
                </div>
                <StatusBadge tone={dept.isActive ? "success" : "neutral"}>
                  {dept.isActive ? "Active" : "Inactive"}
                </StatusBadge>
              </div>

              <div>
                <h4
                  className="mb-2 text-xs font-semibold uppercase tracking-wider"
                  style={{ color: "var(--mgr-text-muted)" }}
                >
                  Divisions ({dept.divisions.length})
                </h4>
                {dept.divisions.length === 0 ? (
                  <p className="text-xs" style={{ color: "var(--mgr-text-secondary)" }}>
                    No divisions in this department yet.
                  </p>
                ) : (
                  <ul
                    className="divide-y rounded-xl border"
                    style={{
                      backgroundColor: "var(--mgr-surface-subtle)",
                      borderColor: "var(--mgr-border)",
                    }}
                  >
                    {dept.divisions.map((d) => (
                      <li
                        key={d.id}
                        className="flex items-center justify-between px-3.5 py-2.5 text-xs"
                      >
                        <span
                          className="font-medium"
                          style={{ color: "var(--mgr-text-primary)" }}
                        >
                          {d.name}{" "}
                          <span style={{ color: "var(--mgr-text-muted)" }}>
                            ({d.academicYear})
                          </span>
                        </span>
                        <span style={{ color: "var(--mgr-text-secondary)" }}>
                          {d._count.students} student(s)
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <h4
                  className="mb-2 text-xs font-semibold uppercase tracking-wider"
                  style={{ color: "var(--mgr-text-muted)" }}
                >
                  Subjects ({dept.subjects.length})
                </h4>
                {dept.subjects.length === 0 ? (
                  <p className="text-xs" style={{ color: "var(--mgr-text-secondary)" }}>
                    No subjects in this department yet.
                  </p>
                ) : (
                  <ul
                    className="divide-y rounded-xl border"
                    style={{
                      backgroundColor: "var(--mgr-surface-subtle)",
                      borderColor: "var(--mgr-border)",
                    }}
                  >
                    {dept.subjects.map((s) => (
                      <li
                        key={s.id}
                        className="flex items-center justify-between px-3.5 py-2.5 text-xs"
                      >
                        <span
                          className="font-medium"
                          style={{ color: "var(--mgr-text-primary)" }}
                        >
                          {s.name}
                        </span>
                        <span style={{ color: "var(--mgr-text-muted)" }}>
                          {s.code} • {s.academicYear}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ) : target.type === "division" && div ? (
            <div className="space-y-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3
                    className="text-lg font-semibold"
                    style={{ color: "var(--mgr-text-primary)" }}
                  >
                    Division {div.name}
                  </h3>
                  <p
                    className="text-xs mt-0.5"
                    style={{ color: "var(--mgr-text-secondary)" }}
                  >
                    {div.department.name} ({div.department.code}) •{" "}
                    {div.academicYear}
                  </p>
                </div>
                <StatusBadge tone={div.isActive ? "success" : "neutral"}>
                  {div.isActive ? "Active" : "Inactive"}
                </StatusBadge>
              </div>

              <div>
                <h4
                  className="mb-2 text-xs font-semibold uppercase tracking-wider"
                  style={{ color: "var(--mgr-text-muted)" }}
                >
                  Linked Subjects via Schedules ({div.linkedSubjects.length})
                </h4>
                {div.linkedSubjects.length === 0 ? (
                  <p className="text-xs" style={{ color: "var(--mgr-text-secondary)" }}>
                    Subjects appear here once linked via timetables or
                    examinations.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {div.linkedSubjects.map((s) => (
                      <StatusBadge key={s.id} tone="blue">
                        {s.code} — {s.name}
                      </StatusBadge>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h4
                  className="mb-2 text-xs font-semibold uppercase tracking-wider"
                  style={{ color: "var(--mgr-text-muted)" }}
                >
                  Students ({div.students.length})
                </h4>
                {div.students.length === 0 ? (
                  <p className="text-xs" style={{ color: "var(--mgr-text-secondary)" }}>
                    No students enrolled in this division yet.
                  </p>
                ) : (
                  <ul
                    className="divide-y rounded-xl border"
                    style={{
                      backgroundColor: "var(--mgr-surface-subtle)",
                      borderColor: "var(--mgr-border)",
                    }}
                  >
                    {div.students.map((stu) => (
                      <li
                        key={stu.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p
                            className="truncate font-medium"
                            style={{ color: "var(--mgr-text-primary)" }}
                          >
                            {stu.user.fullName}
                          </p>
                          <p
                            className="truncate"
                            style={{ color: "var(--mgr-text-muted)" }}
                          >
                            {stu.rollNumber} • {stu.user.email}
                          </p>
                        </div>
                        <StatusBadge
                          tone={
                            stu.status === "ACTIVE"
                              ? "success"
                              : stu.status === "PENDING"
                                ? "blue"
                                : "neutral"
                          }
                        >
                          {stu.status}
                        </StatusBadge>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
