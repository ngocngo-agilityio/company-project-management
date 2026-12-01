import { ToastProvider } from "@board/ui";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Members } from "../Members";

const ME_ID = "6f1c2f9e-5b0e-4f3a-9a53-3f0c2d9d1a11";
const LAN_ID = "00000000-0000-4000-8000-000000000002";
const MINH_ID = "00000000-0000-4000-8000-000000000003";
const PROJECT_ID = "00000000-0000-4000-8000-0000000000aa";
const LAST_OWNER = "A project needs at least one Owner. Make someone else an Owner first.";

type Role = "SUPER_ADMIN" | "OWNER" | "MEMBER" | "OBSERVER";

const project = (role: Role, archivedAt: string | null = null) => ({
  id: PROJECT_ID,
  name: "Product launch",
  archivedAt,
  createdAt: "2026-11-01T00:00:00.000Z",
  role,
  boardCount: 1,
  memberCount: 3,
  members: [],
  openCardCount: 0,
  overdueCardCount: 0,
});

const member = (userId: string, name: string, role: Exclude<Role, "SUPER_ADMIN">) => ({
  userId,
  name,
  email: `${name.split(" ")[0]!.toLowerCase()}@example.com`,
  avatarUrl: null,
  role,
});

const MEMBERS = [
  member(ME_ID, "Quang Tran", "OWNER"),
  member(LAN_ID, "Lan Nguyen", "OWNER"),
  member(MINH_ID, "Minh Pham", "MEMBER"),
];

type Api = {
  role?: Role;
  isSuperAdmin?: boolean;
  archivedAt?: string | null;
  projects?: () => Response;
  list?: () => Response;
  patch?: (userId: string, body: unknown) => Response;
  remove?: (userId: string) => Response;
};

