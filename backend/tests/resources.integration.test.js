const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");

const { createApp } = require("../dist/app");
const supabaseCfg = require("../dist/config/supabase");
const prismaCfg = require("../dist/config/prisma");

const INST_1 = "10000000-0000-4000-8000-000000000001";
const DEPT_CS = "20000000-0000-4000-8000-000000000001";
const DEPT_IT = "20000000-0000-4000-8000-000000000002";
const DIV_CS_A = "30000000-0000-4000-8000-000000000001";
const DIV_CS_B = "30000000-0000-4000-8000-000000000002";
const DIV_IT_A = "30000000-0000-4000-8000-000000000003";
const SUB_CS_1 = "70000000-0000-4000-8000-000000000001";
const SUB_CS_2 = "70000000-0000-4000-8000-000000000002";
const LINKED_RES_ID = "90000000-0000-4000-8000-000000000001";

const USER_MGR_A = "40000000-0000-4000-8000-000000000001";
const USER_STU_A = "40000000-0000-4000-8000-000000000002";

const PDF_BYTES = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n", "utf8");
const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
const FAKE_PDF_BYTES = Buffer.from("NOT_A_REAL_PDF", "utf8");

let server;
let baseUrl;
let origSupabaseAuth;
let origSupabaseStorage;
let origPrisma;
let store;
let storageObjects;
let removedPaths;

function resetStore() {
  storageObjects = new Map();
  removedPaths = [];
  store = {
    departments: [
      { id: DEPT_CS, institutionId: INST_1, code: "CS", name: "Computer Science", isActive: true },
      { id: DEPT_IT, institutionId: INST_1, code: "IT", name: "Information Technology", isActive: true },
    ],
    divisions: [
      { id: DIV_CS_A, institutionId: INST_1, departmentId: DEPT_CS, name: "A", academicYear: "2026-2027", isActive: true },
      { id: DIV_CS_B, institutionId: INST_1, departmentId: DEPT_CS, name: "B", academicYear: "2026-2027", isActive: true },
      { id: DIV_IT_A, institutionId: INST_1, departmentId: DEPT_IT, name: "A", academicYear: "2026-2027", isActive: true },
    ],
    subjects: [
      { id: SUB_CS_1, institutionId: INST_1, departmentId: DEPT_CS, code: "CS301", name: "DBMS", academicYear: "2026-2027", isActive: true },
      { id: SUB_CS_2, institutionId: INST_1, departmentId: DEPT_CS, code: "CS302", name: "OS", academicYear: "2026-2027", isActive: true },
    ],
    resources: [
      {
        id: LINKED_RES_ID,
        institutionId: INST_1,
        subjectId: SUB_CS_1,
        uploadedByManagerId: "m-a",
        title: "Linked Assignment PDF",
        description: null,
        resourceType: "PDF",
        storageBucket: "acadly-resources",
        storagePath: "institutions/1/resources/linked.pdf",
        fileName: "linked.pdf",
        mimeType: "application/pdf",
        fileSizeBytes: BigInt(100),
        visibility: "DIVISION",
        isArchived: false,
        assignmentUsageCount: 1,
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      },
    ],
    resourceDivisions: [
      { institutionId: INST_1, resourceId: LINKED_RES_ID, divisionId: DIV_CS_A },
    ],
    users: [
      {
        id: USER_MGR_A,
        fullName: "Mgr A",
        email: "mgra@acadly.edu",
        accountStatus: "ACTIVE",
        isPlatformAdmin: false,
        authProviderId: "sub-mgr-a",
        memberships: [{ institutionId: INST_1, role: "MANAGER" }],
        managerProfiles: [
          {
            id: "m-a",
            institutionId: INST_1,
            scopes: [{ scopeType: "DIVISION", departmentId: DEPT_CS, divisionId: DIV_CS_A }],
          },
        ],
        studentProfiles: [],
      },
      {
        id: USER_STU_A,
        fullName: "Stu A",
        email: "stua@acadly.edu",
        accountStatus: "ACTIVE",
        isPlatformAdmin: false,
        authProviderId: "sub-stu-a",
        memberships: [{ institutionId: INST_1, role: "STUDENT" }],
        managerProfiles: [],
        studentProfiles: [
          { id: "s-a", institutionId: INST_1, departmentId: DEPT_CS, divisionId: DIV_CS_A },
        ],
      },
    ],
    logs: [],
  };
}

