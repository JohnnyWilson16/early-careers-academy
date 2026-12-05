import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StatusBadge } from "@/components/shared/status-badge";

describe("StatusBadge", () => {
  it("shows a readable label", () => {
    render(<StatusBadge status="REVISION_REQUESTED" />);
    expect(screen.getByText("Revision requested")).toBeInTheDocument();
  });
});
