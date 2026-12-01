import { Alert, Button, Dialog, DialogClose, DialogContent, DialogTrigger, useToast } from "@board/ui";
import { useState } from "react";
import { apiErrorMessage, useRemoveMember } from "../api";
import { MEMBERS_MESSAGES, REMOVE_MEMBER_MESSAGES as MSG } from "../constants";

type Props = {
  projectId: string;
  projectName: string;
  member: { userId: string; name: string };
  /** True when the member is the signed-in person: the button and the confirm say Leave. */
  isSelf: boolean;
  /** Called after the server agreed. Leaving sends the person away from a project they no longer see. */
  onDone?: () => void;
};

function RemoveMemberBody({ projectId, projectName, member, isSelf, onDone, close }: Props & { close: () => void }) {
  const remove = useRemoveMember(projectId);
  const toast = useToast();
  return (
    <div className="flex flex-col gap-3.5">
      <p className="text-body text-ink-muted">{isSelf ? MSG.LEAVE_TEXT : MSG.REMOVE_TEXT}</p>
      {/* The server's own sentence, for example the last-Owner rule, instead of a generic error. */}
      {remove.isError ? <Alert title={apiErrorMessage(remove.error, MSG.FAILED_OTHER)} /> : null}
      <div className="flex justify-end gap-2.5">
        <DialogClose asChild>
          <Button variant="secondary">{MSG.CANCEL}</Button>
        </DialogClose>
        <Button
          variant="danger"
          loading={remove.isPending}
          onClick={() =>
            remove.mutate(member.userId, {
              onSuccess: () => {
                toast.show({ title: isSelf ? MSG.left(projectName) : MSG.removed(member.name) });
                close();
                onDone?.();
              },
            })
          }
        >
          {isSelf ? MSG.LEAVE_SUBMIT : MSG.REMOVE_SUBMIT}
        </Button>
      </div>
    </div>
  );
}

/** "Remove" (Owner or Super Admin, another person) or "Leave" (the person's own row) with its confirm. */
export function RemoveMemberDialog(props: Props) {
  const [open, setOpen] = useState(false);
  const { member, isSelf, projectName } = props;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="danger" size="sm" aria-label={isSelf ? undefined : MEMBERS_MESSAGES.removeLabel(member.name)}>
          {isSelf ? MEMBERS_MESSAGES.LEAVE : MEMBERS_MESSAGES.REMOVE}
        </Button>
      </DialogTrigger>
      <DialogContent title={isSelf ? MSG.leaveTitle(projectName) : MSG.removeTitle(member.name)}>
        {/* Mounted only while open, so an old error never shows the next time. */}
        <RemoveMemberBody {...props} close={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
