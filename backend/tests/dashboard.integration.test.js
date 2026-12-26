const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");

const { createApp } = require("../dist/app");
const supabaseCfg = require("../dist/config/supabase");
const prismaCfg = require("../dist/config/prisma");

const INST_1 = "10000000-0000-4000-8000-000000000001";
const INST_2 = "10000000-0000-4000-8000-000000000002";
const DEPT_CS = "20000000-0000-4000-8000-000000000001";
const DEPT_EE = "20000000-0000-4000-8000-000000000002";
const DIV_D1 = "30000000-0000-4000-8000-000000000001";
const DIV_D2 = "30000000-0000-4000-8000-000000000002";
const DIV_I2 = "30000000-0000-4000-8000-000000000003";

const USER_MGR_D1 = "40000000-0000-4000-8000-000000000001";
const USER_STU_D1 = "40000000-0000-4000-8000-000000000002";
const USER_ROOT = "40000000-0000-4000-8000-000000000003";

const NOW = new Date();
const FUTURE_SOON = new Date(NOW.getTime() + 24 * 60 * 60 * 1000);
const FUTURE_LATER = new Date(NOW.getTime() + 10 * 24 * 60 * 60 * 1000);
const PAST_DUE = new Date(NOW.getTime() - 2 * 24 * 60 * 60 * 1000);
const TODAY_UTC = new Date(Date.UTC(NOW.getUTCFullYear(), NOW.getUTCMonth(), NOW.getUTCDate()));
const YESTERDAY_UTC = new Date(TODAY_UTC.getTime() - 24 * 60 * 60 * 1000);

let server;
let baseUrl;
let origSupabase;
let origPrisma;
let dbMode = "populated"; // "populated" | "empty" | "error"

const users = [
  { id: USER_MGR_D1, fullName: "Mgr D1", email: "mgr@acadly.edu", accountStatus: "ACTIVE", isPlatformAdmin: false, authProviderId: "sub-mgr-d1", memberships: [{ institutionId: INST_1, role: "MANAGER" }], managerProfiles: [{ id: "mgr-1", institutionId: INST_1, scopes: [{ scopeType: "DIVISION", departmentId: DEPT_CS, divisionId: DIV_D1 }] }], studentProfiles: [] },
  { id: USER_STU_D1, fullName: "Stu D1", email: "stu@acadly.edu", accountStatus: "ACTIVE", isPlatformAdmin: false, authProviderId: "sub-stu-d1", memberships: [{ institutionId: INST_1, role: "STUDENT" }], managerProfiles: [], studentProfiles: [{ id: "stu-1", institutionId: INST_1, departmentId: DEPT_CS, divisionId: DIV_D1 }] },
  { id: USER_ROOT, fullName: "Root Admin", email: "root@acadly.io", accountStatus: "ACTIVE", isPlatformAdmin: true, authProviderId: "sub-root", memberships: [], managerProfiles: [], studentProfiles: [] },
];

const studentsData = [
  { id: "s1", institutionId: INST_1, departmentId: DEPT_CS, divisionId: DIV_D1, status: "ACTIVE" },
  { id: "s2", institutionId: INST_1, departmentId: DEPT_CS, divisionId: DIV_D1, status: "ACTIVE" },
  { id: "s3", institutionId: INST_1, departmentId: DEPT_CS, divisionId: DIV_D1, status: "PENDING" },
  { id: "s4", institutionId: INST_1, departmentId: DEPT_CS, divisionId: DIV_D2, status: "ACTIVE" },
  { id: "s5", institutionId: INST_2, departmentId: DEPT_EE, divisionId: DIV_I2, status: "ACTIVE" },
];

