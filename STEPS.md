# Acadly – Development Steps

> **Project:** Acadly
> **Tagline:** Your College. In Sync.
> **Purpose:** Centralised Academic Coordination Platform
> **Status:** Planning and Initial Development

---

## Development Approach

Acadly will be developed incrementally using a phase-based approach.

Each phase must be completed, tested, and reviewed before moving to the next major phase.

### Core Development Principles

1. Build the foundation before implementing complex features.
2. Maintain a clear separation between frontend, backend, and database.
3. Implement authentication and authorisation before exposing academic data.
4. Keep the backend responsible for business logic and permissions.
5. Avoid duplicating academic information across different modules.
6. Build reusable components instead of repeating code.
7. Test every major feature before considering it complete.
8. Do not implement future enhancements prematurely.

---

# Phase 0 – Project Planning and Setup

### Objective

Establish the project structure, development environment, and technical foundation.

### Tasks

- [ ] Create the GitHub repository.
- [ ] Add README.md, STEPS.md, and AGENTS.md.
- [ ] Finalise the initial technology stack.
- [ ] Decide on frontend and backend repository structure.
- [ ] Initialise React, TypeScript, and Vite.
- [ ] Initialise Node.js, Express, and TypeScript.
- [ ] Configure Tailwind CSS and shadcn/ui.
- [ ] Set up environment variables.
- [ ] Configure Git and `.gitignore`.
- [ ] Establish development and production environments.
- [ ] Connect the project to Supabase.

### Completion Criteria

- Frontend and backend run independently.
- GitHub repository is properly structured.
- Environment configuration is working.
- Database connection is established.

---

# Phase 1 – Database and Authentication

### Objective

Build the foundation for users, institutions, divisions, and secure access.

### 1. Database Foundation

- [ ] Configure PostgreSQL.
- [ ] Configure Prisma ORM.
- [ ] Create initial Prisma schema.
- [ ] Implement Users table.
- [ ] Implement Institutions table.
- [ ] Implement Departments table.
- [ ] Implement Divisions table.
- [ ] Implement Subjects table.
- [ ] Establish database relationships.
- [ ] Create and test initial migrations.

### 2. Authentication

- [ ] Configure Supabase Auth.
- [ ] Implement Google OAuth login.
- [ ] Implement logout.
- [ ] Implement session handling.
- [ ] Implement authentication verification middleware.
- [ ] Handle expired and invalid sessions.
- [ ] Implement protected frontend routes.

### 3. User Onboarding

- [ ] Implement student registration through manager-controlled records.
- [ ] Support CSV-based student imports.
- [ ] Match authenticated Google email with registered student records.
- [ ] Assign students to their respective divisions.
- [ ] Reject unauthorised users.
- [ ] Implement Super Admin and Manager role assignment.

### 4. Authorisation

- [ ] Implement Role-Based Access Control.
- [ ] Restrict manager functionality to authorised managers.
- [ ] Restrict student access to assigned divisions.
- [ ] Prevent students from modifying shared academic records.
- [ ] Validate permissions on the backend.

### Completion Criteria

- Users can securely sign in.
- Student access is based on registered records.
- Roles and permissions work correctly.
- Unauthorised users cannot access protected resources.

---

# Phase 2 – Manager Dashboard and Academic Management

### Objective

Build the central management system through which academic information is created and distributed.

### 1. Manager Dashboard

- [ ] Create manager dashboard layout.
- [ ] Implement sidebar navigation.
- [ ] Add dashboard statistics.
- [ ] Display total students and divisions.
- [ ] Display assignment completion statistics.
- [ ] Display upcoming academic deadlines.

### 2. Student Management

- [ ] View registered students.
- [ ] Add individual students.
- [ ] Bulk import students through CSV.
- [ ] Edit student information.
- [ ] Assign students to divisions.
- [ ] Deactivate student access.
- [ ] Search and filter student records.

### 3. Assignment Management

- [ ] Create assignment form.
- [ ] Add assignment title and description.
- [ ] Select subject and task type.
- [ ] Assign to one or more divisions.
- [ ] Set deadlines.
- [ ] Attach relevant documents.
- [ ] Save assignments as drafts.
- [ ] Publish assignments.
- [ ] Edit existing assignments.
- [ ] Delete or archive assignments.
- [ ] Update deadlines.

### 4. Academic Scheduling

- [ ] Create timetable management interface.
- [ ] Add and edit timetable entries.
- [ ] Manage CA schedules.
- [ ] Manage examination dates.
- [ ] Add academic events.
- [ ] Assign schedules to relevant divisions.

