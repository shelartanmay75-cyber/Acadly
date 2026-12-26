const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");

const { createApp } = require("../dist/app");
const { PERMISSIONS } = require("../dist/config/permissions");
const supabaseCfg = require("../dist/config/supabase");
const prismaCfg = require("../dist/config/prisma");
const authz = require("../dist/services/authorization.service");

const INST_1 = "10000000-0000-4000-8000-000000000001";
const INST_2 = "10000000-0000-4000-8000-000000000002";
const DEPT_CS = "20000000-0000-4000-8000-000000000001";
const DEPT_EE = "20000000-0000-4000-8000-000000000002";
const DIV_D1 = "30000000-0000-4000-8000-000000000001";
const DIV_D2 = "30000000-0000-4000-8000-000000000002";
const DIV_INST2 = "30000000-0000-4000-8000-000000000003";

const USER_ROOT = "40000000-0000-4000-8000-000000000001";
const USER_INST_ADMIN = "40000000-0000-4000-8000-000000000002";
const USER_MGR_D1 = "40000000-0000-4000-8000-000000000003";
const USER_SUSPENDED = "40000000-0000-4000-8000-000000000004";
const USER_UNVERIFIED = "40000000-0000-4000-8000-000000000005";

let server;
let baseUrl;
let store;
let origSupabase;
let origPrisma;

