# Acadly – AI Agent Instructions

This document defines the rules, architecture, coding standards, and development practices that all AI coding agents must follow when working on Acadly.

Every agent must read and understand this document before modifying the project.

---

# 1. Project Overview

**Project Name:** Acadly  
**Tagline:** Your College. In Sync.

Acadly is a centralised academic coordination platform designed for college students and authorised academic managers.

Its primary purpose is to simplify academic management by bringing assignments, timetables, examinations, resources, announcements, and student progress into one platform.

Acadly is NOT a personal productivity application.

## Core Operating Model

**Manager Publishes → Acadly Distributes → Student Accesses → Student Completes → Acadly Tracks**

All development decisions must align with this operating model.

---

# 2. Product Rules

These rules define what Acadly is and what it must not become.

## Features That Must Be Supported

- Centralised academic assignment management.
- Manager-controlled academic information.
- Division-based student organisation.
- Student assignment completion tracking.
- Class-wide progress visibility.
- Timetable and examination management.
- Academic resource distribution.
- Announcements and notifications.
- Role-based access control.

## Features That Must NOT Be Introduced Without Approval

- Pomodoro timers.
- Personal productivity tracking.
- Personal revision schedules.
- Habit tracking or streaks.
- Personal study goals.
- Unnecessary social networking.
- Public student profiles.
- Generic task management unrelated to academic coordination.

Do not introduce unrelated features simply because they are common in other student applications.

---

# 3. Technology Stack

The following is the planned technology stack.

| Layer | Technology |
|---|---|
| Frontend | React + TypeScript |
| Build Tool | Vite |
| Styling | Tailwind CSS |
| UI Components | shadcn/ui |
| Backend | Node.js + Express.js |
| Backend Language | TypeScript |
| Database | PostgreSQL |
| ORM | Prisma |
| Authentication | Supabase Auth |
| OAuth | Google OAuth |
| File Storage | Supabase Storage |
| Frontend Hosting | Vercel |
| Backend Hosting | Render |
| Version Control | Git + GitHub |

Do not introduce additional frameworks, databases, authentication providers, or infrastructure services without a clear technical reason and approval.

---

# 4. System Architecture Rules

Acadly follows a modular client-server architecture.

## Frontend

The frontend is responsible for:

- Displaying student and manager interfaces.
- Handling user interactions.
- Communicating with backend APIs.
- Displaying academic information.
- Managing UI state.
- Handling loading and error states.

The frontend must NOT be treated as the authority for permissions or sensitive business logic.

## Backend

The backend is responsible for:

- API request handling.
- Authentication verification.
- Role-based authorisation.
- Business logic.
- Data validation.
- Database operations.
- File access authorisation.
- Notification generation.

All important business rules must be enforced on the backend.

## Database

PostgreSQL is the primary source of truth for Acadly's academic records.

Prisma must be used for database access and schema management.

Do not create duplicate sources of truth for assignments, deadlines, timetables, or academic events.

---

# 5. User Roles and Permissions

Acadly has three primary roles.

## Super Admin

Responsible for platform-level management.

Permissions may include:
- Institution management.
- Manager assignment.
- Platform configuration.
- Institution-level administration.

## Manager

Responsible for academic coordination within their authorised scope.

Permissions include:
- Student management.
- Assignment creation and publishing.
- Timetable management.
- Examination and CA management.
- Resource management.
- Announcements.
- Completion analytics.

## Student

Responsible for accessing academic information and updating individual completion records.

Permissions include:
- View assigned assignments.
- Access authorised resources.
- View timetables and academic events.
- Mark assignments completed or pending.
- View permitted class progress.
- View announcements and notifications.

## Critical Permission Rules

1. Students must never create, edit, or delete shared academic assignments.
2. Students can modify only their own completion records.
3. Managers must only access divisions and institutions within their assigned scope.
4. Users must never be allowed to promote themselves to Manager or Super Admin.
5. All sensitive permissions must be checked on the backend.
6. Never trust role information supplied by the frontend.

---

# 6. Database Development Rules

Use PostgreSQL with Prisma ORM.

## Core Entities

- User
- Institution
- Department
- Division
- Subject
- Assignment
- AssignmentCompletion
- Resource
- Timetable
- AcademicEvent
- Announcement
- Notification
- ActivityLog

Additional entities may be introduced when required by actual functionality.

## Important Database Principles

### A. Centralised Assignments

An assignment must be stored once as a central academic record.

Do not create separate assignment copies for every student.

### B. Separate Completion Records

Use a separate AssignmentCompletion entity to track individual student progress.

Each completion record should reference:
- Assignment ID.
- Student ID.
- Completion status.
- Completion timestamp.

### C. Referential Integrity

- Use proper foreign keys.
- Define appropriate unique constraints.
- Prevent duplicate completion records for the same student and assignment.
- Use appropriate deletion and archival strategies.
- Avoid unnecessary duplication.

### D. Database Migrations

- Use Prisma migrations for schema changes.
- Never modify production database structures manually without an approved migration strategy.
- Never delete existing data to solve a schema problem.
- Review migrations before applying them.

---

# 7. Assignment Workflow Rules

The assignment workflow is one of Acadly's most important features.

When a manager creates an assignment:

1. Validate the assignment information.
2. Store the assignment in PostgreSQL.
3. Associate it with the selected division or divisions.
4. Publish it to the relevant students.
5. Generate notifications where applicable.
6. Display it in the student dashboard.

When a student marks an assignment completed:

1. Verify the authenticated user.
2. Verify that the student has access to the assignment.
3. Update only that student's completion record.
4. Record the completion timestamp.
5. Update class progress using the completion records.

