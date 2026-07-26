/** Browser git (isomorphic-git) only supports HTTP/HTTPS, not SSH. */
export function toHttpRemoteUrl(url: string): string {
  const trimmed = url.trim();

  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    return trimmed;
  }

  if (trimmed.startsWith("ssh://")) {
    const parsed = new URL(trimmed);
    return `https://${parsed.hostname}${parsed.pathname}`;
  }

  const scpStyle = trimmed.match(/^[^@]+@([^:]+):(.+)$/);
  if (scpStyle) {
    const [, host, path] = scpStyle;
    return `https://${host}/${path}`;
  }

  throw new Error(
    `Remote URL "${url}" is not supported for push. Use an HTTPS URL (e.g. https://github.com/user/repo.git).`,
  );
}