function resetStore() {
  store = {
    institutions: [
      { id: INST_1, code: "ACAD", name: "Acadly College", status: "ACTIVE", emailDomain: "acadly.edu" },
      { id: INST_2, code: "OTHER", name: "Other College", status: "ACTIVE", emailDomain: "other.edu" },
    ],
    departments: [
      { id: DEPT_CS, institutionId: INST_1, code: "CS", name: "Computer Science", isActive: true },
      { id: DEPT_EE, institutionId: INST_1, code: "EE", name: "Electrical", isActive: true },
    ],
    divisions: [
      { id: DIV_D1, institutionId: INST_1, departmentId: DEPT_CS, name: "D1", academicYear: "2026-2027", isActive: true },
      { id: DIV_D2, institutionId: INST_1, departmentId: DEPT_CS, name: "D2", academicYear: "2026-2027", isActive: true },
      { id: DIV_INST2, institutionId: INST_2, departmentId: DEPT_EE, name: "D1", academicYear: "2026-2027", isActive: true },
    ],
    users: [
      { id: USER_ROOT, fullName: "Platform Root", email: "root@acadly.io", avatarUrl: null, accountStatus: "ACTIVE", isPlatformAdmin: true, authProvider: "GOOGLE", authProviderId: "sub-root" },
      { id: USER_INST_ADMIN, fullName: "Inst Admin", email: "admin@acadly.edu", avatarUrl: null, accountStatus: "ACTIVE", isPlatformAdmin: false, authProvider: "GOOGLE", authProviderId: "sub-inst-admin" },
      { id: USER_MGR_D1, fullName: "Manager D1", email: "mgr@acadly.edu", avatarUrl: null, accountStatus: "ACTIVE", isPlatformAdmin: false, authProvider: "GOOGLE", authProviderId: "sub-mgr-d1" },
      { id: USER_SUSPENDED, fullName: "Suspended User", email: "suspended@acadly.edu", avatarUrl: null, accountStatus: "SUSPENDED", isPlatformAdmin: false, authProvider: "GOOGLE", authProviderId: "sub-suspended" },
      { id: USER_UNVERIFIED, fullName: "Unverified Reg", email: "unverified@acadly.edu", avatarUrl: null, accountStatus: "PENDING", isPlatformAdmin: false, authProvider: "GOOGLE", authProviderId: null },
    ],
    memberships: [
      { id: "m-1", userId: USER_INST_ADMIN, institutionId: INST_1, role: "SUPER_ADMIN", status: "ACTIVE" },
      { id: "m-2", userId: USER_MGR_D1, institutionId: INST_1, role: "MANAGER", status: "ACTIVE" },
      { id: "m-3", userId: USER_UNVERIFIED, institutionId: INST_1, role: "STUDENT", status: "ACTIVE" },
    ],
    managers: [
      {
        id: "mgr-1",
        userId: USER_MGR_D1,
        institutionId: INST_1,
        status: "ACTIVE",
        scopes: [{ scopeType: "DIVISION", departmentId: DEPT_CS, divisionId: DIV_D1 }],
      },
    ],
    students: [
      {
        id: "60000000-0000-4000-8000-000000000099",
        userId: USER_UNVERIFIED,
        institutionId: INST_1,
        departmentId: DEPT_CS,
        divisionId: DIV_D1,
        rollNumber: "CS099",
        enrollmentNumber: null,
        admissionYear: 2026,
        currentAcademicYear: "2026-2027",
        status: "PENDING",
        enrolledAt: null,
        createdAt: new Date(),
      },
    ],
    logs: [],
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

function makeMockPrisma() {
  const prisma = {
    institution: {
      findUnique: async ({ where }) => store.institutions.find((i) => i.id === where.id) || null,
      findMany: async ({ where }) =>
        store.institutions.filter(
          (i) => (!where?.status || i.status === where.status) && (!where?.id || where.id.in.includes(i.id))
        ),
    },
    department: {
      findFirst: async ({ where }) =>
        store.departments.find((d) => d.id === where.id && d.institutionId === where.institutionId && d.isActive) || null,
      findMany: async ({ where }) =>
        store.departments.filter((d) => where.institutionId.in.includes(d.institutionId) && d.isActive),
    },
    division: {
      findUnique: async ({ where }) => store.divisions.find((d) => d.id === where.id) || null,
      findFirst: async ({ where }) =>
        store.divisions.find(
          (d) =>
            d.id === where.id &&
            d.institutionId === where.institutionId &&
            d.departmentId === where.departmentId &&
            d.isActive
        ) || null,
      findMany: async ({ where }) =>
        store.divisions.filter((d) => where.institutionId.in.includes(d.institutionId) && d.isActive),
    },
    user: {
      findUnique: async ({ where }) => {
        const u = store.users.find(
          (x) =>
            (where.authProviderId && x.authProviderId === where.authProviderId) ||
            (where.email && x.email === where.email) ||
            (where.id && x.id === where.id)
        );
        return hydrateUser(u);
      },
      findUniqueOrThrow: async ({ where }) => hydrateUser(store.users.find((x) => x.id === where.id)),
      findMany: async ({ where }) => store.users.filter((u) => where.email.in.includes(u.email)),
      create: async ({ data }) => {
        const u = { id: crypto.randomUUID(), avatarUrl: null, isPlatformAdmin: false, ...data };
        store.users.push(u);
        return u;
      },
      update: async ({ where, data }) => {
        const u = store.users.find((x) => x.id === where.id);
        Object.assign(u, data);
        return hydrateUser(u);
      },
      updateMany: async ({ where, data }) => {
        let count = 0;
        for (const u of store.users) {
          if (u.id === where.id && u.authProviderId === where.authProviderId) {
            Object.assign(u, data);
            count++;
          }
        }
        return { count };
      },
    },
    userInstitutionRole: {
      create: async ({ data }) => {
        const row = { id: crypto.randomUUID(), ...data };
        store.memberships.push(row);
        return row;
      },
      upsert: async ({ where, create, update }) => {
        const key = where.userId_institutionId_role;
        const existing = store.memberships.find(
          (m) => m.userId === key.userId && m.institutionId === key.institutionId && m.role === key.role
        );
        if (existing) {
          Object.assign(existing, update);
          return existing;
        }
        const row = { id: crypto.randomUUID(), ...create };
        store.memberships.push(row);
        return row;
      },
    },
    student: {
      findUnique: async ({ where }) => {
        if (where.divisionId_rollNumber) {
          return (
            store.students.find(
              (s) =>
                s.divisionId === where.divisionId_rollNumber.divisionId &&
                s.rollNumber === where.divisionId_rollNumber.rollNumber
            ) || null
          );
        }
        const s = store.students.find((x) => x.id === where.id);
        if (!s) return null;
        return {
          ...s,
          user: store.users.find((u) => u.id === s.userId),
          institution: store.institutions.find((i) => i.id === s.institutionId),
          department: store.departments.find((d) => d.id === s.departmentId),
          division: store.divisions.find((d) => d.id === s.divisionId),
        };
      },
      findFirst: async ({ where }) =>
        store.students.find(
          (s) => s.institutionId === where.institutionId && s.enrollmentNumber === where.enrollmentNumber
        ) || null,
      findMany: async ({ where }) => {
        if (where?.divisionId?.in) {
          return store.students.filter((s) => where.divisionId.in.includes(s.divisionId));
        }
        if (where?.institutionId?.in && where?.enrollmentNumber?.in) {
          return store.students.filter(
            (s) =>
              where.institutionId.in.includes(s.institutionId) &&
              where.enrollmentNumber.in.includes(s.enrollmentNumber)
          );
        }
        let rows = store.students;
        if (where?.OR) {
          rows = rows.filter((s) =>
            where.OR.some(
              (c) =>
                c.institutionId === s.institutionId &&
                (!c.departmentId || c.departmentId === s.departmentId) &&
                (!c.divisionId || c.divisionId === s.divisionId)
            )
          );
        }
        return rows.map((s) => ({
          ...s,
          user: store.users.find((u) => u.id === s.userId),
          institution: store.institutions.find((i) => i.id === s.institutionId),
          department: store.departments.find((d) => d.id === s.departmentId),
          division: store.divisions.find((d) => d.id === s.divisionId),
        }));
      },
      create: async ({ data }) => {
        const s = { id: crypto.randomUUID(), enrolledAt: null, createdAt: new Date(), ...data };
        store.students.push(s);
        return s;
      },
      updateMany: async ({ where, data }) => {
        let count = 0;
        for (const s of store.students) {
          if (s.userId === where.userId && s.status === where.status) {
            Object.assign(s, data);
            count++;
          }
        }
        return { count };
      },
    },
    activityLog: {
      create: async ({ data }) => {
        store.logs.push(data);
        return data;
      },
    },
    $transaction: async (fn) => fn(prisma),
  };
  return prisma;
}

const tokenIdentities = {
  "tok-root": { id: "sub-root", email: "root@acadly.io", email_confirmed_at: "2026-01-01", app_metadata: { provider: "google" } },
  "tok-inst-admin": { id: "sub-inst-admin", email: "admin@acadly.edu", email_confirmed_at: "2026-01-01", app_metadata: { provider: "google" } },
  "tok-mgr-d1": { id: "sub-mgr-d1", email: "mgr@acadly.edu", email_confirmed_at: "2026-01-01", app_metadata: { provider: "google" } },
  "tok-stu-a": { id: "sub-stu-a", email: "aarav@acadly.edu", email_confirmed_at: "2026-01-01", app_metadata: { provider: "google" }, user_metadata: { role: "SUPER_ADMIN" } },
  "tok-stu-a-thief": { id: "sub-thief", email: "aarav@acadly.edu", email_confirmed_at: "2026-01-01", app_metadata: { provider: "google" } },
  "tok-unreg": { id: "sub-unreg", email: "outsider@gmail.com", email_confirmed_at: "2026-01-01", app_metadata: { provider: "google" } },
  "tok-suspended": { id: "sub-suspended", email: "suspended@acadly.edu", email_confirmed_at: "2026-01-01", app_metadata: { provider: "google" } },
  "tok-spoof-verified": { id: "sub-unverified", email: "unverified@acadly.edu", email_confirmed_at: null, confirmed_at: null, user_metadata: { email_verified: true }, app_metadata: { provider: "email" } },
};

describe("Acadly Phase 1 Integration Audit", () => {
  before(async () => {
    resetStore();
    origSupabase = supabaseCfg.getSupabaseAuthClient;
    origPrisma = prismaCfg.getPrismaClient;

    supabaseCfg.getSupabaseAuthClient = () => ({
      auth: {
        getUser: async (tok) => {
          if (tok === "tok-expired") {
            return { data: { user: null }, error: { message: "JWT expired", status: 401 } };
          }
          if (tokenIdentities[tok]) {
            return { data: { user: tokenIdentities[tok] }, error: null };
          }
          return { data: { user: null }, error: { message: "invalid token", status: 401 } };
        },
      },
    });
    prismaCfg.getPrismaClient = () => makeMockPrisma();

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

  it("allows public /api/health and rejects unauthenticated/invalid/expired tokens", async () => {
    const h = await fetch(`${baseUrl}/api/health`);
    assert.equal(h.status, 200);

    const noTok = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { "x-user-id": USER_ROOT, "x-role": "SUPER_ADMIN" },
    });
    assert.equal(noTok.status, 401);
    assert.equal((await noTok.json()).error.code, "MISSING_TOKEN");

    const exp = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: "Bearer tok-expired" },
    });
    assert.equal(exp.status, 401);
    assert.equal((await exp.json()).error.code, "SESSION_EXPIRED");

    const inv = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: "Bearer tok-invalid" },
    });
    assert.equal(inv.status, 401);
    assert.equal((await inv.json()).error.code, "INVALID_TOKEN");

    const susp = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: "Bearer tok-suspended" },
    });
    assert.equal(susp.status, 403);
    assert.equal((await susp.json()).error.code, "ACCOUNT_INACTIVE");
  });

  it("rejects spoofed user_metadata.email_verified during account linking", async () => {
    const r = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: "Bearer tok-spoof-verified" },
    });
    assert.equal(r.status, 403);
    assert.equal((await r.json()).error.code, "EMAIL_UNVERIFIED");
  });

  it("validates CSV structure, rejects spoofed non-.csv uploads, duplicates, and out-of-scope rows", async () => {
    // Missing columns
    let r = await fetch(`${baseUrl}/api/students/import`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-d1", "Content-Type": "text/csv" },
      body: "full_name,email\nAarav,aarav@acadly.edu",
    });
    assert.equal(r.status, 400);
    assert.equal((await r.json()).error.code, "MISSING_CSV_COLUMNS");

    // Spoofed extension (.exe with text/csv MIME)
    const badForm = new FormData();
    badForm.append("file", new Blob(["x,y"], { type: "text/csv" }), "payload.exe");
    r = await fetch(`${baseUrl}/api/students/import`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-d1" },
      body: badForm,
    });
    assert.equal(r.status, 400);
    assert.equal((await r.json()).error.code, "INVALID_UPLOAD");

    // Valid D1 + duplicate email + duplicate roll + invalid email + wrong domain + out-of-scope D2
    const csv = [
      "full_name,email,roll_number,department,division,academic_year,enrollment_number,admission_year",
      "Aarav Sharma,aarav@acadly.edu,CS001,CS,D1,2026-2027,ENR001,2026",
      "Dup Email,aarav@acadly.edu,CS002,CS,D1,2026-2027,ENR002,2026",
      "Dup Roll,other@acadly.edu,CS001,CS,D1,2026-2027,ENR003,2026",
      "Bad Email,invalid,CS003,CS,D1,2026-2027,,2026",
      "Bad Domain,bob@gmail.com,CS004,CS,D1,2026-2027,,2026",
      "Out Scope D2,d2@acadly.edu,CS005,CS,D2,2026-2027,,2026",
    ].join("\n");

    r = await fetch(`${baseUrl}/api/students/import`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-d1", "Content-Type": "text/csv" },
      body: csv,
    });
    assert.equal(r.status, 200);
    const imp = (await r.json()).data;
    assert.equal(imp.summary.importedCount, 1);
    assert.equal(imp.summary.rejectedCount, 5);
  });

  it("links approved student atomically, blocks claim hijacking, and blocks unregistered Google login", async () => {
    // Approved student signs in -> linked & promoted to ACTIVE
    let r = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: "Bearer tok-stu-a" },
    });
    assert.equal(r.status, 200);
    const me = (await r.json()).data.user;
    assert.equal(me.accountStatus, "ACTIVE");
    assert.equal("role" in me, false);
    assert.equal("isPlatformAdmin" in me, false);

    // Different UID attempting to claim same email registration -> 403
    r = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: "Bearer tok-stu-a-thief" },
    });
    assert.equal(r.status, 403);
    assert.equal((await r.json()).error.code, "ACCOUNT_LINK_CONFLICT");

    // Unregistered Google login -> 403
    r = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: "Bearer tok-unreg" },
    });
    assert.equal(r.status, 403);
    assert.equal((await r.json()).error.code, "UNREGISTERED_ACCOUNT");
  });

  it("enforces RBAC, IDOR, division/institution isolation, and role-assignment governance", async () => {
    const aaravStudent = store.students.find((s) => s.rollNumber === "CS001");
    assert.ok(aaravStudent);

    // Student can read own profile, blocked from other student & manager routes
    let r = await fetch(`${baseUrl}/api/students/${aaravStudent.id}`, {
      headers: { Authorization: "Bearer tok-stu-a" },
    });
    assert.equal(r.status, 200);

    r = await fetch(`${baseUrl}/api/students/60000000-0000-4000-8000-000000000099`, {
      headers: { Authorization: "Bearer tok-stu-a" },
    });
    assert.equal(r.status, 403);

    r = await fetch(`${baseUrl}/api/students`, {
      headers: { Authorization: "Bearer tok-stu-a" },
    });
    assert.equal(r.status, 403);

    // Manager D1 cannot access Institution 2 or pre-register into D2
    r = await fetch(`${baseUrl}/api/students?institutionId=${INST_2}`, {
      headers: { Authorization: "Bearer tok-mgr-d1" },
    });
    assert.equal(r.status, 403);

    r = await fetch(`${baseUrl}/api/students/pre-register`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-d1", "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Blocked D2",
        email: "blocked@acadly.edu",
        rollNumber: "CS200",
        institutionId: INST_1,
        departmentId: DEPT_CS,
        divisionId: DIV_D2,
        academicYear: "2026-2027",
      }),
    });
    assert.equal(r.status, 403);

    // Role governance: self-promotion, invalid role, suspended target, inst-admin limits
    r = await fetch(`${baseUrl}/api/roles/assign`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-inst-admin", "Content-Type": "application/json" },
      body: JSON.stringify({ userId: USER_INST_ADMIN, institutionId: INST_1, role: "MANAGER" }),
    });
    assert.equal(r.status, 403);
    assert.equal((await r.json()).error.code, "SELF_ROLE_MODIFICATION_FORBIDDEN");

    r = await fetch(`${baseUrl}/api/roles/assign`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-root", "Content-Type": "application/json" },
      body: JSON.stringify({ userId: USER_MGR_D1, institutionId: INST_1, role: "INVALID" }),
    });
    assert.equal(r.status, 400);

    r = await fetch(`${baseUrl}/api/roles/assign`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-root", "Content-Type": "application/json" },
      body: JSON.stringify({ userId: USER_SUSPENDED, institutionId: INST_1, role: "MANAGER" }),
    });
    assert.equal(r.status, 400);
    assert.equal((await r.json()).error.code, "ACCOUNT_INACTIVE");

    r = await fetch(`${baseUrl}/api/roles/assign`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-inst-admin", "Content-Type": "application/json" },
      body: JSON.stringify({ userId: USER_MGR_D1, institutionId: INST_1, role: "SUPER_ADMIN" }),
    });
    assert.equal(r.status, 403);

    r = await fetch(`${baseUrl}/api/roles/assign`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-root", "Content-Type": "application/json" },
      body: JSON.stringify({ userId: USER_MGR_D1, institutionId: INST_2, role: "MANAGER" }),
    });
    assert.equal(r.status, 200);

    // Centralised permission matrix sanity check
    const rootAuth = { userId: USER_ROOT, isPlatformAdmin: true, institutionRoles: [], managerProfiles: [], studentProfiles: [] };
    assert.equal(authz.hasPermission(rootAuth, PERMISSIONS.PLATFORM_SETTINGS_MANAGE), true);
  });
});
