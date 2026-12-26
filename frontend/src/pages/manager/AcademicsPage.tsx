import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  BookOpen,
  Building2,
  Eye,
  Layers,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { AcademicDetailDrawer } from "../../components/academics/AcademicDetailDrawer";
import { EntityFormModal } from "../../components/academics/EntityFormModal";
import { Button } from "../../components/common/Button";
import { Card } from "../../components/common/Card";
import { ConfirmDialog } from "../../components/common/ConfirmDialog";
import { EmptyState } from "../../components/common/EmptyState";
import { IconButton } from "../../components/common/IconButton";
import { PageHeader } from "../../components/common/PageHeader";
import { Skeleton } from "../../components/common/Skeleton";
import { StatusBadge } from "../../components/common/StatusBadge";
import {
  createDepartmentApi,
  createDivisionApi,
  createSubjectApi,
  deleteDepartmentApi,
  deleteDivisionApi,
  deleteSubjectApi,
  fetchAcademicsMeta,
  fetchDepartments,
  fetchDivisions,
  fetchSubjects,
  updateDepartmentApi,
  updateDivisionApi,
  updateSubjectApi,
} from "../../services/academics.api";
import type {
  AcademicsMeta,
  DepartmentRecord,
  DivisionRecord,
  SubjectRecord,
} from "../../types/academics";

type TabKey = "departments" | "divisions" | "subjects";

const INPUT_CLASS =
  "h-9 w-full rounded-lg border px-3 text-sm outline-none transition-colors focus:border-[var(--mgr-blue)]";

