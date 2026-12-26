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
const DIV_CS_A = "30000000-0000-4000-8000-000000000001";
const DIV_CS_B = "30000000-0000-4000-8000-000000000002";
const DIV_IT_A = "30000000-0000-4000-8000-000000000003";

const USER_MGR_CS = "40000000-0000-4000-8000-000000000001";
const USER_STU_1 = "40000000-0000-4000-8000-000000000002";
const USER_STU_2 = "40000000-0000-4000-8000-000000000003";
const USER_STU_IT = "40000000-0000-4000-8000-000000000004";

const STU_1_ID = "60000000-0000-4000-8000-000000000001";
const STU_2_ID = "60000000-0000-4000-8000-000000000002";
const STU_IT_ID = "60000000-0000-4000-8000-000000000003";

let server;
let baseUrl;
let origSupabase;
let origPrisma;
let store;

function resetStore() {
  store = {
    institutions: [
      { id: INST_1, code: "ACAD", name: "Acadly College", status: "ACTIVE", emailDomain: "acadly.edu" },
      { id: INST_2, code: "OTHER", name: "Other College", status: "ACTIVE", emailDomain: "other.edu" },
    ],
    departments: [
      { id: DEPT_CS, institutionId: INST_1, code: "CS", name: "Computer Science", isActive: true },
      { id: DEPT_IT, institutionId: INST_1, code: "IT", name: "Information Tech", isActive: true },
    ],
    divisions: [
      { id: DIV_CS_A, institutionId: INST_1, departmentId: DEPT_CS, name: "A", academicYear: "2026-2027", isActive: true },
      { id: DIV_CS_B, institutionId: INST_1, departmentId: DEPT_CS, name: "B", academicYear: "2026-2027", isActive: true },
      { id: DIV_IT_A, institutionId: INST_1, departmentId: DEPT_IT, name: "A", academicYear: "2026-2027", isActive: true },
    ],
    users: [
      { id: USER_MGR_CS, fullName: "CS Manager", email: "mgr@acadly.edu", accountStatus: "ACTIVE", isPlatformAdmin: false, authProvider: "GOOGLE", authProviderId: "sub-mgr-cs", avatarUrl: null },
      { id: USER_STU_1, fullName: "Aarav Sharma", email: "aarav@acadly.edu", accountStatus: "ACTIVE", isPlatformAdmin: false, authProvider: "GOOGLE", authProviderId: "sub-stu-1", avatarUrl: null },
      { id: USER_STU_2, fullName: "Diya Patel", email: "diya@acadly.edu", accountStatus: "PENDING", isPlatformAdmin: false, authProvider: "GOOGLE", authProviderId: null, avatarUrl: null },
      { id: USER_STU_IT, fullName: "IT Student", email: "itstu@acadly.edu", accountStatus: "ACTIVE", isPlatformAdmin: false, authProvider: "GOOGLE", authProviderId: "sub-stu-it", avatarUrl: null },
    ],
    memberships: [
      { id: "m1", userId: USER_MGR_CS, institutionId: INST_1, role: "MANAGER", status: "ACTIVE" },
      { id: "m2", userId: USER_STU_1, institutionId: INST_1, role: "STUDENT", status: "ACTIVE" },
      { id: "m3", userId: USER_STU_2, institutionId: INST_1, role: "STUDENT", status: "ACTIVE" },
      { id: "m4", userId: USER_STU_IT, institutionId: INST_1, role: "STUDENT", status: "ACTIVE" },
    ],
    managers: [
      { id: "mgr-cs", userId: USER_MGR_CS, institutionId: INST_1, status: "ACTIVE", scopes: [{ scopeType: "DEPARTMENT", departmentId: DEPT_CS, divisionId: null }] },
    ],
    students: [
      { id: STU_1_ID, userId: USER_STU_1, institutionId: INST_1, departmentId: DEPT_CS, divisionId: DIV_CS_A, rollNumber: "CS001", enrollmentNumber: "ENR001", admissionYear: 2026, currentAcademicYear: "2026-2027", status: "ACTIVE", enrolledAt: new Date(), createdAt: new Date() },
      { id: STU_2_ID, userId: USER_STU_2, institutionId: INST_1, departmentId: DEPT_CS, divisionId: DIV_CS_B, rollNumber: "CS002", enrollmentNumber: "ENR002", admissionYear: 2026, currentAcademicYear: "2026-2027", status: "PENDING", enrolledAt: null, createdAt: new Date() },
      { id: STU_IT_ID, userId: USER_STU_IT, institutionId: INST_1, departmentId: DEPT_IT, divisionId: DIV_IT_A, rollNumber: "IT001", enrollmentNumber: "ENR003", admissionYear: 2026, currentAcademicYear: "2026-2027", status: "ACTIVE", enrolledAt: new Date(), createdAt: new Date() },
    ],
    logs: [],
  };
}

