import { NavLink } from "react-router-dom";
import {
  LayoutGrid,
  Users,
  Contact2,
  KanbanSquare,
  StickyNote,
  CalendarCheck,
  Settings,
  LogOut,
  Sparkles,
  FolderKanban,
  ClipboardCheck,
  UserRound,
  BookOpen,
  FilePlus2,
  Clock3,
  CircleCheck,
  CalendarClock,
  CircleX,
  Archive,
  Tags,
  ChartNoAxesCombined,
  FolderTree,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { useAuth } from "../../context/AuthContext";

const ADMIN_NAV = [
  { to: "/", label: "Dashboard", icon: LayoutGrid, end: true },
  { to: "/leads", label: "Leads", icon: Users },
  { to: "/contacts", label: "Contacts", icon: Contact2 },
  { to: "/pipeline", label: "Pipeline", icon: KanbanSquare },
  { to: "/notes", label: "Notes", icon: StickyNote },
  { to: "/tasks", label: "Follow-ups", icon: CalendarCheck },
  { to: "/employees", label: "Employees", icon: UserRound },
  { to: "/projects", label: "Projects", icon: FolderKanban },
  { to: "/project-tasks", label: "Project tasks", icon: ClipboardCheck },
  { to: "/blogs", label: "All Posts", icon: BookOpen, end: true, section: "Blog" },
  { to: "/blogs/mine", label: "My Posts", icon: UserRound },
  { to: "/blogs/new", label: "Create Post", icon: FilePlus2 },
  { to: "/blogs/pending", label: "Pending Review", icon: Clock3 },
  { to: "/blogs/published", label: "Published", icon: CircleCheck },
  { to: "/blogs/drafts", label: "Drafts", icon: FilePlus2 },
  { to: "/blogs/scheduled", label: "Scheduled", icon: CalendarClock },
  { to: "/blogs/rejected", label: "Rejected", icon: CircleX },
  { to: "/blogs/archived", label: "Archived", icon: Archive },
  { to: "/blogs/categories", label: "Categories", icon: FolderTree },
  { to: "/blogs/tags", label: "Tags", icon: Tags },
  { to: "/blogs/analytics", label: "Blog Analytics", icon: ChartNoAxesCombined },
];

const EMPLOYEE_NAV = [
  { to: "/my-dashboard", label: "My Dashboard", icon: LayoutGrid, end: true },
  { to: "/my-projects", label: "My Projects", icon: FolderKanban },
  { to: "/my-tasks", label: "My Tasks", icon: ClipboardCheck },
  { to: "/blogs/mine", label: "My Posts", icon: BookOpen, section: "Blog" },
  { to: "/blogs/new", label: "Create Post", icon: FilePlus2 },
  { to: "/blogs/drafts", label: "Drafts", icon: FilePlus2 },
  { to: "/blogs/pending", label: "Pending Review", icon: Clock3 },
  { to: "/blogs/published", label: "Published", icon: CircleCheck },
  { to: "/blogs/rejected", label: "Rejected", icon: CircleX },
  { to: "/blogs/analytics", label: "Blog Analytics", icon: ChartNoAxesCombined },
];

export function Sidebar({ onNavigate, className }) {
  const { user, logout } = useAuth();
  const isAdmin = user?.role === "owner";
  const navigation = isAdmin ? ADMIN_NAV : EMPLOYEE_NAV;

  return (
    <aside className={cn("flex h-full flex-col border-r border-line bg-surface", className)}>
      {/* Brand */}
      <div className="flex items-center gap-2.5 px-6 py-6">
        <div className="brand-gradient flex h-9 w-9 items-center justify-center rounded-xl text-white">
          <Sparkles className="h-5 w-5" />
        </div>
        <span className="font-display text-lg font-bold text-ink">TTP CRM</span>
      </div>

      {/* Nav links */}
      <nav aria-label="Main navigation" className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 pb-3">
        {navigation.map(({ to, label, icon: Icon, end, section }) => (
          <div key={to}>
            {section && (
              <p className="px-3.5 pb-1 pt-4 text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-soft/70">
                {section}
              </p>
            )}
            <NavLink
              to={to}
              end={end}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition",
                  isActive
                    ? "bg-brand-50 text-brand-700"
                    : "text-ink-soft hover:bg-surface-muted hover:text-ink"
                )
              }
            >
              <Icon className="h-4.5 w-4.5" />
              {label}
            </NavLink>
          </div>
        ))}
      </nav>

      {/* Footer actions */}
      <div className="space-y-1 border-t border-line p-3">
        <NavLink
          to={isAdmin ? "/settings" : "/profile"}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition",
              isActive
                ? "bg-brand-50 text-brand-700"
                : "text-ink-soft hover:bg-surface-muted hover:text-ink"
            )
          }
        >
          {isAdmin ? (
            <Settings className="h-4.5 w-4.5" />
          ) : (
            <UserRound className="h-4.5 w-4.5" />
          )}
          {isAdmin ? "Settings" : "Profile"}
        </NavLink>
        <button
          onClick={() => {
            onNavigate?.();
            logout();
          }}
          className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-ink-soft transition hover:bg-rose-50 hover:text-rose-600"
        >
          <LogOut className="h-4.5 w-4.5" />
          Log out
        </button>
      </div>
    </aside>
  );
}
