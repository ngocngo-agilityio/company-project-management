import { can, MEMBERSHIP_ROLES, WEB_ROUTES, type MembershipRole, type ProjectMember } from "@board/shared";
import { Alert, Avatar, Badge, Button, Skeleton } from "@board/ui";
import { generatePath, Link, useNavigate, useParams } from "react-router";
import { useMe, useProjectMembers, useProjects, useUpdateMemberRole } from "../api";
import { NotFound, RemoveMemberDialog } from "../components";
import { MEMBERS_MESSAGES as MSG, PROJECTS_MESSAGES, ROLE_LABELS } from "../constants";
import { roleOf } from "../utils";

const headCellStyles = "border-b border-line px-3.5 py-2.5 font-semibold";
const cellStyles = "px-3.5 py-2.5";
// Same look as the Input of @board/ui, on a native select (keyboard and screen readers for free).
const selectStyles =
  "min-h-(--control-h-sm) min-w-38 rounded-7 border border-line bg-surface px-2.5 text-body-small text-ink focus-visible:border-accent focus-visible:ring-3 focus-visible:ring-accent-soft focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50";

type RowProps = {
  member: ProjectMember;
  projectId: string;
  projectName: string;
  isSelf: boolean;
  canManage: boolean;
  canLeave: boolean;
  onLeft: () => void;
};

function MemberRow({ member, projectId, projectName, isSelf, canManage, canLeave, onLeft }: RowProps) {
  const update = useUpdateMemberRole(projectId);
  // The select shows the server's role. On a refusal the refetch brings the old one back.
  const pending = update.isPending ? update.variables.role : member.role;
  const showRemove = isSelf ? canLeave : canManage;
  return (
    <tr className="border-b border-line last:border-b-0 hover:bg-tile">
      <td className={cellStyles}>
        <div className="flex items-center gap-2.5">
          <Avatar name={member.name} src={member.avatarUrl ?? undefined} />
          <strong className="font-semibold">{member.name}</strong>
          {isSelf ? <span className="text-ink-muted">{MSG.YOU}</span> : null}
        </div>
      </td>
      <td className={`${cellStyles} text-ink-muted`}>{member.email}</td>
      <td className={cellStyles}>
        {canManage ? (
          <select
            aria-label={MSG.roleSelectLabel(member.name)}
            className={selectStyles}
            value={pending}
            disabled={update.isPending}
            onChange={(event) =>
              update.mutate({
                userId: member.userId,
                name: member.name,
                role: event.target.value as MembershipRole,
              })
            }
          >
            {MEMBERSHIP_ROLES.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role]}
              </option>
            ))}
          </select>
        ) : (
          ROLE_LABELS[member.role]
        )}
      </td>
      <td className={`${cellStyles} text-right`}>
        {showRemove ? (
          <RemoveMemberDialog
            projectId={projectId}
            projectName={projectName}
            member={member}
            isSelf={isSelf}
            onDone={isSelf ? onLeft : undefined}
          />
        ) : null}
      </td>
    </tr>
  );
}

/** Same frame as the real table, so the page does not grow once the list arrives. */
function MembersSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading members">
      <div aria-hidden="true" className="overflow-hidden rounded-12 border border-line bg-surface shadow-sm">
        <div className="flex items-center gap-8 border-b border-line bg-surface-2 px-3.5 py-3">
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-3 w-12" />
          <Skeleton className="h-3 w-12" />
        </div>
        {[0, 1, 2].map((row) => (
          <div key={row} className="flex items-center gap-8 border-b border-line px-3.5 py-2.5 last:border-b-0">
            <Skeleton className="size-6.5 rounded-pill" />
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-4 w-44" />
            <Skeleton className="ml-auto h-7 w-24 rounded-7" />
          </div>
        ))}
      </div>
    </div>
  );
}

function EmptyBox({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-12 border border-dashed border-line p-8 text-center">
      <p className="font-display text-heading-3">{title}</p>
      <p className="text-body-small text-ink-muted">{hint}</p>
    </div>
  );
}

/**
 * Members of one project. Everyone in it can read the list; an Owner or the Super Admin changes roles and
 * removes people; anyone leaves from their own row. Hiding controls is UX: the API checks every call.
 * A project the person is not in is a plain "Page not found", like the board.
 */
