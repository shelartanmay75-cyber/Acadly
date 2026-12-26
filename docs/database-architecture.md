# Acadly – Database Architecture

> **ORM:** Prisma 6.x (`backend/prisma/schema.prisma`)  
> **Database:** PostgreSQL (Supabase-compatible, pooled `DATABASE_URL` + direct `DIRECT_URL`)  
> **Primary Key Strategy:** PostgreSQL native `UUID` (`@default(uuid()) @db.Uuid`)  
> **Naming Convention:** `PascalCase` models, `camelCase` Prisma fields, `snake_case` plural tables and columns in PostgreSQL

---

## 1. Entity Overview

| Domain | Models |
|---|---|
| Identity & Access Control | `User`, `Institution`, `UserInstitutionRole` |
| Academic Structure | `Department`, `Division`, `Subject` |
| Academic Profiles & Scopes | `Student`, `Manager`, `ManagerScope` |
| Assignments & Tracking | `Assignment`, `AssignmentDivision`, `AssignmentAttachment`, `AssignmentCompletion` |
| Resources | `Resource`, `ResourceDivision` |
| Scheduling | `Timetable`, `Examination` |
| Communication & Audit | `Announcement`, `Notification`, `ActivityLog` |

---

## 2. Core Relationship Diagram

```mermaid
erDiagram
    INSTITUTION ||--o{ DEPARTMENT : contains
    INSTITUTION ||--o{ USER_INSTITUTION_ROLE : grants
    USER ||--o{ USER_INSTITUTION_ROLE : holds

    DEPARTMENT ||--o{ DIVISION : contains
    DEPARTMENT ||--o{ SUBJECT : offers

    USER ||--o{ STUDENT : "profile in institution"
    DIVISION ||--o{ STUDENT : enrolls

    USER ||--o{ MANAGER : "profile in institution"
    MANAGER ||--o{ MANAGER_SCOPE : "scoped to"
    DEPARTMENT ||--o{ MANAGER_SCOPE : scopes
    DIVISION ||--o{ MANAGER_SCOPE : scopes

    SUBJECT ||--o{ ASSIGNMENT : has
    MANAGER ||--o{ ASSIGNMENT : creates
    ASSIGNMENT ||--o{ ASSIGNMENT_DIVISION : targets
    DIVISION ||--o{ ASSIGNMENT_DIVISION : receives
    ASSIGNMENT ||--o{ ASSIGNMENT_ATTACHMENT : includes
    RESOURCE ||--o{ ASSIGNMENT_ATTACHMENT : attached_to

    ASSIGNMENT ||--o{ ASSIGNMENT_COMPLETION : tracks
    STUDENT ||--o{ ASSIGNMENT_COMPLETION : updates

    SUBJECT ||--o{ RESOURCE : categorizes
    MANAGER ||--o{ RESOURCE : uploads
    RESOURCE ||--o{ RESOURCE_DIVISION : shared_with
    DIVISION ||--o{ RESOURCE_DIVISION : accesses

    DIVISION ||--o{ TIMETABLE : schedules
    SUBJECT ||--o{ TIMETABLE : taught_in

    DIVISION ||--o{ EXAMINATION : scheduled_for
    SUBJECT ||--o{ EXAMINATION : examines

    MANAGER ||--o{ ANNOUNCEMENT : publishes
    USER ||--o{ NOTIFICATION : receives
    USER ||--o{ ACTIVITY_LOG : performs
```

---

## 3. Key Relationship Types

- **One-to-Many (1:N):**
  - `Institution` → `Department`, `Division`, `Subject`, `Student`, `Manager`, `Assignment`, `Resource`, `Timetable`, `Examination`, `Announcement`, `Notification`, `ActivityLog`
  - `Department` → `Division`, `Subject`, `Student`
  - `Division` → `Student`, `Timetable`, `Examination`
  - `Subject` → `Assignment`, `Resource`, `Timetable`, `Examination`
  - `Manager` → `ManagerScope`, `Assignment`, `Resource`, `Announcement`
  - `User` → `Student` (one per institution), `Manager` (one per institution), `UserInstitutionRole`, `Notification`, `ActivityLog`
- **Many-to-Many (M:N via explicit join tables):**
  - `Assignment` ↔ `Division` via `AssignmentDivision`
  - `Assignment` ↔ `Resource` via `AssignmentAttachment`
  - `Resource` ↔ `Division` via `ResourceDivision`
  - `Assignment` ↔ `Student` completion state via `AssignmentCompletion`

---

## 4. Multi-Institution Isolation Strategy

Every academic entity carries `institution_id` and uses **composite unique keys and composite foreign keys** in PostgreSQL rather than relying only on application-layer checks:

- `Department` exposes `@@unique([id, institutionId])`
- `Division` references `Department(id, institutionId)` and exposes `@@unique([id, institutionId])` and `@@unique([id, departmentId, institutionId])`
- `Student` references `Department(id, institutionId)` and `Division(id, departmentId, institutionId)`, making it impossible at the database level to enroll a student in a division from another department or institution
- `Assignment`, `Resource`, `Timetable`, `Examination`, `Announcement`, `ManagerScope`, `AssignmentDivision`, `AssignmentAttachment`, `ResourceDivision`, and `AssignmentCompletion` all reference parents using `[<fk>_id, institution_id]`

This prevents cross-institution data mixing even if an application query has a bug.

---

## 5. Key Design Decisions & Assumptions