function hydrateResource(row) {
  const subject = store.subjects.find((s) => s.id === row.subjectId);
  const dept = subject ? store.departments.find((d) => d.id === subject.departmentId) : null;
  const uploader = store.users.find((u) =>
    u.managerProfiles.some((m) => m.id === row.uploadedByManagerId)
  );
  const divisions = store.resourceDivisions
    .filter((rd) => rd.resourceId === row.id)
    .map((rd) => {
      const div = store.divisions.find((d) => d.id === rd.divisionId);
      return {
        divisionId: rd.divisionId,
        division: div
          ? {
              id: div.id,
              name: div.name,
              departmentId: div.departmentId,
              academicYear: div.academicYear,
            }
          : null,
      };
    });

  return {
    ...row,
    subject: subject
      ? {
          id: subject.id,
          code: subject.code,
          name: subject.name,
          departmentId: subject.departmentId,
          department: dept ? { id: dept.id, code: dept.code, name: dept.name } : null,
        }
      : null,
    uploadedByManager: {
      id: row.uploadedByManagerId,
      user: { id: uploader?.id ?? USER_MGR_A, fullName: uploader?.fullName ?? "Mgr A" },
    },
    divisions,
    _count: { assignmentAttachments: row.assignmentUsageCount ?? 0 },
  };
}

function matchesWhere(row, where) {
  if (!where) return true;
  if (where.AND) {
    if (!where.AND.every((c) => matchesWhere(row, c))) return false;
  }
  if (where.OR) {
    if (!where.OR.some((c) => matchesWhere(row, c))) return false;
  }
  if (where.isArchived !== undefined && row.isArchived !== where.isArchived) return false;
  if (where.isActive !== undefined && row.isActive !== where.isActive) return false;
  if (where.institutionId !== undefined && row.institutionId !== where.institutionId) return false;
  if (where.departmentId !== undefined && row.departmentId !== where.departmentId) return false;
  if (where.subjectId !== undefined && row.subjectId !== where.subjectId) return false;
  if (where.resourceType !== undefined && row.resourceType !== where.resourceType) return false;
  if (where.visibility !== undefined && row.visibility !== where.visibility) return false;
  if (where.id !== undefined) {
    if (typeof where.id === "object" && where.id?.in) {
      if (!where.id.in.includes(row.id)) return false;
    } else if (row.id !== where.id) {
      return false;
    }
  }
  if (where.title && typeof where.title === "object" && where.title.contains) {
    if (!String(row.title ?? "").toLowerCase().includes(where.title.contains.toLowerCase())) {
      return false;
    }
  }
  if (where.fileName && typeof where.fileName === "object" && where.fileName.contains) {
    if (!String(row.fileName ?? "").toLowerCase().includes(where.fileName.contains.toLowerCase())) {
      return false;
    }
  }
  if (where.divisions?.some?.divisionId) {
    const targetDiv = where.divisions.some.divisionId;
    if (!store.resourceDivisions.some((rd) => rd.resourceId === row.id && rd.divisionId === targetDiv)) {
      return false;
    }
  }
  return true;
}