/** One fetch stub for the whole screen. */
function mockApi(api: Api = {}) {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    if (url.endsWith("/api/me")) {
      return Promise.resolve(
        Response.json({
          id: ME_ID,
          email: "quang@example.com",
          name: "Quang Tran",
          avatarUrl: null,
          isSuperAdmin: api.isSuperAdmin ?? false,
        }),
      );
    }
    if (url.endsWith("/api/projects")) {
      return Promise.resolve(
        api.projects?.() ?? Response.json({ projects: [project(api.role ?? "OWNER", api.archivedAt ?? null)] }),
      );
    }
    if (url.endsWith(`/api/projects/${PROJECT_ID}/members`)) {
      return Promise.resolve(api.list?.() ?? Response.json({ members: MEMBERS }));
    }
    const target = /\/members\/([^/]+)$/.exec(url)?.[1];
    if (target && method === "PATCH") {
      return Promise.resolve(api.patch?.(target, JSON.parse(String(init?.body))) ?? Response.json({}, { status: 500 }));
    }
    if (target && method === "DELETE") {
      return Promise.resolve(api.remove?.(target) ?? new Response(null, { status: 204 }));
    }
    return Promise.resolve(new Response(null, { status: 404 }));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function renderScreen() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ToastProvider>
        <MemoryRouter initialEntries={[`/projects/${PROJECT_ID}/members`]}>
          <Routes>
            <Route path="/projects/:projectId/members" element={<Members />} />
            <Route path="/projects" element={<p>Projects page</p>} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

async function rowOf(name: string): Promise<HTMLElement> {
  const table = await screen.findByRole("table", { name: "Project members" });
  return within(table).getByText(name).closest("tr")!;
}

afterEach(() => vi.unstubAllGlobals());

describe("Members screen: states", () => {
  it("shows a loading state first", () => {
    mockApi();
    renderScreen();
    expect(screen.getByRole("status", { name: "Loading members" })).toBeInTheDocument();
  });

  it("shows an error with a retry that loads the members", async () => {
    let calls = 0;
    mockApi({
      list: () => (++calls === 1 ? new Response(null, { status: 500 }) : Response.json({ members: MEMBERS })),
    });
    renderScreen();
    expect(await screen.findByRole("alert")).toHaveTextContent("We could not load the members.");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Lan Nguyen")).toBeInTheDocument();
  });

  it("says so when the project has no members", async () => {
    mockApi({ isSuperAdmin: true, role: "SUPER_ADMIN", list: () => Response.json({ members: [] }) });
    renderScreen();
    expect(await screen.findByText("This project has no members yet")).toBeInTheDocument();
  });

  it("is a plain Page not found for a project the person is not in, without asking for members", async () => {
    const fetchMock = mockApi({ projects: () => Response.json({ projects: [] }) });
    renderScreen();
    expect(await screen.findByRole("heading", { name: /not found/i })).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/members"))).toBe(false);
  });

  it("shows the invitations section empty until project invitations exist", async () => {
    mockApi();
    renderScreen();
    expect(await screen.findByRole("heading", { name: "Invitations" })).toBeInTheDocument();
    expect(screen.getByText("No invitations yet")).toBeInTheDocument();
  });
});

describe("Members screen: Owner", () => {
  it("lists members with a role selector, Remove for others and Leave on the own row", async () => {
    mockApi();
    renderScreen();
    const minh = await rowOf("Minh Pham");
    expect(minh).toHaveTextContent("minh@example.com");
    expect(within(minh).getByRole("combobox", { name: "Role for Minh Pham" })).toHaveValue("MEMBER");
    expect(within(minh).getByRole("button", { name: "Remove Minh Pham" })).toBeInTheDocument();

    const self = await rowOf("Quang Tran");
    expect(self).toHaveTextContent("(you)");
    expect(within(self).getByRole("button", { name: "Leave" })).toBeInTheDocument();
  });

  it("changes a role and says so", async () => {
    let sent: unknown;
    mockApi({
      patch: (_userId, body) => {
        sent = body;
        return Response.json({ ...MEMBERS[2], role: "OBSERVER" });
      },
    });
    renderScreen();
    const minh = await rowOf("Minh Pham");
    await userEvent.selectOptions(within(minh).getByRole("combobox", { name: "Role for Minh Pham" }), "OBSERVER");
    expect(await screen.findByText("Minh Pham's role was changed")).toBeInTheDocument();
    expect(sent).toEqual({ role: "OBSERVER" });
  });

  it("shows the server's last-Owner message instead of a generic error", async () => {
    mockApi({ patch: () => Response.json({ error: "conflict", message: LAST_OWNER }, { status: 409 }) });
    renderScreen();
    const lan = await rowOf("Lan Nguyen");
    await userEvent.selectOptions(within(lan).getByRole("combobox", { name: "Role for Lan Nguyen" }), "MEMBER");
    expect(await screen.findByText(LAST_OWNER)).toBeInTheDocument();
    expect(within(lan).getByRole("combobox", { name: "Role for Lan Nguyen" })).toHaveValue("OWNER");
  });

  it("removes a member after the confirm", async () => {
    let removed: string | undefined;
    mockApi({
      remove: (userId) => {
        removed = userId;
        return new Response(null, { status: 204 });
      },
    });
    renderScreen();
    await userEvent.click(within(await rowOf("Minh Pham")).getByRole("button", { name: "Remove Minh Pham" }));
    const dialog = screen.getByRole("dialog", { name: "Remove Minh Pham?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove" }));
    expect(await screen.findByText("Minh Pham was removed from the project")).toBeInTheDocument();
    expect(removed).toBe(MINH_ID);
  });

  it("keeps the dialog open with the server's message when the last Owner tries to leave", async () => {
    mockApi({ remove: () => Response.json({ error: "conflict", message: LAST_OWNER }, { status: 409 }) });
    renderScreen();
    await userEvent.click(within(await rowOf("Quang Tran")).getByRole("button", { name: "Leave" }));
    const dialog = screen.getByRole("dialog", { name: 'Leave "Product launch"?' });
    await userEvent.click(within(dialog).getByRole("button", { name: "Leave project" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(LAST_OWNER);
  });
});

describe("Members screen: other roles", () => {
  it("is read-only for a Member, who can still leave", async () => {
    mockApi({ role: "MEMBER", list: () => Response.json({ members: [member(ME_ID, "Quang Tran", "MEMBER")] }) });
    renderScreen();
    const self = await rowOf("Quang Tran");
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(self).toHaveTextContent("Member");
    expect(screen.getByText(/Only a Project Owner or the Super Admin/)).toBeInTheDocument();
    expect(within(self).getByRole("button", { name: "Leave" })).toBeInTheDocument();
  });

  it("sends the person to Projects after they leave", async () => {
    mockApi({ role: "OBSERVER", list: () => Response.json({ members: [member(ME_ID, "Quang Tran", "OBSERVER")] }) });
    renderScreen();
    await userEvent.click(within(await rowOf("Quang Tran")).getByRole("button", { name: "Leave" }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Leave project" }));
    expect(await screen.findByText("Projects page")).toBeInTheDocument();
  });

  it("gives the Super Admin Owner controls although they are not in the list", async () => {
    mockApi({
      isSuperAdmin: true,
      role: "SUPER_ADMIN",
      list: () => Response.json({ members: MEMBERS.slice(1) }),
    });
    renderScreen();
    const lan = await rowOf("Lan Nguyen");
    expect(within(lan).getByRole("combobox", { name: "Role for Lan Nguyen" })).toBeInTheDocument();
    expect(within(lan).getByRole("button", { name: "Remove Lan Nguyen" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Leave" })).not.toBeInTheDocument();
    expect(screen.getByText("Super Admin")).toBeInTheDocument();
  });

  it("hides every control on an archived project", async () => {
    mockApi({ archivedAt: "2026-11-20T00:00:00.000Z" });
    renderScreen();
    await rowOf("Minh Pham");
    expect(screen.getByText(/archived and read-only/)).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Remove|Leave/ })).not.toBeInTheDocument();
  });
});
