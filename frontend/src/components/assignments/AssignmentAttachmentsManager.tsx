import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
import {
  AlertCircle,
  Download,
  FileText,
  Trash2,
  Upload,
} from "lucide-react";
import { IconButton } from "../common/IconButton";
import { Skeleton } from "../common/Skeleton";
import { StatusBadge } from "../common/StatusBadge";
import {
  deleteAssignmentAttachmentApi,
  fetchAssignmentAttachments,
  getAttachmentDownloadUrlApi,
  uploadAssignmentAttachmentApi,
} from "../../services/assignments.api";
import type { AssignmentAttachmentItem } from "../../types/assignment";

const ACCEPT_ATTR = ".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.png,.jpg,.jpeg";

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface AssignmentAttachmentsManagerProps {
  assignmentId: string;
  readOnly?: boolean;
  onChange?: (count: number) => void;
}

export function AssignmentAttachmentsManager({
  assignmentId,
  readOnly = false,
  onChange,
}: AssignmentAttachmentsManagerProps) {
  const [items, setItems] = useState<AssignmentAttachmentItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [busyResourceId, setBusyResourceId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    const res = await fetchAssignmentAttachments(assignmentId);
    setIsLoading(false);
    if (res.error || !res.data) {
      setError(res.error?.message ?? "Unable to load attachments.");
      return;
    }
    setItems(res.data);
    onChange?.(res.data.length);
  }, [assignmentId, onChange]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleFile = async (file: File | undefined) => {
    if (!file || readOnly) return;
    setError(null);
    setUploadProgress(0);

    const res = await uploadAssignmentAttachmentApi(
      assignmentId,
      file,
      (percent) => setUploadProgress(percent)
    );
    setUploadProgress(null);

    if (res.error || !res.data) {
      setError(res.error?.message ?? "Upload failed.");
      return;
    }

    setItems((prev) => {
      const next = [res.data!, ...prev];
      onChange?.(next.length);
      return next;
    });
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (readOnly) return;
    const file = event.dataTransfer.files?.[0];
    void handleFile(file);
  };

  const handleDownload = async (resourceId: string) => {
    setError(null);
    setBusyResourceId(resourceId);
    const res = await getAttachmentDownloadUrlApi(assignmentId, resourceId);
    setBusyResourceId(null);

    if (res.error || !res.data?.url) {
      setError(res.error?.message ?? "Unable to open attachment.");
      return;
    }

    window.open(res.data.url, "_blank", "noopener,noreferrer");
  };

  const handleRemove = async (resourceId: string) => {
    setError(null);
    setBusyResourceId(resourceId);
    const res = await deleteAssignmentAttachmentApi(assignmentId, resourceId);
    setBusyResourceId(null);

    if (res.error) {
      setError(res.error.message);
      return;
    }

    setItems((prev) => {
      const next = prev.filter((item) => item.resourceId !== resourceId);
      onChange?.(next.length);
      return next;
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span
          className="text-xs font-medium"
          style={{ color: "var(--mgr-text-secondary)" }}
        >
          Attachments ({items.length})
        </span>
        <span className="text-[11px]" style={{ color: "var(--mgr-text-muted)" }}>
          PDF, Office docs, PNG/JPG
        </span>
      </div>

      {!readOnly && (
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
              void handleFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />

          <button
            type="button"
            disabled={uploadProgress !== null}
            onClick={() => fileInputRef.current?.click()}
            className="mgr-press inline-flex cursor-pointer flex-col items-center gap-1.5 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Upload
              className="h-4 w-4"
              style={{
                color: isDragging
                  ? "var(--mgr-blue)"
                  : "var(--mgr-text-secondary)",
              }}
            />
            <span
              className="text-xs font-medium"
              style={{ color: "var(--mgr-text-primary)" }}
            >
              {uploadProgress !== null
                ? `Uploading… ${uploadProgress}%`
                : "Drop a file here or click to attach"}
            </span>
          </button>

          {uploadProgress !== null && (
            <div
              className="mt-3 h-1.5 w-full overflow-hidden rounded-full"
              style={{ backgroundColor: "var(--mgr-border)" }}
              role="progressbar"
              aria-valuenow={uploadProgress}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full transition-all duration-150"
                style={{
                  width: `${uploadProgress}%`,
                  backgroundColor: "var(--mgr-blue)",
                }}
              />
            </div>
          )}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border px-3 py-2 text-xs"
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

      {isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-10 rounded-lg" />
        </div>
      ) : items.length === 0 ? (
        <p className="text-xs" style={{ color: "var(--mgr-text-muted)" }}>
          No files attached yet.
        </p>
      ) : (
        <ul
          className="divide-y rounded-xl border"
          style={{
            backgroundColor: "var(--mgr-surface-subtle)",
            borderColor: "var(--mgr-border)",
          }}
        >
          {items.map((item) => {
            const busy = busyResourceId === item.resourceId;
            return (
              <li
                key={item.attachmentId}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <FileText
                    className="h-4 w-4 shrink-0"
                    style={{ color: "var(--mgr-blue)" }}
                  />
                  <div className="min-w-0">
                    <p
                      className="truncate text-xs font-medium"
                      style={{ color: "var(--mgr-text-primary)" }}
                    >
                      {item.fileName}
                    </p>
                    <div className="mt-0.5 flex items-center gap-2">
                      <span
                        className="text-[11px] tabular-nums"
                        style={{ color: "var(--mgr-text-muted)" }}
                      >
                        {formatFileSize(item.fileSizeBytes)}
                      </span>
                      <StatusBadge tone="neutral">
                        {item.resourceType}
                      </StatusBadge>
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <IconButton
                    label="Download attachment"
                    size="sm"
                    disabled={busy}
                    onClick={() => void handleDownload(item.resourceId)}
                  >
                    <Download className="h-3.5 w-3.5" />
                  </IconButton>
                  {!readOnly && (
                    <IconButton
                      label="Remove attachment"
                      size="sm"
                      disabled={busy}
                      onClick={() => void handleRemove(item.resourceId)}
                    >
                      <Trash2
                        className="h-3.5 w-3.5"
                        style={{ color: "var(--mgr-rose)" }}
                      />
                    </IconButton>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
