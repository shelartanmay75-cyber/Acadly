const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");

const { createApp } = require("../dist/app");
const supabaseCfg = require("../dist/config/supabase");
const prismaCfg = require("../dist/config/prisma");

const INST_1 = "10000000-0000-4000-8000-000000000001";
const DEPT_CS = "20000000-0000-4000-8000-000000000001";
const DEPT_EE = "20000000-0000-4000-8000-000000000002";
const DIV_CS_A = "30000000-0000-4000-8000-000000000001";
const DIV_CS_B = "30000000-0000-4000-8000-000000000002";
const DIV_EE_A = "30000000-0000-4000-8000-000000000003";
const SUB_CS = "70000000-0000-4000-8000-000000000001";

const USER_MGR_A = "40000000-0000-4000-8000-000000000001";
const USER_STU_A = "40000000-0000-4000-8000-000000000002";
const MGR_A_ID = "50000000-0000-4000-8000-000000000001";

const FUTURE = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
const PAST = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();

let server;
let baseUrl;
let origSupabase;
let origPrisma;
let store;

function resetStore() {
  store = {
    subjects: [
      { id: SUB_CS, institutionId: INST_1, departmentId: DEPT_CS, code: "CS301", name: "DBMS", isActive: true },
    ],
    divisions: [
      { id: DIV_CS_A, institutionId: INST_1, departmentId: DEPT_CS, name: "A", isActive: true },
      { id: DIV_CS_B, institutionId: INST_1, departmentId: DEPT_CS, name: "B", isActive: true },
      { id: DIV_EE_A, institutionId: INST_1, departmentId: DEPT_EE, name: "A", isActive: true },
    ],
    assignments: [],
    assignmentDivisions: [],
    completions: [],
    logs: [],
    users: [
      { id: USER_MGR_A, fullName: "Mgr A", email: "mgr@acadly.edu", accountStatus: "ACTIVE", isPlatformAdmin: false, authProviderId: "sub-mgr-a", memberships: [{ institutionId: INST_1, role: "MANAGER" }], managerProfiles: [{ id: MGR_A_ID, institutionId: INST_1, scopes: [{ scopeType: "DIVISION", departmentId: DEPT_CS, divisionId: DIV_CS_A }] }], studentProfiles: [] },
      { id: USER_STU_A, fullName: "Stu A", email: "stu@acadly.edu", accountStatus: "ACTIVE", isPlatformAdmin: false, authProviderId: "sub-stu-a", memberships: [{ institutionId: INST_1, role: "STUDENT" }], managerProfiles: [], studentProfiles: [{ id: "stu-1", institutionId: INST_1, departmentId: DEPT_CS, divisionId: DIV_CS_A }] },
    ],
  };
}

