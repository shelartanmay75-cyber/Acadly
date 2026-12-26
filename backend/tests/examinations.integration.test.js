const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");

const { createApp } = require("../dist/app");
const supabaseCfg = require("../dist/config/supabase");
const prismaCfg = require("../dist/config/prisma");

const INST_1 = "10000000-0000-4000-8000-000000000001";
const INST_2 = "10000000-0000-4000-8000-000000000002";
const DEPT_CS = "20000000-0000-4000-8000-000000000001";
const DEPT_IT = "20000000-0000-4000-8000-000000000002";
const DEPT_OTHER = "20000000-0000-4000-8000-000000000003";
const DIV_CS_A = "30000000-0000-4000-8000-000000000001";
const DIV_CS_B = "30000000-0000-4000-8000-000000000002";
const DIV_OTHER = "30000000-0000-4000-8000-000000000003";
const SUB_CS_1 = "70000000-0000-4000-8000-000000000001";
const SUB_CS_2 = "70000000-0000-4000-8000-000000000002";
const SUB_IT_1 = "70000000-0000-4000-8000-000000000003";
const PAST_EXAM_ID = "80000000-0000-4000-8000-000000000001";

const USER_MGR_A = "40000000-0000-4000-8000-000000000001";
const USER_STU_A = "40000000-0000-4000-8000-000000000002";

let server;
let baseUrl;
let origSupabase;
let origPrisma;
let store;

