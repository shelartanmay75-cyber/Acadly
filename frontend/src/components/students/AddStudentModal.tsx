import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AlertCircle, X } from "lucide-react";
import { Button } from "../common/Button";
import { IconButton } from "../common/IconButton";
import { preRegisterStudentApi } from "../../services/students.api";
import type { StudentScopeOptions } from "../../types/student";

interface AddStudentModalProps {
  open: boolean;
  options: StudentScopeOptions | null;
  onClose: () => void;
  onSuccess: () => void;
}

const INPUT_CLASS =
  "h-9 w-full rounded-lg border px-3 text-sm outline-none transition-colors focus:border-[var(--mgr-blue)]";

export function AddStudentModal({
  open,
  options,
  onClose,
  onSuccess,
}: AddStudentModalProps) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [rollNumber, setRollNumber] = useState("");
  const [institutionId, setInstitutionId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [divisionId, setDivisionId] = useState("");
  const [academicYear, setAcademicYear] = useState("");
  const [enrollmentNumber, setEnrollmentNumber] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !options) return;
    setError(null);
    const defaultInst = options.institutions[0]?.id ?? "";
    setInstitutionId((prev) =>
      prev && options.institutions.some((i) => i.id === prev)
        ? prev
        : defaultInst
    );
  }, [open, options]);

  const availableDepartments = useMemo(
    () =>
      (options?.departments ?? []).filter(
        (d) => !institutionId || d.institutionId === institutionId
      ),
    [options, institutionId]
  );

  useEffect(() => {
    if (!departmentId || !availableDepartments.some((d) => d.id === departmentId)) {
      setDepartmentId(availableDepartments[0]?.id ?? "");
    }
  }, [availableDepartments, departmentId]);

  const availableDivisions = useMemo(
    () =>
      (options?.divisions ?? []).filter(
        (d) =>
          (!institutionId || d.institutionId === institutionId) &&
          (!departmentId || d.departmentId === departmentId)
      ),
    [options, institutionId, departmentId]
  );

  useEffect(() => {
    const match = availableDivisions.find((d) => d.id === divisionId);
    if (!match) {
      const first = availableDivisions[0];
      setDivisionId(first?.id ?? "");
      setAcademicYear(first?.academicYear ?? "");
    } else {
      setAcademicYear(match.academicYear);
    }
  }, [availableDivisions, divisionId]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, isSubmitting, onClose]);

  if (!open) return null;

  const resetForm = () => {
    setFullName("");
    setEmail("");
    setRollNumber("");
    setEnrollmentNumber("");
    setError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (
      !fullName.trim() ||
      !email.trim() ||
      !rollNumber.trim() ||
      !institutionId ||
      !departmentId ||
      !divisionId ||
      !academicYear.trim()
    ) {
      setError("Please complete all required fields.");
      return;
    }

    setIsSubmitting(true);
    const result = await preRegisterStudentApi({
      fullName: fullName.trim(),
      email: email.trim(),
      rollNumber: rollNumber.trim(),
      institutionId,
      departmentId,
      divisionId,
      academicYear: academicYear.trim(),
      enrollmentNumber: enrollmentNumber.trim() || undefined,
    });
    setIsSubmitting(false);

    if (result.error) {
      setError(result.error.message);
      return;
    }

    resetForm();
    onSuccess();
    onClose();
  };

  const inputStyle = {
    backgroundColor: "var(--mgr-surface-subtle)",
    borderColor: "var(--mgr-border)",
    color: "var(--mgr-text-primary)",
  };

  const hasScopeOptions =
    (options?.institutions.length ?? 0) > 0 &&
    (options?.divisions.length ?? 0) > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-student-title"
    >
      <div
        className="mgr-backdrop absolute inset-0"
        style={{ backgroundColor: "var(--mgr-overlay)" }}
        onClick={() => !isSubmitting && onClose()}
      />

      <div
        className="mgr-dialog relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border p-6 shadow-2xl shadow-black/40"
        style={{
          backgroundColor: "var(--mgr-surface)",
          borderColor: "var(--mgr-border-hover)",
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="add-student-title"
              className="text-base font-semibold tracking-tight"
              style={{ color: "var(--mgr-text-primary)" }}
            >
              Pre-register Student
            </h2>
            <p
              className="mt-1 text-xs"
              style={{ color: "var(--mgr-text-secondary)" }}
            >
              Creates an approved student registration ready to link on first
              Google sign-in.
            </p>
          </div>
          <IconButton
            label="Close dialog"
            size="sm"
            onClick={onClose}
            disabled={isSubmitting}
          >
            <X className="h-4 w-4" />
          </IconButton>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs"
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

        {!hasScopeOptions ? (
          <p
            className="mt-5 rounded-xl border p-4 text-xs leading-relaxed"
            style={{
              backgroundColor: "var(--mgr-surface-subtle)",
              borderColor: "var(--mgr-border)",
              color: "var(--mgr-text-secondary)",
            }}
          >
            No active divisions are available in your authorised scope. Ensure
            your institution, department, and division records are configured
            before registering students.
          </p>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor="add-stu-name"
                  className="text-xs font-medium"
                  style={{ color: "var(--mgr-text-secondary)" }}
                >
                  Full Name *
                </label>
                <input
                  id="add-stu-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Aarav Sharma"
                  className={INPUT_CLASS}
                  style={inputStyle}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor="add-stu-email"
                  className="text-xs font-medium"
                  style={{ color: "var(--mgr-text-secondary)" }}
                >
                  Official College Email *
                </label>
                <input
                  id="add-stu-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@college.edu"
                  className={INPUT_CLASS}
                  style={inputStyle}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="add-stu-roll"
                  className="text-xs font-medium"
                  style={{ color: "var(--mgr-text-secondary)" }}
                >
                  Roll Number *
                </label>
                <input
                  id="add-stu-roll"
                  type="text"
                  required
                  value={rollNumber}
                  onChange={(e) => setRollNumber(e.target.value)}
                  placeholder="e.g. CS001"
                  className={INPUT_CLASS}
                  style={inputStyle}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="add-stu-enroll"
                  className="text-xs font-medium"
                  style={{ color: "var(--mgr-text-secondary)" }}
                >
                  Enrollment Number
                </label>
                <input
                  id="add-stu-enroll"
                  type="text"
                  value={enrollmentNumber}
                  onChange={(e) => setEnrollmentNumber(e.target.value)}
                  placeholder="Optional"
                  className={INPUT_CLASS}
                  style={inputStyle}
                />
              </div>

              {(options?.institutions.length ?? 0) > 1 && (
                <div className="space-y-1.5 sm:col-span-2">
                  <label
                    htmlFor="add-stu-inst"
                    className="text-xs font-medium"
                    style={{ color: "var(--mgr-text-secondary)" }}
                  >
                    Institution *
                  </label>
                  <select
                    id="add-stu-inst"
                    value={institutionId}
                    onChange={(e) => setInstitutionId(e.target.value)}
                    className={INPUT_CLASS}
                    style={inputStyle}
                  >
                    {options?.institutions.map((inst) => (
                      <option key={inst.id} value={inst.id}>
                        {inst.name} ({inst.code})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="add-stu-dept"
                  className="text-xs font-medium"
                  style={{ color: "var(--mgr-text-secondary)" }}
                >
                  Department *
                </label>
                <select
                  id="add-stu-dept"
                  value={departmentId}
                  onChange={(e) => setDepartmentId(e.target.value)}
                  className={INPUT_CLASS}
                  style={inputStyle}
                >
                  {availableDepartments.map((dept) => (
                    <option key={dept.id} value={dept.id}>
                      {dept.name} ({dept.code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="add-stu-div"
                  className="text-xs font-medium"
                  style={{ color: "var(--mgr-text-secondary)" }}
                >
                  Division *
                </label>
                <select
                  id="add-stu-div"
                  value={divisionId}
                  onChange={(e) => setDivisionId(e.target.value)}
                  className={INPUT_CLASS}
                  style={inputStyle}
                >
                  {availableDivisions.map((div) => (
                    <option key={div.id} value={div.id}>
                      {div.name} ({div.academicYear})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor="add-stu-year"
                  className="text-xs font-medium"
                  style={{ color: "var(--mgr-text-secondary)" }}
                >
                  Academic Year *
                </label>
                <input
                  id="add-stu-year"
                  type="text"
                  required
                  readOnly
                  value={academicYear}
                  className={`${INPUT_CLASS} opacity-80`}
                  style={inputStyle}
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={onClose}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                isLoading={isSubmitting}
              >
                Pre-register Student
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
