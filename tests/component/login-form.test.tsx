import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const replace = vi.fn();
const signInEmail = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams("next=//evil.example"),
}));
vi.mock("@/lib/auth/auth-client", () => ({ authClient: { signIn: { email: (...a: unknown[]) => signInEmail(...a) } } }));

import { LoginForm } from "@/features/auth/login-form";

describe("LoginForm", () => {
  beforeEach(() => {
    replace.mockReset();
    signInEmail.mockReset();
  });

  it("validates input before calling the server", async () => {
    render(<LoginForm />);
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Enter a valid email.")).toBeInTheDocument();
    expect(signInEmail).not.toHaveBeenCalled();
  });

  it("shows a generic error when sign-in fails", async () => {
    signInEmail.mockResolvedValue({ error: { status: 401 } });
    render(<LoginForm />);
    await userEvent.type(screen.getByLabelText("Email"), "a@b.co");
    await userEvent.type(screen.getByLabelText("Password"), "wrong-password");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText(/Email or password is incorrect/)).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it("refuses an open redirect after sign-in", async () => {
    signInEmail.mockResolvedValue({ error: null });
    render(<LoginForm />);
    await userEvent.type(screen.getByLabelText("Email"), "a@b.co");
    await userEvent.type(screen.getByLabelText("Password"), "right-password");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
  });
});
