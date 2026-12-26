const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");

const { createApp } = require("../dist/app");
const supabaseCfg = require("../dist/config/supabase");
const prismaCfg = require("../dist/config/prisma");

const INST_1 = "10000000-0000-4000-8000-000000000001";
const DEPT_CS = "20000000-0000-4000-8000-000000000001";
const DIV_A = "30000000-0000-4000-8000-000000000001";
const DIV_B = "30000000-0000-4000-8000-000000000002";
const SUB_CS = "70000000-0000-4000-8000-000000000001";
const ASG_DRAFT = "80000000-0000-4000-8000-000000000001";
const ASG_PUB_A = "80000000-0000-4000-8000-000000000002";
const ASG_PUB_B = "80000000-0000-4000-8000-000000000003";

const USER_MGR_A = "40000000-0000-4000-8000-000000000001";
const USER_STU_A = "40000000-0000-4000-8000-000000000002";
const MGR_A_ID = "50000000-0000-4000-8000-000000000001";

const VALID_PDF = Buffer.from("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF", "utf8");
const FAKE_PDF = Buffer.from("<html><script>alert(1)</script></html>", "utf8");

let server;
let baseUrl;
let origAuth;
let origStorage;
let origPrisma;
let store;
let storageObjects;
let failNextUpload = false;

function reset() {
  failNextUpload = false;
  storageObjects = new Map();
  store = {
    assignments: [
      { id: ASG_DRAFT, institutionId: INST_1, subjectId: SUB_CS, title: "Draft Task", status: "DRAFT", archivedAt: null, divisionIds: [DIV_A] },
      { id: ASG_PUB_A, institutionId: INST_1, subjectId: SUB_CS, title: "Pub Task A", status: "PUBLISHED", archivedAt: null, divisionIds: [DIV_A] },
      { id: ASG_PUB_B, institutionId: INST_1, subjectId: SUB_CS, title: "Pub Task B", status: "PUBLISHED", archivedAt: null, divisionIds: [DIV_B] },
    ],
    divisions: [
      { id: DIV_A, institutionId: INST_1, departmentId: DEPT_CS, name: "A" },
      { id: DIV_B, institutionId: INST_1, departmentId: DEPT_CS, name: "B" },
    ],
    resources: [],
    links: [],
    logs: [],
    users: [
      { id: USER_MGR_A, fullName: "Manager A", email: "mgr@acadly.edu", accountStatus: "ACTIVE", isPlatformAdmin: false, authProviderId: "sub-mgr-a", memberships: [{ institutionId: INST_1, role: "MANAGER" }], managerProfiles: [{ id: MGR_A_ID, institutionId: INST_1, scopes: [{ scopeType: "DIVISION", departmentId: DEPT_CS, divisionId: DIV_A }] }], studentProfiles: [] },
      { id: USER_STU_A, fullName: "Student A", email: "stu@acadly.edu", accountStatus: "ACTIVE", isPlatformAdmin: false, authProviderId: "sub-stu-a", memberships: [{ institutionId: INST_1, role: "STUDENT" }], managerProfiles: [], studentProfiles: [{ id: "stu-1", institutionId: INST_1, departmentId: DEPT_CS, divisionId: DIV_A }] },
    ],
  };
}

