import type { MembershipRole, ProjectMember } from "@board/shared";
import { useToast } from "@board/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { MEMBERS_MESSAGES as MSG, PROJECT_MEMBERS_QUERY_KEY, PROJECTS_QUERY_KEY } from "../constants";
import { apiErrorMessage, updateMemberRole } from "./client";

type Variables = { userId: string; name: string; role: MembershipRole };

/**
 * Changes a member's role. No optimistic update: the select shows the new role once the server agrees.
 * A refusal (for example the last Owner) is an error toast with the server's own sentence.
 */
export function useUpdateMemberRole(projectId: string) {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation<ProjectMember, Error, Variables>({
    mutationFn: ({ userId, role }) => updateMemberRole(projectId, userId, { role }),
    onSuccess: (member) => toast.show({ title: MSG.roleChanged(member.name) }),
    onError: (error) => toast.show({ title: apiErrorMessage(error, MSG.ROLE_FAILED), tone: "error" }),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: [...PROJECT_MEMBERS_QUERY_KEY, projectId] }),
        // The person's own role shows in the sidebar and on the Projects screen.
        queryClient.invalidateQueries({ queryKey: PROJECTS_QUERY_KEY }),
      ]),
  });
}
