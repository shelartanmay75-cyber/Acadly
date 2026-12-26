const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");

const { createApp } = require("../dist/app");
const supabaseCfg = require("../dist/config/supabase");
const prismaCfg = require("../dist/config/prisma");

const INST_1 = "10000000-0000-4000-8000-000000000001";
const DEPT_CS = "20000000-0000-4000-8000-000000000001";
const DIV_A = "30000000-0000-4000-8000-000000000001";
const SUB_1 = "70000000-0000-4000-8000-000000000001";
const USER_MGR = "40000000-0000-4000-8000-000000000001";
const USER_STU = "40000000-0000-4000-8000-000000000002";
const USER_STU_OUT = "40000000-0000-4000-8000-000000000003";
const DIV_B = "30000000-0000-4000-8000-000000000002";

const PDF_BYTES = Buffer.from("%PDF-1.4\n%Acadly Workflow Test\n", "utf8");

let server;
let baseUrl;
let origAuth;
let origStorage;
let origPrisma;
let store;
let storageObjects;
let removedPaths;

function resetStore() {
  storageObjects = new Map();
  removedPaths = [];
  store = {
    institutions: [
      { id: INST_1, code: "ACAD", name: "Acadly College", status: "ACTIVE", emailDomain: "acadly.edu" },
    ],
    departments: [
      { id: DEPT_CS, institutionId: INST_1, code: "CS", name: "Computer Science", isActive: true },
    ],
    divisions: [
      { id: DIV_A, institutionId: INST_1, departmentId: DEPT_CS, name: "A", academicYear: "2026-2027", isActive: true },
      { id: DIV_B, institutionId: INST_1, departmentId: DEPT_CS, name: "B", academicYear: "2026-2027", isActive: true },
    ],
    subjects: [
      { id: SUB_1, institutionId: INST_1, departmentId: DEPT_CS, code: "CS301", name: "DBMS", academicYear: "2026-2027", isActive: true },
    ],
    users: [
      {
        id: USER_MGR,
        fullName: "Prof. Rao",
        email: "rao@acadly.edu",
        accountStatus: "ACTIVE",
        isPlatformAdmin: false,
        authProviderId: "sub-mgr",
        memberships: [{ institutionId: INST_1, role: "MANAGER" }],
        managerProfiles: [
          {
            id: "mgr-1",
            institutionId: INST_1,
            scopes: [{ scopeType: "DIVISION", departmentId: DEPT_CS, divisionId: DIV_A }],
          },
        ],
        studentProfiles: [],
      },
      {
        id: USER_STU,
        fullName: "Asha Nair",
        email: "asha@acadly.edu",
        accountStatus: "ACTIVE",
        isPlatformAdmin: false,
        authProviderId: "sub-stu",
        memberships: [{ institutionId: INST_1, role: "STUDENT" }],
        managerProfiles: [],
        studentProfiles: [
          { id: "stu-1", institutionId: INST_1, departmentId: DEPT_CS, divisionId: DIV_A },
        ],
      },
      {
        id: USER_STU_OUT,
        fullName: "Other Div Student",
        email: "other@acadly.edu",
        accountStatus: "ACTIVE",
        isPlatformAdmin: false,
        authProviderId: "sub-stu-out",
        memberships: [{ institutionId: INST_1, role: "STUDENT" }],
        managerProfiles: [],
        studentProfiles: [
          { id: "stu-out", institutionId: INST_1, departmentId: DEPT_CS, divisionId: DIV_B },
        ],
      },
    ],
    students: [],
    assignments: [],
    assignmentDivisions: [],
    assignmentAttachments: [],
    resources: [],
    resourceDivisions: [],
    timetables: [],
    examinations: [],
    logs: [],
  };
}

