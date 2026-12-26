import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Download,
  Pencil,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "../common/Button";
import { IconButton } from "../common/IconButton";
import { StatusBadge } from "../common/StatusBadge";
import {
  getResourceDownloadUrlApi,
  replaceResourceFileApi,
} from "../../services/resources.api";
import type { ResourceItem } from "../../types/resource";

const ACCEPT_ATTR = ".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.png,.jpg,.jpeg";

function formatFileSize(bytes: number): string {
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

interface ResourceDetailDrawerProps {
  resource: ResourceItem | null;
  onClose: () => void;
  onEdit: (resource: ResourceItem) => void;
  onDelete: (resource: ResourceItem) => void;
  onReplaced: (updated: ResourceItem) => void;
}

export function ResourceDetailDrawer({
  resource,
  onClose,
  onEdit,
  onDelete,
  onReplaced,
}: ResourceDetailDrawerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!resource) return;
    setError(null);
    setUploadProgress(null);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && uploadProgress === null) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [resource, uploadProgress, onClose]);

  if (!resource) return null;

  const handleDownload = async () => {
    setError(null);
    setIsDownloading(true);
    const res = await getResourceDownloadUrlApi(resource.id);
    setIsDownloading(false);
    if (res.error || !res.data?.url) {
      setError(res.error?.message ?? "Unable to generate download link.");
      return;
    }
    window.open(res.data.url, "_blank", "noopener,noreferrer");
  };

  const handleReplaceFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setUploadProgress(0);
    const res = await replaceResourceFileApi(resource.id, file, (pct) =>
      setUploadProgress(pct)
    );
    setUploadProgress(null);
    if (res.error || !res.data) {
      setError(res.error?.message ?? "Failed to replace file.");
      return;
    }
    onReplaced(res.data);
  };

  const audienceLabel =
    resource.visibility === "INSTITUTION"
      ? "Entire Institution"
      : resource.visibility === "DEPARTMENT"
        ? `${resource.subject.department.code} Department`
        : resource.visibility === "PRIVATE"
          ? "Private (Managers only)"
          : resource.divisions.length > 0
            ? resource.divisions.map((d) => `Div ${d.name}`).join(", ")
            : "Division";

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Resource details"
    >
      <div
        className="mgr-backdrop absolute inset-0"
        style={{ backgroundColor: "var(--mgr-overlay)" }}
        onClick={() => uploadProgress === null && onClose()}
      />

      <aside
        className="mgr-dialog relative flex h-full w-full max-w-md flex-col border-l shadow-2xl shadow-black/40"
        style={{
          backgroundColor: "var(--mgr-surface)",
          borderColor: "var(--mgr-border-hover)",
        }}
      >
        <div
          className="flex items-start justify-between gap-3 border-b px-6 py-4"
          style={{ borderColor: "var(--mgr-border)" }}
        >
          <div className="min-w-0">
            <h2
              className="truncate text-base font-semibold tracking-tight"
              style={{ color: "var(--mgr-text-primary)" }}
            >
              {resource.title}
            </h2>
            <p className="mt-0.5 text-xs" style={{ color: "var(--mgr-text-secondary)" }}>
              {resource.subject.code} — {resource.subject.name}
            </p>
          </div>
          <IconButton
            label="Close details"
            size="sm"
            disabled={uploadProgress !== null}
            onClick={onClose}
          >
            <X className="h-4 w-4" />
          </IconButton>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs"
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

          <div className="flex flex-wrap gap-2">
            <StatusBadge tone="blue">{resource.resourceType}</StatusBadge>
            <StatusBadge tone="neutral">{audienceLabel}</StatusBadge>
            {resource.attachmentUsageCount > 0 && (
              <StatusBadge tone="warning">
                Used in {resource.attachmentUsageCount}{" "}
                {resource.attachmentUsageCount === 1 ? "assignment" : "assignments"}
              </StatusBadge>
            )}
          </div>

          {resource.description && (
            <div className="space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--mgr-text-muted)" }}>
                Description
              </p>
              <p className="text-sm leading-relaxed" style={{ color: "var(--mgr-text-secondary)" }}>
                {resource.description}
              </p>
            </div>
          )}

          <dl
            className="divide-y rounded-xl border text-xs"
            style={{
              backgroundColor: "var(--mgr-surface-subtle)",
              borderColor: "var(--mgr-border)",
            }}
          >
            <div className="flex items-center justify-between gap-3 px-4 py-2.5">
              <dt style={{ color: "var(--mgr-text-muted)" }}>File name</dt>
              <dd
                className="max-w-[220px] truncate font-medium"
                style={{ color: "var(--mgr-text-primary)" }}
              >
                {resource.fileName ?? "—"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-2.5">
              <dt style={{ color: "var(--mgr-text-muted)" }}>Size</dt>
              <dd className="tabular-nums" style={{ color: "var(--mgr-text-primary)" }}>
                {resource.fileSizeBytes > 0
                  ? formatFileSize(resource.fileSizeBytes)
                  : "—"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-2.5">
              <dt style={{ color: "var(--mgr-text-muted)" }}>Uploaded by</dt>
              <dd style={{ color: "var(--mgr-text-primary)" }}>
                {resource.uploadedBy}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-2.5">
              <dt style={{ color: "var(--mgr-text-muted)" }}>Uploaded on</dt>
              <dd className="tabular-nums" style={{ color: "var(--mgr-text-primary)" }}>
                {formatDate(resource.createdAt)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-2.5">
              <dt style={{ color: "var(--mgr-text-muted)" }}>Last updated</dt>
              <dd className="tabular-nums" style={{ color: "var(--mgr-text-primary)" }}>
                {formatDate(resource.updatedAt)}
              </dd>
            </div>
          </dl>

          <div className="space-y-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPT_ATTR}
              className="sr-only"
              onChange={(e) => {
                void handleReplaceFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />

            <div className="flex flex-wrap gap-2">
              {resource.hasFile && (
                <Button
                  variant="primary"
                  size="sm"
                  isLoading={isDownloading}
                  leftIcon={<Download className="h-3.5 w-3.5" />}
                  onClick={() => void handleDownload()}
                >
                  Download
                </Button>
              )}
              <Button
                variant="secondary"
                size="sm"
                disabled={uploadProgress !== null}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={() => fileInputRef.current?.click()}
              >
                {uploadProgress !== null
                  ? `Replacing… ${uploadProgress}%`
                  : "Replace File"}
              </Button>
            </div>

            {uploadProgress !== null && (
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
            )}
          </div>
        </div>

        <div
          className="flex items-center justify-between border-t px-6 py-3.5"
          style={{ borderColor: "var(--mgr-border)" }}
        >
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Pencil className="h-3.5 w-3.5" />}
            onClick={() => onEdit(resource)}
          >
            Edit Metadata
          </Button>
          <Button
            variant="danger"
            size="sm"
            disabled={resource.attachmentUsageCount > 0}
            leftIcon={<Trash2 className="h-3.5 w-3.5" />}
            onClick={() => onDelete(resource)}
          >
            Delete
          </Button>
        </div>
      </aside>
    </div>
  );
}