function hydrateStudent(s) {
  return {
    ...s,
    user: store.users.find((u) => u.id === s.userId),
    institution: store.institutions.find((i) => i.id === s.institutionId),
    department: store.departments.find((d) => d.id === s.departmentId),
    division: store.divisions.find((d) => d.id === s.divisionId),
  };
}

function hydrateUser(u) {
  if (!u) return null;
  return {
    ...u,
    memberships: store.memberships.filter((m) => m.userId === u.id && m.status === "ACTIVE"),
    managerProfiles: store.managers.filter((m) => m.userId === u.id && m.status === "ACTIVE"),
    studentProfiles: store.students.filter((s) => s.userId === u.id && ["ACTIVE", "PENDING"].includes(s.status)),
  };
}

function matchesStudentClause(s, clause) {
  if (clause.OR && !clause.OR.some((c) => matchesStudentClause(s, c))) return false;
  if (clause.AND && !clause.AND.every((c) => matchesStudentClause(s, c))) return false;
  const u = store.users.find((x) => x.id === s.userId);
  for (const [k, v] of Object.entries(clause)) {
    if (k === "OR" || k === "AND") continue;
    if (k === "rollNumber" && v?.contains) {
      if (!s.rollNumber.toLowerCase().includes(v.contains.toLowerCase())) return false;
    } else if (k === "user") {
      if (v.fullName?.contains && !u.fullName.toLowerCase().includes(v.fullName.contains.toLowerCase())) return false;
      if (v.email?.contains && !u.email.toLowerCase().includes(v.email.contains.toLowerCase())) return false;
    } else if (s[k] !== v) {
      return false;
    }
  }
  return true;
}

