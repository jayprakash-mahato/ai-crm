import { useCallback, useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Eye, Pencil, Plus, Search, UserRound, UserRoundX } from "lucide-react";
import { toast } from "sonner";
import { Avatar, Badge, Button, Card, Dialog, Field, Input, Select, Spinner } from "../components/ui";
import { EmptyState } from "../components/common/EmptyState";
import { PageHeader } from "../components/common/PageHeader";
import { employeesApi } from "../lib/services";
import { shortDate } from "../lib/format";

const EMPTY_FORM = {
  name: "",
  email: "",
  password: "",
  confirmPassword: "",
  department: "",
  designation: "",
  profileImage: "",
};

function EmployeeFormDialog({ open, employee, onClose, onSaved }) {
  const isEditing = Boolean(employee);
  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: EMPTY_FORM });
  const password = useWatch({ control, name: "password" });

  useEffect(() => {
    if (!open) return;
    reset(
      employee
        ? {
            ...EMPTY_FORM,
            name: employee.name || "",
            email: employee.email || "",
            department: employee.department || "",
            designation: employee.designation || "",
            profileImage: employee.profileImage || "",
          }
        : EMPTY_FORM,
    );
  }, [employee, open, reset]);

  const submit = async (values) => {
    const payload = {
      name: values.name.trim(),
      email: values.email.trim(),
      department: values.department.trim(),
      designation: values.designation.trim(),
      profileImage: values.profileImage.trim(),
    };
    try {
      if (isEditing) {
        await employeesApi.update(employee._id, payload);
        toast.success("Employee updated");
      } else {
        await employeesApi.create({ ...payload, password: values.password });
        toast.success("Employee account created");
      }
      onSaved();
      onClose();
    } catch (error) {
      toast.error(error.message || "Could not save employee");
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={isEditing ? "Edit employee" : "Add employee"}
      description="Employee accounts are created and managed by an Admin."
      className="max-w-2xl"
    >
      <form onSubmit={handleSubmit(submit)} className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" error={errors.name?.message}>
          <Input
            autoComplete="name"
            {...register("name", { required: "Name is required", maxLength: 160 })}
          />
        </Field>
        <Field label="Email" error={errors.email?.message}>
          <Input
            type="email"
            autoComplete="email"
            {...register("email", {
              required: "Email is required",
              pattern: { value: /^\S+@\S+\.\S+$/, message: "Enter a valid email" },
              maxLength: 254,
            })}
          />
        </Field>
        <Field label="Department" error={errors.department?.message}>
          <Input
            {...register("department", {
              required: "Department is required",
              maxLength: 120,
            })}
          />
        </Field>
        <Field label="Designation" error={errors.designation?.message}>
          <Input
            {...register("designation", {
              required: "Designation is required",
              maxLength: 120,
            })}
          />
        </Field>
        {!isEditing && (
          <>
            <Field label="Temporary password" error={errors.password?.message}>
              <Input
                type="password"
                autoComplete="new-password"
                {...register("password", {
                  required: "Password is required",
                  minLength: { value: 12, message: "Use at least 12 characters" },
                  validate: (value) =>
                    new TextEncoder().encode(value).length <= 72 ||
                    "Password must be no more than 72 UTF-8 bytes",
                })}
              />
            </Field>
            <Field label="Confirm password" error={errors.confirmPassword?.message}>
              <Input
                type="password"
                autoComplete="new-password"
                {...register("confirmPassword", {
                  required: "Confirm the password",
                  validate: (value) =>
                    value === password || "Passwords do not match",
                })}
              />
            </Field>
          </>
        )}
        <Field label="Profile image URL (optional)" className="sm:col-span-2">
          <Input
            type="url"
            placeholder="https://example.com/profile.jpg"
            {...register("profileImage", { maxLength: 2048 })}
          />
        </Field>
        <div className="flex justify-end gap-2 pt-2 sm:col-span-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={isSubmitting}>
            {isEditing ? "Save changes" : "Create employee"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export default function Employees() {
  const [employees, setEmployees] = useState([]);
  const [query, setQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [details, setDetails] = useState(null);

  const load = useCallback(async () => {
    try {
      const response = await employeesApi.list({
        page,
        limit: 50,
        ...(query.trim() ? { q: query.trim() } : {}),
        ...(activeFilter ? { isActive: activeFilter } : {}),
      });
      setEmployees(response.employees);
      setPages(response.pages);
      setLoadError("");
    } catch (error) {
      setLoadError(error.message || "Could not load employees");
    } finally {
      setLoading(false);
    }
  }, [activeFilter, page, query]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (employee) => {
    setEditing(employee);
    setFormOpen(true);
  };
  const toggleActive = async (employee) => {
    try {
      await employeesApi.setActive(employee._id, !employee.isActive);
      toast.success(employee.isActive ? "Employee deactivated" : "Employee activated");
      await load();
    } catch (error) {
      toast.error(error.message || "Could not update employee status");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Employees"
        subtitle="Manage workspace access, employee details, and account status."
      >
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" /> Add employee
        </Button>
      </PageHeader>

      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
          <Field label="Search employees">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
              <Input
                value={query}
                onChange={(event) => {
                  setLoading(true);
                  setPage(1);
                  setQuery(event.target.value);
                }}
                placeholder="Name, email, department"
                className="pl-9"
              />
            </div>
          </Field>
          <Field label="Account status">
            <Select
              value={activeFilter}
              onChange={(event) => {
                setLoading(true);
                setPage(1);
                setActiveFilter(event.target.value);
              }}
            >
              <option value="">All statuses</option>
              <option value="true">Active</option>
              <option value="false">Inactive</option>
            </Select>
          </Field>
        </div>
      </Card>

      {loadError && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <span>{loadError}</span>
          <Button size="sm" variant="outline" onClick={() => { setLoading(true); void load(); }}>Retry</Button>
        </div>
      )}

      <Card className="overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-16" role="status"><Spinner /></div>
        ) : employees.length === 0 ? (
          <EmptyState
            icon={UserRound}
            title="No employees found"
            description={query || activeFilter ? "Try changing the search or status filter." : "Create an employee account to start assigning project work."}
            action={!query && !activeFilter ? <Button onClick={openCreate}><Plus className="h-4 w-4" /> Add employee</Button> : null}
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-surface-muted text-xs uppercase tracking-wide text-ink-soft">
                  <tr>
                    <th scope="col" className="px-5 py-3">Employee</th>
                    <th scope="col" className="px-5 py-3">Department</th>
                    <th scope="col" className="px-5 py-3">Designation</th>
                    <th scope="col" className="px-5 py-3">Status</th>
                    <th scope="col" className="px-5 py-3">Joined</th>
                    <th scope="col" className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {employees.map((employee) => (
                    <tr key={employee._id} className="hover:bg-surface-muted/60">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <Avatar name={employee.name} src={employee.profileImage} />
                          <div className="min-w-0">
                            <p className="truncate font-medium text-ink">{employee.name}</p>
                            <p className="truncate text-xs text-ink-soft">{employee.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-4 text-ink-soft">{employee.department || "—"}</td>
                      <td className="px-5 py-4 text-ink-soft">{employee.designation || "—"}</td>
                      <td className="px-5 py-4">
                        <Badge className={employee.isActive ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}>
                          {employee.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </td>
                      <td className="px-5 py-4 text-ink-soft">{shortDate(employee.createdAt)}</td>
                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="sm" onClick={() => setDetails(employee)} aria-label={`View ${employee.name}`}>
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => openEdit(employee)} aria-label={`Edit ${employee.name}`}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => void toggleActive(employee)} aria-label={employee.isActive ? `Deactivate ${employee.name}` : `Activate ${employee.name}`}>
                            {employee.isActive ? <UserRoundX className="h-4 w-4" /> : <UserRound className="h-4 w-4" />}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-line px-5 py-3 text-sm text-ink-soft">
              <span>Page {page} of {Math.max(pages, 1)}</span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => { setLoading(true); setPage((value) => value - 1); }}>Previous</Button>
                <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => { setLoading(true); setPage((value) => value + 1); }}>Next</Button>
              </div>
            </div>
          </>
        )}
      </Card>

      <EmployeeFormDialog
        open={formOpen}
        employee={editing}
        onClose={() => setFormOpen(false)}
        onSaved={() => { setLoading(true); void load(); }}
      />
      <Dialog
        open={Boolean(details)}
        onClose={() => setDetails(null)}
        title="Employee details"
      >
        {details && (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <Avatar name={details.name} src={details.profileImage} size="lg" />
              <div>
                <p className="font-semibold text-ink">{details.name}</p>
                <p className="text-sm text-ink-soft">{details.email}</p>
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-ink-soft">Department</dt><dd className="font-medium">{details.department || "—"}</dd></div>
              <div><dt className="text-ink-soft">Designation</dt><dd className="font-medium">{details.designation || "—"}</dd></div>
              <div><dt className="text-ink-soft">Status</dt><dd className="font-medium">{details.isActive ? "Active" : "Inactive"}</dd></div>
              <div><dt className="text-ink-soft">Last login</dt><dd className="font-medium">{details.lastLoginAt ? shortDate(details.lastLoginAt) : "Never"}</dd></div>
            </dl>
          </div>
        )}
      </Dialog>
    </div>
  );
}