function makePrisma() {
  const hydrateDiv = (id) => {
    const d = store.divisions.find((x) => x.id === id);
    return d
      ? { ...d, department: store.departments.find((dp) => dp.id === d.departmentId) }
      : null;
  };
  const hydrateSub = (id) => {
    const s = store.subjects.find((x) => x.id === id);
    return s
      ? { ...s, department: store.departments.find((dp) => dp.id === s.departmentId) }
      : null;
  };
  const hydrateResource = (r) => ({
    ...r,
    subject: hydrateSub(r.subjectId),
    uploadedByManager: { id: r.uploadedByManagerId, user: { id: USER_MGR, fullName: "Prof. Rao" } },
    divisions: store.resourceDivisions
      .filter((rd) => rd.resourceId === r.id)
      .map((rd) => ({ divisionId: rd.divisionId, division: hydrateDiv(rd.divisionId) })),
    _count: {
      assignmentAttachments: store.assignmentAttachments.filter((aa) => aa.resourceId === r.id).length,
      divisions: store.resourceDivisions.filter((rd) => rd.resourceId === r.id).length,
    },
  });

  const p = {
    institution: {
      findUnique: async ({ where }) => store.institutions.find((i) => i.id === where.id) || null,
    },
    department: {
      findFirst: async ({ where }) =>
        store.departments.find((d) => d.id === where.id && (!where.institutionId || d.institutionId === where.institutionId)) || null,
    },
    division: {
      findUnique: async ({ where }) => hydrateDiv(where.id),
      findFirst: async ({ where }) => {
        const hit = store.divisions.find((d) => d.id === where.id && (!where.departmentId || d.departmentId === where.departmentId));
        return hit ? hydrateDiv(hit.id) : null;
      },
      findMany: async ({ where }) =>
        store.divisions
          .filter((d) => !where?.id?.in || where.id.in.includes(d.id))
          .map((d) => hydrateDiv(d.id)),
    },
    subject: {
      findFirst: async ({ where }) => {
        const hit = store.subjects.find((s) => s.id === where.id && (!where.departmentId || s.departmentId === where.departmentId));
        return hit ? hydrateSub(hit.id) : null;
      },
      findMany: async () => store.subjects.map((s) => hydrateSub(s.id)),
    },
    user: {
      findUnique: async ({ where }) => {
        if (where.authProviderId) return store.users.find((u) => u.authProviderId === where.authProviderId) || null;
        if (where.email) return store.users.find((u) => u.email === where.email) || null;
        return null;
      },
      create: async ({ data }) => {
        const u = { id: crypto.randomUUID(), memberships: [], managerProfiles: [], studentProfiles: [], ...data };
        store.users.push(u);
        return u;
      },
      update: async ({ where, data }) => {
        const u = store.users.find((x) => x.id === where.id);
        Object.assign(u, data);
        return u;
      },
    },
    userInstitutionRole: {
      create: async ({ data }) => data,
      upsert: async ({ create }) => create,
    },
    student: {
      findUnique: async ({ where }) => {
        if (where.divisionId_rollNumber) {
          const { divisionId, rollNumber } = where.divisionId_rollNumber;
          return store.students.find((s) => s.divisionId === divisionId && s.rollNumber === rollNumber) || null;
        }
        return store.students.find((s) => s.id === where.id) || null;
      },
      findFirst: async ({ where }) => {
        if (where.divisionId && where.rollNumber) {
          return store.students.find((s) => s.divisionId === where.divisionId && s.rollNumber === where.rollNumber) || null;
        }
        return null;
      },
      create: async ({ data }) => {
        const row = { id: crypto.randomUUID(), createdAt: new Date(), ...data };
        store.students.push(row);
        return row;
      },
      count: async () => store.students.length,
      findMany: async () =>
        store.students.map((s) => ({
          ...s,
          user: store.users.find((u) => u.id === s.userId),
          institution: store.institutions[0],
          department: store.departments[0],
          division: hydrateDiv(s.divisionId),
        })),
    },
    assignment: {
      create: async ({ data }) => {
        const row = { id: crypto.randomUUID(), archivedAt: null, publishedAt: null, createdAt: new Date(), ...data };
        store.assignments.push(row);
        return { ...row, subject: hydrateSub(row.subjectId) };
      },
      findUnique: async ({ where }) => {
        const a = store.assignments.find((x) => x.id === where.id);
        if (!a) return null;
        return {
          ...a,
          subject: hydrateSub(a.subjectId),
          divisions: store.assignmentDivisions
            .filter((ad) => ad.assignmentId === a.id)
            .map((ad) => ({ divisionId: ad.divisionId, division: hydrateDiv(ad.divisionId) })),
          _count: {
            attachments: store.assignmentAttachments.filter((aa) => aa.assignmentId === a.id).length,
            completions: 0,
          },
        };
      },
      update: async ({ where, data }) => {
        const a = store.assignments.find((x) => x.id === where.id);
        Object.assign(a, data);
        return {
          ...a,
          subject: hydrateSub(a.subjectId),
          _count: {
            attachments: store.assignmentAttachments.filter((aa) => aa.assignmentId === a.id).length,
            completions: 0,
          },
        };
      },
      count: async ({ where }) =>
        store.assignments.filter((a) => (!where.status || a.status === where.status) && (!("archivedAt" in where) || a.archivedAt === where.archivedAt)).length,
      findMany: async ({ where }) =>
        store.assignments
          .filter((a) => (!where.status || a.status === where.status) && (!("archivedAt" in where) || a.archivedAt === where.archivedAt))
          .map((a) => ({
            ...a,
            subject: hydrateSub(a.subjectId),
            divisions: store.assignmentDivisions
              .filter((ad) => ad.assignmentId === a.id)
              .map((ad) => ({ division: hydrateDiv(ad.divisionId) })),
            _count: {
              attachments: store.assignmentAttachments.filter((aa) => aa.assignmentId === a.id).length,
              completions: 0,
            },
          })),
    },
    assignmentDivision: {
      createMany: async ({ data }) => { store.assignmentDivisions.push(...data); },
    },
    assignmentAttachment: {
      create: async ({ data }) => {
        const row = { id: crypto.randomUUID(), createdAt: new Date(), ...data };
        store.assignmentAttachments.push(row);
        return { ...row, resource: hydrateResource(store.resources.find((r) => r.id === data.resourceId)) };
      },
      findFirst: async ({ where }) => {
        const row = store.assignmentAttachments.find(
          (aa) => aa.assignmentId === where.assignmentId && aa.resourceId === where.resourceId
        );
        if (!row) return null;
        return { ...row, resource: hydrateResource(store.resources.find((r) => r.id === row.resourceId)) };
      },
      delete: async ({ where }) => {
        store.assignmentAttachments = store.assignmentAttachments.filter((aa) => aa.id !== where.id);
      },
    },
    resource: {
      count: async ({ where }) =>
        store.resources.filter((r) => {
          if (where.AND) {
            for (const c of where.AND) {
              if (c.isArchived !== undefined && r.isArchived !== c.isArchived) return false;
              if (c.OR && !c.OR.some((o) => r.title.toLowerCase().includes((o.title?.contains ?? o.fileName?.contains ?? "").toLowerCase()))) return false;
            }
          }
          return true;
        }).length,
      findMany: async ({ where }) =>
        store.resources
          .filter((r) => {
            if (where.AND) {
              for (const c of where.AND) {
                if (c.isArchived !== undefined && r.isArchived !== c.isArchived) return false;
                if (c.OR && !c.OR.some((o) => r.title.toLowerCase().includes((o.title?.contains ?? o.fileName?.contains ?? "").toLowerCase()))) return false;
              }
            }
            return true;
          })
          .map(hydrateResource),
      findUnique: async ({ where }) => {
        const r = store.resources.find((x) => x.id === where.id);
        return r ? hydrateResource(r) : null;
      },
      create: async ({ data }) => {
        const { divisions, ...rest } = data;
        const row = { id: crypto.randomUUID(), isArchived: false, createdAt: new Date(), updatedAt: new Date(), ...rest };
        store.resources.push(row);
        if (divisions?.create) {
          for (const d of divisions.create) {
            store.resourceDivisions.push({ institutionId: d.institutionId, resourceId: row.id, divisionId: d.divisionId });
          }
        }
        return hydrateResource(row);
      },
      update: async ({ where, data }) => {
        const r = store.resources.find((x) => x.id === where.id);
        Object.assign(r, data, { updatedAt: new Date() });
        return hydrateResource(r);
      },
      delete: async ({ where }) => {
        store.resources = store.resources.filter((x) => x.id !== where.id);
      },
    },
    resourceDivision: {
      deleteMany: async ({ where }) => {
        store.resourceDivisions = store.resourceDivisions.filter((rd) => rd.resourceId !== where.resourceId);
      },
    },
    timetable: {
      findFirst: async ({ where }) => {
        const hit = store.timetables.find((t) => {
          if (where.id?.not && t.id === where.id.not) return false;
          if (t.divisionId !== where.divisionId || t.dayOfWeek !== where.dayOfWeek || t.academicYear !== where.academicYear) return false;
          if (where.startTime?.lt && !(t.startTime.getTime() < where.startTime.lt.getTime())) return false;
          if (where.endTime?.gt && !(t.endTime.getTime() > where.endTime.gt.getTime())) return false;
          return true;
        });
        return hit ? { ...hit, subject: hydrateSub(hit.subjectId), division: hydrateDiv(hit.divisionId) } : null;
      },
      findUnique: async ({ where }) => {
        const hit = store.timetables.find((t) => t.id === where.id);
        return hit ? { ...hit, subject: hydrateSub(hit.subjectId), division: hydrateDiv(hit.divisionId) } : null;
      },
      create: async ({ data }) => {
        const row = { id: crypto.randomUUID(), isActive: true, ...data };
        store.timetables.push(row);
        return { ...row, subject: hydrateSub(row.subjectId), division: hydrateDiv(row.divisionId) };
      },
      update: async ({ where, data }) => {
        const row = store.timetables.find((t) => t.id === where.id);
        Object.assign(row, data);
        return { ...row, subject: hydrateSub(row.subjectId), division: hydrateDiv(row.divisionId) };
      },
      delete: async ({ where }) => {
        store.timetables = store.timetables.filter((t) => t.id !== where.id);
      },
    },
    examination: {
      findUnique: async ({ where }) => {
        const e = store.examinations.find((x) => x.id === where.id);
        return e ? { ...e, subject: hydrateSub(e.subjectId), division: hydrateDiv(e.divisionId) } : null;
      },
      findMany: async ({ where }) =>
        store.examinations
          .filter((e) => (!where.id?.not || e.id !== where.id.not) && e.divisionId === where.divisionId && e.examDate.getTime() === where.examDate?.getTime?.() && !e.isArchived)
          .map((e) => ({ ...e, subject: hydrateSub(e.subjectId), division: hydrateDiv(e.divisionId) })),
      create: async ({ data }) => {
        const row = { id: crypto.randomUUID(), isArchived: false, createdAt: new Date(), updatedAt: new Date(), ...data };
        store.examinations.push(row);
        return { ...row, subject: hydrateSub(row.subjectId), division: hydrateDiv(row.divisionId) };
      },
      update: async ({ where, data }) => {
        const row = store.examinations.find((e) => e.id === where.id);
        Object.assign(row, data, { updatedAt: new Date() });
        return { ...row, subject: hydrateSub(row.subjectId), division: hydrateDiv(row.divisionId) };
      },
    },
    activityLog: {
      create: async ({ data }) => { store.logs.push(data); return data; },
    },
    $transaction: async (fn) => fn(p),
  };
  return p;
}