function makePrisma() {
  const p = {
    institution: {
      findUnique: async ({ where }) => store.institutions.find((i) => i.id === where.id) || null,
      findMany: async ({ where }) => store.institutions.filter((i) => (!where?.status || i.status === where.status) && (!where?.id || where.id.in.includes(i.id))),
    },
    department: {
      findFirst: async ({ where }) => store.departments.find((d) => d.id === where.id && d.institutionId === where.institutionId && d.isActive) || null,
      findMany: async ({ where }) => store.departments.filter((d) => where.institutionId.in.includes(d.institutionId) && d.isActive),
    },
    division: {
      findFirst: async ({ where }) => store.divisions.find((d) => d.id === where.id && d.institutionId === where.institutionId && d.departmentId === where.departmentId && d.isActive) || null,
      findMany: async ({ where }) => {
        const filtered = store.divisions.filter((d) => {
          if (!d.isActive) return false;
          if (where?.OR) {
            return where.OR.some((c) => c.institutionId === d.institutionId && (!c.departmentId || c.departmentId === d.departmentId) && (!c.id || c.id === d.id));
          }
          if (where?.institutionId?.in) return where.institutionId.in.includes(d.institutionId);
          return true;
        });
        return filtered.map((d) => ({ ...d, department: store.departments.find((dep) => dep.id === d.departmentId) }));
      },
    },
    user: {
      findUnique: async ({ where }) => hydrateUser(store.users.find((u) => (where.authProviderId && u.authProviderId === where.authProviderId) || (where.email && u.email === where.email) || (where.id && u.id === where.id))),
      findMany: async ({ where }) => store.users.filter((u) => where.email.in.includes(u.email)),
      create: async ({ data }) => { const u = { id: crypto.randomUUID(), avatarUrl: null, isPlatformAdmin: false, ...data }; store.users.push(u); return u; },
      update: async ({ where, data }) => { const u = store.users.find((x) => x.id === where.id); Object.assign(u, data); return hydrateUser(u); },
    },
    userInstitutionRole: {
      create: async ({ data }) => { const row = { id: crypto.randomUUID(), ...data }; store.memberships.push(row); return row; },
      updateMany: async ({ where, data }) => {
        let count = 0;
        for (const m of store.memberships) {
          if (m.userId === where.userId && m.institutionId === where.institutionId && m.role === where.role) { Object.assign(m, data); count++; }
        }
        return { count };
      },
    },
    student: {
      findUnique: async ({ where }) => {
        if (where.divisionId_rollNumber) {
          return store.students.find((s) => s.divisionId === where.divisionId_rollNumber.divisionId && s.rollNumber === where.divisionId_rollNumber.rollNumber) || null;
        }
        const s = store.students.find((x) => x.id === where.id);
        return s ? hydrateStudent(s) : null;
      },
      findFirst: async ({ where }) => store.students.find((s) => s.institutionId === where.institutionId && s.enrollmentNumber === where.enrollmentNumber) || null,
      findMany: async ({ where, skip = 0, take }) => {
        const filtered = store.students.filter((s) => matchesStudentClause(s, where));
        const sliced = take !== undefined ? filtered.slice(skip, skip + take) : filtered;
        return sliced.map(hydrateStudent);
      },
      count: async ({ where }) => store.students.filter((s) => matchesStudentClause(s, where)).length,
      create: async ({ data }) => { const s = { id: crypto.randomUUID(), enrolledAt: null, createdAt: new Date(), ...data }; store.students.push(s); return s; },
      update: async ({ where, data }) => { const s = store.students.find((x) => x.id === where.id); Object.assign(s, data); return hydrateStudent(s); },
    },
    activityLog: { create: async ({ data }) => { store.logs.push(data); return data; } },
    $transaction: async (fn) => fn(p),
  };
  return p;
}

const tokens = {
  "tok-mgr-cs": { id: "sub-mgr-cs", email: "mgr@acadly.edu", email_confirmed_at: "2026-01-01", app_metadata: { provider: "google" } },
  "tok-stu-1": { id: "sub-stu-1", email: "aarav@acadly.edu", email_confirmed_at: "2026-01-01", app_metadata: { provider: "google" } },
};

