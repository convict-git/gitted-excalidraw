import { toHttpRemoteUrl } from "./git-remotes";

describe("toHttpRemoteUrl", () => {
  it("returns HTTPS URLs unchanged", () => {
    expect(toHttpRemoteUrl("https://github.com/user/repo.git")).toBe(
      "https://github.com/user/repo.git",
    );
  });

  it("converts scp-style SSH URLs", () => {
    expect(
      toHttpRemoteUrl("git@github.com:convict-git/excalidraw-ings.git"),
    ).toBe("https://github.com/convict-git/excalidraw-ings.git");
  });

  it("converts ssh:// URLs", () => {
    expect(toHttpRemoteUrl("ssh://git@github.com/user/repo.git")).toBe(
      "https://github.com/user/repo.git",
    );
  });

  it("throws for unsupported URL schemes", () => {
    expect(() => toHttpRemoteUrl("ftp://example.com/repo.git")).toThrow(
      /not supported/i,
    );
  });
});
