import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from "react";
import { FileText, Upload } from "lucide-react";
import { EntityFormModal } from "../academics/EntityFormModal";
import {
  createResourceApi,
  updateResourceMetadataApi,
} from "../../services/resources.api";
import type {
  ResourceDivisionOption,
  ResourceItem,
  ResourceSubjectOption,
  ResourceType,
  ResourceTypeOption,
  ResourceVisibility,
  ResourceVisibilityOption,
} from "../../types/resource";

const ACCEPT_ATTR = ".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.png,.jpg,.jpeg";
const INPUT_CLASS =
  "h-9 w-full rounded-lg border px-3 text-sm outline-none transition-colors focus:border-[var(--mgr-blue)]";

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface ResourceFormModalProps {
  open: boolean;
  resource: ResourceItem | null;
  subjects: ResourceSubjectOption[];
  divisions: ResourceDivisionOption[];
  resourceTypes: ResourceTypeOption[];
  visibilities: ResourceVisibilityOption[];
  onClose: () => void;
  onSaved: () => void;
}

export function ResourceFormModal({
  open,
  resource,
  subjects,
  divisions,
  resourceTypes,
  visibilities,
  onClose,
  onSaved,
}: ResourceFormModalProps) {
  const isEdit = resource !== null;
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [resourceType, setResourceType] = useState<ResourceType>("PDF");
  const [visibility, setVisibility] = useState<ResourceVisibility>("DIVISION");
  const [selectedDivisionIds, setSelectedDivisionIds] = useState<string[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeSubject = useMemo(
    () => subjects.find((s) => s.id === subjectId) ?? null,
    [subjects, subjectId]
  );

  const matchingDivisions = useMemo(() => {
    if (!activeSubject) return [];
    return divisions.filter(
      (d) =>
        d.institutionId === activeSubject.institutionId &&
        d.departmentId === activeSubject.departmentId
    );
  }, [divisions, activeSubject]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setUploadProgress(null);
    setFile(null);
    if (resource) {
      setTitle(resource.title);
      setDescription(resource.description ?? "");
      setSubjectId(resource.subjectId);
      setResourceType(resource.resourceType);
      setVisibility(resource.visibility);
      setSelectedDivisionIds(resource.divisions.map((d) => d.id));
    } else {
      const initialSub = subjects[0] ?? null;
      const initialDivs = initialSub
        ? divisions.filter(
            (d) =>
              d.institutionId === initialSub.institutionId &&
              d.departmentId === initialSub.departmentId
          )
        : [];
      setTitle("");
      setDescription("");
      setSubjectId(initialSub?.id ?? "");
      setResourceType("PDF");
      setVisibility("DIVISION");
      setSelectedDivisionIds(initialDivs.length > 0 ? [initialDivs[0].id] : []);
    }
  }, [open, resource, subjects, divisions]);

  useEffect(() => {
    if (!open || !activeSubject || visibility !== "DIVISION") return;
    setSelectedDivisionIds((prev) =>
      prev.filter((id) => matchingDivisions.some((d) => d.id === id))
    );
  }, [open, activeSubject, visibility, matchingDivisions]);

  const toggleDivision = (divId: string) => {
    setSelectedDivisionIds((prev) =>
      prev.includes(divId) ? prev.filter((id) => id !== divId) : [...prev, divId]
    );
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) {
      setFile(dropped);
      if (!title.trim()) {
        setTitle(dropped.name.replace(/\.[^.]+$/, ""));
      }
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError("Resource title is required.");
      return;
    }
    if (!subjectId) {
      setError("Please select a subject.");
      return;
    }
    if (visibility === "DIVISION" && selectedDivisionIds.length === 0) {
      setError("Select at least one target division.");
      return;
    }
    if (!isEdit && !file) {
      setError("Please select a file to upload.");
      return;
    }

    setIsSubmitting(true);
    if (isEdit && resource) {
      const res = await updateResourceMetadataApi(resource.id, {
        title: title.trim(),
        description: description.trim() || null,
        subjectId,
        resourceType,
        visibility,
        divisionIds: visibility === "DIVISION" ? selectedDivisionIds : [],
      });
      setIsSubmitting(false);
      if (res.error) {
        setError(res.error.message);
        return;
      }
    } else if (file) {
      setUploadProgress(0);
      const res = await createResourceApi(
        {
          title: title.trim(),
          description: description.trim() || undefined,
          subjectId,
          resourceType,
          visibility,
          divisionIds: visibility === "DIVISION" ? selectedDivisionIds : [],
          file,
        },
        (pct) => setUploadProgress(pct)
      );
      setIsSubmitting(false);
      setUploadProgress(null);
      if (res.error) {
        setError(res.error.message);
        return;
      }
    }

    onSaved();
    onClose();
  };

  const inputStyle = {
    backgroundColor: "var(--mgr-surface-subtle)",
    borderColor: "var(--mgr-border)",
    color: "var(--mgr-text-primary)",
  };

  return (
    <EntityFormModal
      open={open}
      title={isEdit ? "Edit Resource Details" : "Upload Academic Resource"}
      subtitle={
        isEdit
          ? "Update metadata, subject, category, or target audience. Replace the file from the detail drawer."
          : "Upload lecture notes, PDFs, slides, or reference materials to private storage."
      }
      submitLabel={isEdit ? "Save Changes" : "Upload Resource"}
      isSubmitting={isSubmitting}
      error={error}
      onClose={onClose}
      onSubmit={(e) => void handleSubmit(e)}
    >
      {!isEdit && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className="rounded-xl border border-dashed p-4 text-center transition-colors"
          style={{
            backgroundColor: isDragging
              ? "var(--mgr-blue-soft)"
              : "var(--mgr-surface-subtle)",
            borderColor: isDragging
              ? "var(--mgr-blue)"
              : "var(--mgr-border-hover)",
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPT_ATTR}
            className="sr-only"
            onChange={(e) => {
              const picked = e.target.files?.[0] ?? null;
              setFile(picked);
              if (picked && !title.trim()) {
                setTitle(picked.name.replace(/\.[^.]+$/, ""));
              }
              e.target.value = "";
            }}
          />

          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => fileInputRef.current?.click()}
            className="mgr-press inline-flex cursor-pointer flex-col items-center gap-1.5"
          >
            {file ? (
              <>
                <FileText className="h-5 w-5" style={{ color: "var(--mgr-blue)" }} />
                <span
                  className="text-xs font-medium"
                  style={{ color: "var(--mgr-text-primary)" }}
                >
                  {file.name} ({formatFileSize(file.size)})
                </span>
                <span className="text-[11px]" style={{ color: "var(--mgr-text-muted)" }}>
                  Click to choose a different file
                </span>
              </>
            ) : (
              <>
                <Upload className="h-5 w-5" style={{ color: "var(--mgr-text-secondary)" }} />
                <span
                  className="text-xs font-medium"
                  style={{ color: "var(--mgr-text-primary)" }}
                >
                  Drop a file here or click to browse
                </span>
                <span className="text-[11px]" style={{ color: "var(--mgr-text-muted)" }}>
                  PDF, DOC, DOCX, PPT, PPTX, XLS, XLSX, PNG, JPG
                </span>
              </>
            )}
          </button>

          {uploadProgress !== null && (
            <div className="mt-3 space-y-1">
              <div
                className="h-1.5 w-full overflow-hidden rounded-full"
                style={{ backgroundColor: "var(--mgr-border)" }}
                role="progressbar"
                aria-valuenow={uploadProgress}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className="h-full transition-all"
                  style={{
                    width: `${uploadProgress}%`,
                    backgroundColor: "var(--mgr-blue)",
                  }}
                />
              </div>
              <p className="text-[11px] tabular-nums" style={{ color: "var(--mgr-text-secondary)" }}>
                Uploading… {uploadProgress}%
              </p>
            </div>
          )}
        </div>
      )}

      <div className="space-y-1.5">
        <label className="text-xs font-medium" style={{ color: "var(--mgr-text-secondary)" }}>
          Title *
        </label>
        <input
          type="text"
          required
          maxLength={160}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Unit 3 Normalization Lecture Notes"
          className={INPUT_CLASS}
          style={inputStyle}
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-medium" style={{ color: "var(--mgr-text-secondary)" }}>
          Description
        </label>
        <textarea
          rows={2}
          maxLength={2000}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Optional summary or study instructions…"
          className="w-full rounded-lg border px-3 py-2 text-sm outline-none transition-colors focus:border-[var(--mgr-blue)]"
          style={inputStyle}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label className="text-xs font-medium" style={{ color: "var(--mgr-text-secondary)" }}>
            Subject *
          </label>
          <select
            required
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            className={INPUT_CLASS}
            style={inputStyle}
          >
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} — {s.name}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium" style={{ color: "var(--mgr-text-secondary)" }}>
            Category *
          </label>
          <select
            value={resourceType}
            onChange={(e) => setResourceType(e.target.value as ResourceType)}
            className={INPUT_CLASS}
            style={inputStyle}
          >
            {resourceTypes.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-medium" style={{ color: "var(--mgr-text-secondary)" }}>
          Target Audience *
        </label>
        <select
          value={visibility}
          onChange={(e) => setVisibility(e.target.value as ResourceVisibility)}
          className={INPUT_CLASS}
          style={inputStyle}
        >
          {visibilities.map((v) => (
            <option key={v.value} value={v.value}>
              {v.label}
            </option>
          ))}
        </select>
      </div>

      {visibility === "DIVISION" && (
        <div className="space-y-1.5">
          <span className="text-xs font-medium" style={{ color: "var(--mgr-text-secondary)" }}>
            Target Divisions *
          </span>
          {matchingDivisions.length === 0 ? (
            <p className="text-xs" style={{ color: "var(--mgr-text-muted)" }}>
              No active divisions in this subject's department.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {matchingDivisions.map((d) => {
                const checked = selectedDivisionIds.includes(d.id);
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => toggleDivision(d.id)}
                    className="cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors"
                    style={{
                      backgroundColor: checked
                        ? "var(--mgr-blue-soft)"
                        : "var(--mgr-surface-subtle)",
                      borderColor: checked
                        ? "var(--mgr-blue)"
                        : "var(--mgr-border)",
                      color: checked
                        ? "var(--mgr-blue)"
                        : "var(--mgr-text-secondary)",
                    }}
                  >
                    Div {d.name} ({d.academicYear})
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </EntityFormModal>
  );
}
