import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, within } from "storybook/test";
import { useToast } from "../../lib/useToast";
import type { ToastInput } from "../../lib/toast-context";
import { Button } from "../Button/Button";
import { ToastProvider } from "./Toast";

function Demo({ input }: { input: ToastInput }) {
  const toast = useToast();
  return <Button onClick={() => toast.show(input)}>Show toast</Button>;
}

const meta = {
  title: "Components/Toast",
  component: Demo,
  args: { input: { title: 'Renamed to "Launch".' } },
  // Every story opens its toast, so the a11y check in light and dark looks at the toast itself.
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Show toast" }));
    await expect(
      await within(document.body).findByRole(args.input.tone === "error" ? "alert" : "status"),
    ).toBeInTheDocument();
  },
  decorators: [
    (Story) => (
      <ToastProvider>
        <Story />
      </ToastProvider>
    ),
  ],
} satisfies Meta<typeof Demo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Success: Story = {};
export const Neutral: Story = { args: { input: { title: "Link copied.", tone: "neutral" } } };
export const Failed: Story = { args: { input: { title: 'Could not restore "Launch".', tone: "error" } } };
export const FailedWithRetry: Story = {
  args: {
    input: {
      title: 'Could not restore "Launch".',
      tone: "error",
      action: { label: "Try again", onClick: () => {} },
    },
  },
};
export const WithUndo: Story = {
  args: { input: { title: 'Archived "Launch".', action: { label: "Undo", onClick: () => {} } } },
};
export const LongTitle: Story = {
  args: { input: { title: `Renamed to "${"abcdefghij0123456789".repeat(5)}".` } },
};