function makePrisma() {
  const p = {
    user: {
      findUnique: async ({ where }) => store.users.find((u) => u.authProviderId === where.authProviderId) || null,
      update: async ({ where }) => store.users.find((u) => u.id === where.id),
    },
    subject: {
      findFirst: async ({ where }) => store.subjects.find((s) => s.id === where.id && s.isActive) || null,
    },
    division: {
      findMany: async ({ where }) => store.divisions.filter((d) => where.id.in.includes(d.id) && d.isActive),
    },
    resource: {
      findMany: async () => [],
    },
    assignment: {
      create: async ({ data }) => {
        const row = { id: crypto.randomUUID(), archivedAt: null, createdAt: new Date(), ...data };
        store.assignments.push(row);
        return { ...row, subject: store.subjects.find((s) => s.id === row.subjectId) };
      },
      findUnique: async ({ where }) => {
        const a = store.assignments.find((x) => x.id === where.id);
        if (!a) return null;
        return {
          ...a,
          subject: store.subjects.find((s) => s.id === a.subjectId),
          divisions: store.assignmentDivisions
            .filter((ad) => ad.assignmentId === a.id)
            .map((ad) => ({
              divisionId: ad.divisionId,
              division: store.divisions.find((d) => d.id === ad.divisionId),
            })),
          _count: {
            attachments: 0,
            completions: store.completions.filter((c) => c.assignmentId === a.id).length,
          },
        };
      },
      update: async ({ where, data }) => {
        const a = store.assignments.find((x) => x.id === where.id);
        Object.assign(a, data);
        return {
          ...a,
          subject: store.subjects.find((s) => s.id === a.subjectId),
          _count: {
            attachments: 0,
            completions: store.completions.filter((c) => c.assignmentId === a.id).length,
          },
        };
      },
      delete: async ({ where }) => {
        store.assignments = store.assignments.filter((x) => x.id !== where.id);
      },
      count: async ({ where }) => {
        return store.assignments.filter((a) => {
          if (where.status && a.status !== where.status) return false;
          if ("archivedAt" in where && a.archivedAt !== where.archivedAt) return false;
          const ads = store.assignmentDivisions.filter((ad) => ad.assignmentId === a.id);
          if (where.divisions?.some?.OR) {
            return ads.some((ad) =>
              where.divisions.some.OR.some((c) => c.institutionId === ad.institutionId && c.divisionId === ad.divisionId)
            );
          }
          return ads.length > 0;
        }).length;
      },
      findMany: async ({ where }) => {
        return store.assignments
          .filter((a) => {
            if (where.status && a.status !== where.status) return false;
            if ("archivedAt" in where && a.archivedAt !== where.archivedAt) return false;
            const ads = store.assignmentDivisions.filter((ad) => ad.assignmentId === a.id);
            if (where.divisions?.some?.OR) {
              return ads.some((ad) =>
                where.divisions.some.OR.some((c) => c.institutionId === ad.institutionId && c.divisionId === ad.divisionId)
              );
            }
            return ads.length > 0;
          })
          .map((a) => ({
            ...a,
            subject: store.subjects.find((s) => s.id === a.subjectId),
            divisions: store.assignmentDivisions
              .filter((ad) => ad.assignmentId === a.id)
              .map((ad) => ({ division: store.divisions.find((d) => d.id === ad.divisionId) })),
            _count: {
              attachments: 0,
              completions: store.completions.filter((c) => c.assignmentId === a.id).length,
            },
          }));
      },
    },
    assignmentDivision: {
      createMany: async ({ data }) => {
        store.assignmentDivisions.push(...data);
        return { count: data.length };
      },
      deleteMany: async ({ where }) => {
        store.assignmentDivisions = store.assignmentDivisions.filter(
          (ad) =>
            !(
              ad.assignmentId === where.assignmentId &&
              (!where.divisionId?.in || where.divisionId.in.includes(ad.divisionId))
            )
        );
        return { count: 1 };
      },
    },
    assignmentAttachment: {
      createMany: async ({ data }) => ({ count: data.length }),
      deleteMany: async () => ({ count: 0 }),
    },
    activityLog: {
      create: async ({ data }) => { store.logs.push(data); return data; },
    },
    $transaction: async (fn) => fn(p),
  };
  return p;
}

const tokens = {
  "tok-mgr-a": { id: "sub-mgr-a", email: "mgr@acadly.edu", email_confirmed_at: "2026-01-01", app_metadata: { provider: "google" } },
  "tok-stu-a": { id: "sub-stu-a", email: "stu@acadly.edu", email_confirmed_at: "2026-01-01", app_metadata: { provider: "google" } },
};

