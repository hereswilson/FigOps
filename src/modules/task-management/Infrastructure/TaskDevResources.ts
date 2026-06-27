import type { DevResourceLink } from "@core/figma/DevResource";
import { trackerProviderLabels } from "@core/platform/TrackerProviderKind";
import { safeExternalHref } from "@core/security/TrustedContent";
import type { TrackedItem } from "../Domain/TrackedItem";

export const buildTrackedItemDevResourceLinks = (
  item: TrackedItem,
  nodeId: string
): readonly DevResourceLink[] => {
  const links: Array<Omit<DevResourceLink, "nodeId">> = [];
  const taskUrls = item.links.flatMap((url) => {
    const trustedUrl = trustedDevResourceUrl(url);
    return trustedUrl ? [trustedUrl] : [];
  });

  taskUrls.forEach((url, index) => {
    links.push({
      name: index === 0 ? `${trackerProviderLabels[item.provider]} ${item.key}` : "Linked resource",
      url
    });
  });

  item.pullRequests.forEach((pullRequest) => {
    const url = trustedDevResourceUrl(pullRequest.url);
    if (url) {
      links.push({
        name: `PR #${pullRequest.id}`,
        url
      });
    }
  });

  item.commits.forEach((commit) => {
    const url = trustedDevResourceUrl(commit.url);
    if (url) {
      links.push({
        name: `Commit ${commit.sha.slice(0, 7)}`,
        url
      });
    }
  });

  item.branches.forEach((branch) => {
    const url = trustedDevResourceUrl(branch.url);
    if (url) {
      links.push({
        name: `Branch ${branch.name}`,
        url
      });
    }
  });

  return uniqueUrls(links).map((link) => ({
    nodeId,
    ...link
  }));
};

const trustedDevResourceUrl = (url: string | undefined): string | null =>
  safeExternalHref(url, { allowLocalhostHttp: true });

const uniqueUrls = (
  links: readonly Omit<DevResourceLink, "nodeId">[]
): readonly Omit<DevResourceLink, "nodeId">[] => {
  const uniqueLinks = new Map<string, Omit<DevResourceLink, "nodeId">>();
  links.forEach((link) => {
    if (!uniqueLinks.has(link.url)) {
      uniqueLinks.set(link.url, link);
    }
  });

  return Array.from(uniqueLinks.values());
};