function resetStore() {
  store = {
    departments: [
      { id: DEPT_CS, institutionId: INST_1, code: "CS", name: "Computer Science", isActive: true },
      { id: DEPT_IT, institutionId: INST_1, code: "IT", name: "Information Technology", isActive: true },
      { id: DEPT_OTHER, institutionId: INST_2, code: "CS", name: "Other Inst CS", isActive: true },
    ],
    divisions: [
      { id: DIV_CS_A, institutionId: INST_1, departmentId: DEPT_CS, name: "A", academicYear: "2026-2027", isActive: true },
      { id: DIV_CS_B, institutionId: INST_1, departmentId: DEPT_CS, name: "B", academicYear: "2026-2027", isActive: true },
      { id: DIV_OTHER, institutionId: INST_2, departmentId: DEPT_OTHER, name: "A", academicYear: "2026-2027", isActive: true },
    ],
    subjects: [
      { id: SUB_CS_1, institutionId: INST_1, departmentId: DEPT_CS, code: "CS301", name: "DBMS", academicYear: "2026-2027", isActive: true },
      { id: SUB_CS_2, institutionId: INST_1, departmentId: DEPT_CS, code: "CS302", name: "OS", academicYear: "2026-2027", isActive: true },
      { id: SUB_IT_1, institutionId: INST_1, departmentId: DEPT_IT, code: "IT301", name: "Web Dev", academicYear: "2026-2027", isActive: true },
    ],
    examinations: [
      {
        id: PAST_EXAM_ID,
        institutionId: INST_1,
        divisionId: DIV_CS_A,
        subjectId: SUB_CS_1,
        createdByManagerId: "m-a",
        title: "Past Unit Test",
        examType: "UNIT_TEST",
        examDate: new Date("2025-01-10T00:00:00.000Z"),
        startTime: new Date("1970-01-01T09:00:00.000Z"),
        endTime: new Date("1970-01-01T10:00:00.000Z"),
        venue: "Room 101",
        instructions: null,
        isArchived: false,
        createdAt: new Date("2025-01-01T00:00:00.000Z"),
        updatedAt: new Date("2025-01-01T00:00:00.000Z"),
      },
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

function hydrateExam(row) {
  const subject = store.subjects.find((s) => s.id === row.subjectId);
  const division = store.divisions.find((d) => d.id === row.divisionId);
  const dept = division
    ? store.departments.find((dp) => dp.id === division.departmentId)
    : null;
  return {
    ...row,
    subject: subject ? { id: subject.id, code: subject.code, name: subject.name } : null,
    division: division
      ? {
          id: division.id,
          institutionId: division.institutionId,
          departmentId: division.departmentId,
          name: division.name,
          academicYear: division.academicYear,
          department: dept ? { id: dept.id, code: dept.code, name: dept.name } : null,
        }
      : null,
  };
}

function matchesWhere(row, where) {
  if (!where) return true;
  if (where.OR) {
    if (!where.OR.some((clause) => matchesWhere(row, clause))) return false;
  }
  if (where.id !== undefined) {
    if (typeof where.id === "object" && where.id !== null) {
      if (where.id.not !== undefined && row.id === where.id.not) return false;
    } else if (row.id !== where.id) {
      return false;
    }
  }
  if (where.institutionId !== undefined && row.institutionId !== where.institutionId) return false;
  if (where.divisionId !== undefined && row.divisionId !== where.divisionId) return false;
  if (where.subjectId !== undefined && row.subjectId !== where.subjectId) return false;
  if (where.departmentId !== undefined && row.departmentId !== where.departmentId) return false;
  if (where.examType !== undefined && row.examType !== where.examType) return false;
  if (where.isActive !== undefined && row.isActive !== where.isActive) return false;
  if (where.isArchived !== undefined && row.isArchived !== where.isArchived) return false;
  if (where.examDate !== undefined) {
    if (where.examDate instanceof Date) {
      if (row.examDate.getTime() !== where.examDate.getTime()) return false;
    } else if (typeof where.examDate === "object" && where.examDate !== null) {
      if (where.examDate.gte && row.examDate.getTime() < where.examDate.gte.getTime()) return false;
      if (where.examDate.lt && row.examDate.getTime() >= where.examDate.lt.getTime()) return false;
      if (where.examDate.lte && row.examDate.getTime() > where.examDate.lte.getTime()) return false;
    }
  }
  if (where.division && typeof where.division === "object") {
    const div = store.divisions.find((d) => d.id === row.divisionId);
    if (!div || !matchesWhere(div, where.division)) return false;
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
      findUnique: async ({ where }) =>
        store.divisions.find((d) => d.id === where.id) || null,
      findFirst: async ({ where }) =>
        store.divisions.find((d) => matchesWhere(d, where)) || null,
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
    examination: {
      count: async ({ where }) =>
        store.examinations.filter((e) => matchesWhere(e, where)).length,
      findUnique: async ({ where }) => {
        const hit = store.examinations.find((e) => e.id === where.id);
        return hit ? hydrateExam(hit) : null;
      },
      findMany: async ({ where, orderBy }) => {
        const rows = store.examinations
          .filter((e) => matchesWhere(e, where))
          .map(hydrateExam);
        if (Array.isArray(orderBy) && orderBy.length > 0) {
          const dir = orderBy[0].examDate === "desc" ? -1 : 1;
          rows.sort((a, b) => {
            const diff = (a.examDate.getTime() - b.examDate.getTime()) * dir;
            if (diff !== 0) return diff;
            return a.startTime.getTime() - b.startTime.getTime();
          });
        }
        return rows;
      },
      create: async ({ data }) => {
        const now = new Date();
        const row = {
          id: crypto.randomUUID(),
          isArchived: false,
          createdAt: now,
          updatedAt: now,
          ...data,
        };
        store.examinations.push(row);
        return hydrateExam(row);
      },
      update: async ({ where, data }) => {
        const row = store.examinations.find((e) => e.id === where.id);
        Object.assign(row, data, { updatedAt: new Date() });
        return hydrateExam(row);
      },
      delete: async ({ where }) => {
        store.examinations = store.examinations.filter((e) => e.id !== where.id);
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

function futureDateIso(daysAhead) {
  const d = new Date(Date.now() + daysAhead * 86400000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

describe("Manager Examinations & CA API (Prompt 10)", () => {
  const dSoon = futureDateIso(5);
  const dLater = futureDateIso(12);
  let caExamId;
  let practicalExamId;

  before(async () => {
    resetStore();
    origSupabase = supabaseCfg.getSupabaseAuthClient;
    origPrisma = prismaCfg.getPrismaClient;
    supabaseCfg.getSupabaseAuthClient = () => ({
      auth: {
        getUser: async (t) =>
          tokens[t]
            ? { data: { user: tokens[t] }, error: null }
            : { data: { user: null }, error: { message: "invalid", status: 401 } },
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
    supabaseCfg.getSupabaseAuthClient = origSupabase;
    prismaCfg.getPrismaClient = origPrisma;
    await new Promise((resolve) => server.close(resolve));
  });

  it("rejects unauthenticated access and blocks student management operations", async () => {
    let r = await fetch(`${baseUrl}/api/examinations`);
    assert.equal(r.status, 401);

    r = await fetch(`${baseUrl}/api/examinations/options`, {
      headers: { Authorization: "Bearer tok-stu-a" },
    });
    assert.equal(r.status, 403);

    r = await fetch(`${baseUrl}/api/examinations`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-stu-a", "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Unauthorized CA",
        examType: "CA",
        divisionId: DIV_CS_A,
        subjectId: SUB_CS_1,
        examDate: dSoon,
        startTime: "10:00",
      }),
    });
    assert.equal(r.status, 403);

    r = await fetch(`${baseUrl}/api/examinations/${PAST_EXAM_ID}`, {
      method: "DELETE",
      headers: { Authorization: "Bearer tok-stu-a" },
    });
    assert.equal(r.status, 403);
  });

  it("returns scoped options with backend-driven examTypes", async () => {
    const r = await fetch(`${baseUrl}/api/examinations/options`, {
      headers: { Authorization: "Bearer tok-mgr-a" },
    });
    assert.equal(r.status, 200);
    const body = await r.json();
    assert.equal(body.data.divisions.length, 1);
    assert.equal(body.data.divisions[0].id, DIV_CS_A);
    assert.ok(body.data.examTypes.some((t) => t.value === "CA"));
    assert.ok(body.data.examTypes.some((t) => t.value === "PRACTICAL"));
    assert.ok(body.data.examTypes.some((t) => t.value === "FINAL"));
  });

  it("validates dates, times, exam types, and subject-division scope on create", async () => {
    // Invalid calendar date
    let r = await fetch(`${baseUrl}/api/examinations`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-a", "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Bad Date Exam",
        examType: "CA",
        divisionId: DIV_CS_A,
        subjectId: SUB_CS_1,
        examDate: "2026-02-30",
        startTime: "10:00",
      }),
    });
    assert.equal(r.status, 400);

    // End time before start time
    r = await fetch(`${baseUrl}/api/examinations`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-a", "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Bad Time Exam",
        examType: "CA",
        divisionId: DIV_CS_A,
        subjectId: SUB_CS_1,
        examDate: dSoon,
        startTime: "11:00",
        endTime: "10:00",
      }),
    });
    assert.equal(r.status, 400);

    // Cross-department subject mismatch
    r = await fetch(`${baseUrl}/api/examinations`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-a", "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Wrong Dept",
        examType: "CA",
        divisionId: DIV_CS_A,
        subjectId: SUB_IT_1,
        examDate: dSoon,
        startTime: "10:00",
      }),
    });
    assert.equal(r.status, 400);
    assert.equal((await r.json()).error.code, "SCOPE_MISMATCH");
  });

  it("creates exams, prevents duplicates/conflicts, and enforces division/institution scope", async () => {
    // Create later exam first to verify upcoming sort order ascending
    let r = await fetch(`${baseUrl}/api/examinations`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-a", "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "OS Practical",
        examType: "PRACTICAL",
        divisionId: DIV_CS_A,
        subjectId: SUB_CS_2,
        examDate: dLater,
        startTime: "14:00",
        endTime: "16:00",
        venue: "Lab 3",
      }),
    });
    assert.equal(r.status, 201);
    practicalExamId = (await r.json()).data.examination.id;

    // Create earlier CA exam
    r = await fetch(`${baseUrl}/api/examinations`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-a", "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "DBMS CA-1",
        examType: "CA",
        divisionId: DIV_CS_A,
        subjectId: SUB_CS_1,
        examDate: dSoon,
        startTime: "10:00",
        endTime: "11:00",
        venue: "Hall A",
        instructions: "Units 1 and 2",
      }),
    });
    assert.equal(r.status, 201);
    const created = (await r.json()).data.examination;
    caExamId = created.id;
    assert.equal(created.status, "UPCOMING");
    assert.equal(created.venue, "Hall A");

    // Duplicate exact exam rejected with 409
    r = await fetch(`${baseUrl}/api/examinations`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-a", "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Duplicate CA",
        examType: "CA",
        divisionId: DIV_CS_A,
        subjectId: SUB_CS_1,
        examDate: dSoon,
        startTime: "10:00",
        endTime: "11:00",
      }),
    });
    assert.equal(r.status, 409);
    assert.equal((await r.json()).error.code, "DUPLICATE_EXAMINATION");

    // Overlapping exam for same division rejected with 409
    r = await fetch(`${baseUrl}/api/examinations`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-a", "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Clashing OS Test",
        examType: "UNIT_TEST",
        divisionId: DIV_CS_A,
        subjectId: SUB_CS_2,
        examDate: dSoon,
        startTime: "10:30",
        endTime: "11:30",
      }),
    });
    assert.equal(r.status, 409);
    assert.equal((await r.json()).error.code, "EXAMINATION_CONFLICT");

    // Manager A cannot access Division B or Institution 2
    r = await fetch(`${baseUrl}/api/examinations?divisionId=${DIV_CS_B}`, {
      headers: { Authorization: "Bearer tok-mgr-a" },
    });
    assert.equal(r.status, 403);

    r = await fetch(`${baseUrl}/api/examinations?divisionId=${DIV_OTHER}`, {
      headers: { Authorization: "Bearer tok-mgr-a" },
    });
    assert.equal(r.status, 403);

    // Upcoming list sorted ascending (dSoon before dLater)
    r = await fetch(`${baseUrl}/api/examinations?status=UPCOMING`, {
      headers: { Authorization: "Bearer tok-mgr-a" },
    });
    assert.equal(r.status, 200);
    const upcoming = (await r.json()).data.examinations;
    assert.equal(upcoming.length, 2);
    assert.equal(upcoming[0].id, caExamId);
    assert.equal(upcoming[1].id, practicalExamId);
  });

  it("supports edit, reschedule, cancel, restore, and safe delete guards", async () => {
    // Reschedule CA exam (excludes self from clash check)
    let r = await fetch(`${baseUrl}/api/examinations/${caExamId}`, {
      method: "PATCH",
      headers: { Authorization: "Bearer tok-mgr-a", "Content-Type": "application/json" },
      body: JSON.stringify({
        examDate: dSoon,
        startTime: "10:30",
        endTime: "11:30",
        venue: "Hall C",
      }),
    });
    assert.equal(r.status, 200);
    const patched = (await r.json()).data.examination;
    assert.equal(patched.startTime, "10:30");
    assert.equal(patched.venue, "Hall C");

    // Cancel CA exam (soft archive) -> hidden from students, shown in CANCELLED tab
    r = await fetch(`${baseUrl}/api/examinations/${caExamId}/cancel`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-a" },
    });
    assert.equal(r.status, 200);
    assert.equal((await r.json()).data.examination.status, "CANCELLED");

    r = await fetch(`${baseUrl}/api/examinations?status=CANCELLED`, {
      headers: { Authorization: "Bearer tok-mgr-a" },
    });
    assert.equal((await r.json()).data.examinations.length, 1);

    r = await fetch(`${baseUrl}/api/examinations?status=CANCELLED`, {
      headers: { Authorization: "Bearer tok-stu-a" },
    });
    assert.equal((await r.json()).data.examinations.length, 0);

    // Restore CA exam
    r = await fetch(`${baseUrl}/api/examinations/${caExamId}/restore`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-a" },
    });
    assert.equal(r.status, 200);
    assert.equal((await r.json()).data.examination.status, "UPCOMING");

    // Cannot permanently delete COMPLETED past examination
    r = await fetch(`${baseUrl}/api/examinations/${PAST_EXAM_ID}`, {
      method: "DELETE",
      headers: { Authorization: "Bearer tok-mgr-a" },
    });
    assert.equal(r.status, 409);
    assert.equal((await r.json()).error.code, "CANNOT_DELETE_COMPLETED");

    // Can delete upcoming examination cleanly with ActivityLog
    const logsBefore = store.logs.length;
    r = await fetch(`${baseUrl}/api/examinations/${practicalExamId}`, {
      method: "DELETE",
      headers: { Authorization: "Bearer tok-mgr-a" },
    });
    assert.equal(r.status, 200);
    assert.equal(store.logs.length, logsBefore + 1);
    assert.equal(store.logs[store.logs.length - 1].action, "DELETE");
  });
});
