import type { ProjectArchiveResponse } from "@board/shared";
import { useToast } from "@board/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PROJECT_TOAST_MESSAGES as TOAST, PROJECTS_QUERY_KEY } from "../constants";
import { restoreProject } from "./client";
import { projectNameInCache } from "./project-name-cache";

/**
 * Restores an archived project, says so in a toast, then refetches the list instead of editing it by hand.
 * A failure is an error toast with Try again: no dialog is open, so nothing else would tell the person.
 */
export function useRestoreProject() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const restore = useMutation<ProjectArchiveResponse, Error, string>({
    mutationFn: restoreProject,
    onSuccess: (restored) => {
      toast.show({ title: TOAST.restored(projectNameInCache(queryClient, restored.id)) });
      return queryClient.invalidateQueries({ queryKey: PROJECTS_QUERY_KEY });
    },
    onError: (_error, projectId) =>
      toast.show({
        title: TOAST.restoreFailed(projectNameInCache(queryClient, projectId)),
        tone: "error",
        action: { label: TOAST.RETRY, onClick: () => restore.mutate(projectId) },
      }),
  });
  return restore;
}
