const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");

const { createApp } = require("../dist/app");
const supabaseCfg = require("../dist/config/supabase");
const prismaCfg = require("../dist/config/prisma");

const INST_1 = "10000000-0000-4000-8000-000000000001";
const DEPT_CS = "20000000-0000-4000-8000-000000000001";
const DEPT_EMPTY = "20000000-0000-4000-8000-000000000002";
const DIV_CS_A = "30000000-0000-4000-8000-000000000001";
const SUB_1 = "70000000-0000-4000-8000-000000000001";

const USER_ADMIN = "40000000-0000-4000-8000-000000000001";
const USER_DEPT_MGR = "40000000-0000-4000-8000-000000000002";
const USER_DIV_MGR = "40000000-0000-4000-8000-000000000003";
const USER_STU = "40000000-0000-4000-8000-000000000004";

let server;
let baseUrl;
let origSupabase;
let origPrisma;
let store;

function resetStore() {
  store = {
    institutions: [{ id: INST_1, code: "ACAD", name: "Acadly", status: "ACTIVE" }],
    departments: [
      { id: DEPT_CS, institutionId: INST_1, name: "Computer Science", code: "CS", description: null, isActive: true, createdAt: new Date() },
      { id: DEPT_EMPTY, institutionId: INST_1, name: "Empty Dept", code: "EMP", description: null, isActive: true, createdAt: new Date() },
    ],
    divisions: [
      { id: DIV_CS_A, institutionId: INST_1, departmentId: DEPT_CS, name: "A", academicYear: "2026-2027", yearOfStudy: 2, semester: 3, batchLabel: null, isActive: true, createdAt: new Date() },
    ],
    subjects: [
      { id: SUB_1, institutionId: INST_1, departmentId: DEPT_CS, name: "DBMS", code: "CS301", academicYear: "2026-2027", yearOfStudy: 2, semester: 3, credits: 4, description: null, isActive: true, createdAt: new Date() },
    ],
    users: [
      { id: USER_ADMIN, fullName: "Inst Admin", email: "admin@acadly.edu", accountStatus: "ACTIVE", isPlatformAdmin: false, authProviderId: "sub-admin", memberships: [{ institutionId: INST_1, role: "SUPER_ADMIN" }], managerProfiles: [], studentProfiles: [] },
      { id: USER_DEPT_MGR, fullName: "Dept Mgr", email: "dm@acadly.edu", accountStatus: "ACTIVE", isPlatformAdmin: false, authProviderId: "sub-dept-mgr", memberships: [{ institutionId: INST_1, role: "MANAGER" }], managerProfiles: [{ id: "m1", institutionId: INST_1, scopes: [{ scopeType: "DEPARTMENT", departmentId: DEPT_CS, divisionId: null }] }], studentProfiles: [] },
      { id: USER_DIV_MGR, fullName: "Div Mgr", email: "vm@acadly.edu", accountStatus: "ACTIVE", isPlatformAdmin: false, authProviderId: "sub-div-mgr", memberships: [{ institutionId: INST_1, role: "MANAGER" }], managerProfiles: [{ id: "m2", institutionId: INST_1, scopes: [{ scopeType: "DIVISION", departmentId: DEPT_CS, divisionId: DIV_CS_A }] }], studentProfiles: [] },
      { id: USER_STU, fullName: "Stu", email: "stu@acadly.edu", accountStatus: "ACTIVE", isPlatformAdmin: false, authProviderId: "sub-stu", memberships: [{ institutionId: INST_1, role: "STUDENT" }], managerProfiles: [], studentProfiles: [{ id: "s1", institutionId: INST_1, departmentId: DEPT_CS, divisionId: DIV_CS_A }] },
    ],
    logs: [],
  };
}