1. **Separation of Account and Academic Profile**
   - `User` stores authentication identity (`email`, `authProvider`, `authProviderId`, `accountStatus`) and basic profile fields.
   - `Student` and `Manager` are separate institution-scoped academic records. A single user can hold profiles in multiple institutions without duplicating login accounts.
   - `User.authProviderId` is nullable so managers can pre-register student records (e.g., via CSV import) before the student's first Google OAuth sign-in.

2. **Server-Authoritative Roles & Manager Access Scopes**
   - `User.isPlatformAdmin` identifies platform-level Super Admins and defaults to `false`. It must never be populated from client input.
   - `UserInstitutionRole` stores institution-specific roles (`SUPER_ADMIN`, `MANAGER`, `STUDENT`) with `status` (`ACTIVE`, `SUSPENDED`, `REVOKED`) and `assignedById`.
   - `ManagerScope` explicitly represents whether a manager has `INSTITUTION`, `DEPARTMENT`, or `DIVISION` scope. Backend middleware must intersect requests against active `UserInstitutionRole` and `ManagerScope` records.

3. **Centralised Assignments & Self-Reported Completion**
   - Each `Assignment` is stored once and targeted to one or more divisions via `AssignmentDivision`.
   - Updating a deadline or instruction on `Assignment` immediately updates every assigned division's view.
   - `AssignmentCompletion` stores one row per `(assignmentId, studentId)` (`@@unique([assignmentId, studentId])`). Students can only toggle their own self-reported `PENDING` / `COMPLETED` state and `completedAt` timestamp; it does **not** represent verified file submission.

4. **Deletion Behaviour (`onDelete: Restrict`)**
   - Almost all foreign keys use `onDelete: Restrict` to prevent accidental cascading deletion of academic history, student records, completion records, announcements, or audit logs.
   - `UserInstitutionRole.assignedById` uses `onDelete: SetNull` because losing an assigner reference should not block removing an administrative account.
   - Archival and deactivation should be performed via status flags (`ARCHIVED`, `INACTIVE`, `DEACTIVATED`, `isArchived`, `isActive`).

5. **Nullable `updatedAt` Exception**
   - All mutable domain models include both `createdAt` and `updatedAt`.
   - `ActivityLog` is intentionally append-only and omits `updatedAt` to preserve audit log immutability.
   - Pure association tables (`AssignmentDivision`, `AssignmentAttachment`, `ResourceDivision`) record only `assignedAt` / `createdAt` because links are created or removed rather than mutated in place.

6. **PostgreSQL Types & Supabase Compatibility**
   - `Timetable.startTime`/`endTime` and `Examination.startTime`/`endTime` use PostgreSQL `TIME(0)` (`@db.Time(0)`). Prisma returns `Date` instances anchored at `1970-01-01` UTC for `TIME` columns.
   - `Examination.examDate` uses PostgreSQL `DATE` (`@db.Date`).
   - `Resource.fileSizeBytes` uses `BigInt` to avoid 32-bit integer overflow on large files.
   - Binary files are stored in Supabase Storage; PostgreSQL stores only bucket, path, and file metadata (or `externalUrl` for link resources).

7. **Nullable Unique Indexes & SQL Constraints for Initial Migration**
   - Prisma cannot natively express `CHECK` constraints, GiST exclusion constraints, or partial unique indexes. When generating and reviewing the first SQL migration in Phase 1, add:
     - `CHECK` constraints ensuring `ManagerScope` and `Announcement` populate `department_id` / `division_id` strictly according to `scope_type` / `scope`.
     - Partial unique indexes on `manager_scopes` for `INSTITUTION` (`(manager_id, scope_type) WHERE scope_type = 'INSTITUTION'`) and `DEPARTMENT` (`(manager_id, scope_type, department_id) WHERE scope_type = 'DEPARTMENT'`), since standard PostgreSQL unique constraints treat multiple `NULL`s as distinct.
     - `CHECK (end_time > start_time)` on `timetables` and `CHECK (end_time IS NULL OR end_time > start_time)` on `examinations`.
     - `CHECK` on `resources` ensuring either `storage_path` (with `storage_bucket`) or `external_url` is provided.
     - Optional `EXCLUDE USING gist` constraint on `timetables` (using `btree_gist`) to prevent overlapping time ranges for the same division and academic year.
     - Case-insensitive email uniqueness (normalize emails to lowercase on write and/or add a `UNIQUE INDEX` on `LOWER(email)`).

8. **Prisma Version Note**
   - This schema uses **Prisma 6.x** `schema.prisma` syntax (`url` and `directUrl` inside `datasource db`), matching [backend/.env.example](../backend/.env.example).
   - Pin `prisma@6` and `@prisma/client@6` when initializing backend dependencies in Phase 1. If adopting Prisma 7+, move `url`/`directUrl` into `prisma.config.ts` and configure the PostgreSQL driver adapter.

---

## 6. Future Extensibility

The schema supports future features from [STEPS.md](../STEPS.md) without restructuring existing tables:

- **Non-exam academic calendar events (`AcademicEvent`):** Add a dedicated `academic_events` table referencing `institution_id` and optional `division_id` / `subject_id`.
- **Multi-division announcements:** Add an `announcement_divisions` join table alongside `Announcement` without breaking existing `scope = INSTITUTION | DEPARTMENT | DIVISION` rows.
- **Delegated subject managers:** Add a `SUBJECT` value to `ManagerScopeType` plus a nullable `subject_id` column on `ManagerScope`.
- **AI document processing:** Add an optional extraction/classification metadata table referencing `Resource` or `Announcement` so AI outputs stay decoupled from core records.
- **Email / Web Push notifications:** Add delivery channel status tables referencing `Notification.id` without changing core notification records.
