export const adoConnection = () => ({
  provider: "azure-devops" as const,
  organization: "org",
  project: "project",
  pat: "pat"
});

export const adoResolver = () => ({
  resolve: async () => adoConnection(),
  resolveSourceControl: async () => adoConnection()
});
