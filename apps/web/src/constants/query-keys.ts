export const HEALTH_QUERY_KEY = ["health"] as const;
export const ME_QUERY_KEY = ["me"] as const;
export const PROJECTS_QUERY_KEY = ["projects"] as const;
export const ACTIVE_PEOPLE_QUERY_KEY = ["people", "active"] as const;
export const ALL_PEOPLE_QUERY_KEY = ["people", "all"] as const;
/** Members of one project: `[...PROJECT_MEMBERS_QUERY_KEY, projectId]`. */
export const PROJECT_MEMBERS_QUERY_KEY = ["project-members"] as const;
export const INVITATIONS_QUERY_KEY = ["invitations"] as const;
