import type { UpdateProjectRequest } from "@board/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PROJECTS_QUERY_KEY } from "../constants";
import { renameProject } from "./client";

/**
 * Renames a project, then refetches the list so the sidebar and the Projects screen show the new name.
 * The list is refetched on failure too: a 404 or 409 means the cached list is stale (project gone or archived).
 */
export function useRenameProject(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateProjectRequest) => renameProject(projectId, body),
    onSettled: () => queryClient.invalidateQueries({ queryKey: PROJECTS_QUERY_KEY }),
  });
}
