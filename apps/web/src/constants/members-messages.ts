/** Members screen: texts of the page, the members table and the invitations section. */
export const MEMBERS_MESSAGES = {
  TITLE: "Members",
  LIST_LABEL: "Project members",
  COL_PERSON: "Person",
  COL_EMAIL: "Email",
  COL_ROLE: "Role",
  COL_ACTIONS: "Actions",
  YOU: "(you)",
  roleSelectLabel: (name: string) => `Role for ${name}`,
  REMOVE: "Remove",
  LEAVE: "Leave",
  removeLabel: (name: string) => `Remove ${name}`,
  EMPTY: "This project has no members yet",
  EMPTY_HINT: "Only the Super Admin can see it. Invite people once project invitations are available.",
  LOAD_FAILED_TITLE: "We could not load the members.",
  LOAD_FAILED_TEXT: "Check your connection and try again.",
  RETRY: "Try again",
  READ_ONLY_ARCHIVED: "This project is archived and read-only: nobody can change its members.",
  READ_ONLY_ROLE: "Only a Project Owner or the Super Admin can change roles or remove people.",
  INVITATIONS_SECTION: "Invitations",
  INVITATIONS_EMPTY: "No invitations yet",
  INVITATIONS_EMPTY_HINT: "Project invitations will show here with their status.",
  RULES:
    "Anyone can leave a project except its last Owner. Removing or leaving only deletes the membership: the person stays active. A project always keeps at least one Owner.",
  roleChanged: (name: string) => `${name}'s role was changed`,
  ROLE_FAILED: "We could not change the role. Check your connection and try again.",
  BACK: "Back to project",
} as const;

/** RemoveMemberDialog: the confirm before removing someone or leaving. */
export const REMOVE_MEMBER_MESSAGES = {
  removeTitle: (name: string) => `Remove ${name}?`,
  REMOVE_TEXT: "They lose access to this project. Their account stays active, and they can be invited again.",
  REMOVE_SUBMIT: "Remove",
  leaveTitle: (project: string) => `Leave "${project}"?`,
  LEAVE_TEXT: "You lose access to this project. An Owner or the Super Admin can invite you again.",
  LEAVE_SUBMIT: "Leave project",
  CANCEL: "Cancel",
  removed: (name: string) => `${name} was removed from the project`,
  left: (project: string) => `You left "${project}"`,
  FAILED_OTHER: "We could not do this. Check your connection and try again.",
} as const;
