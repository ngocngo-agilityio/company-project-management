import { useToast } from "@board/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PROJECT_TOAST_MESSAGES as TOAST, PROJECTS_QUERY_KEY } from "../constants";
import { archiveProject, restoreProject } from "./client";
import { projectNameInCache } from "./project-name-cache";

/**
 * Archives a project, then refetches the list instead of editing it by hand.
 * The toast has Undo, which restores the project. It lives here, not in the dialog, because the dialog
 * is gone by then (the project leaves the list).
 */
export function useArchiveProject() {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: archiveProject,
    onSuccess: (archived) => {
      const name = projectNameInCache(queryClient, archived.id);
      toast.show({
        title: TOAST.archived(name),
        action: {
          label: TOAST.UNDO,
          onClick: () => {
            restoreProject(archived.id)
              .catch(() => toast.show({ title: TOAST.UNDO_FAILED, tone: "neutral" }))
              .finally(() => void queryClient.invalidateQueries({ queryKey: PROJECTS_QUERY_KEY }));
          },
        },
      });
      return queryClient.invalidateQueries({ queryKey: PROJECTS_QUERY_KEY });
    },
  });
}
