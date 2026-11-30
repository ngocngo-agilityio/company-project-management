import { HTTP_STATUS, PROJECT_NAME_MAX, updateProjectRequestSchema } from "@board/shared";
import { Alert, Button, Dialog, DialogClose, DialogContent, DialogTrigger, Input } from "@board/ui";
import { Pencil } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ApiRequestError, useProjects, useRenameProject } from "../api";
import { RENAME_PROJECT_MESSAGES as MSG } from "../constants";
import { hasProjectNamed, normalizeProjectName } from "../utils";
import { SameNameNotice } from "./SameNameNotice";

function failureText(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === HTTP_STATUS.BAD_REQUEST) return MSG.FAILED_INVALID;
    if (error.status === HTTP_STATUS.FORBIDDEN) return MSG.FAILED_FORBIDDEN;
    if (error.status === HTTP_STATUS.NOT_FOUND) return MSG.FAILED_NOT_FOUND;
    if (error.status === HTTP_STATUS.CONFLICT) return MSG.FAILED_ARCHIVED;
  }
  return MSG.FAILED_OTHER;
}

function RenameForm({
  projectId,
  currentName,
  onDone,
}: {
  projectId: string;
  currentName: string;
  onDone: () => void;
}) {
  const rename = useRenameProject(projectId);
  const projects = useProjects();
  const [name, setName] = useState(currentName);
  const [submitted, setSubmitted] = useState(false);

  const parsed = updateProjectRequestSchema.safeParse({ name });
  const nameError =
    submitted && !parsed.success
      ? name.trim() === ""
        ? MSG.NAME_REQUIRED
        : MSG.NAME_TOO_LONG(PROJECT_NAME_MAX)
      : null;

  // A soft warning, never a block. Not shown for the unchanged name or for this project itself.
  const sameName =
    nameError === null &&
    normalizeProjectName(name) !== normalizeProjectName(currentName) &&
    hasProjectNamed(projects.data?.projects ?? [], name, projectId);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (!parsed.success) return;
    rename.mutate(parsed.data, { onSuccess: onDone });
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-1 pt-2">
      <div className="flex flex-col gap-1">
        <label htmlFor="rename-project-name" className="text-caption tracking-wide text-ink-muted uppercase">
          {MSG.NAME_LABEL}
        </label>
        <Input
          id="rename-project-name"
          autoFocus
          autoComplete="off"
          value={name}
          invalid={nameError !== null}
          aria-describedby={nameError || sameName ? "rename-project-name-hint" : undefined}
          onChange={(event) => setName(event.target.value)}
        />
        {/* Takes one line even when empty, so an error or the warning rarely moves the buttons. */}
        <p
          id={nameError || sameName ? "rename-project-name-hint" : undefined}
          aria-live="polite"
          className={`min-h-4 text-body-small leading-4 ${nameError ? "text-danger" : "text-warning"}`}
        >
          {nameError ?? (sameName ? <SameNameNotice /> : null)}
        </p>
      </div>

      {rename.isError ? <Alert title={failureText(rename.error)} className="mt-2" /> : null}

      <div className="mt-2 flex justify-end gap-2.5">
        <DialogClose asChild>
          <Button variant="secondary">{MSG.CANCEL}</Button>
        </DialogClose>
        <Button type="submit" loading={rename.isPending}>
          {MSG.SUBMIT}
        </Button>
      </div>
    </form>
  );
}

/** The pencil button in the project header and its dialog. Super Admin only: the server refuses anyone else. */
export function RenameProjectDialog({ projectId, currentName }: { projectId: string; currentName: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          aria-label={MSG.TRIGGER}
          className="min-h-11 min-w-11 shrink-0 min-[900px]:min-h-9"
        >
          <Pencil size={16} strokeWidth={1.8} aria-hidden />
        </Button>
      </DialogTrigger>
      <DialogContent title={MSG.TITLE} description={MSG.HINT}>
        {/* Mounted only while open, so every opening starts from the current name. */}
        <RenameForm projectId={projectId} currentName={currentName} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