function makePrisma() {
  const p = {
    user: {
      findUnique: async ({ where }) =>
        store.users.find((u) => u.authProviderId === where.authProviderId) || null,
      update: async ({ where }) => store.users.find((u) => u.id === where.id),
    },
    division: {
      findMany: async ({ where }) =>
        store.divisions
          .filter((d) => matchesWhere(d, where))
          .map((d) => ({
            ...d,
            department: store.departments.find((dp) => dp.id === d.departmentId),
          })),
    },
    subject: {
      findFirst: async ({ where }) =>
        store.subjects.find((s) => matchesWhere(s, where)) || null,
      findMany: async ({ where }) =>
        store.subjects.filter((s) => {
          if (where.isActive !== undefined && s.isActive !== where.isActive) return false;
          if (where.institutionId?.in && !where.institutionId.in.includes(s.institutionId)) return false;
          if (where.departmentId?.in && !where.departmentId.in.includes(s.departmentId)) return false;
          return true;
        }),
    },
    resourceDivision: {
      deleteMany: async ({ where }) => {
        store.resourceDivisions = store.resourceDivisions.filter(
          (rd) => rd.resourceId !== where.resourceId
        );
      },
      createMany: async ({ data }) => {
        for (const row of data) {
          store.resourceDivisions.push(row);
        }
      },
    },
    resource: {
      count: async ({ where }) =>
        store.resources.filter((r) => matchesWhere(r, where)).length,
      findMany: async ({ where, skip = 0, take = 15 }) =>
        store.resources
          .filter((r) => matchesWhere(r, where))
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .slice(skip, skip + take)
          .map(hydrateResource),
      findUnique: async ({ where }) => {
        const hit = store.resources.find((r) => r.id === where.id);
        return hit ? hydrateResource(hit) : null;
      },
      create: async ({ data }) => {
        const id = crypto.randomUUID();
        const now = new Date();
        const { divisions, ...rest } = data;
        const row = {
          id,
          isArchived: false,
          assignmentUsageCount: 0,
          createdAt: now,
          updatedAt: now,
          ...rest,
        };
        store.resources.push(row);
        if (divisions?.create) {
          for (const d of divisions.create) {
            store.resourceDivisions.push({
              institutionId: d.institutionId,
              resourceId: id,
              divisionId: d.divisionId,
            });
          }
        }
        return hydrateResource(row);
      },
      update: async ({ where, data }) => {
        const row = store.resources.find((r) => r.id === where.id);
        Object.assign(row, data, { updatedAt: new Date() });
        return hydrateResource(row);
      },
      delete: async ({ where }) => {
        store.resources = store.resources.filter((r) => r.id !== where.id);
      },
    },
    activityLog: {
      create: async ({ data }) => {
        store.logs.push(data);
        return data;
      },
    },
    $transaction: async (fn) => fn(p),
  };
  return p;
}

const tokens = {
  "tok-mgr-a": {
    id: "sub-mgr-a",
    email: "mgra@acadly.edu",
    email_confirmed_at: "2026-01-01",
    app_metadata: { provider: "google" },
  },
  "tok-stu-a": {
    id: "sub-stu-a",
    email: "stua@acadly.edu",
    email_confirmed_at: "2026-01-01",
    app_metadata: { provider: "google" },
  },
};

function makeUploadForm(fields, fileTuple) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) {
    form.append(k, typeof v === "string" ? v : JSON.stringify(v));
  }
  if (fileTuple) {
    const [name, buf, mime] = fileTuple;
    form.append("file", new Blob([buf], { type: mime }), name);
  }
  return form;
}