const assignmentsData = [
  { id: "a-overdue", institutionId: INST_1, title: "Overdue Task", taskType: "ASSIGNMENT", status: "PUBLISHED", archivedAt: null, dueDate: PAST_DUE, subject: { id: "sub1", name: "DBMS", code: "CS301" }, divisions: [{ institutionId: INST_1, divisionId: DIV_D1, division: { id: DIV_D1, name: "D1", departmentId: DEPT_CS } }, { institutionId: INST_1, divisionId: DIV_D2, division: { id: DIV_D2, name: "D2", departmentId: DEPT_CS } }] },
  { id: "a-soon", institutionId: INST_1, title: "Soon Lab", taskType: "LAB", status: "PUBLISHED", archivedAt: null, dueDate: FUTURE_SOON, subject: { id: "sub1", name: "DBMS", code: "CS301" }, divisions: [{ institutionId: INST_1, divisionId: DIV_D1, division: { id: DIV_D1, name: "D1", departmentId: DEPT_CS } }] },
  { id: "a-later", institutionId: INST_1, title: "Later Project", taskType: "PROJECT", status: "PUBLISHED", archivedAt: null, dueDate: FUTURE_LATER, subject: { id: "sub2", name: "OS", code: "CS302" }, divisions: [{ institutionId: INST_1, divisionId: DIV_D1, division: { id: DIV_D1, name: "D1", departmentId: DEPT_CS } }] },
  { id: "a-draft", institutionId: INST_1, title: "Draft Hidden", taskType: "ASSIGNMENT", status: "DRAFT", archivedAt: null, dueDate: FUTURE_SOON, subject: { id: "sub1", name: "DBMS", code: "CS301" }, divisions: [{ institutionId: INST_1, divisionId: DIV_D1, division: { id: DIV_D1, name: "D1", departmentId: DEPT_CS } }] },
  { id: "a-d2", institutionId: INST_1, title: "D2 Only", taskType: "ASSIGNMENT", status: "PUBLISHED", archivedAt: null, dueDate: FUTURE_SOON, subject: { id: "sub1", name: "DBMS", code: "CS301" }, divisions: [{ institutionId: INST_1, divisionId: DIV_D2, division: { id: DIV_D2, name: "D2", departmentId: DEPT_CS } }] },
  { id: "a-inst2", institutionId: INST_2, title: "Inst 2 Task", taskType: "ASSIGNMENT", status: "PUBLISHED", archivedAt: null, dueDate: FUTURE_SOON, subject: { id: "sub3", name: "Circuits", code: "EE101" }, divisions: [{ institutionId: INST_2, divisionId: DIV_I2, division: { id: DIV_I2, name: "D1", departmentId: DEPT_EE } }] },
];

const completionsData = [
  { id: "c1", assignmentId: "a-overdue", studentId: "s1", status: "PENDING" },
  { id: "c2", assignmentId: "a-overdue", studentId: "s2", status: "COMPLETED" },
  { id: "c3", assignmentId: "a-soon", studentId: "s1", status: "PENDING" },
  { id: "c4", assignmentId: "a-soon", studentId: "s3", status: "PENDING" }, // PENDING student -> excluded!
  { id: "c5", assignmentId: "a-draft", studentId: "s1", status: "PENDING" }, // DRAFT assignment -> excluded!
  { id: "c6", assignmentId: "a-overdue", studentId: "s4", status: "PENDING" }, // D2 student -> excluded for D1 mgr!
  { id: "c7", assignmentId: "a-inst2", studentId: "s5", status: "PENDING" }, // Inst 2 -> excluded!
];

const examsData = [
  { id: "e1", institutionId: INST_1, divisionId: DIV_D1, isArchived: false, examDate: TODAY_UTC },
  { id: "e2", institutionId: INST_1, divisionId: DIV_D1, isArchived: false, examDate: YESTERDAY_UTC },
  { id: "e3", institutionId: INST_1, divisionId: DIV_D1, isArchived: true, examDate: FUTURE_SOON },
  { id: "e4", institutionId: INST_1, divisionId: DIV_D2, isArchived: false, examDate: FUTURE_SOON },
  { id: "e5", institutionId: INST_2, divisionId: DIV_I2, isArchived: false, examDate: FUTURE_SOON },
];

