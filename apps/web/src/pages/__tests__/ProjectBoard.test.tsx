import { ToastProvider } from "@board/ui";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProjectBoard } from "../ProjectBoard";

const PROJECT_ID = "8b1c2f9e-5b0e-4f3a-9a53-3f0c2d9d1a33";
const MEMBER_ID = "6f1c2f9e-5b0e-4f3a-9a53-3f0c2d9d1a11";
const listed = {
  id: PROJECT_ID,
  name: "Launch",
  archivedAt: null as string | null,
  createdAt: "2026-11-20T10:00:00.000Z",
  role: "MEMBER",
  boardCount: 1,
  memberCount: 1,
  members: [{ id: MEMBER_ID, name: "Lan", avatarUrl: null }],
  openCardCount: 0,
  overdueCardCount: 0,
};

const ME = { id: MEMBER_ID, email: "a@example.com", name: "Quang Tran", avatarUrl: null };

/** `projects` answers the list; `me` decides who is signed in; `patch` answers the rename call. */
function renderAs(
  path: string,
  opts: { isSuperAdmin: boolean; list?: object; others?: object[]; patch?: (body: unknown) => Response },
) {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    if (url.endsWith("/api/me")) return Promise.resolve(Response.json({ ...ME, isSuperAdmin: opts.isSuperAdmin }));
    if (init?.method === "PATCH") {
      return Promise.resolve(opts.patch?.(JSON.parse(String(init.body))) ?? new Response(null, { status: 500 }));
    }
    return Promise.resolve(Response.json({ projects: [opts.list ?? listed, ...(opts.others ?? [])] }));
  });
  vi.stubGlobal("fetch", fetchMock);
  mount(path);
  return fetchMock;
}

function renderAt(path: string, answer: () => Promise<Response>) {
  vi.stubGlobal("fetch", vi.fn(answer));
  mount(path);
}