export function Members() {
  const { projectId = "" } = useParams();
  const navigate = useNavigate();
  const { data: me } = useMe();
  const projects = useProjects();
  const project = projects.data?.projects.find((item) => item.id === projectId);
  const members = useProjectMembers(projectId, project !== undefined);

  if (projects.isPending) return <MembersSkeleton />;
  if (projects.isError) {
    return (
      <Alert
        title={PROJECTS_MESSAGES.LOAD_FAILED_TITLE}
        action={
          <Button variant="secondary" size="sm" onClick={() => void projects.refetch()}>
            {PROJECTS_MESSAGES.RETRY}
          </Button>
        }
      >
        {PROJECTS_MESSAGES.LOAD_FAILED_TEXT}
      </Alert>
    );
  }
  if (!project) return <NotFound />;

  const role = roleOf(me, project.role);
  const archived = project.archivedAt !== null;
  const canManage = role !== null && can(role, "member:manage") && !archived;
  const canLeave = role !== null && can(role, "member:leave") && !archived;

  let body;
  if (members.isPending) {
    body = <MembersSkeleton />;
  } else if (members.isError) {
    body = (
      <Alert
        title={MSG.LOAD_FAILED_TITLE}
        action={
          <Button variant="secondary" size="sm" onClick={() => void members.refetch()}>
            {MSG.RETRY}
          </Button>
        }
      >
        {MSG.LOAD_FAILED_TEXT}
      </Alert>
    );
  } else if (members.data.members.length === 0) {
    body = <EmptyBox title={MSG.EMPTY} hint={MSG.EMPTY_HINT} />;
  } else {
    body = (
      <div className="relative overflow-x-auto rounded-12 border border-line bg-surface shadow-sm">
        <table aria-label={MSG.LIST_LABEL} className="w-full min-w-[620px] border-collapse text-body-small">
          <thead>
            <tr className="bg-surface-2 text-left text-overline text-ink-muted uppercase">
              <th scope="col" className={headCellStyles}>
                {MSG.COL_PERSON}
              </th>
              <th scope="col" className={headCellStyles}>
                {MSG.COL_EMAIL}
              </th>
              <th scope="col" className={headCellStyles}>
                {MSG.COL_ROLE}
              </th>
              <th scope="col" className="border-b border-line px-3.5 py-2.5">
                <span className="sr-only">{MSG.COL_ACTIONS}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {members.data.members.map((member) => (
              <MemberRow
                key={member.userId}
                member={member}
                projectId={project.id}
                projectName={project.name}
                isSelf={member.userId === me?.id}
                canManage={canManage}
                canLeave={canLeave}
                onLeft={() => void navigate(WEB_ROUTES.PROJECTS)}
              />
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  const readOnlyNote = archived ? MSG.READ_ONLY_ARCHIVED : canManage ? null : MSG.READ_ONLY_ROLE;

  return (
    <div className="flex flex-col gap-4.5">
      <div className="flex flex-wrap items-center gap-2.5">
        <h2 className="min-w-0 font-display text-heading-2 break-words">{project.name}</h2>
        {role ? <Badge tone="accent">{ROLE_LABELS[role]}</Badge> : null}
        <Link
          to={generatePath(WEB_ROUTES.PROJECT, { projectId: project.id })}
          className="ml-auto text-button text-accent underline"
        >
          {MSG.BACK}
        </Link>
      </div>
      <h1 className="font-display text-heading-1">{MSG.TITLE}</h1>
      {readOnlyNote ? (
        <p className="rounded-9 bg-surface-2 px-3 py-2 text-body-small text-ink-muted">{readOnlyNote}</p>
      ) : null}
      {body}
      <section aria-labelledby="member-invitations-title" className="flex flex-col gap-3">
        <h2 id="member-invitations-title" className="font-display text-heading-2">
          {MSG.INVITATIONS_SECTION}
        </h2>
        {/* Filled by S2-INV-02 once the project invitations API exists. */}
        <EmptyBox title={MSG.INVITATIONS_EMPTY} hint={MSG.INVITATIONS_EMPTY_HINT} />
      </section>
      <p className="text-body-small text-ink-muted">{MSG.RULES}</p>
    </div>
  );
}