const announcementsData = [
  { id: "n1", institutionId: INST_1, scope: "INSTITUTION", departmentId: null, divisionId: null, status: "PUBLISHED", expiresAt: null, publishedAt: NOW, createdAt: NOW, title: "Inst Notice", content: "Welcome to the semester.", institution: { code: "ACAD" }, department: null, division: null },
  { id: "n2", institutionId: INST_1, scope: "DIVISION", departmentId: DEPT_CS, divisionId: DIV_D1, status: "PUBLISHED", expiresAt: FUTURE_LATER, publishedAt: new Date(NOW.getTime() - 1000), createdAt: NOW, title: "D1 Notice", content: "D1 room changed.", institution: { code: "ACAD" }, department: { code: "CS" }, division: { name: "D1", department: { code: "CS" } } },
  { id: "n3", institutionId: INST_1, scope: "DIVISION", departmentId: DEPT_CS, divisionId: DIV_D2, status: "PUBLISHED", expiresAt: null, publishedAt: NOW, createdAt: NOW, title: "D2 Hidden", content: "D2 only.", institution: { code: "ACAD" }, department: { code: "CS" }, division: { name: "D2", department: { code: "CS" } } },
  { id: "n4", institutionId: INST_1, scope: "INSTITUTION", departmentId: null, divisionId: null, status: "DRAFT", expiresAt: null, publishedAt: null, createdAt: NOW, title: "Draft Hidden", content: "Not published.", institution: { code: "ACAD" }, department: null, division: null },
  { id: "n5", institutionId: INST_1, scope: "INSTITUTION", departmentId: null, divisionId: null, status: "PUBLISHED", expiresAt: PAST_DUE, publishedAt: PAST_DUE, createdAt: PAST_DUE, title: "Expired Hidden", content: "Old.", institution: { code: "ACAD" }, department: null, division: null },
  { id: "n6", institutionId: INST_2, scope: "INSTITUTION", departmentId: null, divisionId: null, status: "PUBLISHED", expiresAt: null, publishedAt: NOW, createdAt: NOW, title: "Inst 2 Hidden", content: "Other inst.", institution: { code: "OTHER" }, department: null, division: null },
];

function matchSimple(row, where) {
  if (!where || Object.keys(where).length === 0) return true;
  if (where.OR && !where.OR.some((clause) => matchSimple(row, clause))) return false;
  if (where.AND && !where.AND.every((clause) => matchSimple(row, clause))) return false;
  for (const [k, v] of Object.entries(where)) {
    if (k === "OR" || k === "AND") continue;
    if (v && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date)) {
      if ("gte" in v && !(row[k] >= v.gte)) return false;
      if ("lt" in v && !(row[k] < v.lt)) return false;
      if ("gt" in v && !(row[k] > v.gt)) return false;
      if ("in" in v && !v.in.includes(row[k])) return false;
    } else if (row[k] !== v) {
      return false;
    }
  }
  return true;
}