const TOKENS = {
  "tok-mgr": { id: "sub-mgr", email: "rao@acadly.edu", email_confirmed_at: "2026-01-01", app_metadata: { provider: "google" } },
  "tok-stu": { id: "sub-stu", email: "asha@acadly.edu", email_confirmed_at: "2026-01-01", app_metadata: { provider: "google" } },
  "tok-stu-out": { id: "sub-stu-out", email: "other@acadly.edu", email_confirmed_at: "2026-01-01", app_metadata: { provider: "google" } },
};

describe("Phase 2 End-to-End Workflows A–F Audit (Prompt 13)", () => {
  before(async () => {
    resetStore();
    origAuth = supabaseCfg.getSupabaseAuthClient;
    origStorage = supabaseCfg.getSupabaseStorageClient;
    origPrisma = prismaCfg.getPrismaClient;

    supabaseCfg.getSupabaseAuthClient = () => ({
      auth: {
        getUser: async (t) =>
          TOKENS[t]
            ? { data: { user: TOKENS[t] }, error: null }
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
              data: { signedUrl: `https://signed.local/${path}` },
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
    supabaseCfg.getSupabaseAuthClient = origAuth;
    supabaseCfg.getSupabaseStorageClient = origStorage;
    prismaCfg.getPrismaClient = origPrisma;
    await new Promise((resolve) => server.close(resolve));
  });

  it("Workflow A: pre-registers student and lists them in correct division", async () => {
    const h = { Authorization: "Bearer tok-mgr", "Content-Type": "application/json" };
    let r = await fetch(`${baseUrl}/api/students/pre-register`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({
        fullName: "Kiran Patel",
        email: "kiran@acadly.edu",
        rollNumber: "CS-102",
        institutionId: INST_1,
        departmentId: DEPT_CS,
        divisionId: DIV_A,
        academicYear: "2026-2027",
      }),
    });
    assert.equal(r.status, 201);

    r = await fetch(`${baseUrl}/api/students?divisionId=${DIV_A}`, { headers: h });
    assert.equal(r.status, 200);
    const students = (await r.json()).data.students;
    assert.equal(students.length, 1);
    assert.equal(students[0].rollNumber, "CS-102");
  });

  it("Workflow B & C: draft -> publish -> attach -> authorised/blocked download -> deadline update -> archive", async () => {
    const mgrJson = { Authorization: "Bearer tok-mgr", "Content-Type": "application/json" };
    const due1 = new Date(Date.now() + 3 * 86400000).toISOString();
    const due2 = new Date(Date.now() + 6 * 86400000).toISOString();

    // Create Draft
    let r = await fetch(`${baseUrl}/api/assignments`, {
      method: "POST",
      headers: mgrJson,
      body: JSON.stringify({
        title: "ER Modeling Task",
        subjectId: SUB_1,
        divisionIds: [DIV_A],
        dueDate: due1,
        status: "DRAFT",
      }),
    });
    assert.equal(r.status, 201);
    const assignmentId = (await r.json()).data.assignment.id;

    // Draft hidden from student
    r = await fetch(`${baseUrl}/api/assignments`, { headers: { Authorization: "Bearer tok-stu" } });
    assert.equal((await r.json()).data.assignments.length, 0);

    // Publish
    r = await fetch(`${baseUrl}/api/assignments/${assignmentId}/publish`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr" },
    });
    assert.equal(r.status, 200);

    // Upload attachment
    const form = new FormData();
    form.append("file", new Blob([PDF_BYTES], { type: "application/pdf" }), "er-guide.pdf");
    r = await fetch(`${baseUrl}/api/assignments/${assignmentId}/attachments`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr" },
      body: form,
    });
    assert.equal(r.status, 201);
    const resourceId = (await r.json()).data.attachment.resourceId;

    // Target division student CAN download; other division student CANNOT (403)
    r = await fetch(`${baseUrl}/api/assignments/${assignmentId}/attachments/${resourceId}/download`, {
      headers: { Authorization: "Bearer tok-stu" },
    });
    assert.equal(r.status, 200);

    r = await fetch(`${baseUrl}/api/assignments/${assignmentId}/attachments/${resourceId}/download`, {
      headers: { Authorization: "Bearer tok-stu-out" },
    });
    assert.equal(r.status, 403);

    // Update deadline
    r = await fetch(`${baseUrl}/api/assignments/${assignmentId}/deadline`, {
      method: "PATCH",
      headers: mgrJson,
      body: JSON.stringify({ dueDate: due2 }),
    });
    assert.equal(r.status, 200);

    // Archive assignment
    r = await fetch(`${baseUrl}/api/assignments/${assignmentId}/archive`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr" },
    });
    assert.equal(r.status, 200);
    assert.equal((await r.json()).data.assignment.status, "ARCHIVED");
  });

  it("Workflow D: timetable create -> edit -> reject mismatched academicYear -> delete safely", async () => {
    const h = { Authorization: "Bearer tok-mgr", "Content-Type": "application/json" };
    let r = await fetch(`${baseUrl}/api/timetable`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({
        divisionId: DIV_A,
        subjectId: SUB_1,
        dayOfWeek: "WEDNESDAY",
        startTime: "10:00",
        endTime: "11:00",
        room: "R-201",
        academicYear: "2026-2027",
      }),
    });
    assert.equal(r.status, 201);
    const id = (await r.json()).data.entry.id;

    // Bug-fix regression check: PATCH cannot change academicYear to mismatch division
    r = await fetch(`${baseUrl}/api/timetable/${id}`, {
      method: "PATCH",
      headers: h,
      body: JSON.stringify({ academicYear: "2024-2025" }),
    });
    assert.equal(r.status, 400);
    assert.equal((await r.json()).error.code, "ACADEMIC_YEAR_MISMATCH");

    r = await fetch(`${baseUrl}/api/timetable/${id}`, {
      method: "PATCH",
      headers: h,
      body: JSON.stringify({ room: "Lab 4" }),
    });
    assert.equal(r.status, 200);
    assert.equal((await r.json()).data.entry.room, "Lab 4");

    r = await fetch(`${baseUrl}/api/timetable/${id}`, {
      method: "DELETE",
      headers: { Authorization: "Bearer tok-mgr" },
    });
    assert.equal(r.status, 200);
  });

  it("Workflow E: examination create -> reschedule -> verify updated details", async () => {
    const h = { Authorization: "Bearer tok-mgr", "Content-Type": "application/json" };
    let r = await fetch(`${baseUrl}/api/examinations`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({
        title: "DBMS CA-1",
        examType: "CA",
        divisionId: DIV_A,
        subjectId: SUB_1,
        examDate: "2027-02-10",
        startTime: "10:00",
        endTime: "11:00",
        venue: "Room 105",
      }),
    });
    assert.equal(r.status, 201);
    const examId = (await r.json()).data.examination.id;

    r = await fetch(`${baseUrl}/api/examinations/${examId}`, {
      method: "PATCH",
      headers: h,
      body: JSON.stringify({ examDate: "2027-02-12", startTime: "14:00", endTime: "15:00", venue: "Hall B" }),
    });
    assert.equal(r.status, 200);

    r = await fetch(`${baseUrl}/api/examinations/${examId}`, {
      headers: { Authorization: "Bearer tok-mgr" },
    });
    assert.equal(r.status, 200);
    const fetched = (await r.json()).data.examination;
    assert.equal(fetched.examDate, "2027-02-12");
    assert.equal(fetched.startTime, "14:00");
    assert.equal(fetched.venue, "Hall B");
  });

  it("Workflow F: resource upload -> edit metadata -> filter -> delete with storage cleanup", async () => {
    const form = new FormData();
    form.append("title", "SQL Cheat Sheet");
    form.append("subjectId", SUB_1);
    form.append("visibility", "DIVISION");
    form.append("divisionIds", JSON.stringify([DIV_A]));
    form.append("file", new Blob([PDF_BYTES], { type: "application/pdf" }), "sql-sheet.pdf");

    let r = await fetch(`${baseUrl}/api/resources`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr" },
      body: form,
    });
    assert.equal(r.status, 201);
    const resId = (await r.json()).data.resource.id;
    const objCountBefore = storageObjects.size;

    r = await fetch(`${baseUrl}/api/resources/${resId}`, {
      method: "PATCH",
      headers: { Authorization: "Bearer tok-mgr", "Content-Type": "application/json" },
      body: JSON.stringify({ title: "PostgreSQL Reference Sheet" }),
    });
    assert.equal(r.status, 200);

    r = await fetch(`${baseUrl}/api/resources?search=postgresql`, {
      headers: { Authorization: "Bearer tok-mgr" },
    });
    assert.equal(r.status, 200);
    assert.equal((await r.json()).data.resources.length, 1);

    r = await fetch(`${baseUrl}/api/resources/${resId}`, {
      method: "DELETE",
      headers: { Authorization: "Bearer tok-mgr" },
    });
    assert.equal(r.status, 200);
    assert.equal((await r.json()).data.storageCleaned, true);
    assert.equal(storageObjects.size, objCountBefore - 1);
  });
});