function makePrisma() {
  const p = {
    user: {
      findUnique: async ({ where }) => store.users.find((u) => u.authProviderId === where.authProviderId) || null,
      update: async ({ where }) => store.users.find((u) => u.id === where.id),
    },
    assignment: {
      findUnique: async ({ where }) => {
        const a = store.assignments.find((x) => x.id === where.id);
        if (!a) return null;
        return {
          ...a,
          divisions: a.divisionIds.map((id) => ({
            divisionId: id,
            division: store.divisions.find((d) => d.id === id),
          })),
        };
      },
    },
    resource: {
      create: async ({ data }) => {
        const row = { id: crypto.randomUUID(), isArchived: false, createdAt: new Date(), ...data };
        store.resources.push(row);
        return row;
      },
      delete: async ({ where }) => {
        store.resources = store.resources.filter((r) => r.id !== where.id);
      },
    },
    assignmentAttachment: {
      create: async ({ data }) => {
        const link = { id: crypto.randomUUID(), createdAt: new Date(), ...data };
        store.links.push(link);
        const res = store.resources.find((r) => r.id === link.resourceId);
        return { ...link, resource: { ...res, uploadedByManager: { user: { fullName: "Manager A" } } } };
      },
      findMany: async ({ where }) =>
        store.links
          .filter((l) => l.assignmentId === where.assignmentId && l.institutionId === where.institutionId)
          .map((l) => {
            const res = store.resources.find((r) => r.id === l.resourceId);
            return { ...l, resource: { ...res, uploadedByManager: { user: { fullName: "Manager A" } } } };
          }),
      findFirst: async ({ where }) => {
        const l = store.links.find(
          (x) =>
            x.assignmentId === where.assignmentId &&
            x.resourceId === where.resourceId &&
            x.institutionId === where.institutionId
        );
        if (!l) return null;
        const res = store.resources.find((r) => r.id === l.resourceId);
        return {
          ...l,
          resource: {
            ...res,
            _count: {
              assignmentAttachments: store.links.filter((x) => x.resourceId === res.id).length,
              divisions: 0,
            },
          },
        };
      },
      delete: async ({ where }) => {
        store.links = store.links.filter((x) => x.id !== where.id);
      },
    },
    activityLog: { create: async ({ data }) => { store.logs.push(data); return data; } },
    $transaction: async (fn) => fn(p),
  };
  return p;
}

const tokens = {
  "tok-mgr-a": { id: "sub-mgr-a", email: "mgr@acadly.edu", email_confirmed_at: "2026-01-01", app_metadata: { provider: "google" } },
  "tok-stu-a": { id: "sub-stu-a", email: "stu@acadly.edu", email_confirmed_at: "2026-01-01", app_metadata: { provider: "google" } },
};