function makePrisma() {
  const p = {
    user: {
      findUnique: async ({ where }) => store.users.find((u) => u.authProviderId === where.authProviderId) || null,
      update: async ({ where }) => store.users.find((u) => u.id === where.id),
    },
    institution: {
      findUnique: async ({ where }) => store.institutions.find((i) => i.id === where.id) || null,
      findMany: async () => store.institutions,
    },
    department: {
      findMany: async () =>
        store.departments.map((d) => ({
          ...d,
          institution: store.institutions[0],
          _count: {
            divisions: store.divisions.filter((dv) => dv.departmentId === d.id).length,
            subjects: store.subjects.filter((s) => s.departmentId === d.id).length,
            students: d.id === DEPT_CS ? 1 : 0,
          },
        })),
      findFirst: async ({ where }) => store.departments.find((d) => d.id === where.id && d.institutionId === where.institutionId && d.isActive) || null,
      findUnique: async ({ where }) => {
        const d = store.departments.find((x) => x.id === where.id);
        if (!d) return null;
        return {
          ...d,
          institution: store.institutions[0],
          _count: {
            divisions: store.divisions.filter((dv) => dv.departmentId === d.id).length,
            subjects: store.subjects.filter((s) => s.departmentId === d.id).length,
            students: d.id === DEPT_CS ? 1 : 0,
            managerScopes: 0,
            announcements: 0,
          },
        };
      },
      create: async ({ data }) => {
        if (store.departments.some((d) => d.institutionId === data.institutionId && (d.code === data.code || d.name === data.name))) {
          const err = new Error("unique");
          err.code = "P2002";
          Object.setPrototypeOf(err, require("@prisma/client").Prisma.PrismaClientKnownRequestError.prototype);
          throw err;
        }
        const row = { id: crypto.randomUUID(), description: null, isActive: true, createdAt: new Date(), ...data };
        store.departments.push(row);
        return { ...row, institution: store.institutions[0], _count: { divisions: 0, subjects: 0, students: 0 } };
      },
      update: async ({ where, data }) => {
        const d = store.departments.find((x) => x.id === where.id);
        Object.assign(d, data);
        return { ...d, institution: store.institutions[0], _count: { divisions: 0, subjects: 0, students: 0 } };
      },
      delete: async ({ where }) => {
        store.departments = store.departments.filter((x) => x.id !== where.id);
      },
    },
    division: {
      findMany: async () =>
        store.divisions.map((dv) => ({
          ...dv,
          department: store.departments.find((d) => d.id === dv.departmentId),
          institution: store.institutions[0],
          _count: { students: dv.id === DIV_CS_A ? 1 : 0, timetables: 0, examinations: 0, assignmentDivisions: 0 },
        })),
      findUnique: async ({ where }) => {
        const dv = store.divisions.find((x) => x.id === where.id);
        if (!dv) return null;
        return {
          ...dv,
          _count: { students: dv.id === DIV_CS_A ? 1 : 0, assignmentDivisions: 0, resourceDivisions: 0, timetables: 0, examinations: 0, managerScopes: 0, announcements: 0 },
        };
      },
      create: async ({ data }) => {
        if (store.divisions.some((dv) => dv.departmentId === data.departmentId && dv.name === data.name && dv.academicYear === data.academicYear)) {
          const err = new Error("unique");
          err.code = "P2002";
          Object.setPrototypeOf(err, require("@prisma/client").Prisma.PrismaClientKnownRequestError.prototype);
          throw err;
        }
        const row = { id: crypto.randomUUID(), isActive: true, createdAt: new Date(), ...data };
        store.divisions.push(row);
        return { ...row, department: store.departments[0], institution: store.institutions[0], _count: { students: 0, timetables: 0, examinations: 0, assignmentDivisions: 0 } };
      },
      delete: async ({ where }) => {
        store.divisions = store.divisions.filter((x) => x.id !== where.id);
      },
    },
    subject: {
      findMany: async () =>
        store.subjects.map((s) => ({
          ...s,
          department: store.departments.find((d) => d.id === s.departmentId),
          institution: store.institutions[0],
          timetables: [],
          examinations: [],
          _count: { assignments: 0, resources: 0, timetables: 0, examinations: 0 },
        })),
      findUnique: async ({ where }) => {
        const s = store.subjects.find((x) => x.id === where.id);
        if (!s) return null;
        return { ...s, _count: { assignments: s.id === SUB_1 ? 1 : 0, resources: 0, timetables: 0, examinations: 0 } };
      },
      create: async ({ data }) => {
        if (store.subjects.some((s) => s.institutionId === data.institutionId && s.departmentId === data.departmentId && s.code === data.code && s.academicYear === data.academicYear)) {
          const err = new Error("unique");
          err.code = "P2002";
          Object.setPrototypeOf(err, require("@prisma/client").Prisma.PrismaClientKnownRequestError.prototype);
          throw err;
        }
        const row = { id: crypto.randomUUID(), isActive: true, createdAt: new Date(), ...data };
        store.subjects.push(row);
        return { ...row, department: store.departments[0], institution: store.institutions[0] };
      },
      delete: async ({ where }) => {
        store.subjects = store.subjects.filter((x) => x.id !== where.id);
      },
    },
    activityLog: { create: async ({ data }) => { store.logs.push(data); return data; } },
    $transaction: async (fn) => fn(p),
  };
  return p;
}

