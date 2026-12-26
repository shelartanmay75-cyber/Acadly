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
const SUB_CS_1 = "70000000-0000-4000-8000-000000000001";
const SUB_CS_2 = "70000000-0000-4000-8000-000000000002";
const SUB_IT_1 = "70000000-0000-4000-8000-000000000003";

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
    ],
    divisions: [
      { id: DIV_CS_A, institutionId: INST_1, departmentId: DEPT_CS, name: "A", academicYear: "2026-2027", isActive: true },
      { id: DIV_CS_B, institutionId: INST_1, departmentId: DEPT_CS, name: "B", academicYear: "2026-2027", isActive: true },
    ],
    subjects: [
      { id: SUB_CS_1, institutionId: INST_1, departmentId: DEPT_CS, code: "CS301", name: "DBMS", academicYear: "2026-2027", isActive: true },
      { id: SUB_CS_2, institutionId: INST_1, departmentId: DEPT_CS, code: "CS302", name: "OS", academicYear: "2026-2027", isActive: true },
      { id: SUB_IT_1, institutionId: INST_1, departmentId: DEPT_IT, code: "IT301", name: "Web Dev", academicYear: "2026-2027", isActive: true },
    ],
    timetables: [],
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

function hydrateTimetable(row) {
  const subject = store.subjects.find((s) => s.id === row.subjectId);
  const division = store.divisions.find((d) => d.id === row.divisionId);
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
  if (where.dayOfWeek !== undefined && row.dayOfWeek !== where.dayOfWeek) return false;
  if (where.academicYear !== undefined && row.academicYear !== where.academicYear) return false;
  if (where.isActive !== undefined && row.isActive !== where.isActive) return false;
  if (where.startTime && typeof where.startTime === "object" && where.startTime.lt) {
    if (!(row.startTime.getTime() < where.startTime.lt.getTime())) return false;
  }
  if (where.endTime && typeof where.endTime === "object" && where.endTime.gt) {
    if (!(row.endTime.getTime() > where.endTime.gt.getTime())) return false;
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
    timetable: {
      findFirst: async ({ where }) => {
        const hit = store.timetables.find((t) => matchesWhere(t, where));
        return hit ? hydrateTimetable(hit) : null;
      },
      findUnique: async ({ where }) => {
        const hit = store.timetables.find((t) => t.id === where.id);
        return hit ? hydrateTimetable(hit) : null;
      },
      findMany: async ({ where }) =>
        store.timetables
          .filter((t) => matchesWhere(t, where))
          .map(hydrateTimetable),
      create: async ({ data }) => {
        const row = {
          id: crypto.randomUUID(),
          room: null,
          isActive: true,
          ...data,
        };
        store.timetables.push(row);
        return hydrateTimetable(row);
      },
      update: async ({ where, data }) => {
        const row = store.timetables.find((t) => t.id === where.id);
        Object.assign(row, data);
        return hydrateTimetable(row);
      },
      delete: async ({ where }) => {
        store.timetables = store.timetables.filter((t) => t.id !== where.id);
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

describe("Manager Timetable API (Prompt 9)", () => {
  let createdEntryId;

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

  it("rejects unauthenticated requests and restricts student mutations/options", async () => {
    let r = await fetch(`${baseUrl}/api/timetable`);
    assert.equal(r.status, 401);

    r = await fetch(`${baseUrl}/api/timetable/options`, {
      headers: { Authorization: "Bearer tok-stu-a" },
    });
    assert.equal(r.status, 403);

    r = await fetch(`${baseUrl}/api/timetable`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-stu-a", "Content-Type": "application/json" },
      body: JSON.stringify({
        divisionId: DIV_CS_A,
        subjectId: SUB_CS_1,
        dayOfWeek: "MONDAY",
        startTime: "09:00",
        endTime: "10:00",
        academicYear: "2026-2027",
      }),
    });
    assert.equal(r.status, 403);
  });

  it("creates valid entries, logs activity, validates time ranges, and rejects cross-dept subjects", async () => {
    // Invalid time range (endTime <= startTime)
    let r = await fetch(`${baseUrl}/api/timetable`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-a", "Content-Type": "application/json" },
      body: JSON.stringify({
        divisionId: DIV_CS_A,
        subjectId: SUB_CS_1,
        dayOfWeek: "MONDAY",
        startTime: "11:00",
        endTime: "10:00",
        academicYear: "2026-2027",
      }),
    });
    assert.equal(r.status, 400);

    // Cross-department subject mismatch
    r = await fetch(`${baseUrl}/api/timetable`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-a", "Content-Type": "application/json" },
      body: JSON.stringify({
        divisionId: DIV_CS_A,
        subjectId: SUB_IT_1,
        dayOfWeek: "MONDAY",
        startTime: "09:00",
        endTime: "10:00",
        academicYear: "2026-2027",
      }),
    });
    assert.equal(r.status, 400);
    assert.equal((await r.json()).error.code, "SCOPE_MISMATCH");

    // Valid creation (09:00-10:00)
    r = await fetch(`${baseUrl}/api/timetable`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-a", "Content-Type": "application/json" },
      body: JSON.stringify({
        divisionId: DIV_CS_A,
        subjectId: SUB_CS_1,
        dayOfWeek: "MONDAY",
        startTime: "09:00",
        endTime: "10:00",
        room: "Room 301",
        academicYear: "2026-2027",
      }),
    });
    assert.equal(r.status, 201);
    const createdBody = await r.json();
    createdEntryId = createdBody.data.entry.id;
    assert.equal(createdBody.data.entry.startTime, "09:00");
    assert.equal(createdBody.data.entry.endTime, "10:00");
    assert.equal(createdBody.data.entry.room, "Room 301");
    assert.equal(store.logs.length, 1);
    assert.equal(store.logs[0].action, "CREATE");
    assert.equal(store.logs[0].entityType, "TIMETABLE");
  });

  it("prevents overlapping slots while allowing back-to-back slots", async () => {
    // Overlapping slot (09:30-10:30 overlaps 09:00-10:00)
    let r = await fetch(`${baseUrl}/api/timetable`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-a", "Content-Type": "application/json" },
      body: JSON.stringify({
        divisionId: DIV_CS_A,
        subjectId: SUB_CS_2,
        dayOfWeek: "MONDAY",
        startTime: "09:30",
        endTime: "10:30",
        academicYear: "2026-2027",
      }),
    });
    assert.equal(r.status, 409);
    assert.equal((await r.json()).error.code, "TIMETABLE_CONFLICT");

    // Back-to-back slot (10:00-11:00 immediately after 09:00-10:00)
    r = await fetch(`${baseUrl}/api/timetable`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-a", "Content-Type": "application/json" },
      body: JSON.stringify({
        divisionId: DIV_CS_A,
        subjectId: SUB_CS_2,
        dayOfWeek: "MONDAY",
        startTime: "10:00",
        endTime: "11:00",
        room: "Lab 2",
        academicYear: "2026-2027",
      }),
    });
    assert.equal(r.status, 201);
  });

  it("enforces manager and student division scope on read/create/edit/delete", async () => {
    // Manager A cannot read/create in unassigned Division B
    let r = await fetch(`${baseUrl}/api/timetable?divisionId=${DIV_CS_B}`, {
      headers: { Authorization: "Bearer tok-mgr-a" },
    });
    assert.equal(r.status, 403);

    r = await fetch(`${baseUrl}/api/timetable`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-a", "Content-Type": "application/json" },
      body: JSON.stringify({
        divisionId: DIV_CS_B,
        subjectId: SUB_CS_1,
        dayOfWeek: "TUESDAY",
        startTime: "09:00",
        endTime: "10:00",
        academicYear: "2026-2027",
      }),
    });
    assert.equal(r.status, 403);

    // Student A can read own division (200) and cannot read Division B (403)
    r = await fetch(`${baseUrl}/api/timetable?divisionId=${DIV_CS_A}`, {
      headers: { Authorization: "Bearer tok-stu-a" },
    });
    assert.equal(r.status, 200);
    const listBody = await r.json();
    assert.equal(listBody.data.entries.length, 2);

    r = await fetch(`${baseUrl}/api/timetable?divisionId=${DIV_CS_B}`, {
      headers: { Authorization: "Bearer tok-stu-a" },
    });
    assert.equal(r.status, 403);

    // Student A cannot edit or delete
    r = await fetch(`${baseUrl}/api/timetable/${createdEntryId}`, {
      method: "PATCH",
      headers: { Authorization: "Bearer tok-stu-a", "Content-Type": "application/json" },
      body: JSON.stringify({ room: "Hacked" }),
    });
    assert.equal(r.status, 403);

    r = await fetch(`${baseUrl}/api/timetable/${createdEntryId}`, {
      method: "DELETE",
      headers: { Authorization: "Bearer tok-stu-a" },
    });
    assert.equal(r.status, 403);
  });

  it("updates an entry excluding self from overlap check, rejects conflicting updates, and deletes cleanly", async () => {
    // Updating own slot room/time within non-overlapping range succeeds
    let r = await fetch(`${baseUrl}/api/timetable/${createdEntryId}`, {
      method: "PATCH",
      headers: { Authorization: "Bearer tok-mgr-a", "Content-Type": "application/json" },
      body: JSON.stringify({ room: "Room 405", startTime: "09:00", endTime: "09:45" }),
    });
    assert.equal(r.status, 200);
    const patched = await r.json();
    assert.equal(patched.data.entry.room, "Room 405");
    assert.equal(patched.data.entry.endTime, "09:45");

    // Updating into the back-to-back 10:00-11:00 slot fails with 409
    r = await fetch(`${baseUrl}/api/timetable/${createdEntryId}`, {
      method: "PATCH",
      headers: { Authorization: "Bearer tok-mgr-a", "Content-Type": "application/json" },
      body: JSON.stringify({ startTime: "09:30", endTime: "10:15" }),
    });
    assert.equal(r.status, 409);
    assert.equal((await r.json()).error.code, "TIMETABLE_CONFLICT");

    // Delete succeeds and logs activity
    const logsBeforeDelete = store.logs.length;
    r = await fetch(`${baseUrl}/api/timetable/${createdEntryId}`, {
      method: "DELETE",
      headers: { Authorization: "Bearer tok-mgr-a" },
    });
    assert.equal(r.status, 200);
    assert.equal(store.timetables.length, 1);
    assert.equal(store.logs.length, logsBeforeDelete + 1);
    assert.equal(store.logs[store.logs.length - 1].action, "DELETE");

    // Manager options returns only authorised division A
    r = await fetch(`${baseUrl}/api/timetable/options`, {
      headers: { Authorization: "Bearer tok-mgr-a" },
    });
    assert.equal(r.status, 200);
    const optBody = await r.json();
    assert.equal(optBody.data.divisions.length, 1);
    assert.equal(optBody.data.divisions[0].id, DIV_CS_A);
  });
});
