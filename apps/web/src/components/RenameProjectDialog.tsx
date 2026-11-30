import { HTTP_STATUS, PROJECT_NAME_MAX, updateProjectRequestSchema } from "@board/shared";
import { Alert, Button, Dialog, DialogClose, DialogContent, DialogTrigger, Input } from "@board/ui";
import { Pencil } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ApiRequestError, isNameTakenError, useProjects, useRenameProject } from "../api";
import { RENAME_PROJECT_MESSAGES as MSG } from "../constants";
import { hasProjectNamed } from "../utils";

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
  const [nameLeft, setNameLeft] = useState(false);

  const parsed = updateProjectRequestSchema.safeParse({ name });
  // Flagged once you leave the field or press Save, not on every key while you are still typing; after that
  // it follows what you type, and it blocks Save. This project never clashes with itself, so its own name is
  // fine. The server's 409 covers a name the cached list did not know yet.
  const nameTaken = hasProjectNamed(projects.data?.projects ?? [], name, projectId) || isNameTakenError(rename.error);
  const showTaken = nameTaken && (nameLeft || submitted);
  const nameError =
    submitted && !parsed.success
      ? name.trim() === ""
        ? MSG.NAME_REQUIRED
        : MSG.NAME_TOO_LONG(PROJECT_NAME_MAX)
      : showTaken
        ? MSG.NAME_TAKEN
        : null;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (nameTaken || !parsed.success) return;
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
          aria-describedby={nameError ? "rename-project-name-error" : undefined}
          onBlur={() => setNameLeft(true)}
          onChange={(event) => {
            setName(event.target.value);
            // The server refused the old text; the new text has not been tried yet.
            if (rename.isError) rename.reset();
          }}
        />
        {/* Always takes one line, so showing or clearing the error never moves the buttons. */}
        <p
          id={nameError ? "rename-project-name-error" : undefined}
          aria-live="polite"
          className="min-h-4 text-body-small leading-4 text-danger"
        >
          {nameError}
        </p>
      </div>

      {rename.isError && !isNameTakenError(rename.error) ? (
        <Alert title={failureText(rename.error)} className="mt-2" />
      ) : null}

      <div className="mt-2 flex justify-end gap-2.5">
        <DialogClose asChild>
          <Button variant="secondary">{MSG.CANCEL}</Button>
        </DialogClose>
        <Button type="submit" loading={rename.isPending} disabled={showTaken}>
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