const tokens = {
  "tok-admin": { id: "sub-admin", email: "admin@acadly.edu", email_confirmed_at: "2026-01-01", app_metadata: { provider: "google" } },
  "tok-dept-mgr": { id: "sub-dept-mgr", email: "dm@acadly.edu", email_confirmed_at: "2026-01-01", app_metadata: { provider: "google" } },
  "tok-div-mgr": { id: "sub-div-mgr", email: "vm@acadly.edu", email_confirmed_at: "2026-01-01", app_metadata: { provider: "google" } },
  "tok-stu": { id: "sub-stu", email: "stu@acadly.edu", email_confirmed_at: "2026-01-01", app_metadata: { provider: "google" } },
};

describe("Departments, Divisions & Subjects API (Prompt 5)", () => {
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

  it("blocks students and enforces role restrictions on department creation/deletion", async () => {
    let r = await fetch(`${baseUrl}/api/departments`, { headers: { Authorization: "Bearer tok-stu" } });
    assert.equal(r.status, 403);

    // Dept Manager CANNOT create departments
    r = await fetch(`${baseUrl}/api/departments`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-dept-mgr", "Content-Type": "application/json" },
      body: JSON.stringify({ institutionId: INST_1, name: "Physics", code: "PHY" }),
    });
    assert.equal(r.status, 403);

    // Inst Super Admin CAN create department, duplicate rejected with 409
    r = await fetch(`${baseUrl}/api/departments`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-admin", "Content-Type": "application/json" },
      body: JSON.stringify({ institutionId: INST_1, name: "Physics", code: "PHY" }),
    });
    assert.equal(r.status, 201);

    r = await fetch(`${baseUrl}/api/departments`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-admin", "Content-Type": "application/json" },
      body: JSON.stringify({ institutionId: INST_1, name: "Physics", code: "PHY" }),
    });
    assert.equal(r.status, 409);
  });

  it("prevents deleting departments, divisions, and subjects with dependencies", async () => {
    // Department CS has division/subject/student -> 409
    let r = await fetch(`${baseUrl}/api/departments/${DEPT_CS}`, {
      method: "DELETE",
      headers: { Authorization: "Bearer tok-admin" },
    });
    assert.equal(r.status, 409);
    assert.equal((await r.json()).error.code, "HAS_DEPENDENCIES");

    // Empty department deletes cleanly -> 200
    r = await fetch(`${baseUrl}/api/departments/${DEPT_EMPTY}`, {
      method: "DELETE",
      headers: { Authorization: "Bearer tok-admin" },
    });
    assert.equal(r.status, 200);

    // Division with students cannot be deleted -> 409
    r = await fetch(`${baseUrl}/api/divisions/${DIV_CS_A}`, {
      method: "DELETE",
      headers: { Authorization: "Bearer tok-admin" },
    });
    assert.equal(r.status, 409);

    // Subject with assignment cannot be deleted -> 409
    r = await fetch(`${baseUrl}/api/subjects/${SUB_1}`, {
      method: "DELETE",
      headers: { Authorization: "Bearer tok-admin" },
    });
    assert.equal(r.status, 409);
  });

  it("enforces manager scope and duplicate guards for divisions and subjects", async () => {
    // Division-only manager CANNOT create a new division or subject
    let r = await fetch(`${baseUrl}/api/divisions`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-div-mgr", "Content-Type": "application/json" },
      body: JSON.stringify({ institutionId: INST_1, departmentId: DEPT_CS, name: "B", academicYear: "2026-2027" }),
    });
    assert.equal(r.status, 403);

    // Dept manager CAN create division inside CS, duplicate rejected with 409
    r = await fetch(`${baseUrl}/api/divisions`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-dept-mgr", "Content-Type": "application/json" },
      body: JSON.stringify({ institutionId: INST_1, departmentId: DEPT_CS, name: "B", academicYear: "2026-2027" }),
    });
    assert.equal(r.status, 201);

    r = await fetch(`${baseUrl}/api/divisions`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-dept-mgr", "Content-Type": "application/json" },
      body: JSON.stringify({ institutionId: INST_1, departmentId: DEPT_CS, name: "B", academicYear: "2026-2027" }),
    });
    assert.equal(r.status, 409);

    // Duplicate subject code in same dept & year -> 409
    r = await fetch(`${baseUrl}/api/subjects`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-dept-mgr", "Content-Type": "application/json" },
      body: JSON.stringify({ institutionId: INST_1, departmentId: DEPT_CS, name: "DBMS Dup", code: "CS301", academicYear: "2026-2027" }),
    });
    assert.equal(r.status, 409);

    // Valid subject creation -> 201
    r = await fetch(`${baseUrl}/api/subjects`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-dept-mgr", "Content-Type": "application/json" },
      body: JSON.stringify({ institutionId: INST_1, departmentId: DEPT_CS, name: "Operating Systems", code: "CS302", academicYear: "2026-2027", credits: 4 }),
    });
    assert.equal(r.status, 201);
  });
});