describe("Assignment Creation & Publishing API (Prompt 6)", () => {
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

  it("rejects invalid payloads, mismatched department/division, out-of-scope divisions, and past due dates on publish", async () => {
    // Missing title / invalid fields -> 400
    let r = await fetch(`${baseUrl}/api/assignments`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-a", "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Hi", subjectId: SUB_CS, divisionIds: [DIV_CS_A], dueDate: FUTURE }),
    });
    assert.equal(r.status, 400);

    // Subject CS paired with EE division -> 400 SCOPE_MISMATCH
    r = await fetch(`${baseUrl}/api/assignments`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-a", "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Cross Dept", subjectId: SUB_CS, divisionIds: [DIV_EE_A], dueDate: FUTURE }),
    });
    assert.equal(r.status, 400);

    // Manager A targeting unassigned Division B -> 403
    r = await fetch(`${baseUrl}/api/assignments`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-a", "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Out of Scope", subjectId: SUB_CS, divisionIds: [DIV_CS_B], dueDate: FUTURE }),
    });
    assert.equal(r.status, 403);

    // Publishing with past dueDate -> 400
    r = await fetch(`${baseUrl}/api/assignments`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-a", "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Past Due", subjectId: SUB_CS, divisionIds: [DIV_CS_A], dueDate: PAST, status: "PUBLISHED" }),
    });
    assert.equal(r.status, 400);
  });

  it("blocks students from creating, publishing, or requesting DRAFT assignments", async () => {
    let r = await fetch(`${baseUrl}/api/assignments`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-stu-a", "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Student Hack", subjectId: SUB_CS, divisionIds: [DIV_CS_A], dueDate: FUTURE }),
    });
    assert.equal(r.status, 403);

    r = await fetch(`${baseUrl}/api/assignments?status=DRAFT`, {
      headers: { Authorization: "Bearer tok-stu-a" },
    });
    assert.equal(r.status, 403);
  });

  it("creates draft (hidden from students), publishes cleanly, and uses server-derived managerId", async () => {
    // Create DRAFT (even passing spoofed createdByManagerId is ignored!)
    let r = await fetch(`${baseUrl}/api/assignments`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-a", "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "ER Modeling Task",
        description: "Draw normalized ER schema.",
        taskType: "LAB",
        subjectId: SUB_CS,
        divisionIds: [DIV_CS_A],
        dueDate: FUTURE,
        status: "DRAFT",
        createdByManagerId: "99999999-9999-4999-8999-999999999999",
      }),
    });
    assert.equal(r.status, 201);
    const draft = (await r.json()).data.assignment;
    assert.equal(draft.status, "DRAFT");
    assert.equal(store.assignments[0].createdByManagerId, MGR_A_ID);

    // Student list MUST NOT contain draft
    r = await fetch(`${baseUrl}/api/assignments`, {
      headers: { Authorization: "Bearer tok-stu-a" },
    });
    assert.equal(r.status, 200);
    assert.equal((await r.json()).data.assignments.length, 0);

    // Student cannot publish draft -> 403
    r = await fetch(`${baseUrl}/api/assignments/${draft.id}/publish`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-stu-a" },
    });
    assert.equal(r.status, 403);

    // Manager publishes draft -> 200
    r = await fetch(`${baseUrl}/api/assignments/${draft.id}/publish`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-a" },
    });
    assert.equal(r.status, 200);
    const pub = (await r.json()).data.assignment;
    assert.equal(pub.status, "PUBLISHED");
    assert.ok(pub.publishedAt);

    // Re-publishing an already published assignment -> 400
    r = await fetch(`${baseUrl}/api/assignments/${draft.id}/publish`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-a" },
    });
    assert.equal(r.status, 400);

    // Student NOW sees published assignment!
    r = await fetch(`${baseUrl}/api/assignments`, {
      headers: { Authorization: "Bearer tok-stu-a" },
    });
    assert.equal(r.status, 200);
    const stuList = (await r.json()).data.assignments;
    assert.equal(stuList.length, 1);
    assert.equal(stuList[0].id, draft.id);
    assert.equal(store.logs.length, 2);
  });

  it("supports editing, deadline updates with audit logs, archiving with preserved history, and deletion safeguards (Prompt 7)", async () => {
    const active = store.assignments[0];
    assert.ok(active);

    // Seed a student completion record on active assignment
    store.completions.push({ id: "cmp-1", assignmentId: active.id, studentId: "stu-1", status: "COMPLETED" });

    // Student CANNOT edit, update deadline, archive, or delete -> 403
    for (const [method, suffix, body] of [
      ["PATCH", "", { title: "Hack" }],
      ["PATCH", "/deadline", { dueDate: FUTURE }],
      ["POST", "/archive", undefined],
      ["DELETE", "", undefined],
    ]) {
      const r = await fetch(`${baseUrl}/api/assignments/${active.id}${suffix}`, {
        method,
        headers: {
          Authorization: "Bearer tok-stu-a",
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      assert.equal(r.status, 403);
    }

    // Manager edits title & blocks move to unassigned Division B -> 403
    let r = await fetch(`${baseUrl}/api/assignments/${active.id}`, {
      method: "PATCH",
      headers: { Authorization: "Bearer tok-mgr-a", "Content-Type": "application/json" },
      body: JSON.stringify({ divisionIds: [DIV_CS_B] }),
    });
    assert.equal(r.status, 403);

    r = await fetch(`${baseUrl}/api/assignments/${active.id}`, {
      method: "PATCH",
      headers: { Authorization: "Bearer tok-mgr-a", "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Updated ER Modeling Task" }),
    });
    assert.equal(r.status, 200);
    assert.equal((await r.json()).data.assignment.title, "Updated ER Modeling Task");

    // Deadline update records previous & new due date in ActivityLog
    const laterDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
    r = await fetch(`${baseUrl}/api/assignments/${active.id}/deadline`, {
      method: "PATCH",
      headers: { Authorization: "Bearer tok-mgr-a", "Content-Type": "application/json" },
      body: JSON.stringify({ dueDate: laterDate }),
    });
    assert.equal(r.status, 200);
    const dlResult = (await r.json()).data;
    assert.equal(dlResult.newDueDate, laterDate);
    assert.ok(dlResult.previousDueDate);
    const dlLog = store.logs[store.logs.length - 1];
    assert.equal(dlLog.metadata.changeType, "DEADLINE_UPDATE");
    assert.equal(dlLog.metadata.newDueDate, laterDate);

    // Deleting assignment WITH completion history is BLOCKED (409 HAS_STUDENT_ACTIVITY)
    r = await fetch(`${baseUrl}/api/assignments/${active.id}`, {
      method: "DELETE",
      headers: { Authorization: "Bearer tok-mgr-a" },
    });
    assert.equal(r.status, 409);
    assert.equal((await r.json()).error.code, "HAS_STUDENT_ACTIVITY");
    assert.equal(store.completions.length, 1);

    // Archive succeeds, hides from student, and preserves completion history!
    r = await fetch(`${baseUrl}/api/assignments/${active.id}/archive`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-a" },
    });
    assert.equal(r.status, 200);
    assert.equal((await r.json()).data.assignment.status, "ARCHIVED");
    assert.equal(store.completions.length, 1);

    r = await fetch(`${baseUrl}/api/assignments`, {
      headers: { Authorization: "Bearer tok-stu-a" },
    });
    assert.equal((await r.json()).data.assignments.length, 0);

    // Editing or updating deadline of archived assignment is blocked (400)
    r = await fetch(`${baseUrl}/api/assignments/${active.id}`, {
      method: "PATCH",
      headers: { Authorization: "Bearer tok-mgr-a", "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Re-edit Archived" }),
    });
    assert.equal(r.status, 400);

    // Creating a fresh unused DRAFT with 0 completions CAN be deleted cleanly
    r = await fetch(`${baseUrl}/api/assignments`, {
      method: "POST",
      headers: { Authorization: "Bearer tok-mgr-a", "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Unused Draft", subjectId: SUB_CS, divisionIds: [DIV_CS_A], dueDate: FUTURE, status: "DRAFT" }),
    });
    const unused = (await r.json()).data.assignment;
    r = await fetch(`${baseUrl}/api/assignments/${unused.id}`, {
      method: "DELETE",
      headers: { Authorization: "Bearer tok-mgr-a" },
    });
    assert.equal(r.status, 200);
  });
});
