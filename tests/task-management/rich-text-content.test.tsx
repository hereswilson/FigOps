import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RichTextContent } from "@modules/task-management/UI/RichTextContent";

describe("RichTextContent", () => {
  it("renders provider HTML without exposing unsafe or suspicious links", () => {
    render(
      <RichTextContent
        content={[
          '<a href="https://example.test/spec">Safe spec</a>',
          '<a href="java&#x73;cript:alert(1)">Encoded script</a>',
          '<a href="data:text/html,<script>alert(1)</script>">Data payload</a>',
          '<a href="file:///C:/secret.txt">Local file</a>',
          '<a href="https://token:secret@example.test/spec">Credentialed link</a>',
          '<a href="http://evil.example.test/spec">Plain HTTP</a>',
          '<svg onload="alert(1)"><a href="javascript:alert(1)">SVG trick</a></svg>'
        ].join("")}
        format="html"
      />
    );

    expect(screen.getByRole("link", { name: "Safe spec" })).toHaveAttribute(
      "href",
      "https://example.test/spec"
    );
    expect(screen.queryByRole("link", { name: "Encoded script" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Data payload" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Local file" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Credentialed link" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Plain HTTP" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "SVG trick" })).not.toBeInTheDocument();
  });

  it("caps huge single-block provider content before rendering it into the panel", () => {
    render(<RichTextContent content={`Rule ${"A".repeat(40_000)}`} format="plain" />);

    expect(screen.getByText(/\[truncated\]/)).toBeInTheDocument();
  });

  it("renders provider markdown into readable blocks while neutralizing unsafe links", () => {
    render(
      <RichTextContent
        content={[
          "# Acceptance Criteria",
          "",
          "- [Safe spec](https://example.test/spec)",
          "- [Encoded script](java&#x73;cript:alert(1))",
          "- [Local file](file:///C:/secret.txt)",
          "",
          "**Submit** button appears."
        ].join("\n")}
        format="markdown"
      />
    );

    expect(screen.getByRole("heading", { name: "Acceptance Criteria" })).toBeInTheDocument();
    expect(screen.getByRole("list")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Safe spec" })).toHaveAttribute(
      "href",
      "https://example.test/spec"
    );
    expect(screen.queryByRole("link", { name: "Encoded script" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Local file" })).not.toBeInTheDocument();
    expect(screen.getByText("Encoded script")).toBeInTheDocument();
    expect(screen.getByText("Local file")).toBeInTheDocument();
    expect(screen.getByText("Submit")).toBeInTheDocument();
  });

  it("renders raw HTML inside provider markdown as inert text", () => {
    render(
      <RichTextContent
        content={'<img src="x" onerror="alert(1)">\n\n<script>alert(1)</script>'}
        format="markdown"
      />
    );

    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByText(/<img src="x" onerror="alert\(1\)">/)).toBeInTheDocument();
    expect(screen.getByText(/<script>alert\(1\)<\/script>/)).toBeInTheDocument();
  });

  it("progressively renders long HTML acceptance criteria and keeps the rest reachable", () => {
    render(
      <RichTextContent
        content={Array.from(
          { length: 100 },
          (_, index) => `<p><strong>Rule ${index}</strong></p>`
        ).join("")}
        format="html"
      />
    );

    expect(screen.getByText("Rule 0")).toBeInTheDocument();
    expect(screen.queryByText("Rule 99")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Show all acceptance criteria" }));

    expect(screen.getByText("Rule 99")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Show less acceptance criteria" }))
      .toBeInTheDocument();
  });

  it("progressively renders long plain-text acceptance criteria", () => {
    render(
      <RichTextContent
        content={Array.from({ length: 100 }, (_, index) => `Rule ${index}`).join("\n")}
        format="plain"
      />
    );

    expect(screen.getByText("Rule 0")).toBeInTheDocument();
    expect(screen.queryByText("Rule 99")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Show all acceptance criteria" }));

    expect(screen.getByText("Rule 99")).toBeInTheDocument();
  });
});