export function AcademicsPage({
  initialTab = "departments",
}: {
  initialTab?: TabKey;
}) {
  const [activeTab, setActiveTab] = useState<TabKey>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);
  const [meta, setMeta] = useState<AcademicsMeta | null>(null);
  const [departments, setDepartments] = useState<DepartmentRecord[]>([]);
  const [divisions, setDivisions] = useState<DivisionRecord[]>([]);
  const [subjects, setSubjects] = useState<SubjectRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [detailTarget, setDetailTarget] = useState<{
    type: "department" | "division";
    id: string;
  } | null>(null);

  // Modal state
  const [modalMode, setModalMode] = useState<
    | null
    | { kind: "dept"; item?: DepartmentRecord }
    | { kind: "div"; item?: DivisionRecord }
    | { kind: "sub"; item?: SubjectRecord }
  >(null);
  const [formState, setFormState] = useState<Record<string, string | boolean>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Delete dialog state
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: "dept" | "div" | "sub";
    id: string;
    label: string;
  } | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadAll = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    const [metaRes, deptRes, divRes, subRes] = await Promise.all([
      fetchAcademicsMeta(),
      fetchDepartments(),
      fetchDivisions(),
      fetchSubjects(),
    ]);

    setIsLoading(false);

    const firstError =
      metaRes.error ?? deptRes.error ?? divRes.error ?? subRes.error;
    if (firstError) {
      setError(firstError.message);
      return;
    }

    setMeta(metaRes.data);
    setDepartments(deptRes.data ?? []);
    setDivisions(divRes.data ?? []);
    setSubjects(subRes.data ?? []);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const inputStyle = {
    backgroundColor: "var(--mgr-surface-subtle)",
    borderColor: "var(--mgr-border)",
    color: "var(--mgr-text-primary)",
  };

  const openCreateModal = () => {
    setFormError(null);
    const defaultInst = meta?.institutions[0]?.id ?? "";
    const manageableDepts = departments.filter((d) => d.canManageChildren);
    const defaultDept = manageableDepts[0]?.id ?? "";

    if (activeTab === "departments") {
      setFormState({
        institutionId: defaultInst,
        name: "",
        code: "",
        description: "",
      });
      setModalMode({ kind: "dept" });
    } else if (activeTab === "divisions") {
      setFormState({
        institutionId:
          manageableDepts[0]?.institutionId ?? defaultInst,
        departmentId: defaultDept,
        name: "",
        academicYear: "2026-2027",
        yearOfStudy: "",
        semester: "",
        batchLabel: "",
      });
      setModalMode({ kind: "div" });
    } else {
      setFormState({
        institutionId:
          manageableDepts[0]?.institutionId ?? defaultInst,
        departmentId: defaultDept,
        name: "",
        code: "",
        academicYear: "2026-2027",
        credits: "",
        description: "",
      });
      setModalMode({ kind: "sub" });
    }
  };

  const openEditDept = (item: DepartmentRecord) => {
    setFormError(null);
    setFormState({
      name: item.name,
      code: item.code,
      description: item.description ?? "",
      isActive: item.isActive,
    });
    setModalMode({ kind: "dept", item });
  };

  const openEditDiv = (item: DivisionRecord) => {
    setFormError(null);
    setFormState({
      name: item.name,
      academicYear: item.academicYear,
      yearOfStudy: String(item.yearOfStudy ?? ""),
      semester: String(item.semester ?? ""),
      batchLabel: item.batchLabel ?? "",
      isActive: item.isActive,
    });
    setModalMode({ kind: "div", item });
  };

  const openEditSub = (item: SubjectRecord) => {
    setFormError(null);
    setFormState({
      name: item.name,
      code: item.code,
      academicYear: item.academicYear,
      credits: String(item.credits ?? ""),
      description: item.description ?? "",
      isActive: item.isActive,
    });
    setModalMode({ kind: "sub", item });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!modalMode) return;
    setFormError(null);
    setIsSubmitting(true);

    let resultError: string | null = null;

    if (modalMode.kind === "dept") {
      if (modalMode.item) {
        const res = await updateDepartmentApi(modalMode.item.id, {
          name: String(formState.name ?? "").trim(),
          code: String(formState.code ?? "").trim(),
          description: String(formState.description ?? "").trim() || null,
          isActive: Boolean(formState.isActive),
        });
        if (res.error) resultError = res.error.message;
      } else {
        const res = await createDepartmentApi({
          institutionId: String(formState.institutionId ?? ""),
          name: String(formState.name ?? "").trim(),
          code: String(formState.code ?? "").trim(),
          description: String(formState.description ?? "").trim() || undefined,
        });
        if (res.error) resultError = res.error.message;
      }
    } else if (modalMode.kind === "div") {
      const deptObj = departments.find((d) => d.id === String(formState.departmentId ?? ""));
      if (modalMode.item) {
        const res = await updateDivisionApi(modalMode.item.id, {
          name: String(formState.name ?? "").trim(),
          academicYear: String(formState.academicYear ?? "").trim(),
          yearOfStudy: formState.yearOfStudy ? Number(formState.yearOfStudy) : null,
          semester: formState.semester ? Number(formState.semester) : null,
          batchLabel: String(formState.batchLabel ?? "").trim() || null,
          isActive: Boolean(formState.isActive),
        });
        if (res.error) resultError = res.error.message;
      } else {
        const res = await createDivisionApi({
          institutionId: deptObj?.institutionId ?? String(formState.institutionId ?? ""),
          departmentId: String(formState.departmentId ?? ""),
          name: String(formState.name ?? "").trim(),
          academicYear: String(formState.academicYear ?? "").trim(),
          yearOfStudy: formState.yearOfStudy ? Number(formState.yearOfStudy) : undefined,
          semester: formState.semester ? Number(formState.semester) : undefined,
          batchLabel: String(formState.batchLabel ?? "").trim() || undefined,
        });
        if (res.error) resultError = res.error.message;
      }
    } else {
      const deptObj = departments.find((d) => d.id === String(formState.departmentId ?? ""));
      if (modalMode.item) {
        const res = await updateSubjectApi(modalMode.item.id, {
          name: String(formState.name ?? "").trim(),
          code: String(formState.code ?? "").trim(),
          academicYear: String(formState.academicYear ?? "").trim(),
          credits: formState.credits !== "" ? Number(formState.credits) : null,
          description: String(formState.description ?? "").trim() || null,
          isActive: Boolean(formState.isActive),
        });
        if (res.error) resultError = res.error.message;
      } else {
        const res = await createSubjectApi({
          institutionId: deptObj?.institutionId ?? String(formState.institutionId ?? ""),
          departmentId: String(formState.departmentId ?? ""),
          name: String(formState.name ?? "").trim(),
          code: String(formState.code ?? "").trim(),
          academicYear: String(formState.academicYear ?? "").trim(),
          credits: formState.credits !== "" ? Number(formState.credits) : undefined,
          description: String(formState.description ?? "").trim() || undefined,
        });
        if (res.error) resultError = res.error.message;
      }
    }

    setIsSubmitting(false);

    if (resultError) {
      setFormError(resultError);
      return;
    }

    setModalMode(null);
    void loadAll();
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteError(null);
    setIsDeleting(true);

    const res =
      deleteTarget.kind === "dept"
        ? await deleteDepartmentApi(deleteTarget.id)
        : deleteTarget.kind === "div"
          ? await deleteDivisionApi(deleteTarget.id)
          : await deleteSubjectApi(deleteTarget.id);

    setIsDeleting(false);

    if (res.error) {
      setDeleteError(res.error.message);
      setDeleteTarget(null);
      return;
    }

    setDeleteTarget(null);
    void loadAll();
  };

  const canAddCurrent =
    activeTab === "departments"
      ? Boolean(meta?.capabilities.canCreateDepartment)
      : Boolean(meta?.capabilities.canCreateDivisionOrSubject);

  const tabs: Array<{ key: TabKey; label: string; count: number; icon: typeof Building2 }> = [
    { key: "departments", label: "Departments", count: departments.length, icon: Building2 },
    { key: "divisions", label: "Divisions", count: divisions.length, icon: Layers },
    { key: "subjects", label: "Subjects", count: subjects.length, icon: BookOpen },
  ];

  const manageableDepartments = departments.filter((d) => d.canManageChildren);

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        title="Departments & Divisions"
        description="Manage departments, student divisions, and academic subjects within your authorised scope."
        actions={
          canAddCurrent ? (
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={openCreateModal}
            >
              Add{" "}
              {activeTab === "departments"
                ? "Department"
                : activeTab === "divisions"
                  ? "Division"
                  : "Subject"}
            </Button>
          ) : undefined
        }
      />

      {/* Segmented Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Academic structure sections"
        className="inline-flex flex-wrap gap-1 rounded-xl border p-1"
        style={{
          backgroundColor: "var(--mgr-surface-subtle)",
          borderColor: "var(--mgr-border)",
        }}
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => {
                setDeleteError(null);
                setActiveTab(tab.key);
              }}
              className="mgr-press inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium sm:text-sm"
              style={{
                backgroundColor: isActive ? "var(--mgr-surface)" : "transparent",
                color: isActive ? "var(--mgr-text-primary)" : "var(--mgr-text-secondary)",
                border: isActive
                  ? "1px solid var(--mgr-border-hover)"
                  : "1px solid transparent",
              }}
            >
              <Icon
                className="h-3.5 w-3.5"
                style={{ color: isActive ? "var(--mgr-blue)" : undefined }}
              />
              <span>{tab.label}</span>
              <span
                className="rounded px-1.5 py-0.5 text-[10px] tabular-nums"
                style={{
                  backgroundColor: "var(--mgr-surface-subtle)",
                  color: "var(--mgr-text-muted)",
                }}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {(error || deleteError) && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs sm:text-sm"
          style={{
            backgroundColor: "var(--mgr-rose-soft)",
            borderColor: "var(--mgr-rose-border)",
            color: "var(--mgr-text-primary)",
          }}
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              style={{ color: "var(--mgr-rose)" }}
            />
            <span>{deleteError ?? error}</span>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setDeleteError(null);
              void loadAll();
            }}
          >
            {deleteError ? "Dismiss" : "Retry"}
          </Button>
        </div>
      )}

      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="space-y-3 p-5">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-9 rounded-lg" />
            ))}
          </div>
        ) : activeTab === "departments" ? (
          departments.length === 0 ? (
            <EmptyState
              icon={<Building2 className="h-5 w-5" />}
              title="No departments found"
              description="Departments within your authorised scope will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left">
                <thead>
                  <tr
                    className="border-b text-[11px] font-medium uppercase tracking-wider"
                    style={{
                      borderColor: "var(--mgr-border)",
                      backgroundColor: "var(--mgr-surface-subtle)",
                      color: "var(--mgr-text-muted)",
                    }}
                  >
                    <th className="px-5 py-3 font-medium">Department</th>
                    <th className="px-4 py-3 font-medium">Code</th>
                    <th className="px-4 py-3 text-right font-medium">Divisions</th>
                    <th className="px-4 py-3 text-right font-medium">Subjects</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-5 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {departments.map((d, idx) => (
                    <tr
                      key={d.id}
                      style={
                        idx < departments.length - 1
                          ? { borderBottom: "1px solid var(--mgr-border)" }
                          : undefined
                      }
                    >
                      <td
                        className="px-5 py-3.5 text-sm font-medium"
                        style={{ color: "var(--mgr-text-primary)" }}
                      >
                        {d.name}
                      </td>
                      <td
                        className="px-4 py-3.5 text-xs sm:text-sm"
                        style={{ color: "var(--mgr-text-secondary)" }}
                      >
                        {d.code}
                      </td>
                      <td
                        className="px-4 py-3.5 text-right text-xs tabular-nums sm:text-sm"
                        style={{ color: "var(--mgr-text-secondary)" }}
                      >
                        {d._count.divisions}
                      </td>
                      <td
                        className="px-4 py-3.5 text-right text-xs tabular-nums sm:text-sm"
                        style={{ color: "var(--mgr-text-secondary)" }}
                      >
                        {d._count.subjects}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge tone={d.isActive ? "success" : "neutral"}>
                          {d.isActive ? "Active" : "Inactive"}
                        </StatusBadge>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <IconButton
                            label="View department"
                            size="sm"
                            onClick={() =>
                              setDetailTarget({ type: "department", id: d.id })
                            }
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </IconButton>
                          {d.canEdit && (
                            <IconButton
                              label="Edit department"
                              size="sm"
                              onClick={() => openEditDept(d)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </IconButton>
                          )}
                          {d.canDelete && (
                            <IconButton
                              label="Delete department"
                              size="sm"
                              onClick={() =>
                                setDeleteTarget({
                                  kind: "dept",
                                  id: d.id,
                                  label: `${d.name} (${d.code})`,
                                })
                              }
                            >
                              <Trash2
                                className="h-3.5 w-3.5"
                                style={{ color: "var(--mgr-rose)" }}
                              />
                            </IconButton>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : activeTab === "divisions" ? (
          divisions.length === 0 ? (
            <EmptyState
              icon={<Layers className="h-5 w-5" />}
              title="No divisions found"
              description="Divisions within your authorised scope will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[660px] border-collapse text-left">
                <thead>
                  <tr
                    className="border-b text-[11px] font-medium uppercase tracking-wider"
                    style={{
                      borderColor: "var(--mgr-border)",
                      backgroundColor: "var(--mgr-surface-subtle)",
                      color: "var(--mgr-text-muted)",
                    }}
                  >
                    <th className="px-5 py-3 font-medium">Division</th>
                    <th className="px-4 py-3 font-medium">Department</th>
                    <th className="px-4 py-3 font-medium">Academic Year</th>
                    <th className="px-4 py-3 text-right font-medium">Students</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-5 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {divisions.map((div, idx) => (
                    <tr
                      key={div.id}
                      style={
                        idx < divisions.length - 1
                          ? { borderBottom: "1px solid var(--mgr-border)" }
                          : undefined
                      }
                    >
                      <td
                        className="px-5 py-3.5 text-sm font-medium"
                        style={{ color: "var(--mgr-text-primary)" }}
                      >
                        {div.name}
                      </td>
                      <td
                        className="px-4 py-3.5 text-xs sm:text-sm"
                        style={{ color: "var(--mgr-text-secondary)" }}
                      >
                        {div.department.code} — {div.department.name}
                      </td>
                      <td
                        className="px-4 py-3.5 text-xs tabular-nums sm:text-sm"
                        style={{ color: "var(--mgr-text-secondary)" }}
                      >
                        {div.academicYear}
                      </td>
                      <td
                        className="px-4 py-3.5 text-right text-xs tabular-nums sm:text-sm"
                        style={{ color: "var(--mgr-text-secondary)" }}
                      >
                        {div._count.students}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge tone={div.isActive ? "success" : "neutral"}>
                          {div.isActive ? "Active" : "Inactive"}
                        </StatusBadge>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <IconButton
                            label="View division"
                            size="sm"
                            onClick={() =>
                              setDetailTarget({ type: "division", id: div.id })
                            }
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </IconButton>
                          {div.canEdit && (
                            <IconButton
                              label="Edit division"
                              size="sm"
                              onClick={() => openEditDiv(div)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </IconButton>
                          )}
                          {div.canDelete && (
                            <IconButton
                              label="Delete division"
                              size="sm"
                              onClick={() =>
                                setDeleteTarget({
                                  kind: "div",
                                  id: div.id,
                                  label: `Division ${div.name} (${div.academicYear})`,
                                })
                              }
                            >
                              <Trash2
                                className="h-3.5 w-3.5"
                                style={{ color: "var(--mgr-rose)" }}
                              />
                            </IconButton>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : subjects.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="h-5 w-5" />}
            title="No subjects found"
            description="Subjects within your authorised scope will appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse text-left">
              <thead>
                <tr
                  className="border-b text-[11px] font-medium uppercase tracking-wider"
                  style={{
                    borderColor: "var(--mgr-border)",
                    backgroundColor: "var(--mgr-surface-subtle)",
                    color: "var(--mgr-text-muted)",
                  }}
                >
                  <th className="px-5 py-3 font-medium">Subject</th>
                  <th className="px-4 py-3 font-medium">Code</th>
                  <th className="px-4 py-3 font-medium">Department</th>
                  <th className="px-4 py-3 font-medium">Academic Year</th>
                  <th className="px-4 py-3 font-medium">Linked Divisions</th>
                  <th className="px-5 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {subjects.map((sub, idx) => (
                  <tr
                    key={sub.id}
                    style={
                      idx < subjects.length - 1
                        ? { borderBottom: "1px solid var(--mgr-border)" }
                        : undefined
                    }
                  >
                    <td
                      className="px-5 py-3.5 text-sm font-medium"
                      style={{ color: "var(--mgr-text-primary)" }}
                    >
                      {sub.name}
                    </td>
                    <td
                      className="px-4 py-3.5 text-xs sm:text-sm"
                      style={{ color: "var(--mgr-text-secondary)" }}
                    >
                      {sub.code}
                    </td>
                    <td
                      className="px-4 py-3.5 text-xs sm:text-sm"
                      style={{ color: "var(--mgr-text-secondary)" }}
                    >
                      {sub.department.code}
                    </td>
                    <td
                      className="px-4 py-3.5 text-xs tabular-nums sm:text-sm"
                      style={{ color: "var(--mgr-text-secondary)" }}
                    >
                      {sub.academicYear}
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      {sub.linkedDivisions.length === 0 ? (
                        <span style={{ color: "var(--mgr-text-muted)" }}>
                          Via schedules
                        </span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {sub.linkedDivisions.map((dv) => (
                            <StatusBadge key={dv.id} tone="blue">
                              {dv.name}
                            </StatusBadge>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        {sub.canEdit && (
                          <IconButton
                            label="Edit subject"
                            size="sm"
                            onClick={() => openEditSub(sub)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </IconButton>
                        )}
                        {sub.canDelete && (
                          <IconButton
                            label="Delete subject"
                            size="sm"
                            onClick={() =>
                              setDeleteTarget({
                                kind: "sub",
                                id: sub.id,
                                label: `${sub.code} — ${sub.name}`,
                              })
                            }
                          >
                            <Trash2
                              className="h-3.5 w-3.5"
                              style={{ color: "var(--mgr-rose)" }}
                            />
                          </IconButton>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Create / Edit Modal */}
      <EntityFormModal
        open={modalMode !== null}
        title={
          modalMode?.kind === "dept"
            ? modalMode.item
              ? "Edit Department"
              : "Add Department"
            : modalMode?.kind === "div"
              ? modalMode.item
                ? "Edit Division"
                : "Add Division"
              : modalMode?.item
                ? "Edit Subject"
                : "Add Subject"
        }
        submitLabel={modalMode?.item ? "Save Changes" : "Create"}
        isSubmitting={isSubmitting}
        error={formError}
        onClose={() => setModalMode(null)}
        onSubmit={(e) => void handleSubmit(e)}
      >
        {modalMode?.kind === "dept" && !modalMode.item && (meta?.institutions.length ?? 0) > 1 && (
          <div className="space-y-1.5">
            <label className="text-xs font-medium" style={{ color: "var(--mgr-text-secondary)" }}>
              Institution *
            </label>
            <select
              required
              value={String(formState.institutionId ?? "")}
              onChange={(e) => setFormState((s) => ({ ...s, institutionId: e.target.value }))}
              className={INPUT_CLASS}
              style={inputStyle}
            >
              {meta?.institutions.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name} ({i.code})
                </option>
              ))}
            </select>
          </div>
        )}

        {(modalMode?.kind === "div" || modalMode?.kind === "sub") && !modalMode.item && (
          <div className="space-y-1.5">
            <label className="text-xs font-medium" style={{ color: "var(--mgr-text-secondary)" }}>
              Department *
            </label>
            <select
              required
              value={String(formState.departmentId ?? "")}
              onChange={(e) => setFormState((s) => ({ ...s, departmentId: e.target.value }))}
              className={INPUT_CLASS}
              style={inputStyle}
            >
              {manageableDepartments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.code})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="space-y-1.5">
          <label className="text-xs font-medium" style={{ color: "var(--mgr-text-secondary)" }}>
            Name *
          </label>
          <input
            type="text"
            required
            value={String(formState.name ?? "")}
            onChange={(e) => setFormState((s) => ({ ...s, name: e.target.value }))}
            className={INPUT_CLASS}
            style={inputStyle}
          />
        </div>

        {(modalMode?.kind === "dept" || modalMode?.kind === "sub") && (
          <div className="space-y-1.5">
            <label className="text-xs font-medium" style={{ color: "var(--mgr-text-secondary)" }}>
              Code *
            </label>
            <input
              type="text"
              required
              value={String(formState.code ?? "")}
              onChange={(e) => setFormState((s) => ({ ...s, code: e.target.value }))}
              placeholder={modalMode.kind === "dept" ? "e.g. CS" : "e.g. CS301"}
              className={INPUT_CLASS}
              style={inputStyle}
            />
          </div>
        )}

        {(modalMode?.kind === "div" || modalMode?.kind === "sub") && (
          <div className="space-y-1.5">
            <label className="text-xs font-medium" style={{ color: "var(--mgr-text-secondary)" }}>
              Academic Year *
            </label>
            <input
              type="text"
              required
              value={String(formState.academicYear ?? "")}
              onChange={(e) => setFormState((s) => ({ ...s, academicYear: e.target.value }))}
              placeholder="2026-2027"
              className={INPUT_CLASS}
              style={inputStyle}
            />
          </div>
        )}

        {modalMode?.kind === "sub" && (
          <div className="space-y-1.5">
            <label className="text-xs font-medium" style={{ color: "var(--mgr-text-secondary)" }}>
              Credits
            </label>
            <input
              type="number"
              step="0.5"
              min="0"
              max="30"
              value={String(formState.credits ?? "")}
              onChange={(e) => setFormState((s) => ({ ...s, credits: e.target.value }))}
              placeholder="Optional"
              className={INPUT_CLASS}
              style={inputStyle}
            />
          </div>
        )}

        {modalMode?.kind === "div" && (
          <div className="space-y-1.5">
            <label className="text-xs font-medium" style={{ color: "var(--mgr-text-secondary)" }}>
              Batch Label
            </label>
            <input
              type="text"
              value={String(formState.batchLabel ?? "")}
              onChange={(e) => setFormState((s) => ({ ...s, batchLabel: e.target.value }))}
              placeholder="Optional (e.g. 2024-2028)"
              className={INPUT_CLASS}
              style={inputStyle}
            />
          </div>
        )}

        {modalMode?.item && (
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs" style={{ color: "var(--mgr-text-secondary)" }}>
            <input
              type="checkbox"
              checked={Boolean(formState.isActive)}
              onChange={(e) => setFormState((s) => ({ ...s, isActive: e.target.checked }))}
              className="accent-[var(--mgr-blue)]"
            />
            Active
          </label>
        )}
      </EntityFormModal>

      <AcademicDetailDrawer
        target={detailTarget}
        onClose={() => setDetailTarget(null)}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete record?"
        description={`Are you sure you want to permanently delete ${deleteTarget?.label ?? "this record"}? Records with dependent students or academic data cannot be deleted and should be deactivated instead.`}
        confirmLabel="Delete"
        danger
        isBusy={isDeleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}

export default AcademicsPage;
