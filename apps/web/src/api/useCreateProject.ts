import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PROJECTS_QUERY_KEY } from "../constants";
import { createProject } from "./client";

/**
 * Creates a project, then refetches the list instead of editing it by hand.
 * Also on failure: a 409 name_taken means the cached list missed a project, and the name check reads that list.
 */
export function useCreateProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createProject,
    onSettled: () => queryClient.invalidateQueries({ queryKey: PROJECTS_QUERY_KEY }),
  });
}
