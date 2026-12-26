import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AlertCircle, CheckCircle2, Pencil, X } from "lucide-react";
import { Button } from "../common/Button";
import { IconButton } from "../common/IconButton";
import { StatusBadge, type BadgeTone } from "../common/StatusBadge";
import { fetchStudentById, updateStudentApi } from "../../services/students.api";
import type {
  StudentRecord,
  StudentScopeOptions,
  StudentStatus,
} from "../../types/student";

interface StudentDetailDrawerProps {
  studentId: string | null;
  options: StudentScopeOptions | null;
  onClose: () => void;
  onUpdated: (student: StudentRecord) => void;
}

const EDITABLE_STATUSES: StudentStatus[] = [
  "PENDING",
  "ACTIVE",
  "INACTIVE",
  "SUSPENDED",
  "GRADUATED",
  "TRANSFERRED",
];

function getStudentStatusTone(status: StudentStatus): BadgeTone {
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

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(d);
}

const INPUT_CLASS =
  "h-9 w-full rounded-lg border px-3 text-sm outline-none transition-colors focus:border-[var(--mgr-blue)]";

export function StudentDetailDrawer({
  studentId,
  options,
  onClose,
  onUpdated,
}: StudentDetailDrawerProps) {
  const [student, setStudent] = useState<StudentRecord | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [fullName, setFullName] = useState("");
  const [rollNumber, setRollNumber] = useState("");
  const [enrollmentNumber, setEnrollmentNumber] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [divisionId, setDivisionId] = useState("");
  const [academicYear, setAcademicYear] = useState("");
  const [status, setStatus] = useState<StudentStatus>("PENDING");

  useEffect(() => {
    if (!studentId) return;
    let active = true;
    setIsLoading(true);
    setError(null);
    setSuccessMsg(null);
    setIsEditing(false);

    void fetchStudentById(studentId).then((res) => {
      if (!active) return;
      setIsLoading(false);
      if (res.error || !res.data) {
        setError(res.error?.message ?? "Unable to load student details.");
        setStudent(null);
        return;
      }
      setStudent(res.data);
      setFullName(res.data.user.fullName);
      setRollNumber(res.data.rollNumber);
      setEnrollmentNumber(res.data.enrollmentNumber ?? "");
      setDepartmentId(res.data.department.id);
      setDivisionId(res.data.division.id);
      setAcademicYear(
        res.data.currentAcademicYear ?? res.data.division.academicYear
      );
      setStatus(res.data.status);
    });

    return () => {
      active = false;
    };
  }, [studentId]);

  useEffect(() => {
    if (!studentId) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSaving) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [studentId, isSaving, onClose]);

  const availableDepartments = useMemo(() => {
    if (!student) return [];
    return (options?.departments ?? []).filter(
      (d) => d.institutionId === student.institution.id
    );
  }, [options, student]);

  const availableDivisions = useMemo(() => {
    if (!student) return [];
    return (options?.divisions ?? []).filter(
      (d) =>
        d.institutionId === student.institution.id &&
        d.departmentId === departmentId
    );
  }, [options, student, departmentId]);

  if (!studentId) return null;

  const handleDeptChange = (nextDeptId: string) => {
    setDepartmentId(nextDeptId);
    const matchingDiv = (options?.divisions ?? []).find(
      (d) =>
        d.institutionId === student?.institution.id &&
        d.departmentId === nextDeptId
    );
    if (matchingDiv) {
      setDivisionId(matchingDiv.id);
      setAcademicYear(matchingDiv.academicYear);
    }
  };

  const handleDivChange = (nextDivId: string) => {
    setDivisionId(nextDivId);
    const match = (options?.divisions ?? []).find((d) => d.id === nextDivId);
    if (match) {
      setAcademicYear(match.academicYear);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!student) return;

    setError(null);
    setSuccessMsg(null);
    setIsSaving(true);

    const res = await updateStudentApi(student.id, {
      fullName: fullName.trim(),
      rollNumber: rollNumber.trim(),
      enrollmentNumber: enrollmentNumber.trim() || null,
      departmentId,
      divisionId,
      academicYear,
      status,
    });

    setIsSaving(false);

    if (res.error || !res.data) {
      setError(res.error?.message ?? "Unable to save changes.");
      return;
    }

    setStudent(res.data);
    setIsEditing(false);
    setSuccessMsg("Student record updated.");
    onUpdated(res.data);
  };

  const inputStyle = {
    backgroundColor: "var(--mgr-surface-subtle)",
    borderColor: "var(--mgr-border)",
    color: "var(--mgr-text-primary)",
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="student-detail-title"
    >
      <div
        className="mgr-backdrop fixed inset-0"
        style={{ backgroundColor: "var(--mgr-overlay)" }}
        onClick={() => !isSaving && onClose()}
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
            id="student-detail-title"
            className="text-base font-semibold tracking-tight"
            style={{ color: "var(--mgr-text-primary)" }}
          >
            Student Details
          </h2>
          <IconButton
            label="Close drawer"
            size="sm"
            onClick={onClose}
            disabled={isSaving}
          >
            <X className="h-4 w-4" />
          </IconButton>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {isLoading ? (
            <div className="space-y-4">
              <div className="mgr-skeleton h-6 w-48 rounded" />
              <div className="mgr-skeleton h-4 w-64 rounded" />
              <div className="mgr-skeleton mt-6 h-40 w-full rounded-xl" />
            </div>
          ) : (
            <>
              {error && (
                <div
                  role="alert"
                  className="mb-4 flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs"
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
              )}

              {successMsg && (
                <div
                  className="mb-4 flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs"
                  style={{
                    backgroundColor: "var(--mgr-blue-soft)",
                    borderColor: "var(--mgr-blue-border)",
                    color: "var(--mgr-text-primary)",
                  }}
                >
                  <CheckCircle2
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: "var(--mgr-blue)" }}
                  />
                  <span>{successMsg}</span>
                </div>
              )}

              {student && !isEditing && (
                <div className="space-y-6">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3
                        className="truncate text-lg font-semibold tracking-tight"
                        style={{ color: "var(--mgr-text-primary)" }}
                      >
                        {student.user.fullName}
                      </h3>
                      <p
                        className="mt-0.5 truncate text-xs"
                        style={{ color: "var(--mgr-text-secondary)" }}
                      >
                        {student.user.email}
                      </p>
                    </div>
                    <StatusBadge tone={getStudentStatusTone(student.status)}>
                      {student.status}
                    </StatusBadge>
                  </div>

                  <dl
                    className="divide-y rounded-xl border text-sm"
                    style={{
                      backgroundColor: "var(--mgr-surface-subtle)",
                      borderColor: "var(--mgr-border)",
                    }}
                  >
                    {[
                      { label: "Roll Number", value: student.rollNumber },
                      {
                        label: "Enrollment Number",
                        value: student.enrollmentNumber ?? "—",
                      },
                      {
                        label: "Institution",
                        value: `${student.institution.name} (${student.institution.code})`,
                      },
                      {
                        label: "Department",
                        value: `${student.department.name} (${student.department.code})`,
                      },
                      { label: "Division", value: student.division.name },
                      {
                        label: "Academic Year",
                        value:
                          student.currentAcademicYear ??
                          student.division.academicYear,
                      },
                      {
                        label: "Account Status",
                        value: student.user.accountStatus,
                      },
                      {
                        label: "Linked / Enrolled",
                        value: formatDate(student.enrolledAt),
                      },
                    ].map((row) => (
                      <div
                        key={row.label}
                        className="flex items-center justify-between gap-4 px-4 py-3"
                      >
                        <dt
                          className="text-xs"
                          style={{ color: "var(--mgr-text-muted)" }}
                        >
                          {row.label}
                        </dt>
                        <dd
                          className="truncate text-xs font-medium text-right"
                          style={{ color: "var(--mgr-text-primary)" }}
                        >
                          {row.value}
                        </dd>
                      </div>
                    ))}
                  </dl>

                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Pencil className="h-3.5 w-3.5" />}
                    onClick={() => {
                      setSuccessMsg(null);
                      setError(null);
                      setIsEditing(true);
                    }}
                  >
                    Edit Academic Record
                  </Button>
                </div>
              )}

              {student && isEditing && (
                <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="edit-stu-name"
                      className="text-xs font-medium"
                      style={{ color: "var(--mgr-text-secondary)" }}
                    >
                      Full Name
                    </label>
                    <input
                      id="edit-stu-name"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className={INPUT_CLASS}
                      style={inputStyle}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="edit-stu-roll"
                      className="text-xs font-medium"
                      style={{ color: "var(--mgr-text-secondary)" }}
                    >
                      Roll Number
                    </label>
                    <input
                      id="edit-stu-roll"
                      type="text"
                      required
                      value={rollNumber}
                      onChange={(e) => setRollNumber(e.target.value)}
                      className={INPUT_CLASS}
                      style={inputStyle}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="edit-stu-enroll"
                      className="text-xs font-medium"
                      style={{ color: "var(--mgr-text-secondary)" }}
                    >
                      Enrollment Number
                    </label>
                    <input
                      id="edit-stu-enroll"
                      type="text"
                      value={enrollmentNumber}
                      onChange={(e) => setEnrollmentNumber(e.target.value)}
                      className={INPUT_CLASS}
                      style={inputStyle}
                    />
                  </div>

                  {availableDepartments.length > 0 && (
                    <div className="space-y-1.5">
                      <label
                        htmlFor="edit-stu-dept"
                        className="text-xs font-medium"
                        style={{ color: "var(--mgr-text-secondary)" }}
                      >
                        Department
                      </label>
                      <select
                        id="edit-stu-dept"
                        value={departmentId}
                        onChange={(e) => handleDeptChange(e.target.value)}
                        className={INPUT_CLASS}
                        style={inputStyle}
                      >
                        {availableDepartments.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name} ({d.code})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {availableDivisions.length > 0 && (
                    <div className="space-y-1.5">
                      <label
                        htmlFor="edit-stu-div"
                        className="text-xs font-medium"
                        style={{ color: "var(--mgr-text-secondary)" }}
                      >
                        Division
                      </label>
                      <select
                        id="edit-stu-div"
                        value={divisionId}
                        onChange={(e) => handleDivChange(e.target.value)}
                        className={INPUT_CLASS}
                        style={inputStyle}
                      >
                        {availableDivisions.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name} ({d.academicYear})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label
                      htmlFor="edit-stu-year"
                      className="text-xs font-medium"
                      style={{ color: "var(--mgr-text-secondary)" }}
                    >
                      Academic Year
                    </label>
                    <input
                      id="edit-stu-year"
                      type="text"
                      readOnly
                      value={academicYear}
                      className={`${INPUT_CLASS} opacity-80`}
                      style={inputStyle}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="edit-stu-status"
                      className="text-xs font-medium"
                      style={{ color: "var(--mgr-text-secondary)" }}
                    >
                      Registration Status
                    </label>
                    <select
                      id="edit-stu-status"
                      value={status}
                      onChange={(e) =>
                        setStatus(e.target.value as StudentStatus)
                      }
                      className={INPUT_CLASS}
                      style={inputStyle}
                    >
                      {EDITABLE_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center justify-end gap-2.5 pt-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={isSaving}
                      onClick={() => {
                        setError(null);
                        setIsEditing(false);
                      }}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
                      isLoading={isSaving}
                    >
                      Save Changes
                    </Button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