describe("Assignment Attachments & Supabase Storage (Prompt 8)", () => {
  before(async () => {
    reset();
    origAuth = supabaseCfg.getSupabaseAuthClient;
    origStorage = supabaseCfg.getSupabaseStorageClient;
    origPrisma = prismaCfg.getPrismaClient;

    supabaseCfg.getSupabaseAuthClient = () => ({
      auth: { getUser: async (t) => (tokens[t] ? { data: { user: tokens[t] }, error: null } : { data: { user: null }, error: { message: "invalid", status: 401 } }) },
    });

    supabaseCfg.getSupabaseStorageClient = () => ({
      bucket: "acadly-resources",
      maxAttachmentBytes: 1024 * 1024, // 1 MB for test
      client: {
        storage: {
          from: (bucket) => ({
            upload: async (objectPath, buf) => {
              if (failNextUpload) {
                failNextUpload = false;
                return { error: { message: "bucket error" } };
              }
              storageObjects.set(`${bucket}/${objectPath}`, buf);
              return { error: null };
            },
            createSignedUrl: async (objectPath, ttl) => ({
              data: { signedUrl: `https://example.supabase.co/storage/v1/object/sign/${bucket}/${objectPath}?token=signed&ttl=${ttl}` },
              error: null,
            }),
            remove: async (paths) => {
              for (const p of paths) storageObjects.delete(`${bucket}/${p}`);
              return { error: null };
            },
          }),
        },
      },
    });

    prismaCfg.getPrismaClient = () => makePrisma();

    const app = createApp();
    server = await new Promise((resolve) => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    supabaseCfg.getSupabaseAuthClient = origAuth;
    supabaseCfg.getSupabaseStorageClient = origStorage;
    prismaCfg.getPrismaClient = origPrisma;
    await new Promise((resolve) => server.close(resolve));
  });

  it("rejects invalid file extensions, fake magic bytes, storage failures, and student uploads", async () => {
    // Student upload -> 403
    const fStu = new FormData();
    fStu.append("file", new Blob([VALID_PDF], { type: "application/pdf" }), "notes.pdf");
    let r = await fetch(`${baseUrl}/api/assignments/${ASG_PUB_A}/attachments`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-stu-a" },
      body: fStu,
    });
    assert.equal(r.status, 403);

    // Unsupported extension -> 400
    const fExe = new FormData();
    fExe.append("file", new Blob([Buffer.from("MZ...")], { type: "application/octet-stream" }), "run.exe");
    r = await fetch(`${baseUrl}/api/assignments/${ASG_PUB_A}/attachments`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-a" },
      body: fExe,
    });
    assert.equal(r.status, 400);
    assert.equal((await r.json()).error.code, "UNSUPPORTED_FILE_TYPE");

    // Fake PDF (HTML content renamed to .pdf) -> 400 INVALID_FILE_SIGNATURE
    const fFake = new FormData();
    fFake.append("file", new Blob([FAKE_PDF], { type: "application/pdf" }), "fake.pdf");
    r = await fetch(`${baseUrl}/api/assignments/${ASG_PUB_A}/attachments`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-a" },
      body: fFake,
    });
    assert.equal(r.status, 400);
    assert.equal((await r.json()).error.code, "INVALID_FILE_SIGNATURE");

    // Storage failure returns 502 and leaves zero DB records
    failNextUpload = true;
    const fFail = new FormData();
    fFail.append("file", new Blob([VALID_PDF], { type: "application/pdf" }), "ok.pdf");
    r = await fetch(`${baseUrl}/api/assignments/${ASG_PUB_A}/attachments`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-a" },
      body: fFail,
    });
    assert.equal(r.status, 502);
    assert.equal(store.resources.length, 0);
  });

  it("uploads valid PDF securely, sanitizes path traversal, enforces student/manager access, and deletes cleanly", async () => {
    // Upload with traversal filename -> sanitized display name & UUID storage path
    const fValid = new FormData();
    fValid.append("file", new Blob([VALID_PDF], { type: "application/pdf" }), "../../secret/lab1.pdf");
    let r = await fetch(`${baseUrl}/api/assignments/${ASG_PUB_A}/attachments`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-a" },
      body: fValid,
    });
    assert.equal(r.status, 201);
    const uploaded = (await r.json()).data.attachment;
    assert.equal(uploaded.fileName, "lab1.pdf");
    assert.equal(storageObjects.size, 1);
    const storedKey = Array.from(storageObjects.keys())[0];
    assert.ok(storedKey.startsWith(`acadly-resources/institutions/${INST_1}/assignments/${ASG_PUB_A}/`));
    assert.equal(storedKey.includes(".."), false);

    // Student CAN list & get signed URL on published assignment in their division
    r = await fetch(`${baseUrl}/api/assignments/${ASG_PUB_A}/attachments`, {
      headers: { Authorization: "Bearer tok-stu-a" },
    });
    assert.equal(r.status, 200);
    assert.equal((await r.json()).data.attachments.length, 1);

    r = await fetch(`${baseUrl}/api/assignments/${ASG_PUB_A}/attachments/${uploaded.resourceId}/download`, {
      headers: { Authorization: "Bearer tok-stu-a" },
    });
    assert.equal(r.status, 200);
    assert.ok((await r.json()).data.url.includes("token=signed"));

    // Student CANNOT access DRAFT assignment or another division's assignment -> 403
    r = await fetch(`${baseUrl}/api/assignments/${ASG_DRAFT}/attachments`, {
      headers: { Authorization: "Bearer tok-stu-a" },
    });
    assert.equal(r.status, 403);

    r = await fetch(`${baseUrl}/api/assignments/${ASG_PUB_B}/attachments`, {
      headers: { Authorization: "Bearer tok-stu-a" },
    });
    assert.equal(r.status, 403);

    // Student CANNOT delete attachment -> 403
    r = await fetch(`${baseUrl}/api/assignments/${ASG_PUB_A}/attachments/${uploaded.resourceId}`, {
      method: "DELETE",
      headers: { Authorization: "Bearer tok-stu-a" },
    });
    assert.equal(r.status, 403);

    // Manager deletes attachment cleanly (DB + storage object removed)
    r = await fetch(`${baseUrl}/api/assignments/${ASG_PUB_A}/attachments/${uploaded.resourceId}`, {
      method: "DELETE",
      headers: { Authorization: "Bearer tok-mgr-a" },
    });
    assert.equal(r.status, 200);
    assert.equal(store.links.length, 0);
    assert.equal(store.resources.length, 0);
    assert.equal(storageObjects.size, 0);
  });
});
