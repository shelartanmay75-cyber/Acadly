const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");

const { createApp } = require("../dist/app");
const supabaseCfg = require("../dist/config/supabase");
const prismaCfg = require("../dist/config/prisma");

const INST_1 = "10000000-0000-4000-8000-000000000001";
const DEPT_CS = "20000000-0000-4000-8000-000000000001";
const DIV_A = "30000000-0000-4000-8000-000000000001";
const SUB_1 = "70000000-0000-4000-8000-000000000001";
const SUB_2 = "70000000-0000-4000-8000-000000000002";
const USER_MGR = "40000000-0000-4000-8000-000000000001";

let server;
let baseUrl;
let origSupabase;
let origPrisma;

function makeStore() {
  const now = Date.now();
  return {
    users: [
      {
        id: USER_MGR,
        fullName: "Mgr",
        email: "mgr@acadly.edu",
        accountStatus: "ACTIVE",
        isPlatformAdmin: false,
        authProviderId: "sub-mgr",
        memberships: [{ institutionId: INST_1, role: "MANAGER" }],
        managerProfiles: [
          {
            id: "m1",
            institutionId: INST_1,
            scopes: [{ scopeType: "DIVISION", departmentId: DEPT_CS, divisionId: DIV_A }],
          },
        ],
        studentProfiles: [],
      },
    ],
    subjects: [
      { id: SUB_1, code: "CS301", name: "DBMS", departmentId: DEPT_CS, department: { id: DEPT_CS, code: "CS", name: "CS" } },
      { id: SUB_2, code: "CS302", name: "OS", departmentId: DEPT_CS, department: { id: DEPT_CS, code: "CS", name: "CS" } },
    ],
    divisions: [
      { id: DIV_A, institutionId: INST_1, departmentId: DEPT_CS, name: "A", academicYear: "2026-2027", department: { id: DEPT_CS, code: "CS", name: "CS" } },
    ],
    assignments: [
      {
        id: "a1",
        institutionId: INST_1,
        subjectId: SUB_1,
        title: "Alpha SQL Lab",
        description: null,
        instructions: null,
        taskType: "LAB",
        dueDate: new Date(now - 86400000), // overdue
        status: "PUBLISHED",
        publishedAt: new Date(now - 5 * 86400000),
        createdAt: new Date(now - 5 * 86400000),
      },
      {
        id: "a2",
        institutionId: INST_1,
        subjectId: SUB_1,
        title: "Beta Normalization",
        description: null,
        instructions: null,
        taskType: "ASSIGNMENT",
        dueDate: new Date(now + 24 * 3600 * 1000), // due soon
        status: "PUBLISHED",
        publishedAt: new Date(now - 2 * 86400000),
        createdAt: new Date(now - 2 * 86400000),
      },
      {
        id: "a3",
        institutionId: INST_1,
        subjectId: SUB_2,
        title: "Gamma Paging",
        description: null,
        instructions: null,
        taskType: "HOMEWORK",
        dueDate: new Date(now + 10 * 86400000), // upcoming
        status: "PUBLISHED",
        publishedAt: new Date(now - 86400000),
        createdAt: new Date(now - 86400000),
      },
    ],
    examinations: [
      {
        id: "e1",
        institutionId: INST_1,
        divisionId: DIV_A,
        subjectId: SUB_1,
        title: "DBMS CA-1",
        examType: "CA",
        examDate: new Date("2027-01-10T00:00:00.000Z"),
        startTime: new Date("1970-01-01T09:00:00.000Z"),
        endTime: new Date("1970-01-01T10:00:00.000Z"),
        venue: "Hall A",
        instructions: null,
        isArchived: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: "e2",
        institutionId: INST_1,
        divisionId: DIV_A,
        subjectId: SUB_2,
        title: "OS Practical",
        examType: "PRACTICAL",
        examDate: new Date("2027-01-20T00:00:00.000Z"),
        startTime: new Date("1970-01-01T14:00:00.000Z"),
        endTime: new Date("1970-01-01T16:00:00.000Z"),
        venue: "Lab 1",
        instructions: null,
        isArchived: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ],
  };
}

describe("Consistent Search, Filter, Sort & Pagination (Prompt 12)", () => {
  before(async () => {
    const store = makeStore();
    origSupabase = supabaseCfg.getSupabaseAuthClient;
    origPrisma = prismaCfg.getPrismaClient;

    supabaseCfg.getSupabaseAuthClient = () => ({
      auth: {
        getUser: async (t) =>
          t === "tok-mgr"
            ? { data: { user: { id: "sub-mgr", email: "mgr@acadly.edu", email_confirmed_at: "2026-01-01", app_metadata: { provider: "google" } } }, error: null }
            : { data: { user: null }, error: { message: "invalid", status: 401 } },
      },
    });

    const filterAssignments = (where) =>
      store.assignments.filter((a) => {
        if (where.subjectId && a.subjectId !== where.subjectId) return false;
        if (where.status && a.status !== where.status) return false;
        if (where.title?.contains && !a.title.toLowerCase().includes(where.title.contains.toLowerCase())) return false;
        if (where.dueDate?.lt && !(a.dueDate < where.dueDate.lt)) return false;
        if (where.dueDate?.gte && !(a.dueDate >= where.dueDate.gte)) return false;
        if (where.dueDate?.lte && !(a.dueDate <= where.dueDate.lte)) return false;
        return true;
      });

    const filterExams = (where) =>
      store.examinations.filter((e) => {
        if (where.subjectId && e.subjectId !== where.subjectId) return false;
        if (where.examType && e.examType !== where.examType) return false;
        if (where.isArchived !== undefined && e.isArchived !== where.isArchived) return false;
        if (where.AND?.[0]?.OR) {
          const matched = where.AND[0].OR.some((c) => {
            if (c.title?.contains) return e.title.toLowerCase().includes(c.title.contains.toLowerCase());
            const sub = store.subjects.find((s) => s.id === e.subjectId);
            if (c.subject?.code?.contains) return sub.code.toLowerCase().includes(c.subject.code.contains.toLowerCase());
            if (c.subject?.name?.contains) return sub.name.toLowerCase().includes(c.subject.name.contains.toLowerCase());
            return false;
          });
          if (!matched) return false;
        }
        return true;
      });

    prismaCfg.getPrismaClient = () => ({
      user: {
        findUnique: async ({ where }) => store.users.find((u) => u.authProviderId === where.authProviderId) || null,
        update: async ({ where }) => store.users.find((u) => u.id === where.id),
      },
      assignment: {
        count: async ({ where }) => filterAssignments(where).length,
        findMany: async ({ where, orderBy, skip = 0, take = 20 }) => {
          const rows = filterAssignments(where);
          if (orderBy?.[0]?.dueDate) {
            const dir = orderBy[0].dueDate === "desc" ? -1 : 1;
            rows.sort((a, b) => (a.dueDate.getTime() - b.dueDate.getTime()) * dir);
          } else if (orderBy?.[0]?.title) {
            const dir = orderBy[0].title === "desc" ? -1 : 1;
            rows.sort((a, b) => a.title.localeCompare(b.title) * dir);
          }
          return rows.slice(skip, skip + take).map((a) => ({
            ...a,
            subject: store.subjects.find((s) => s.id === a.subjectId),
            divisions: [{ division: store.divisions[0] }],
            _count: { attachments: 0, completions: 0 },
          }));
        },
      },
      examination: {
        count: async ({ where }) => filterExams(where).length,
        findMany: async ({ where, orderBy, skip = 0, take = 50 }) => {
          const rows = filterExams(where);
          if (orderBy?.[0]?.examDate) {
            const dir = orderBy[0].examDate === "desc" ? -1 : 1;
            rows.sort((a, b) => (a.examDate.getTime() - b.examDate.getTime()) * dir);
          }
          return rows.slice(skip, skip + take).map((e) => ({
            ...e,
            subject: store.subjects.find((s) => s.id === e.subjectId),
            division: store.divisions[0],
          }));
        },
      },
      resource: {
        count: async () => 0,
        findMany: async () => [],
      },
      student: {
        count: async () => 0,
        findMany: async () => [],
      },
    });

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

  it("rejects invalid sort, deadline, page, and pageSize query parameters with 400", async () => {
    const h = { Authorization: "Bearer tok-mgr" };
    assert.equal((await fetch(`${baseUrl}/api/assignments?deadlineStatus=BOGUS`, { headers: h })).status, 400);
    assert.equal((await fetch(`${baseUrl}/api/assignments?sortBy=evil`, { headers: h })).status, 400);
    assert.equal((await fetch(`${baseUrl}/api/assignments?pageSize=999`, { headers: h })).status, 400);
    assert.equal((await fetch(`${baseUrl}/api/examinations?sortOrder=sideways`, { headers: h })).status, 400);
    assert.equal((await fetch(`${baseUrl}/api/examinations?page=0`, { headers: h })).status, 400);
    assert.equal((await fetch(`${baseUrl}/api/resources?sortBy=owner`, { headers: h })).status, 400);
    assert.equal((await fetch(`${baseUrl}/api/resources?pageSize=200`, { headers: h })).status, 400);
    assert.equal((await fetch(`${baseUrl}/api/students?sortBy=password`, { headers: h })).status, 400);
    assert.equal((await fetch(`${baseUrl}/api/students?sortOrder=up`, { headers: h })).status, 400);
  });

  it("supports assignment search, deadlineStatus, dueDate sort, and pagination", async () => {
    const h = { Authorization: "Bearer tok-mgr" };

    // Overdue filter
    let r = await fetch(`${baseUrl}/api/assignments?deadlineStatus=OVERDUE`, { headers: h });
    assert.equal(r.status, 200);
    let body = (await r.json()).data;
    assert.equal(body.pagination.total, 1);
    assert.equal(body.assignments[0].id, "a1");

    // Due soon (within 72h)
    r = await fetch(`${baseUrl}/api/assignments?deadlineStatus=DUE_SOON`, { headers: h });
    body = (await r.json()).data;
    assert.equal(body.pagination.total, 1);
    assert.equal(body.assignments[0].id, "a2");

    // Search + sort desc + pagination
    r = await fetch(`${baseUrl}/api/assignments?sortBy=dueDate&sortOrder=desc&page=1&pageSize=2`, { headers: h });
    body = (await r.json()).data;
    assert.equal(body.pagination.total, 3);
    assert.equal(body.pagination.totalPages, 2);
    assert.equal(body.assignments[0].id, "a3");
    assert.equal(body.assignments[1].id, "a2");

    r = await fetch(`${baseUrl}/api/assignments?search=normalization`, { headers: h });
    body = (await r.json()).data;
    assert.equal(body.pagination.total, 1);
    assert.equal(body.assignments[0].title, "Beta Normalization");
  });

  it("supports examination search, subject filter, sortOrder, and pagination", async () => {
    const h = { Authorization: "Bearer tok-mgr" };

    // Search by subject code
    let r = await fetch(`${baseUrl}/api/examinations?search=CS302`, { headers: h });
    assert.equal(r.status, 200);
    let body = (await r.json()).data;
    assert.equal(body.pagination.total, 1);
    assert.equal(body.examinations[0].id, "e2");

    // Sort descending by date + pageSize=1
    r = await fetch(`${baseUrl}/api/examinations?sortOrder=desc&page=1&pageSize=1`, { headers: h });
    body = (await r.json()).data;
    assert.equal(body.pagination.total, 2);
    assert.equal(body.pagination.totalPages, 2);
    assert.equal(body.examinations[0].id, "e2");

    // Empty search result
    r = await fetch(`${baseUrl}/api/examinations?search=nonexistent-xyz`, { headers: h });
    body = (await r.json()).data;
    assert.equal(body.pagination.total, 0);
    assert.equal(body.examinations.length, 0);
  });
});
