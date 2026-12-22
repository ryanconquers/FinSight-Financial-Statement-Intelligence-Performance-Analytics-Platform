import type { NextConfig } from "next";

const isGitHubPagesBuild = process.env.GITHUB_PAGES === "true";
const repositoryName = "FinSight-Financial-Statement-Intelligence-Performance-Analytics-Platform";

const nextConfig: NextConfig = {
  // Lets the page find the files in public/, which sit in a subfolder on GitHub Pages
  env: { NEXT_PUBLIC_BASE_PATH: isGitHubPagesBuild ? `/${repositoryName}` : "" },
  ...(isGitHubPagesBuild
    ? { output: "export" as const, basePath: `/${repositoryName}`, trailingSlash: true }
    : {}),
};

export default nextConfig;