If a manager changes the assignment deadline, all relevant student-facing views must reflect the updated deadline from the central record.

**Important:** A completion checkbox represents self-reported completion. It does not mean the student has uploaded or submitted verified work.

---

# 8. Frontend Coding Standards

- Use functional React components.
- Use TypeScript wherever possible.
- Avoid unnecessary use of `any`.
- Create reusable components.
- Keep components focused on a single responsibility.
- Separate API calls from UI components.
- Maintain consistent styling.
- Follow responsive design principles.
- Handle loading, empty, success, and error states.
- Avoid unnecessary global state.
- Keep student and manager interfaces logically separated.

## UI Guidelines

Acadly should have a clean, modern, professional academic SaaS interface.

Prioritise:
- Clear navigation.
- Consistent spacing.
- Readable typography.
- Simple dashboards.
- Intuitive assignment interfaces.
- Responsive layouts.
- Accessible interactions.

Do not introduce excessive animations, unnecessary gradients, or decorative elements that reduce usability.

Use the established design system and existing components before creating new ones.

---

# 9. Backend Coding Standards

- Use modular routes, controllers, services, and middleware.
- Keep business logic out of route definitions.
- Validate all incoming requests.
- Use centralised error handling.
- Return consistent API responses.
- Use appropriate HTTP status codes.
- Avoid exposing internal database errors.
- Verify permissions before accessing or modifying records.
- Use transactions for operations that require multiple dependent database changes.
- Avoid unnecessary database queries.

## Suggested Backend Structure

```text
backend/
└── src/
    ├── config/
    ├── routes/
    ├── controllers/
    ├── services/
    ├── repositories/
    ├── middleware/
    ├── validators/
    ├── utils/
    ├── types/
    ├── app.ts
    └── server.ts
```

---

# 10. API Development Rules

- Use REST API conventions.
- Use meaningful endpoint names.
- Use appropriate HTTP methods.
- Validate request parameters and request bodies.
- Enforce authentication on protected endpoints.
- Enforce role and division permissions.
- Never expose sensitive information in API responses.
- Keep API response structures consistent.

Suggested API groups:

- `/api/auth`
- `/api/users`
- `/api/institutions`
- `/api/departments`
- `/api/divisions`
- `/api/subjects`
- `/api/assignments`
- `/api/resources`
- `/api/timetable`
- `/api/events`
- `/api/announcements`
- `/api/notifications`
- `/api/analytics`

These are planned API groups. Adapt them to the implemented backend structure.

---

# 11. Authentication and Security Rules

Authentication is handled through Supabase Auth.

- Use Google OAuth for student and manager login.
- Verify authentication tokens on the backend.
- Match student accounts against authorised records.
- Never allow unrestricted student registration.
- Never expose service-role keys or private credentials.
- Keep secrets in environment variables.
- Validate uploaded files.
- Restrict access to private storage objects.
- Prevent cross-division data access.
- Protect sensitive API endpoints.

Never hardcode credentials, API keys, or passwords.

---

# 12. AI Agent Development Workflow

Every AI agent must follow this workflow before making changes.

## Step 1 – Understand

- Read this AGENTS.md file.
- Read the relevant sections of STEPS.md.
- Inspect the existing project structure.
- Understand the current implementation.
- Identify existing components and reusable utilities.

## Step 2 – Plan

Before implementing a major feature:

- Identify the files that need modification.
- Identify required database changes.
- Identify affected APIs.
- Identify frontend changes.
- Identify authentication and permission requirements.
- Check for potential conflicts with existing functionality.

For small fixes, avoid unnecessary planning documents.

## Step 3 – Implement

- Make only the changes required for the requested task.
- Follow the existing architecture.
- Reuse existing code wherever possible.
- Avoid unrelated refactoring.
- Maintain backward compatibility where practical.
- Do not replace working implementations without a clear reason.

## Step 4 – Verify

After implementation:

- Run TypeScript checks.
- Run relevant linting checks.
- Run available tests.
- Check frontend builds.
- Check backend builds.
- Verify database migrations.
- Verify permissions and affected workflows.

Do not claim a feature is complete if it has not been tested.

## Step 5 – Report

After completing a task, provide:

1. What was implemented.
2. Which files were created or modified.
3. Database or API changes.
4. Tests and verification performed.
5. Any remaining issues or limitations.

---

# 13. Strict Development Rules

These rules apply to every development task.

1. Do not rewrite the entire application when a small change is requested.
2. Do not delete existing functionality without explicit approval.
3. Do not introduce unnecessary dependencies.
4. Do not change the technology stack without approval.
5. Do not invent backend APIs or database fields without checking the existing implementation.
6. Do not bypass authentication or authorisation for convenience.
7. Do not store sensitive data in frontend code.
8. Do not use mock data as a substitute for actual backend functionality in production features.
9. Do not mark incomplete features as completed.
10. Do not modify unrelated files.
11. Do not overwrite environment files or existing configuration without checking them first.
12. Preserve existing Git changes and never discard user work.
13. Do not commit or push changes unless explicitly requested.

---

# 14. Development Priorities

When choosing between implementation approaches, follow this priority:

1. Security and data correctness.
2. Functional reliability.
3. Maintainable architecture.
4. User experience.
5. Performance optimisation.
6. Additional features and visual enhancements.

Do not sacrifice security or correctness for faster implementation.

---

# Final Instruction

Acadly must remain a centralised academic coordination platform.

Every feature, database design decision, API, and UI component must support its core purpose:

**Helping authorised managers organise academic information and helping students access, complete, and track their assigned academic work.**

When uncertain about a product requirement, inspect the existing documentation and implementation. If the requirement remains ambiguous and affects architecture or data integrity, ask for clarification instead of making assumptions.
