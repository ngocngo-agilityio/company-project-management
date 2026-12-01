import { useQuery } from "@tanstack/react-query";
import { PROJECT_MEMBERS_QUERY_KEY } from "../constants";
import { fetchProjectMembers } from "./client";

/** The members of one project. Pass `enabled: false` until the person is known to be in it. */
export function useProjectMembers(projectId: string, enabled = true) {
  return useQuery({
    queryKey: [...PROJECT_MEMBERS_QUERY_KEY, projectId],
    queryFn: () => fetchProjectMembers(projectId),
    enabled,
  });
}