function makePrisma() {
  const S = () => (dbMode === "empty" ? [] : studentsData);
  const A = () => (dbMode === "empty" ? [] : assignmentsData);
  const C = () => (dbMode === "empty" ? [] : completionsData);
  const E = () => (dbMode === "empty" ? [] : examsData);
  const N = () => (dbMode === "empty" ? [] : announcementsData);

  const matchStudentWhere = (s, w) => {
    if (!w) return true;
    if (w.status && s.status !== w.status) return false;
    if (w.OR) return w.OR.some((c) => matchSimple(s, c));
    return true;
  };

  const matchAssignmentDiv = (ad, w) => {
    if (!w || Object.keys(w).length === 0) return true;
    if (w.OR) return w.OR.some((c) => matchAssignmentDiv(ad, c));
    if (w.institutionId && ad.institutionId !== w.institutionId) return false;
    if (w.divisionId && ad.divisionId !== w.divisionId) return false;
    if (w.division?.departmentId && ad.division.departmentId !== w.division.departmentId) return false;
    return true;
  };

  const matchAssignment = (a, w) => {
    if (w.status && a.status !== w.status) return false;
    if ("archivedAt" in w && a.archivedAt !== w.archivedAt) return false;
    if (w.dueDate?.gte && !(a.dueDate >= w.dueDate.gte)) return false;
    if (w.dueDate?.lt && !(a.dueDate < w.dueDate.lt)) return false;
    if (w.divisions?.some) {
      if (!a.divisions.some((ad) => matchAssignmentDiv(ad, w.divisions.some))) return false;
    }
    return true;
  };

  return {
    user: {
      findUnique: async ({ where }) => users.find((u) => u.authProviderId === where.authProviderId) || null,
      update: async ({ where }) => users.find((u) => u.id === where.id),
    },
    institution: {
      count: async () => (dbMode === "empty" ? 0 : 2),
    },
    division: {
      count: async ({ where }) => {
        if (dbMode === "error") throw new prismaCfg.DatabaseConnectionError("Cannot reach PostgreSQL server.", "P1001", "localhost:5432/acadly");
        if (dbMode === "empty") return 0;
        const allDivs = [
          { id: DIV_D1, institutionId: INST_1, departmentId: DEPT_CS, isActive: true },
          { id: DIV_D2, institutionId: INST_1, departmentId: DEPT_CS, isActive: true },
          { id: DIV_I2, institutionId: INST_2, departmentId: DEPT_EE, isActive: true },
        ];
        return allDivs.filter((d) => matchSimple(d, where)).length;
      },
    },
    student: {
      count: async ({ where }) => {
        if (dbMode === "error") throw new prismaCfg.DatabaseConnectionError("Cannot reach PostgreSQL server.", "P1001", "localhost:5432/acadly");
        return S().filter((s) => matchStudentWhere(s, where)).length;
      },
    },
    assignment: {
      count: async ({ where }) => A().filter((a) => matchAssignment(a, where)).length,
      findMany: async ({ where, orderBy, take }) => {
        const filtered = A()
          .filter((a) => matchAssignment(a, where))
          .sort((a, b) => (orderBy.dueDate === "asc" ? a.dueDate - b.dueDate : b.dueDate - a.dueDate))
          .slice(0, take);
        return filtered.map((a) => ({
          ...a,
          divisions: a.divisions
            .filter((ad) => matchAssignmentDiv(ad, where.divisions.some))
            .map((ad) => ({
              division: { id: ad.division.id, name: ad.division.name },
            })),
        }));
      },
    },
    assignmentCompletion: {
      count: async ({ where }) =>
        C().filter((c) => {
          if (c.status !== where.status) return false;
          const a = A().find((x) => x.id === c.assignmentId);
          const s = S().find((x) => x.id === c.studentId);
          return a && s && matchAssignment(a, where.assignment) && matchStudentWhere(s, where.student);
        }).length,
      groupBy: async ({ where }) => {
        const map = new Map();
        for (const c of C()) {
          if (!where.assignmentId.in.includes(c.assignmentId)) continue;
          if (c.status !== where.status) continue;
          const s = S().find((x) => x.id === c.studentId);
          if (!s || !matchStudentWhere(s, where.student)) continue;
          map.set(c.assignmentId, (map.get(c.assignmentId) || 0) + 1);
        }
        return Array.from(map.entries()).map(([assignmentId, count]) => ({
          assignmentId,
          _count: { _all: count },
        }));
      },
    },
    examination: {
      count: async ({ where }) => E().filter((e) => matchSimple(e, where)).length,
    },
    announcement: {
      findMany: async ({ where, take }) =>
        N()
          .filter((n) => {
            if (n.status !== where.status) return false;
            const notExpired = n.expiresAt === null || n.expiresAt > NOW;
            if (!notExpired) return false;
            return where.AND.every((clause) => matchSimple(n, clause));
          })
          .sort((a, b) => (b.publishedAt || b.createdAt) - (a.publishedAt || a.createdAt))
          .slice(0, take),
    },
  };
}

const tokens = {
  "tok-mgr-d1": { id: "sub-mgr-d1", email: "mgr@acadly.edu", email_confirmed_at: "2026-01-01", app_metadata: { provider: "google" } },
  "tok-stu-d1": { id: "sub-stu-d1", email: "stu@acadly.edu", email_confirmed_at: "2026-01-01", app_metadata: { provider: "google" } },
  "tok-root": { id: "sub-root", email: "root@acadly.io", email_confirmed_at: "2026-01-01", app_metadata: { provider: "google" } },
};

