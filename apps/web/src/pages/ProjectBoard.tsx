import { WEB_ROUTES } from "@board/shared";
import { Alert, Badge, Button, Skeleton } from "@board/ui";
import { generatePath, Link, useParams } from "react-router";
import { useMe, useProjects } from "../api";
import { NotFound, RenameProjectDialog } from "../components";
import { PROJECT_PAGE_MESSAGES as PAGE, PROJECTS_MESSAGES as MSG, ROLE_LABELS } from "../constants";

/**
 * Temporary page behind "Open board": the board screen does not exist yet. It reads the person's project
 * list, so a project that is not theirs is a plain "Page not found" and its existence is not revealed.
 */
export function ProjectBoard() {
  const { projectId } = useParams();
  const projects = useProjects();
  const { data: me } = useMe();

  if (projects.isPending) {
    return (
      <div role="status" aria-busy="true" aria-label="Loading project">
        <Skeleton className="h-24" />
      </div>
    );
  }
  if (projects.isError) {
    return (
      <Alert
        title={MSG.LOAD_FAILED_TITLE}
        action={
          <Button variant="secondary" size="sm" onClick={() => void projects.refetch()}>
            {MSG.RETRY}
          </Button>
        }
      >
        {MSG.LOAD_FAILED_TEXT}
      </Alert>
    );
  }
  const project = projects.data.projects.find((item) => item.id === projectId);
  if (!project) return <NotFound />;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start gap-1">
        <h1 className="min-w-0 font-display text-heading-1 break-words">{project.name}</h1>
        {/* Hiding the pencil is UX. The API answers 403 to anyone but the Super Admin, 409 when archived. */}
        {me?.isSuperAdmin && !project.archivedAt ? (
          <RenameProjectDialog projectId={project.id} currentName={project.name} />
        ) : null}
      </div>
      <p className="text-body-small text-ink-muted">Your role: {ROLE_LABELS[project.role]}</p>
      {project.archivedAt ? <Badge className="self-start">{PAGE.ARCHIVED_NOTE}</Badge> : null}
      <p className="text-body text-ink-muted">{PAGE.COMING_SOON}</p>
      <div className="flex flex-wrap gap-4">
        <Link
          to={generatePath(WEB_ROUTES.PROJECT_MEMBERS, { projectId: project.id })}
          className="text-button text-accent underline"
        >
          {PAGE.MEMBERS}
        </Link>
        <Link to={WEB_ROUTES.PROJECTS} className="text-button text-accent underline">
          {PAGE.BACK}
        </Link>
      </div>
    </div>
  );
}
