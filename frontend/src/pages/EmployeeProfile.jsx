import { Mail, ShieldCheck } from "lucide-react";
import { Avatar, Badge, Card, CardContent, CardHeader, CardTitle } from "../components/ui";
import { PageHeader } from "../components/common/PageHeader";
import { useAuth } from "../context/AuthContext";
import { shortDate } from "../lib/format";

export default function EmployeeProfile() {
  const { user } = useAuth();

  return (
    <div className="space-y-6">
      <PageHeader title="My profile" subtitle="Your account information and workspace role." />
      <Card className="max-w-3xl">
        <CardHeader>
          <div className="flex items-center gap-4">
            <Avatar name={user?.name} src={user?.profileImage || user?.avatar} size="lg" className="!h-16 !w-16 text-lg" />
            <div className="min-w-0">
              <CardTitle>{user?.name || "Employee"}</CardTitle>
              <p className="mt-1 truncate text-sm text-ink-soft">{user?.designation || user?.department || "Employee account"}</p>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-6">
          <dl className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl bg-surface-muted p-4">
              <dt className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-ink-soft"><Mail className="h-4 w-4" /> Email</dt>
              <dd className="mt-2 break-all text-sm font-medium text-ink">{user?.email || "—"}</dd>
            </div>
            <div className="rounded-xl bg-surface-muted p-4">
              <dt className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-ink-soft"><ShieldCheck className="h-4 w-4" /> Account role</dt>
              <dd className="mt-2"><Badge className="bg-sky-50 text-sky-700">Employee</Badge></dd>
            </div>
            <div className="rounded-xl bg-surface-muted p-4">
              <dt className="text-xs font-medium uppercase tracking-wide text-ink-soft">Department</dt>
              <dd className="mt-2 text-sm font-medium text-ink">{user?.department || "—"}</dd>
            </div>
            <div className="rounded-xl bg-surface-muted p-4">
              <dt className="text-xs font-medium uppercase tracking-wide text-ink-soft">Designation</dt>
              <dd className="mt-2 text-sm font-medium text-ink">{user?.designation || "—"}</dd>
            </div>
            <div className="rounded-xl bg-surface-muted p-4 sm:col-span-2">
              <dt className="text-xs font-medium uppercase tracking-wide text-ink-soft">Member since</dt>
              <dd className="mt-2 text-sm font-medium text-ink">{user?.createdAt ? shortDate(user.createdAt) : "—"}</dd>
            </div>
          </dl>
          <p className="mt-5 text-sm text-ink-soft">To update your account details, contact an administrator.</p>
        </CardContent>
      </Card>
    </div>
  );
}
