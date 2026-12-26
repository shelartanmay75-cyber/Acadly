import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CalendarCheck2,
  ClipboardList,
  Clock,
  RefreshCw,
  Users,
} from "lucide-react";
import { Button } from "../../components/common/Button";
import { AcademicOverviewSection } from "../../components/dashboard/AcademicOverviewSection";
import { DashboardStatCard } from "../../components/dashboard/DashboardStatCard";
import { ManagerDashboardHeader } from "../../components/dashboard/ManagerDashboardHeader";
import { RecentAnnouncementsSection } from "../../components/dashboard/RecentAnnouncementsSection";
import { UpcomingDeadlinesSection } from "../../components/dashboard/UpcomingDeadlinesSection";
import { useAuth } from "../../context/AuthContext";
import { fetchManagerDashboard } from "../../services/api";
import type { ManagerDashboardData } from "../../types/dashboard";
import "./manager-dashboard.css";

function formatCount(value: number | undefined): string {
  if (value === undefined) return "—";
  return new Intl.NumberFormat().format(value);
}

export function ManagerDashboardPage() {
  const { user, logout, isBusy, status } = useAuth();
  const [data, setData] = useState<ManagerDashboardData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setError(null);

    const result = await fetchManagerDashboard();
    if (result.error || !result.data) {
      setError(
        result.error?.message ?? "Unable to load dashboard data right now."
      );
      setIsLoading(false);
      setIsRefreshing(false);
      return;
    }

    setData(result.data);
    setIsLoading(false);
    setIsRefreshing(false);
  }, []);

  useEffect(() => {
    if (status === "authenticated") {
      void loadDashboard(false);
    }
  }, [status, loadDashboard]);

  const showSkeleton = status === "loading" || isLoading;

  const stats = [
    {
      label: "Total Students",
      value: formatCount(data?.stats.totalStudents),
      caption: "Active students in authorised scope",
      icon: Users,
      accent: "neutral" as const,
    },
    {
      label: "Active Assignments",
      value: formatCount(data?.stats.activeAssignments),
      caption: "Published & unarchived tasks",
      icon: ClipboardList,
      accent: "blue" as const,
    },
    {
      label: "Pending Completions",
      value: formatCount(data?.stats.pendingCompletions),
      caption: "Pending records on published tasks",
      icon: Clock,
      accent: "rose" as const,
    },
    {
      label: "Upcoming Examinations",
      value: formatCount(data?.stats.upcomingExaminations),
      caption: "Unarchived exams from today onward",
      icon: CalendarCheck2,
      accent: "neutral" as const,
    },
  ];

  return (
    <div className="md-shell min-h-full pb-12">
      <ManagerDashboardHeader
        user={user}
        isBusy={isBusy}
        onLogout={() => void logout()}
        showTopBar={false}
      />

      <main className="mx-auto mt-6 max-w-6xl space-y-6 px-4 sm:px-6 lg:px-8">
        {/* Refresh toolbar */}
        <div className="md-enter md-enter-delay-1 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs" style={{ color: "var(--md-text-muted)" }}>
            {showSkeleton
              ? "Loading live statistics…"
              : error
                ? "Could not synchronise latest data."
                : data
                  ? `Showing live data for ${data.overview.scopeLabel.toLowerCase()}.`
                  : "No data loaded."}
          </p>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => void loadDashboard(true)}
            disabled={showSkeleton || isRefreshing}
            leftIcon={
              <RefreshCw
                className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
              />
            }
          >
            {isRefreshing ? "Refreshing…" : "Refresh"}
          </Button>
        </div>

        {/* Graceful API error banner */}
        {error && !showSkeleton && (
          <div
            role="alert"
            className="md-enter flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs sm:text-sm"
            style={{
              backgroundColor: "var(--md-rose-soft)",
              borderColor: "var(--md-rose-border)",
              color: "var(--md-text-primary)",
            }}
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                style={{ color: "var(--md-rose)" }}
              />
              <span>{error}</span>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void loadDashboard(true)}
            >
              Retry
            </Button>
          </div>
        )}

        {/* Summary statistic cards */}
        <section
          className="md-enter md-enter-delay-1 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
          aria-label="Academic summary statistics"
        >
          {stats.map((stat) => (
            <DashboardStatCard
              key={stat.label}
              label={stat.label}
              value={stat.value}
              caption={stat.caption}
              icon={stat.icon}
              accent={stat.accent}
              isPlaceholder={false}
              isLoading={showSkeleton}
            />
          ))}
        </section>

        {/* Main balanced content grid */}
        <div className="md-enter md-enter-delay-2 grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <UpcomingDeadlinesSection
              upcoming={data?.deadlines.upcoming ?? []}
              overdue={data?.deadlines.overdue ?? []}
              isLoading={showSkeleton}
              error={error}
            />
          </div>
          <div className="lg:col-span-5">
            <RecentAnnouncementsSection
              items={data?.announcements ?? []}
              isLoading={showSkeleton}
              error={error}
            />
          </div>
        </div>

        {/* Compact academic overview */}
        <div className="md-enter md-enter-delay-3">
          <AcademicOverviewSection
            overview={data?.overview ?? null}
            isLoading={showSkeleton}
          />
        </div>
      </main>
    </div>
  );
}

export default ManagerDashboardPage;
