import {
  CalendarCheck2,
  ClipboardList,
  Clock,
  Info,
  Users,
} from "lucide-react";
import { AcademicOverviewSection } from "../../components/dashboard/AcademicOverviewSection";
import { DashboardStatCard } from "../../components/dashboard/DashboardStatCard";
import { ManagerDashboardHeader } from "../../components/dashboard/ManagerDashboardHeader";
import {
  RecentAnnouncementsSection,
  type AnnouncementPreviewItem,
} from "../../components/dashboard/RecentAnnouncementsSection";
import {
  UpcomingDeadlinesSection,
  type DeadlineItem,
} from "../../components/dashboard/UpcomingDeadlinesSection";
import { useAuth } from "../../context/AuthContext";
import "./manager-dashboard.css";

// Clearly marked UI placeholders for Phase 2 Prompt 1 (no live metrics yet).
const PLACEHOLDER_STATS = [
  {
    label: "Total Students",
    value: "—",
    caption: "Pending live roster sync",
    icon: Users,
    accent: "neutral" as const,
  },
  {
    label: "Active Assignments",
    value: "—",
    caption: "Published tasks across scope",
    icon: ClipboardList,
    accent: "blue" as const,
  },
  {
    label: "Pending Completions",
    value: "—",
    caption: "Self-reported items awaiting update",
    icon: Clock,
    accent: "rose" as const,
  },
  {
    label: "Upcoming Examinations",
    value: "—",
    caption: "Scheduled CAs and exams",
    icon: CalendarCheck2,
    accent: "neutral" as const,
  },
];

const PLACEHOLDER_DEADLINES: readonly DeadlineItem[] = [
  {
    id: "placeholder-deadline-1",
    title: "Sample Assignment Title",
    subject: "Subject Placeholder",
    dueDate: "TBD",
    status: "Due Soon",
  },
  {
    id: "placeholder-deadline-2",
    title: "Lab Submission Placeholder",
    subject: "Course Code Placeholder",
    dueDate: "TBD",
    status: "Scheduled",
  },
  {
    id: "placeholder-deadline-3",
    title: "Draft Task Placeholder",
    subject: "Subject Placeholder",
    dueDate: "TBD",
    status: "Draft",
  },
];

const PLACEHOLDER_ANNOUNCEMENTS: readonly AnnouncementPreviewItem[] = [
  {
    id: "placeholder-announcement-1",
    title: "Welcome Announcement Placeholder",
    preview:
      "Division-wide notices published by managers will appear here once announcements are connected.",
    publishedDate: "TBD",
  },
  {
    id: "placeholder-announcement-2",
    title: "Schedule Update Placeholder",
    preview:
      "Timetable revisions and examination reminders will be summarised in this feed.",
    publishedDate: "TBD",
  },
];

export function ManagerDashboardPage() {
  const { user, logout, isBusy, status } = useAuth();
  const isLoading = status === "loading";

  return (
    <div className="md-shell min-h-full pb-12">
      <ManagerDashboardHeader
        user={user}
        isBusy={isBusy}
        onLogout={() => void logout()}
        showTopBar={false}
      />

      <main className="mx-auto mt-6 max-w-6xl space-y-6 px-4 sm:px-6 lg:px-8">
        {/* Clear notice distinguishing UI placeholders from institutional data */}
        <div
          className="md-enter md-enter-delay-1 flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs leading-relaxed"
          style={{
            backgroundColor: "var(--md-surface-subtle)",
            borderColor: "var(--md-border)",
            color: "var(--md-text-secondary)",
          }}
          role="note"
        >
          <Info
            className="mt-0.5 h-3.5 w-3.5 shrink-0"
            style={{ color: "var(--md-blue)" }}
          />
          <span>
            Dashboard metrics and feed items below are placeholder previews for
            layout verification and do not represent live institutional records.
          </span>
        </div>

        {/* Summary statistic cards */}
        <section
          className="md-enter md-enter-delay-1 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
          aria-label="Academic summary statistics"
        >
          {PLACEHOLDER_STATS.map((stat) => (
            <DashboardStatCard
              key={stat.label}
              label={stat.label}
              value={stat.value}
              caption={stat.caption}
              icon={stat.icon}
              accent={stat.accent}
              isPlaceholder
              isLoading={isLoading}
            />
          ))}
        </section>

        {/* Main balanced content grid */}
        <div className="md-enter md-enter-delay-2 grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <UpcomingDeadlinesSection
              items={PLACEHOLDER_DEADLINES}
              isLoading={isLoading}
            />
          </div>
          <div className="lg:col-span-5">
            <RecentAnnouncementsSection
              items={PLACEHOLDER_ANNOUNCEMENTS}
              isLoading={isLoading}
            />
          </div>
        </div>

        {/* Compact optional academic overview */}
        <div className="md-enter md-enter-delay-3">
          <AcademicOverviewSection />
        </div>
      </main>
    </div>
  );
}

export default ManagerDashboardPage;
