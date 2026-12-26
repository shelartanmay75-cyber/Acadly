import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from "lucide-react";
import { Button } from "../common/Button";
import { IconButton } from "../common/IconButton";
import { importStudentsCsvApi } from "../../services/students.api";
import type {
  RejectedStudentRow,
  StudentImportResult,
  StudentScopeOptions,
} from "../../types/student";

interface ImportStudentsModalProps {
  open: boolean;
  options: StudentScopeOptions | null;
  onClose: () => void;
  onImported: () => void;
}

const SAMPLE_CSV =
  "full_name,email,roll_number,department,division,academic_year,enrollment_number,admission_year,registration_status\n" +
  "Aarav Sharma,aarav@college.edu,CS001,CS,A,2026-2027,ENR2026001,2026,PENDING\n";

function downloadCsvFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function escapeCsvCell(value: string): string {
  if (value.includes(",") || value.includes('"') || value.includes("\n")) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function buildErrorReportCsv(rejected: readonly RejectedStudentRow[]): string {
  const lines = ["row_number,email,roll_number,errors"];
  for (const row of rejected) {
    lines.push(
      [
        String(row.rowNumber),
        escapeCsvCell(row.email ?? ""),
        escapeCsvCell(row.rollNumber ?? ""),
        escapeCsvCell(row.errors.join("; ")),
      ].join(",")
    );
  }
  return `${lines.join("\n")}\n`;
}

export function ImportStudentsModal({
  open,
  options,
  onClose,
  onImported,
}: ImportStudentsModalProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [institutionId, setInstitutionId] = useState<string>("");
  const [dryRun, setDryRun] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<StudentImportResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (options?.institutions.length === 1) {
      setInstitutionId(options.institutions[0].id);
    }
  }, [open, options]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isUploading) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, isUploading, onClose]);

  if (!open) return null;

  const handleClose = () => {
    setSelectedFile(null);
    setResult(null);
    setError(null);
    onClose();
  };

  const handleUpload = async () => {
    if (!selectedFile) {
      setError("Please select a .csv file to upload.");
      return;
    }

    setError(null);
    setResult(null);
    setIsUploading(true);

    const response = await importStudentsCsvApi(selectedFile, {
      institutionId: institutionId || undefined,
      dryRun,
    });

    setIsUploading(false);

    if (response.error || !response.data) {
      setError(response.error?.message ?? "CSV import failed.");
      return;
    }

    setResult(response.data);
    if (!response.data.summary.dryRun && response.data.summary.importedCount > 0) {
      onImported();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-csv-title"
    >
      <div
        className="mgr-backdrop absolute inset-0"
        style={{ backgroundColor: "var(--mgr-overlay)" }}
        onClick={() => !isUploading && handleClose()}
      />

      <div
        className="mgr-dialog relative max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border p-6 shadow-2xl shadow-black/40"
        style={{
          backgroundColor: "var(--mgr-surface)",
          borderColor: "var(--mgr-border-hover)",
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="import-csv-title"
              className="text-base font-semibold tracking-tight"
              style={{ color: "var(--mgr-text-primary)" }}
            >
              Import Students via CSV
            </h2>
            <p
              className="mt-1 text-xs"
              style={{ color: "var(--mgr-text-secondary)" }}
            >
              Uses the backend Phase 1 CSV validator for format, duplicate, and
              scope checks.
            </p>
          </div>
          <IconButton
            label="Close dialog"
            size="sm"
            onClick={handleClose}
            disabled={isUploading}
          >
            <X className="h-4 w-4" />
          </IconButton>
        </div>

        {/* Format Instructions */}
        <div
          className="mt-5 rounded-xl border p-4 text-xs"
          style={{
            backgroundColor: "var(--mgr-surface-subtle)",
            borderColor: "var(--mgr-border)",
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className="font-semibold"
              style={{ color: "var(--mgr-text-primary)" }}
            >
              Expected CSV Columns
            </span>
            <button
              type="button"
              onClick={() =>
                downloadCsvFile("acadly-students-template.csv", SAMPLE_CSV)
              }
              className="inline-flex cursor-pointer items-center gap-1 font-medium hover:underline"
              style={{ color: "var(--mgr-blue)" }}
            >
              <Download className="h-3.5 w-3.5" />
              Download template
            </button>
          </div>
          <p
            className="mt-2 leading-relaxed"
            style={{ color: "var(--mgr-text-secondary)" }}
          >
            <strong>Required:</strong> <code>full_name</code>,{" "}
            <code>email</code>, <code>roll_number</code>,{" "}
            <code>department</code> (code or name), <code>division</code>,{" "}
            <code>academic_year</code>
          </p>
          <p
            className="mt-1 leading-relaxed"
            style={{ color: "var(--mgr-text-muted)" }}
          >
            <strong>Optional:</strong> <code>institution</code>,{" "}
            <code>enrollment_number</code>, <code>admission_year</code>,{" "}
            <code>registration_status</code> (PENDING / INACTIVE). Max 2 MB,
            1,000 rows.
          </p>
        </div>

        {(options?.institutions.length ?? 0) > 1 && (
          <div className="mt-4 space-y-1.5">
            <label
              htmlFor="csv-inst-select"
              className="text-xs font-medium"
              style={{ color: "var(--mgr-text-secondary)" }}
            >
              Default Institution (if omitted from CSV)
            </label>
            <select
              id="csv-inst-select"
              value={institutionId}
              onChange={(e) => setInstitutionId(e.target.value)}
              className="h-9 w-full rounded-lg border px-3 text-sm outline-none"
              style={{
                backgroundColor: "var(--mgr-surface-subtle)",
                borderColor: "var(--mgr-border)",
                color: "var(--mgr-text-primary)",
              }}
            >
              <option value="">Use institution column in CSV</option>
              {options?.institutions.map((inst) => (
                <option key={inst.id} value={inst.id}>
                  {inst.name} ({inst.code})
                </option>
              ))}
            </select>
          </div>
        )}

        {/* File Picker */}
        <div className="mt-4">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              setSelectedFile(file);
              setError(null);
              setResult(null);
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="mgr-press flex w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-6 text-center transition-colors hover:border-[var(--mgr-blue)]"
            style={{
              backgroundColor: "var(--mgr-surface-subtle)",
              borderColor: "var(--mgr-border-hover)",
            }}
          >
            {selectedFile ? (
              <>
                <FileSpreadsheet
                  className="h-6 w-6"
                  style={{ color: "var(--mgr-blue)" }}
                />
                <span
                  className="text-sm font-medium"
                  style={{ color: "var(--mgr-text-primary)" }}
                >
                  {selectedFile.name}
                </span>
                <span
                  className="text-xs"
                  style={{ color: "var(--mgr-text-muted)" }}
                >
                  {(selectedFile.size / 1024).toFixed(1)} KB — click to replace
                </span>
              </>
            ) : (
              <>
                <Upload
                  className="h-5 w-5"
                  style={{ color: "var(--mgr-text-secondary)" }}
                />
                <span
                  className="text-sm font-medium"
                  style={{ color: "var(--mgr-text-primary)" }}
                >
                  Choose a CSV file
                </span>
                <span
                  className="text-xs"
                  style={{ color: "var(--mgr-text-muted)" }}
                >
                  Only .csv files up to 2 MB are accepted
                </span>
              </>
            )}
          </button>

          <label
            className="mt-3 inline-flex cursor-pointer items-center gap-2 text-xs"
            style={{ color: "var(--mgr-text-secondary)" }}
          >
            <input
              type="checkbox"
              checked={dryRun}
              onChange={(e) => setDryRun(e.target.checked)}
              className="accent-[var(--mgr-blue)]"
            />
            Validate only (dry run — do not save records)
          </label>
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

        {/* Import Summary */}
        {result && (
          <div className="mt-5 space-y-3">
            <div className="grid grid-cols-3 gap-3">
              {[
                {
                  label: "Total Rows",
                  value: result.summary.totalRows,
                  color: "var(--mgr-text-primary)",
                },
                {
                  label: result.summary.dryRun ? "Valid (Preview)" : "Imported",
                  value: result.summary.importedCount,
                  color: "var(--mgr-blue)",
                },
                {
                  label: "Rejected",
                  value: result.summary.rejectedCount,
                  color:
                    result.summary.rejectedCount > 0
                      ? "var(--mgr-rose)"
                      : "var(--mgr-text-muted)",
                },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl border p-3 text-center"
                  style={{
                    backgroundColor: "var(--mgr-surface-subtle)",
                    borderColor: "var(--mgr-border)",
                  }}
                >
                  <p
                    className="text-[11px]"
                    style={{ color: "var(--mgr-text-muted)" }}
                  >
                    {stat.label}
                  </p>
                  <p
                    className="md-tabular mt-1 text-xl font-semibold"
                    style={{ color: stat.color }}
                  >
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>

            {result.summary.rejectedCount === 0 && (
              <div
                className="flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs"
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
                <span>
                  {result.summary.dryRun
                    ? "All rows passed validation with no errors."
                    : "All students were pre-registered successfully."}
                </span>
              </div>
            )}

            {result.rejected.length > 0 && (
              <div
                className="overflow-hidden rounded-xl border"
                style={{ borderColor: "var(--mgr-border)" }}
              >
                <div
                  className="flex items-center justify-between border-b px-3.5 py-2"
                  style={{
                    backgroundColor: "var(--mgr-surface-subtle)",
                    borderColor: "var(--mgr-border)",
                  }}
                >
                  <span
                    className="text-xs font-medium"
                    style={{ color: "var(--mgr-text-primary)" }}
                  >
                    Rejected Rows ({result.rejected.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      downloadCsvFile(
                        "acadly-import-errors.csv",
                        buildErrorReportCsv(result.rejected)
                      )
                    }
                    className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium hover:underline"
                    style={{ color: "var(--mgr-blue)" }}
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download error report
                  </button>
                </div>
                <ul
                  className="max-h-44 divide-y overflow-y-auto text-xs"
                  style={{ borderColor: "var(--mgr-border)" }}
                >
                  {result.rejected.map((row) => (
                    <li
                      key={`${row.rowNumber}-${row.email ?? ""}`}
                      className="space-y-1 px-3.5 py-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="font-medium"
                          style={{ color: "var(--mgr-text-primary)" }}
                        >
                          Row {row.rowNumber}
                          {row.email ? ` • ${row.email}` : ""}
                        </span>
                        {row.rollNumber && (
                          <span style={{ color: "var(--mgr-text-muted)" }}>
                            {row.rollNumber}
                          </span>
                        )}
                      </div>
                      <p style={{ color: "var(--mgr-rose)" }}>
                        {row.errors.join(" ")}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <Button
            variant="secondary"
            size="sm"
            onClick={handleClose}
            disabled={isUploading}
          >
            {result ? "Done" : "Cancel"}
          </Button>
          <Button
            variant="primary"
            size="sm"
            isLoading={isUploading}
            disabled={!selectedFile}
            onClick={() => void handleUpload()}
          >
            {dryRun ? "Validate CSV" : "Import CSV"}
          </Button>
        </div>
      </div>
    </div>
  );
}
