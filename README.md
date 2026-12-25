# Acadly

### Your College. In Sync.

Acadly is a centralised academic coordination platform designed to simplify how colleges manage, distribute, and track academic information.

It brings assignments, academic schedules, study resources, examinations, announcements, and student progress together in one organised platform.

Rather than relying on scattered WhatsApp messages, spreadsheets, PDFs, and multiple platforms, Acadly provides a **single source of truth for academic coordination.**

---

## 1. Core Features

### Manager Panel
- Student, department, and division management.
- Create, publish, edit, and assign academic tasks.
- Manage timetables, CAs, examinations, and academic events.
- Upload and organise notes, PDFs, and learning resources.
- Publish announcements to selected divisions.
- Monitor assignment completion and class-wide progress.
- Manage deadlines and centrally update academic information.

### Student Panel
- Personalised academic dashboard.
- View assignments, instructions, attachments, and deadlines.
- Mark assignments as completed or pending.
- View classmates' assignment completion status.
- Access subject-wise notes and resources.
- View timetables, examinations, and academic events.
- Receive academic notifications and announcements.

---

## 2. System Architecture

Acadly follows a modular client-server architecture, separating the presentation layer, application logic, data layer, and external services.

### High-Level Architecture

```mermaid
flowchart TB
    U["Students / Managers"] --> FE["React + TypeScript Frontend"]
    FE --> API["REST API"]
    API --> BE["Node.js + Express Backend"]

    BE --> AUTH["Supabase Auth"]
    BE --> MW["Middleware Layer"]
    MW --> CTRL["Controllers"]
    CTRL --> SVC["Service Layer"]

    SVC --> ORM["Prisma ORM"]
    ORM --> DB[("PostgreSQL Database")]

    SVC --> STORAGE["Supabase Storage"]
    SVC --> NOTIFY["Notification Services"]

    NOTIFY --> EMAIL["Email / Web Push"]

    subgraph Infrastructure
        V["Vercel - Frontend Hosting"]
        R["Render - Backend Hosting"]
        S["Supabase - Auth, Storage"]
    end
```

### Architecture Layers

| Layer | Responsibility |
|---|---|
| Presentation Layer | Student and manager interfaces |
| API Layer | Communication between frontend and backend |
| Application Layer | Business logic and academic workflows |
| Middleware Layer | Authentication, authorization, validation |
| Data Access Layer | Database queries through Prisma |
| Database Layer | Persistent storage of academic records |
| External Services | Authentication, file storage, notifications |

The backend acts as the central authority for business rules and permissions. The frontend communicates with it through REST APIs.

---

## 3. Frontend Architecture

**Technology:** React, TypeScript, Vite, Tailwind CSS, shadcn/ui.

The frontend is structured around role-based interfaces and reusable components.

```text
frontend/
├── public/
├── src/
│   ├── assets/
│   ├── components/
│   │   ├── common/
│   │   ├── dashboard/
│   │   ├── assignments/
│   │   └── layout/
│   ├── pages/
│   │   ├── auth/
│   │   ├── student/
│   │   └── manager/
│   ├── layouts/
│   ├── hooks/
│   ├── services/
│   ├── context/
│   ├── routes/
│   ├── types/
│   ├── utils/
│   └── App.tsx
└── main.tsx
```

**Frontend responsibilities:**
- Role-based dashboards and navigation.
- Reusable UI components.
- Form handling and client-side validation.
- API communication and data fetching.
- Protected routes and session handling.
- Responsive layouts for desktop and mobile.

---

## 4. Backend Architecture

**Technology:** Node.js, Express.js, TypeScript.

Acadly uses a modular backend structure to separate request handling, business logic, and database operations.

```text
backend/
├── src/
│   ├── config/
│   ├── routes/
│   ├── controllers/
│   ├── services/
│   ├── middleware/
│   ├── validators/
│   ├── repositories/
│   ├── utils/
│   ├── types/
│   ├── app.ts
│   └── server.ts
├── prisma/
│   ├── schema.prisma
│   └── migrations/
└── package.json
```

**Backend responsibilities:**

- Handle REST API requests.
- Verify authenticated users.
- Enforce role-based and division-level permissions.
- Execute assignment and academic management workflows.
- Validate incoming data.
- Communicate with PostgreSQL and external services.
- Generate notifications and maintain activity logs.

### Typical Request Flow

```text
Frontend Request
      |
      v
Express Route
      |
      v
Authentication Middleware
      |
      v
Authorization Middleware
      |
      v
Request Validation
      |
      v
Controller
      |
      v
Service Layer
      |
      v
Prisma ORM
      |
      v
PostgreSQL
      |
      v
API Response
      |
      v
Frontend UI Update
```

---

## 5. Technology Stack Architecture

Acadly uses a combination of modern frontend, backend, database, and cloud technologies.

| Layer | Technology | Purpose |
|---|---|---|
| Frontend Framework | React | Component-based UI |
| Language | TypeScript | Type safety |
| Build Tool | Vite | Development and production builds |
| Styling | Tailwind CSS | Utility-based styling |
| UI Components | shadcn/ui | Reusable interface components |
| Backend Runtime | Node.js | Server-side execution |
| Backend Framework | Express.js | REST API development |
| Database | PostgreSQL | Relational data storage |
| ORM | Prisma | Database access and migrations |
| Authentication | Supabase Auth | User authentication and Google OAuth |
| File Storage | Supabase Storage | Academic document storage |
| Frontend Hosting | Vercel | Frontend deployment |
| Backend Hosting | Render | Backend deployment |
| AI Integration | Gemini API | Planned intelligent document processing |

