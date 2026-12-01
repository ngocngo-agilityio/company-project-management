import { WEB_ROUTES } from "@board/shared";
import { Alert, Avatar, Button, Input, Logo, Skeleton } from "@board/ui";
import { Columns3, LayoutGrid, LogOut, ShieldCheck, Users, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { generatePath, NavLink, useParams } from "react-router";
import { useLogout, useMe, useProjects } from "../api";
import { SIDEBAR_PROJECTS_MESSAGES as PMSG, SIGN_OUT_FAILED_MESSAGE } from "../constants";
import { projectColorIndex, projectInitials } from "../utils";

const NAV_ITEMS: { to: string; label: string; icon: LucideIcon }[] = [
  { to: WEB_ROUTES.PROJECTS, label: "Projects", icon: LayoutGrid },
];

/** Super Admin only. Hiding the link is UX; the API refuses everyone else. */
const ADMIN_NAV_ITEMS: { to: string; label: string; icon: LucideIcon }[] = [
  { to: WEB_ROUTES.PEOPLE, label: "People", icon: ShieldCheck },
];

const navLinkStyles =
  "flex min-h-11 items-center gap-2.5 rounded-9 px-3 text-button min-[900px]:min-h-9 text-ink hover:bg-surface-2 aria-[current=page]:bg-accent-soft aria-[current=page]:text-accent";

// Whole class names, so Tailwind sees them.
const PIC_COLORS = ["bg-avatar-1", "bg-avatar-2", "bg-avatar-3", "bg-avatar-4", "bg-avatar-5", "bg-avatar-6"] as const;

/** Pages of the open project, shown under it in the list. */
function projectSubNav(projectId: string): { to: string; label: string; icon: LucideIcon }[] {
  return [
    { to: generatePath(WEB_ROUTES.PROJECT, { projectId }), label: PMSG.BOARD, icon: Columns3 },
    { to: generatePath(WEB_ROUTES.PROJECT_MEMBERS, { projectId }), label: PMSG.MEMBERS, icon: Users },
  ];
}

/** From this many projects on, a filter box appears above the list. */
const FILTER_FROM = 8;

/**
 * The projects the person can open, archived ones left out. The open one is highlighted by the link itself.
 * The heading and the filter stay put; only the rows scroll, and the block keeps a minimum height.
 */
function SidebarProjects({ onNavigate }: { onNavigate?: () => void }) {
  const projects = useProjects();
  const { projectId: openProjectId } = useParams();
  const [query, setQuery] = useState("");
  const active = projects.data?.projects.filter((project) => !project.archivedAt) ?? [];
  const needle = query.trim().toLocaleLowerCase();
  const shown = needle ? active.filter((project) => project.name.toLocaleLowerCase().includes(needle)) : active;
  return (
    <nav aria-label={PMSG.LABEL} className="flex min-h-40 flex-1 flex-col gap-1">
      <p className="px-3 pb-1 text-overline text-ink-muted uppercase">{PMSG.LABEL}</p>
      {active.length >= FILTER_FROM ? (
        <Input
          type="search"
          aria-label={PMSG.FILTER}
          placeholder={PMSG.FILTER}
          autoComplete="off"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      ) : null}
      <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
        {projects.isPending ? (
          <div role="status" aria-busy="true" aria-label={PMSG.LOADING} className="flex flex-col gap-1">
            <Skeleton className="h-11 min-[900px]:h-9" />
            <Skeleton className="h-11 min-[900px]:h-9" />
          </div>
        ) : projects.isError && !projects.data ? (
          <Alert
            title={PMSG.FAILED}
            action={
              <Button variant="secondary" size="sm" onClick={() => void projects.refetch()}>
                {PMSG.RETRY}
              </Button>
            }
          />
        ) : active.length === 0 ? (
          <p className="px-3 text-body-small text-ink-muted">{PMSG.EMPTY}</p>
        ) : shown.length === 0 ? (
          <p className="px-3 text-body-small text-ink-muted">{PMSG.NO_MATCH}</p>
        ) : (
          shown.map((project) => (
            <div key={project.id} className="flex flex-col gap-1">
              <NavLink
                to={generatePath(WEB_ROUTES.PROJECT, { projectId: project.id })}
                onClick={onNavigate}
                title={project.name}
                className={navLinkStyles}
              >
                <span
                  aria-hidden="true"
                  className={`flex size-6 shrink-0 items-center justify-center rounded-7 text-caption font-bold text-on-avatar ${PIC_COLORS[projectColorIndex(project.name)]}`}
                >
                  {projectInitials(project.name)}
                </span>
                <span className="truncate">{project.name}</span>
              </NavLink>
              {project.id === openProjectId ? (
                <div className="ml-5.5 flex flex-col gap-0.5 border-l-2 border-line pl-2.5">
                  {projectSubNav(project.id).map(({ to, label, icon: Icon }) => (
                    <NavLink key={to} to={to} end onClick={onNavigate} className={navLinkStyles}>
                      <Icon size={18} strokeWidth={1.8} aria-hidden />
                      {label}
                    </NavLink>
                  ))}
                </div>
              ) : null}
            </div>
          ))
        )}
      </div>
      {projects.isError && projects.data ? (
        <p role="alert" className="px-3 text-body-small text-danger">
          {PMSG.STALE}
        </p>
      ) : null}
    </nav>
  );
}

/** Sidebar content. Rendered fixed on desktop and inside the drawer under 900px. */
export function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { data: me } = useMe();
  const logout = useLogout();
  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-4">
      <div className="flex items-center gap-2 px-2 font-display text-[17px]/6 font-bold">
        <Logo />
        Company Board
      </div>
      <nav aria-label="Main" className="flex flex-col gap-1">
        <p className="px-3 pb-1 text-overline text-ink-muted uppercase">Workspace</p>
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end onClick={onNavigate} className={navLinkStyles}>
            <Icon size={18} strokeWidth={1.8} aria-hidden />
            {label}
          </NavLink>
        ))}
      </nav>
      <SidebarProjects onNavigate={onNavigate} />
      {me?.isSuperAdmin ? (
        <nav aria-label="Admin" className="flex flex-col gap-1">
          <p className="px-3 pb-1 text-overline text-ink-muted uppercase">Admin</p>
          {ADMIN_NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} onClick={onNavigate} className={navLinkStyles}>
              <Icon size={18} strokeWidth={1.8} aria-hidden />
              {label}
            </NavLink>
          ))}
        </nav>
      ) : null}
      <div className="mt-auto flex flex-col items-start gap-2">
        <div className="flex w-full items-center gap-2.5 rounded-12 border border-line bg-surface-2 p-2.5">
          <Avatar name={me?.name ?? "Guest"} size={34} />
          <div className="min-w-0">
            <strong className="block truncate text-button">{me?.name ?? "Guest"}</strong>
            <p className="truncate text-body-small text-ink-muted">{me?.email ?? "Not signed in"}</p>
          </div>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="min-h-11 w-full min-[900px]:min-h-9"
          disabled={logout.isPending}
          onClick={() => logout.mutate()}
        >
          <LogOut size={16} strokeWidth={1.8} aria-hidden />
          Sign out
        </Button>
        {logout.isError && (
          <p role="alert" className="text-body-small text-danger">
            {SIGN_OUT_FAILED_MESSAGE}
          </p>
        )}
      </div>
    </div>
  );
}
