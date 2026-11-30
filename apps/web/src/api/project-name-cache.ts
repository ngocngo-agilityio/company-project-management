import type { ProjectListResponse } from "@board/shared";
import type { QueryClient } from "@tanstack/react-query";
import { PROJECTS_QUERY_KEY } from "../constants";

/** The name of a project in the list already loaded, for a toast. Read it before the list is refetched. */
export function projectNameInCache(queryClient: QueryClient, projectId: string): string | undefined {
  const list = queryClient.getQueryData<ProjectListResponse>(PROJECTS_QUERY_KEY);
  return list?.projects.find((project) => project.id === projectId)?.name;
}