describe("Manager Dashboard API Integration", () => {
  before(async () => {
    origSupabase = supabaseCfg.getSupabaseAuthClient;
    origPrisma = prismaCfg.getPrismaClient;

    supabaseCfg.getSupabaseAuthClient = () => ({
      auth: {
        getUser: async (tok) =>
          tokens[tok]
            ? { data: { user: tokens[tok] }, error: null }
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

  it("rejects unauthenticated and student access", async () => {
    const r1 = await fetch(`${baseUrl}/api/dashboard/manager`);
    assert.equal(r1.status, 401);

    const r2 = await fetch(`${baseUrl}/api/dashboard/manager`, {
      headers: { Authorization: "Bearer tok-stu-d1" },
    });
    assert.equal(r2.status, 403);
  });

  it("returns exact scoped statistics, upcoming/overdue deadlines, and permitted announcements", async () => {
    dbMode = "populated";
    // Pass spoofed query params to prove backend ignores client-supplied scope IDs.
    const r = await fetch(
      `${baseUrl}/api/dashboard/manager?institutionId=${INST_2}&divisionId=${DIV_D2}`,
      { headers: { Authorization: "Bearer tok-mgr-d1" } }
    );
    assert.equal(r.status, 200);
    const { data } = await r.json();

    assert.deepEqual(data.stats, {
      totalStudents: 2,
      activeAssignments: 3,
      pendingCompletions: 2,
      upcomingExaminations: 1,
    });

    assert.equal(data.deadlines.overdue.length, 1);
    assert.equal(data.deadlines.overdue[0].id, "a-overdue");
    assert.equal(data.deadlines.overdue[0].status, "Overdue");
    assert.equal(data.deadlines.overdue[0].pendingCompletions, 1);
    // Must only include permitted division D1 (never leak D2)
    assert.deepEqual(data.deadlines.overdue[0].divisions, [{ id: DIV_D1, name: "D1" }]);

    assert.equal(data.deadlines.upcoming.length, 2);
    assert.equal(data.deadlines.upcoming[0].id, "a-soon");
    assert.equal(data.deadlines.upcoming[0].status, "Due Soon");
    assert.equal(data.deadlines.upcoming[0].pendingCompletions, 1);
    assert.equal(data.deadlines.upcoming[1].id, "a-later");
    assert.equal(data.deadlines.upcoming[1].status, "Scheduled");

    // Announcements: only Inst 1 institution-wide + D1 (excludes D2, DRAFT, expired, Inst 2)
    assert.deepEqual(
      data.announcements.map((n) => n.id).sort(),
      ["n1", "n2"]
    );
    assert.equal(data.overview.activeDivisions, 1);
  });

  it("handles empty database cleanly", async () => {
    dbMode = "empty";
    const r = await fetch(`${baseUrl}/api/dashboard/manager`, {
      headers: { Authorization: "Bearer tok-mgr-d1" },
    });
    assert.equal(r.status, 200);
    const { data } = await r.json();
    assert.deepEqual(data.stats, {
      totalStudents: 0,
      activeAssignments: 0,
      pendingCompletions: 0,
      upcomingExaminations: 0,
    });
    assert.equal(data.deadlines.upcoming.length, 0);
    assert.equal(data.deadlines.overdue.length, 0);
    assert.equal(data.announcements.length, 0);
  });

  it("allows Platform Super Admin across institutions", async () => {
    dbMode = "populated";
    const r = await fetch(`${baseUrl}/api/dashboard/manager`, {
      headers: { Authorization: "Bearer tok-root" },
    });
    assert.equal(r.status, 200);
    const { data } = await r.json();
    assert.equal(data.stats.totalStudents, 4);
    assert.equal(data.stats.activeAssignments, 5);
    assert.equal(data.overview.scopeLabel, "Platform-wide");
  });

  it("handles database failures gracefully with 503", async () => {
    dbMode = "error";
    const r = await fetch(`${baseUrl}/api/dashboard/manager`, {
      headers: { Authorization: "Bearer tok-mgr-d1" },
    });
    assert.equal(r.status, 503);
    assert.equal((await r.json()).error.code, "P1001");
  });
});