### 5. Resource Management

- [ ] Upload academic resources.
- [ ] Organise resources by subject.
- [ ] Assign resources to divisions.
- [ ] Edit resource information.
- [ ] Delete or archive resources.

### Completion Criteria

- Managers can manage students and academic information.
- Published assignments are visible to their assigned divisions.
- Changes to shared records are reflected consistently.
- All management actions respect permissions.

---

# Phase 3 – Student Dashboard and Academic Experience

### Objective

Build the student-facing platform where students access and interact with academic information.

### 1. Student Dashboard

- [ ] Create student dashboard layout.
- [ ] Display upcoming assignments.
- [ ] Display pending and completed work.
- [ ] Display upcoming academic events.
- [ ] Display recent announcements.
- [ ] Display important academic updates.

### 2. Assignment Interface

- [ ] Display assignments assigned to the student.
- [ ] Create assignment detail page.
- [ ] Display instructions and deadlines.
- [ ] Provide access to attachments.
- [ ] Display assignment status.
- [ ] Allow students to mark assignments completed.
- [ ] Allow students to change completion status.
- [ ] Record completion timestamps.

### 3. Class Progress Tracking

- [ ] Display completion percentage.
- [ ] Display completed and pending student counts.
- [ ] Display classmates' completion statuses.
- [ ] Restrict progress visibility to authorised division members.
- [ ] Update progress when a student changes their status.

### 4. Academic Information

- [ ] Create timetable view.
- [ ] Create academic calendar.
- [ ] Display CA and examination schedules.
- [ ] Display subject-wise resources.
- [ ] Display announcements.

### Completion Criteria

- Students can access all information assigned to their division.
- Students can update their own completion status.
- Class progress is calculated accurately.
- Students cannot modify shared academic information.

---

# Phase 4 – Announcements, Notifications and Activity Logs

### Objective

Improve communication and provide visibility into important academic changes.

### Tasks

- [ ] Create announcement management.
- [ ] Support division-specific announcements.
- [ ] Create notification database structure.
- [ ] Notify students when assignments are published.
- [ ] Notify students about deadline changes.
- [ ] Notify students about new announcements.
- [ ] Implement notification read/unread status.
- [ ] Create notification centre.
- [ ] Implement activity logging for manager actions.
- [ ] Record important academic record changes.

### Completion Criteria

- Students receive relevant academic notifications.
- Announcements reach the intended audience.
- Important management actions are recorded.

---

# Phase 5 – Testing, Optimisation and Deployment

### Objective

Prepare Acadly for reliable usage.

### Tasks

- [ ] Test authentication and session handling.
- [ ] Test role-based permissions.
- [ ] Test division-level data restrictions.
- [ ] Test assignment creation and completion.
- [ ] Test CSV student imports.
- [ ] Test file uploads and downloads.
- [ ] Test database relationships.
- [ ] Implement backend error handling.
- [ ] Add frontend loading and error states.
- [ ] Optimise database queries.
- [ ] Check responsive layouts.
- [ ] Configure production environment variables.
- [ ] Deploy frontend through Vercel.
- [ ] Deploy backend through Render.
- [ ] Configure production Supabase services.
- [ ] Perform end-to-end testing.

### Completion Criteria

- Major workflows work in production.
- Sensitive data is protected.
- No critical errors remain.
- The application is accessible through its production URL.

---

# Phase 6 – Advanced Features

### Objective

Expand Acadly after the core platform becomes stable.

### Planned Enhancements

- [ ] AI-based timetable extraction from PDFs.
- [ ] Automatic academic notice processing.
- [ ] AI-powered document classification.
- [ ] Advanced division-wise analytics.
- [ ] Subject-wise academic statistics.
- [ ] Email notifications.
- [ ] Browser push notifications.
- [ ] Google Calendar integration.
- [ ] Delegated subject managers.
- [ ] Multiple institution support.
- [ ] Advanced audit logs.

These features should only be implemented after the core platform is stable.

---

## Global Definition of Done

A feature is considered complete only when:

- [ ] Frontend functionality is implemented.
- [ ] Backend functionality is implemented where required.
- [ ] Database changes and migrations are complete.
- [ ] Authentication and authorisation are verified.
- [ ] Loading, empty, and error states are handled.
- [ ] Relevant functionality has been tested.
- [ ] No existing feature has been unintentionally broken.
- [ ] Documentation is updated where necessary.

**Important:** Do not mark a feature complete simply because its UI has been created. Its actual functionality must also work.
