import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PROJECT_MEMBERS_QUERY_KEY, PROJECTS_QUERY_KEY } from "../constants";
import { removeMember } from "./client";

/** Removes a member, or lets the signed-in person leave (their own `userId`). The dialog shows any refusal. */
export function useRemoveMember(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation<void, Error, string>({
    mutationFn: (userId) => removeMember(projectId, userId),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: [...PROJECT_MEMBERS_QUERY_KEY, projectId] }),
        queryClient.invalidateQueries({ queryKey: PROJECTS_QUERY_KEY }),
      ]),
  });
}
