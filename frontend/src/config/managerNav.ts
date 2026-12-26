import {
  BookOpen,
  Building2,
  CalendarDays,
  ClipboardList,
  FileCheck2,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Settings,
  UserCircle2,
  Users,
  type LucideIcon,
} from "lucide-react";

export interface ManagerNavItem {
  id: string;
  label: string;
  path?: string;
  icon: LucideIcon;
  end?: boolean;
  action?: "logout";
  description?: string;
}

export interface ManagerNavSection {
  id: string;
  label: string;
  items: readonly ManagerNavItem[];
}

export const MANAGER_NAV_SECTIONS: readonly ManagerNavSection[] = [
  {
    id: "overview",
    label: "Overview",
    items: [
      {
        id: "dashboard",
        label: "Dashboard",
        path: "/manager",
        icon: LayoutDashboard,
        end: true,
        description: "Academic coordination overview.",
      },
    ],
  },
  {
    id: "academic-management",
    label: "Academic Management",
    items: [
      {
        id: "students",
        label: "Students",
        path: "/manager/students",
        icon: Users,
        description:
          "Pre-registration, CSV onboarding, and division rosters will be connected here.",
      },
      {
        id: "departments",
        label: "Departments & Divisions",
        path: "/manager/departments",
        icon: Building2,
        description:
          "Department hierarchy, batches, and division organisation will be available here.",
      },
      {
        id: "subjects",
        label: "Subjects",
        path: "/manager/subjects",
        icon: BookOpen,
        description:
          "Subject catalogue and academic-year course mapping will appear here.",
      },
      {
        id: "assignments",
        label: "Assignments",
        path: "/manager/assignments",
        icon: ClipboardList,
        description:
          "Centralised assignment creation, publishing, and deadline tracking will live here.",
      },
      {
        id: "timetable",
        label: "Timetable",
        path: "/manager/timetable",
        icon: CalendarDays,
        description:
          "Weekly class schedules and room allocations will be managed from this view.",
      },
      {
        id: "examinations",
        label: "Examinations",
        path: "/manager/examinations",
        icon: FileCheck2,
        description:
          "CA schedules, practicals, and examination dates will be configured here.",
      },
      {
        id: "resources",
        label: "Resources",
        path: "/manager/resources",
        icon: FolderOpen,
        description:
          "Subject-wise notes, PDFs, and study materials will be managed here.",
      },
    ],
  },
  {
    id: "communication",
    label: "Communication",
    items: [
      {
        id: "announcements",
        label: "Announcements",
        path: "/manager/announcements",
        icon: Megaphone,
        description:
          "Division- and institution-wide academic announcements will be published here.",
      },
    ],
  },
  {
    id: "account",
    label: "Account",
    items: [
      {
        id: "settings",
        label: "Settings",
        path: "/manager/settings",
        icon: Settings,
        description:
          "Workspace preferences and manager configuration will appear here.",
      },
      {
        id: "profile",
        label: "Profile",
        path: "/manager/profile",
        icon: UserCircle2,
        description:
          "Manager account details and authorised scope summary will appear here.",
      },
      {
        id: "logout",
        label: "Logout",
        icon: LogOut,
        action: "logout",
      },
    ],
  },
];

export const ALL_MANAGER_NAV_ITEMS: readonly ManagerNavItem[] =
  MANAGER_NAV_SECTIONS.flatMap((section) => section.items);

export function findActiveManagerNavItem(pathname: string): ManagerNavItem {
  const normalized = pathname.replace(/\/+$/, "") || "/";
  const match = ALL_MANAGER_NAV_ITEMS.find((item) => {
    if (!item.path) return false;
    if (item.end) return normalized === item.path;
    return normalized === item.path || normalized.startsWith(`${item.path}/`);
  });
  return match ?? ALL_MANAGER_NAV_ITEMS[0];
}
