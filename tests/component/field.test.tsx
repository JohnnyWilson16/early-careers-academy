import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Field } from "@/components/forms/field";

describe("Field", () => {
  it("ties the hint to the control", () => {
    render(
      <Field label="Password" htmlFor="pw" hint="At least 10 characters.">
        <input id="pw" />
      </Field>,
    );
    const input = screen.getByLabelText("Password");
    expect(input).toHaveAccessibleDescription("At least 10 characters.");
    expect(input).not.toHaveAttribute("aria-invalid");
  });

  it("marks the control invalid and ties the error to it", () => {
    render(
      <Field label="Title" htmlFor="title" hint="Shown to interns." error="Enter a title.">
        <input id="title" />
      </Field>,
    );
    const input = screen.getByLabelText("Title");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Enter a title.");
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a title.");
  });

  it("adds nothing when there is no hint and no error", () => {
    render(
      <Field label="Name" htmlFor="name">
        <input id="name" />
      </Field>,
    );
    expect(screen.getByLabelText("Name")).not.toHaveAttribute("aria-describedby");
  });
});
