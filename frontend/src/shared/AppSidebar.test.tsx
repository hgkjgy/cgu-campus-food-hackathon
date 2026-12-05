import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { UserAvatar } from "./AppSidebar";

describe("UserAvatar", () => {
  it("renders the neutral user silhouette without a framework logo", () => {
    const markup = renderToStaticMarkup(<UserAvatar />);
    expect(markup).toContain("<svg");
    expect(markup).toContain("circle");
    expect(markup).not.toContain("next-logo");
  });
});
