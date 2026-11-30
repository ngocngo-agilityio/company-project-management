import { useToast } from "@board/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PROJECT_TOAST_MESSAGES as TOAST, PROJECTS_QUERY_KEY } from "../constants";
import { createProject } from "./client";

/**
 * Creates a project, says so in a toast, then refetches the list instead of editing it by hand.
 * The list is refetched on failure too: a 409 name_taken means the cached list missed a project, and the name check reads that list.
 */
export function useCreateProject() {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: createProject,
    onSuccess: (created) => toast.show({ title: TOAST.created(created.name) }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: PROJECTS_QUERY_KEY }),
  });
}