describe("Student Management API (Prompt 4)", () => {
  before(async () => {
    resetStore();
    origSupabase = supabaseCfg.getSupabaseAuthClient;
    origPrisma = prismaCfg.getPrismaClient;
    supabaseCfg.getSupabaseAuthClient = () => ({
      auth: { getUser: async (t) => (tokens[t] ? { data: { user: tokens[t] }, error: null } : { data: { user: null }, error: { message: "invalid", status: 401 } }) },
    });
    prismaCfg.getPrismaClient = () => makePrisma();

    const app = createApp();
    server = await new Promise((resolve) => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    supabaseCfg.getSupabaseAuthClient = origSupabase;
    prismaCfg.getPrismaClient = origPrisma;
    await new Promise((resolve) => server.close(resolve));
  });

  it("supports paginated listing, search, and filters strictly within manager scope", async () => {
    // Manager CS sees ONLY 2 CS students (never IT student)
    let r = await fetch(`${baseUrl}/api/students?page=1&pageSize=1`, {
      headers: { Authorization: "Bearer tok-mgr-cs" },
    });
    assert.equal(r.status, 200);
    let body = (await r.json()).data;
    assert.equal(body.students.length, 1);
    assert.equal(body.pagination.totalCount, 2);
    assert.equal(body.pagination.totalPages, 2);

    // Search by roll number / name / email (case-insensitive)
    r = await fetch(`${baseUrl}/api/students?search=diya`, {
      headers: { Authorization: "Bearer tok-mgr-cs" },
    });
    body = (await r.json()).data;
    assert.equal(body.students.length, 1);
    assert.equal(body.students[0].rollNumber, "CS002");

    // Filter by status
    r = await fetch(`${baseUrl}/api/students?status=ACTIVE`, {
      headers: { Authorization: "Bearer tok-mgr-cs" },
    });
    body = (await r.json()).data;
    assert.equal(body.students.length, 1);
    assert.equal(body.students[0].rollNumber, "CS001");

    // Invalid pagination rejected
    r = await fetch(`${baseUrl}/api/students?page=0`, {
      headers: { Authorization: "Bearer tok-mgr-cs" },
    });
    assert.equal(r.status, 400);
  });

  it("returns scoped department/division options without leaking out-of-scope records", async () => {
    const r = await fetch(`${baseUrl}/api/students/options`, {
      headers: { Authorization: "Bearer tok-mgr-cs" },
    });
    assert.equal(r.status, 200);
    const opts = (await r.json()).data;
    assert.deepEqual(opts.departments.map((d) => d.code), ["CS"]);
    assert.deepEqual(opts.divisions.map((d) => d.id).sort(), [DIV_CS_A, DIV_CS_B].sort());
    assert.deepEqual(opts.academicYears, ["2026-2027"]);
  });

  it("blocks students from Manager student endpoints including editing their own record", async () => {
    let r = await fetch(`${baseUrl}/api/students/options`, {
      headers: { Authorization: "Bearer tok-stu-1" },
    });
    assert.equal(r.status, 403);

    r = await fetch(`${baseUrl}/api/students/${STU_1_ID}`, {
      method: "PATCH",
      headers: { Authorization: "Bearer tok-stu-1", "Content-Type": "application/json" },
      body: JSON.stringify({ rollNumber: "HACKED" }),
    });
    assert.equal(r.status, 403);
  });

  it("allows scoped updates, enforces duplicate & scope guards, and syncs deactivation status", async () => {
    // Moving CS student to out-of-scope IT department -> 403
    let r = await fetch(`${baseUrl}/api/students/${STU_1_ID}`, {
      method: "PATCH",
      headers: { Authorization: "Bearer tok-mgr-cs", "Content-Type": "application/json" },
      body: JSON.stringify({ departmentId: DEPT_IT, divisionId: DIV_IT_A }),
    });
    assert.equal(r.status, 403);

    // Updating another department's student -> 403
    r = await fetch(`${baseUrl}/api/students/${STU_IT_ID}`, {
      method: "PATCH",
      headers: { Authorization: "Bearer tok-mgr-cs", "Content-Type": "application/json" },
      body: JSON.stringify({ fullName: "Nope" }),
    });
    assert.equal(r.status, 403);

    // Duplicate roll number in target division -> 409
    r = await fetch(`${baseUrl}/api/students/${STU_1_ID}`, {
      method: "PATCH",
      headers: { Authorization: "Bearer tok-mgr-cs", "Content-Type": "application/json" },
      body: JSON.stringify({ divisionId: DIV_CS_B, rollNumber: "CS002" }),
    });
    assert.equal(r.status, 409);

    // Valid update & deactivation syncs User.accountStatus + role status + ActivityLog
    r = await fetch(`${baseUrl}/api/students/${STU_2_ID}`, {
      method: "PATCH",
      headers: { Authorization: "Bearer tok-mgr-cs", "Content-Type": "application/json" },
      body: JSON.stringify({ fullName: "Diya P.", status: "INACTIVE" }),
    });
    assert.equal(r.status, 200);
    const updated = (await r.json()).data.student;
    assert.equal(updated.user.fullName, "Diya P.");
    assert.equal(updated.status, "INACTIVE");
    assert.equal(updated.user.accountStatus, "DEACTIVATED");
    assert.equal(store.memberships.find((m) => m.userId === USER_STU_2).status, "REVOKED");
    assert.equal(store.logs.length, 1);
  });
});
