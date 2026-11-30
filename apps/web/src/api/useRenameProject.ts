import type { UpdateProjectRequest } from "@board/shared";
import { useToast } from "@board/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PROJECT_TOAST_MESSAGES as TOAST, PROJECTS_QUERY_KEY } from "../constants";
import { renameProject } from "./client";

/**
 * Renames a project, says so in a toast, then refetches the list so the sidebar and the Projects screen show the new name.
 * The list is refetched on failure too: a 404 or 409 means the cached list is stale (project gone or archived).
 */
export function useRenameProject(projectId: string) {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (body: UpdateProjectRequest) => renameProject(projectId, body),
    onSuccess: (renamed) => toast.show({ title: TOAST.renamed(renamed.name) }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: PROJECTS_QUERY_KEY }),
  });
}
