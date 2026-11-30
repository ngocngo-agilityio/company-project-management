import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useToast } from "../../../lib/useToast";
import type { ToastInput } from "../../../lib/toast-context";
import { TOAST_DURATION_MS, TOAST_MAX, ToastProvider } from "../Toast";

function Trigger({ input }: { input: ToastInput }) {
  const toast = useToast();
  return (
    <button type="button" onClick={() => toast.show(input)}>
      Show
    </button>
  );
}

function setup(input: ToastInput = { title: "Saved." }) {
  render(
    <ToastProvider>
      <Trigger input={input} />
    </ToastProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Show" }));
}

describe("Toast", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("announces the message politely in a labelled region", () => {
    setup({ title: 'Renamed to "Launch".' });
    expect(screen.getByRole("region", { name: "Notifications" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent('Renamed to "Launch".');
  });

  it("closes itself after the delay", () => {
    setup();
    act(() => void vi.advanceTimersByTime(TOAST_DURATION_MS - 1));
    expect(screen.getByRole("status")).toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(1));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("waits while the pointer is on it, then starts the delay again", () => {
    setup();
    const toast = screen.getByRole("status");
    fireEvent.mouseEnter(toast);
    act(() => void vi.advanceTimersByTime(TOAST_DURATION_MS * 2));
    expect(screen.getByRole("status")).toBeInTheDocument();
    fireEvent.mouseLeave(toast);
    act(() => void vi.advanceTimersByTime(TOAST_DURATION_MS));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("waits while a button inside has focus", () => {
    setup();
    act(() => screen.getByRole("button", { name: "Dismiss notification" }).focus());
    act(() => void vi.advanceTimersByTime(TOAST_DURATION_MS * 2));
    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it("announces an error at once, as an alert", () => {
    setup({ title: "Could not restore.", tone: "error" });
    expect(screen.getByRole("alert")).toHaveTextContent("Could not restore.");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("keeps an error until it is closed", () => {
    setup({ title: "Could not restore.", tone: "error" });
    act(() => void vi.advanceTimersByTime(TOAST_DURATION_MS * 10));
    expect(screen.getByRole("alert")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Dismiss notification" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("runs the action of an error toast and closes it", () => {
    const onClick = vi.fn();
    setup({ title: "Could not restore.", tone: "error", action: { label: "Try again", onClick } });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("closes from the dismiss button", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Dismiss notification" }));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("runs the action once and closes", () => {
    const onClick = vi.fn();
    setup({ title: "Archived.", action: { label: "Undo", onClick } });
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("keeps only the newest toasts", () => {
    setup();
    for (let i = 0; i < TOAST_MAX + 1; i += 1) fireEvent.click(screen.getByRole("button", { name: "Show" }));
    expect(screen.getAllByRole("status")).toHaveLength(TOAST_MAX);
  });

  it("is not shown until asked, and useToast needs the provider", () => {
    render(
      <ToastProvider>
        <p>Page</p>
      </ToastProvider>,
    );
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<Trigger input={{ title: "x" }} />)).toThrow(/ToastProvider/);
    error.mockRestore();
  });
});

describe("Toast with a real clock", () => {
  it("can be closed from the keyboard", async () => {
    setup();
    await userEvent.tab();
    await userEvent.tab();
    await userEvent.keyboard("{Enter}");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