### Technology Interaction

- React communicates with Express through REST APIs.
- Express handles business logic and communicates with PostgreSQL through Prisma.
- Supabase Auth manages user identity and authentication.
- The backend verifies authentication tokens and applies Acadly's own access permissions.
- Supabase Storage stores uploaded academic documents.
- Vercel and Render host the frontend and backend independently.

---

## 6. Database Architecture

**Database:** PostgreSQL  
**ORM:** Prisma

Acadly follows a relational database model to maintain consistency and relationships between institutions, users, assignments, and academic records.

### Core Database Entities

| Entity | Description |
|---|---|
| Users | Student and manager information |
| Institutions | College-level information |
| Departments | Academic departments |
| Divisions | Student groups and batches |
| Subjects | Subject information |
| Assignments | Centrally managed academic tasks |
| Assignment Completions | Individual student completion records |
| Resources | Notes, PDFs, and file references |
| Timetable | Class schedules |
| Academic Events | CAs, examinations, and events |
| Announcements | Published academic updates |
| Notifications | User-specific notifications |
| Activity Logs | Important management activities |

### Key Relationships

```mermaid
erDiagram
    INSTITUTION ||--o{ DEPARTMENT : contains
    DEPARTMENT ||--o{ DIVISION : contains
    DIVISION ||--o{ USER : has
    SUBJECT ||--o{ ASSIGNMENT : has
    ASSIGNMENT ||--o{ ASSIGNMENT_COMPLETION : tracks
    USER ||--o{ ASSIGNMENT_COMPLETION : updates
    DIVISION }o--o{ ASSIGNMENT : receives
    SUBJECT ||--o{ RESOURCE : contains
```

### Important Design Principle

Assignment information and student completion information are maintained separately.

An assignment is created once by a manager. Each assigned student receives an individual completion record linked to that assignment.

This supports:
- Individual completion tracking.
- Division-wise progress monitoring.
- Accurate completion percentages.
- Centralised deadline updates without duplicating assignment data.

---

## 7. Authentication & Authorization

**Authentication Provider:** Supabase Auth  
**Login Method:** Google OAuth

Acadly uses a controlled onboarding system rather than allowing unrestricted registration.

### Authentication Flow

1. Student signs in using their Google account.
2. Supabase Auth verifies the user's identity.
3. Backend validates the authentication token.
4. The authenticated email is matched against pre-registered student records.
5. The backend determines the user's role and assigned division.
6. Access is granted according to the user's permissions.

### Role-Based Access Control (RBAC)

| Role | Access |
|---|---|
| Super Admin | Platform and institution management |
| Manager | Academic and student management within assigned scope |
| Student | View academic information and update own completion status |

All sensitive permissions are enforced by the backend.

---

## 8. File Storage Architecture

**Storage Provider:** Supabase Storage

Academic documents are stored separately from the main relational database.

Examples include:
- Assignment question papers.
- Lecture notes and PDFs.
- Study material.
- Examination documents.
- Academic notices.

The database stores file metadata and storage references, while the actual files are maintained in storage buckets.

Access to private files is controlled through authenticated and authorised access.

---

## 9. Deployment Architecture

Acadly uses a distributed deployment model.

```mermaid
flowchart TD
    USER["User's Browser"] --> V["Vercel"]
    V --> FE["React Frontend"]
    FE --> R["Render"]
    R --> API["Express REST API"]
    API --> DB[("Supabase PostgreSQL")]
    API --> AUTH["Supabase Auth"]
    API --> FS["Supabase Storage"]
```

| Service | Deployment Responsibility |
|---|---|
| Vercel | Hosts frontend application |
| Render | Hosts backend API |
| Supabase | Database, authentication, and file storage |
| GitHub | Source code and version control |

Frontend and backend are deployed independently, allowing each application to be updated without requiring a complete platform redeployment.

---

## 10. Security Architecture

Acadly is designed with security and controlled access as core requirements.

- Google OAuth-based authentication.
- Backend-enforced role-based access control.
- Division-level data access restrictions.
- Server-side request validation.
- Secure environment variable management.
- Restricted file uploads and private storage.
- Protected API endpoints.
- Activity logging for important management operations.
- Database constraints and relational integrity.

---

## 11. Development Roadmap

| Phase | Development Scope |
|---|---|
| Phase 1 | Project foundation, authentication, database, and user management |
| Phase 2 | Manager dashboard and academic management |
| Phase 3 | Student dashboard and assignment tracking |
| Phase 4 | Timetable, examinations, and resource management |
| Phase 5 | Notifications, announcements, and analytics |
| Phase 6 | AI-powered document processing and integrations |

---

## 12. Future Enhancements

- AI-based timetable and notice extraction.
- Automated academic document processing.
- Advanced division-wise analytics.
- Email and browser push notifications.
- Google Calendar integration.
- Multiple managers with delegated permissions.

---

## Project Status

**Currently in planning and initial development.**

Acadly aims to create a scalable and centralised academic coordination ecosystem that makes academic information easier to manage, distribute, access, and track.

---

<p align="center">
  <strong>Acadly</strong><br/>
  Your College. In Sync.
</p>
