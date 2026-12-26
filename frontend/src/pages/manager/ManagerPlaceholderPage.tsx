import { Card } from "../../components/common/Card";
import { EmptyState } from "../../components/common/EmptyState";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
import type { ManagerNavItem } from "../../config/managerNav";

interface ManagerPlaceholderPageProps {
  item: ManagerNavItem;
}

/**
 * Minimal navigation destination shell for upcoming Manager modules.
 * Confirms active routing, breadcrumbs, and mobile drawer dismissal without
 * implementing module functionality prematurely.
 */
export function ManagerPlaceholderPage({ item }: ManagerPlaceholderPageProps) {
  const Icon = item.icon;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        title={item.label}
        badge={<StatusBadge tone="blue">Navigation Shell</StatusBadge>}
        description={
          item.description ??
          `This ${item.label.toLowerCase()} section will be implemented in an upcoming Phase 2 step.`
        }
      />

      <Card>
        <EmptyState
          icon={<Icon className="h-5 w-5" strokeWidth={1.8} />}
          title={`${item.label} module is not yet implemented`}
          description="Use the sidebar navigation to return to Dashboard or inspect other sections of the Manager shell."
        />
      </Card>
    </div>
  );
}

export default ManagerPlaceholderPage;
