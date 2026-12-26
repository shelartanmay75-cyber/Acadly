import crypto from "crypto";
import path from "path";
import type { ResourceType } from "@prisma/client";

export interface AllowedFileRule {
  ext: string;
  mimes: readonly string[];
  canonicalMime: string;
  resourceType: ResourceType;
  signatures: readonly (readonly number[])[];
}

const OLE2_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const ZIP_SIGNATURES = [
  [0x50, 0x4b, 0x03, 0x04],
  [0x50, 0x4b, 0x05, 0x06],
];

export const ALLOWED_ATTACHMENT_RULES: readonly AllowedFileRule[] = [
  {
    ext: ".pdf",
    mimes: ["application/pdf"],
    canonicalMime: "application/pdf",
    resourceType: "PDF",
    signatures: [[0x25, 0x50, 0x44, 0x46, 0x2d]], // %PDF-
  },
  {
    ext: ".doc",
    mimes: ["application/msword", "application/octet-stream"],
    canonicalMime: "application/msword",
    resourceType: "DOCUMENT",
    signatures: [OLE2_SIGNATURE],
  },
  {
    ext: ".docx",
    mimes: [
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/octet-stream",
    ],
    canonicalMime:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    resourceType: "DOCUMENT",
    signatures: ZIP_SIGNATURES,
  },
  {
    ext: ".ppt",
    mimes: ["application/vnd.ms-powerpoint", "application/octet-stream"],
    canonicalMime: "application/vnd.ms-powerpoint",
    resourceType: "SLIDES",
    signatures: [OLE2_SIGNATURE],
  },
  {
    ext: ".pptx",
    mimes: [
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      "application/octet-stream",
    ],
    canonicalMime:
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    resourceType: "SLIDES",
    signatures: ZIP_SIGNATURES,
  },
  {
    ext: ".xls",
    mimes: ["application/vnd.ms-excel", "application/octet-stream"],
    canonicalMime: "application/vnd.ms-excel",
    resourceType: "SPREADSHEET",
    signatures: [OLE2_SIGNATURE],
  },
  {
    ext: ".xlsx",
    mimes: [
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/octet-stream",
    ],
    canonicalMime:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    resourceType: "SPREADSHEET",
    signatures: ZIP_SIGNATURES,
  },
  {
    ext: ".png",
    mimes: ["image/png"],
    canonicalMime: "image/png",
    resourceType: "IMAGE",
    signatures: [[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
  },
  {
    ext: ".jpg",
    mimes: ["image/jpeg"],
    canonicalMime: "image/jpeg",
    resourceType: "IMAGE",
    signatures: [[0xff, 0xd8, 0xff]],
  },
  {
    ext: ".jpeg",
    mimes: ["image/jpeg"],
    canonicalMime: "image/jpeg",
    resourceType: "IMAGE",
    signatures: [[0xff, 0xd8, 0xff]],
  },
];

const RULE_BY_EXT = new Map(ALLOWED_ATTACHMENT_RULES.map((r) => [r.ext, r]));

export interface ValidatedAttachmentFile {
  sanitizedFileName: string;
  extension: string;
  mimeType: string;
  resourceType: ResourceType;
  sizeBytes: number;
}

export class FileValidationError extends Error {
  public readonly code: string;
  public readonly statusCode: number;

  constructor(code: string, message: string, statusCode = 400) {
    super(message);
    this.name = "FileValidationError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

/**
 * Strips path traversal segments, control characters, and unsafe symbols so
 * user-supplied filenames can never affect storage paths or headers.
 */
export function sanitizeDisplayFileName(originalName: string): string {
  const base = path.win32.basename(path.posix.basename(originalName || "file"));
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[^a-zA-Z0-9._\- ()]/g, "_")
    .replace(/\.{2,}/g, ".")
    .trim();

  if (!cleaned || cleaned === "." || cleaned === "..") {
    return "attachment";
  }

  if (cleaned.length <= 120) {
    return cleaned;
  }

  const ext = path.extname(cleaned);
  const stem = cleaned.slice(0, Math.max(1, 120 - ext.length));
  return `${stem}${ext}`;
}

function matchesSignature(
  buffer: Buffer,
  signatures: readonly (readonly number[])[]
): boolean {
  return signatures.some((sig) => {
    if (buffer.length < sig.length) return false;
    return sig.every((byte, idx) => buffer[idx] === byte);
  });
}

/**
 * Strictly validates an uploaded academic file by extension, declared MIME
 * type, size limit, and magic-byte header signature.
 */
export function validateAcademicAttachmentFile(
  file: {
    originalname: string;
    mimetype: string;
    size: number;
    buffer: Buffer;
  },
  maxBytes: number
): ValidatedAttachmentFile {
  if (!file.buffer || file.size <= 0) {
    throw new FileValidationError("EMPTY_FILE", "Uploaded file is empty.", 400);
  }

  if (file.size > maxBytes) {
    const limitMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
    throw new FileValidationError(
      "FILE_TOO_LARGE",
      `File exceeds the maximum allowed size of ${limitMb} MB.`,
      413
    );
  }

  const sanitizedFileName = sanitizeDisplayFileName(file.originalname);
  const ext = path.extname(sanitizedFileName).toLowerCase();
  const rule = RULE_BY_EXT.get(ext);

  if (!rule) {
    throw new FileValidationError(
      "UNSUPPORTED_FILE_TYPE",
      "Unsupported file type. Allowed formats: PDF, DOC, DOCX, PPT, PPTX, XLS, XLSX, PNG, JPG, JPEG.",
      400
    );
  }

  const declaredMime = (file.mimetype ?? "").trim().toLowerCase();
  if (!rule.mimes.includes(declaredMime)) {
    throw new FileValidationError(
      "INVALID_MIME_TYPE",
      `File MIME type "${declaredMime || "unknown"}" does not match extension "${ext}".`,
      400
    );
  }

  if (!matchesSignature(file.buffer, rule.signatures)) {
    throw new FileValidationError(
      "INVALID_FILE_SIGNATURE",
      `File content does not match a valid "${ext}" document.`,
      400
    );
  }

  return {
    sanitizedFileName,
    extension: ext,
    mimeType: rule.canonicalMime,
    resourceType: rule.resourceType,
    sizeBytes: file.size,
  };
}

/**
 * Generates a collision-proof, institution- and assignment-scoped storage path
 * that never incorporates untrusted client filename characters.
 */
export function buildAssignmentStoragePath(
  institutionId: string,
  assignmentId: string,
  extension: string
): string {
  const objectId = crypto.randomUUID();
  return `institutions/${institutionId}/assignments/${assignmentId}/${objectId}${extension.toLowerCase()}`;
}

/**
 * Generates a collision-proof, institution- and subject-scoped storage path
 * for academic resources without incorporating untrusted client filenames.
 */
export function buildResourceStoragePath(
  institutionId: string,
  subjectId: string,
  extension: string
): string {
  const objectId = crypto.randomUUID();
  return `institutions/${institutionId}/resources/${subjectId}/${objectId}${extension.toLowerCase()}`;
}
