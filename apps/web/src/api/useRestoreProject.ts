import { useToast } from "@board/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PROJECT_TOAST_MESSAGES as TOAST, PROJECTS_QUERY_KEY } from "../constants";
import { restoreProject } from "./client";
import { projectNameInCache } from "./project-name-cache";

/** Restores an archived project, says so in a toast, then refetches the list instead of editing it by hand. */
export function useRestoreProject() {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: restoreProject,
    onSuccess: (restored) => {
      toast.show({ title: TOAST.restored(projectNameInCache(queryClient, restored.id)) });
      return queryClient.invalidateQueries({ queryKey: PROJECTS_QUERY_KEY });
    },
  });
}