describe("Manager Academic Resources API (Prompt 11)", () => {
  let uploadedId;
  let initialPath;
  let replacedPath;

  before(async () => {
    resetStore();
    origSupabaseAuth = supabaseCfg.getSupabaseAuthClient;
    origSupabaseStorage = supabaseCfg.getSupabaseStorageClient;
    origPrisma = prismaCfg.getPrismaClient;

    supabaseCfg.getSupabaseAuthClient = () => ({
      auth: {
        getUser: async (t) =>
          tokens[t]
            ? { data: { user: tokens[t] }, error: null }
            : { data: { user: null }, error: { message: "invalid", status: 401 } },
      },
    });

    supabaseCfg.getSupabaseStorageClient = () => ({
      bucket: "acadly-resources",
      maxAttachmentBytes: 10 * 1024 * 1024,
      client: {
        storage: {
          from: () => ({
            upload: async (path, buf) => {
              storageObjects.set(path, buf);
              return { data: { path }, error: null };
            },
            createSignedUrl: async (path) => ({
              data: { signedUrl: `https://signed.example.local/${path}?sig=ok` },
              error: null,
            }),
            remove: async (paths) => {
              for (const p of paths) {
                storageObjects.delete(p);
                removedPaths.push(p);
              }
              return { data: paths, error: null };
            },
          }),
        },
      },
    });

    prismaCfg.getPrismaClient = () => makePrisma();

    const app = createApp();
    server = await new Promise((resolve) => {
      const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    supabaseCfg.getSupabaseAuthClient = origSupabaseAuth;
    supabaseCfg.getSupabaseStorageClient = origSupabaseStorage;
    prismaCfg.getPrismaClient = origPrisma;
    await new Promise((resolve) => server.close(resolve));
  });

  it("rejects unauthenticated access and blocks students from manager resource endpoints", async () => {
    let r = await fetch(`${baseUrl}/api/resources`);
    assert.equal(r.status, 401);

    r = await fetch(`${baseUrl}/api/resources`, {
      headers: { Authorization: "Bearer tok-stu-a" },
    });
    assert.equal(r.status, 403);

    r = await fetch(`${baseUrl}/api/resources/options`, {
      headers: { Authorization: "Bearer tok-stu-a" },
    });
    assert.equal(r.status, 403);
  });

  it("validates file signatures, cross-dept divisions, and enforces visibility scope", async () => {
    // Missing file
    let r = await fetch(`${baseUrl}/api/resources`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-a" },
      body: makeUploadForm({
        title: "No File",
        subjectId: SUB_CS_1,
        visibility: "DIVISION",
        divisionIds: [DIV_CS_A],
      }),
    });
    assert.equal(r.status, 400);

    // Fake magic bytes disguised as PDF
    r = await fetch(`${baseUrl}/api/resources`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-a" },
      body: makeUploadForm(
        {
          title: "Spoofed PDF",
          subjectId: SUB_CS_1,
          visibility: "DIVISION",
          divisionIds: [DIV_CS_A],
        },
        ["notes.pdf", FAKE_PDF_BYTES, "application/pdf"]
      ),
    });
    assert.equal(r.status, 400);
    assert.equal((await r.json()).error.code, "INVALID_FILE_SIGNATURE");

    // Cross-department target division mismatch
    r = await fetch(`${baseUrl}/api/resources`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-a" },
      body: makeUploadForm(
        {
          title: "Wrong Dept",
          subjectId: SUB_CS_1,
          visibility: "DIVISION",
          divisionIds: [DIV_IT_A],
        },
        ["notes.pdf", PDF_BYTES, "application/pdf"]
      ),
    });
    assert.equal(r.status, 400);
    assert.equal((await r.json()).error.code, "SCOPE_MISMATCH");

    // Division manager cannot publish INSTITUTION-wide resource
    r = await fetch(`${baseUrl}/api/resources`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-a" },
      body: makeUploadForm(
        {
          title: "Too Broad",
          subjectId: SUB_CS_1,
          visibility: "INSTITUTION",
          divisionIds: [],
        },
        ["notes.pdf", PDF_BYTES, "application/pdf"]
      ),
    });
    assert.equal(r.status, 403);

    // Division manager cannot publish to unassigned Division B
    r = await fetch(`${baseUrl}/api/resources`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-a" },
      body: makeUploadForm(
        {
          title: "Unassigned Div",
          subjectId: SUB_CS_1,
          visibility: "DIVISION",
          divisionIds: [DIV_CS_B],
        },
        ["notes.pdf", PDF_BYTES, "application/pdf"]
      ),
    });
    assert.equal(r.status, 403);
  });

  it("uploads valid resource, supports search/filters/pagination, edit, file replacement, download, and safe delete", async () => {
    // Valid PDF upload with path traversal name
    let r = await fetch(`${baseUrl}/api/resources`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-a" },
      body: makeUploadForm(
        {
          title: "Unit 3 Normalization Notes",
          description: "Complete lecture notes",
          subjectId: SUB_CS_1,
          resourceType: "PDF",
          visibility: "DIVISION",
          divisionIds: [DIV_CS_A],
        },
        ["../../evil/unit3.pdf", PDF_BYTES, "application/pdf"]
      ),
    });
    assert.equal(r.status, 201);
    const created = (await r.json()).data.resource;
    uploadedId = created.id;
    assert.equal(created.fileName, "unit3.pdf");
    assert.equal(created.hasFile, true);
    assert.equal(storageObjects.size, 1);
    initialPath = Array.from(storageObjects.keys())[0];
    assert.ok(initialPath.includes(`institutions/${INST_1}/resources/${SUB_CS_1}/`));

    // Search + filter + pagination
    r = await fetch(
      `${baseUrl}/api/resources?search=normalization&category=PDF&divisionId=${DIV_CS_A}&page=1&pageSize=10`,
      { headers: { Authorization: "Bearer tok-mgr-a" } }
    );
    assert.equal(r.status, 200);
    const listed = (await r.json()).data;
    assert.equal(listed.pagination.total, 1);
    assert.equal(listed.resources[0].id, uploadedId);

    // Edit metadata
    r = await fetch(`${baseUrl}/api/resources/${uploadedId}`, {
      method: "PATCH",
      headers: { Authorization: "Bearer tok-mgr-a", "Content-Type": "application/json" },
      body: JSON.stringify({ title: "DBMS Unit 3 Diagram & Notes", subjectId: SUB_CS_2 }),
    });
    assert.equal(r.status, 200);
    assert.equal((await r.json()).data.resource.title, "DBMS Unit 3 Diagram & Notes");

    // Replace file -> old storage object cleaned up
    r = await fetch(`${baseUrl}/api/resources/${uploadedId}/file`, {
      method: "PUT",
      headers: { Authorization: "Bearer tok-mgr-a" },
      body: makeUploadForm({}, ["er-diagram.png", PNG_BYTES, "image/png"]),
    });
    assert.equal(r.status, 200);
    const replaced = (await r.json()).data.resource;
    assert.equal(replaced.fileName, "er-diagram.png");
    assert.equal(replaced.resourceType, "IMAGE");
    assert.ok(removedPaths.includes(initialPath));
    replacedPath = Array.from(storageObjects.keys())[0];
    assert.notEqual(replacedPath, initialPath);

    // Signed download URL
    r = await fetch(`${baseUrl}/api/resources/${uploadedId}/download`, {
      headers: { Authorization: "Bearer tok-mgr-a" },
    });
    assert.equal(r.status, 200);
    assert.ok((await r.json()).data.url.startsWith("https://signed.example.local/"));

    // Cannot delete resource linked to assignment
    r = await fetch(`${baseUrl}/api/resources/${LINKED_RES_ID}`, {
      method: "DELETE",
      headers: { Authorization: "Bearer tok-mgr-a" },
    });
    assert.equal(r.status, 409);
    assert.equal((await r.json()).error.code, "RESOURCE_IN_USE");

    // Deleting unlinked resource removes DB record AND storage object
    r = await fetch(`${baseUrl}/api/resources/${uploadedId}`, {
      method: "DELETE",
      headers: { Authorization: "Bearer tok-mgr-a" },
    });
    assert.equal(r.status, 200);
    const delBody = (await r.json()).data;
    assert.equal(delBody.deleted, true);
    assert.equal(delBody.storageCleaned, true);
    assert.ok(removedPaths.includes(replacedPath));
    assert.equal(storageObjects.size, 0);
  });
});