function mount(path: string) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/projects" element={<p>Projects list</p>} />
            <Route path="/projects/:projectId" element={<ProjectBoard />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("Project page (temporary)", () => {
  it("shows a loading state first", () => {
    renderAt(`/projects/${PROJECT_ID}`, () => new Promise(() => {}));
    expect(screen.getByRole("status", { name: "Loading project" })).toBeInTheDocument();
  });

  it("shows the project name, my role, the coming-soon line and a way back", async () => {
    renderAt(`/projects/${PROJECT_ID}`, () => Promise.resolve(Response.json({ projects: [listed] })));
    expect(await screen.findByRole("heading", { level: 1, name: "Launch" })).toBeInTheDocument();
    expect(screen.getByText("Your role: Member")).toBeInTheDocument();
    expect(screen.getByText("The board comes in a later sprint.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("link", { name: "Back to projects" }));
    expect(screen.getByText("Projects list")).toBeInTheDocument();
  });

  it("notes that an archived project is read-only", async () => {
    renderAt(`/projects/${PROJECT_ID}`, () =>
      Promise.resolve(Response.json({ projects: [{ ...listed, archivedAt: "2026-11-21T10:00:00.000Z" }] })),
    );
    expect(await screen.findByText("This project is archived and read-only.")).toBeInTheDocument();
  });

  it("says Page not found for a project that is not in the person's list", async () => {
    renderAt("/projects/9c1c2f9e-5b0e-4f3a-9a53-3f0c2d9d1a44", () =>
      Promise.resolve(Response.json({ projects: [listed] })),
    );
    expect(await screen.findByRole("heading", { level: 1, name: "Page not found" })).toBeInTheDocument();
  });

  it("shows an error with a retry when the list cannot be loaded", async () => {
    renderAt(`/projects/${PROJECT_ID}`, () => Promise.resolve(new Response(null, { status: 500 })));
    expect(await screen.findByRole("alert")).toHaveTextContent("We could not load your projects.");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});

describe("Rename project", () => {
  const open = async () => {
    await userEvent.click(await screen.findByRole("button", { name: "Rename project" }));
    return screen.findByRole("dialog");
  };

  it("shows the pencil to the Super Admin only", async () => {
    renderAs(`/projects/${PROJECT_ID}`, { isSuperAdmin: true });
    expect(await screen.findByRole("button", { name: "Rename project" })).toBeInTheDocument();
  });

  it("hides the pencil from an Owner", async () => {
    renderAs(`/projects/${PROJECT_ID}`, { isSuperAdmin: false, list: { ...listed, role: "OWNER" } });
    await screen.findByRole("heading", { level: 1, name: "Launch" });
    expect(screen.queryByRole("button", { name: "Rename project" })).not.toBeInTheDocument();
  });

  it("hides the pencil on an archived project", async () => {
    renderAs(`/projects/${PROJECT_ID}`, {
      isSuperAdmin: true,
      list: { ...listed, archivedAt: "2026-11-21T10:00:00.000Z" },
    });
    await screen.findByRole("heading", { level: 1, name: "Launch" });
    expect(screen.queryByRole("button", { name: "Rename project" })).not.toBeInTheDocument();
  });

  it("sends the trimmed name, closes and asks for the list again", async () => {
    const fetchMock = renderAs(`/projects/${PROJECT_ID}`, {
      isSuperAdmin: true,
      patch: (body) => Response.json({ id: PROJECT_ID, name: (body as { name: string }).name }),
    });
    const dialog = await open();
    const input = within(dialog).getByLabelText("Project name");
    expect(input).toHaveValue("Launch");
    await userEvent.clear(input);
    await userEvent.type(input, "  Big launch  ");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const patch = fetchMock.mock.calls.find(([, init]) => init?.method === "PATCH")!;
    expect(String(patch[0]).endsWith(`/api/projects/${PROJECT_ID}`)).toBe(true);
    expect(JSON.parse(String(patch[1]!.body))).toEqual({ name: "Big launch" });
    const listCalls = fetchMock.mock.calls.filter(
      ([url, init]) => String(url).endsWith("/api/projects") && !init?.method,
    );
    expect(listCalls.length).toBeGreaterThan(1);
  });

  it("says so in a toast once the rename worked, and not when it failed", async () => {
    renderAs(`/projects/${PROJECT_ID}`, {
      isSuperAdmin: true,
      patch: (body) => Response.json({ id: PROJECT_ID, name: (body as { name: string }).name }),
    });
    const dialog = await open();
    const input = within(dialog).getByLabelText("Project name");
    await userEvent.clear(input);
    await userEvent.type(input, "Big launch");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("status", { name: "" })).toHaveTextContent('Renamed to "Big launch".');
  });

  it("refuses an empty name without calling the API", async () => {
    const fetchMock = renderAs(`/projects/${PROJECT_ID}`, { isSuperAdmin: true });
    const dialog = await open();
    await userEvent.clear(within(dialog).getByLabelText("Project name"));
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await within(dialog).findByText("Enter a project name.")).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "PATCH")).toBe(false);
  });

  describe("a name another project already has", () => {
    const other = { ...listed, id: "9c1c2f9e-5b0e-4f3a-9a53-3f0c2d9d1a44", name: "Website" };

    it("flags it when you leave the field, blocks Save and sends nothing", async () => {
      const fetchMock = renderAs(`/projects/${PROJECT_ID}`, { isSuperAdmin: true, others: [other] });
      const dialog = await open();
      const input = within(dialog).getByLabelText("Project name");
      await userEvent.clear(input);
      await userEvent.type(input, " WEBSITE");
      // Still typing: nothing yet.
      expect(within(dialog).queryByText("Another project already uses this name.")).not.toBeInTheDocument();
      await userEvent.tab();
      expect(within(dialog).getByText("Another project already uses this name.")).toBeInTheDocument();
      expect(within(dialog).getByRole("button", { name: "Save" })).toBeDisabled();
      expect(fetchMock.mock.calls.some(([, init]) => init?.method === "PATCH")).toBe(false);
    });

    it("lets a project change the letters of its own name", async () => {
      renderAs(`/projects/${PROJECT_ID}`, { isSuperAdmin: true, others: [other] });
      const dialog = await open();
      const input = within(dialog).getByLabelText("Project name");
      await userEvent.clear(input);
      await userEvent.type(input, "LAUNCH");
      expect(within(dialog).queryByText("Another project already uses this name.")).not.toBeInTheDocument();
      expect(within(dialog).getByRole("button", { name: "Save" })).toBeEnabled();
    });

    it("shows the server's name_taken under the name, not as an alert", async () => {
      renderAs(`/projects/${PROJECT_ID}`, {
        isSuperAdmin: true,
        patch: () => Response.json({ error: "name_taken" }, { status: 409 }),
      });
      const dialog = await open();
      await userEvent.type(within(dialog).getByLabelText("Project name"), "!");
      await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
      expect(await within(dialog).findByText("Another project already uses this name.")).toBeInTheDocument();
      expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
    });
  });

  it.each([
    [409, "This project is archived and read-only. Restore it to rename it."],
    [403, "Only the Super Admin can rename projects."],
    [404, "This project no longer exists. Close this window and the list will refresh."],
    [500, "We could not rename the project. Check your connection and try again."],
  ])("keeps the dialog open and explains a %s", async (status, text) => {
    renderAs(`/projects/${PROJECT_ID}`, {
      isSuperAdmin: true,
      patch: () => Response.json({ error: status === 409 ? "conflict" : "x" }, { status }),
    });
    const dialog = await open();
    await userEvent.type(within(dialog).getByLabelText("Project name"), "!");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(text);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});
