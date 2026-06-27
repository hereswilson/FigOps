const config = {
  "figops-provider-diagnostics": {
    input: {
      target: "docs/openapi/figops-provider-diagnostics.openapi.yaml"
    },
    output: {
      clean: false,
      client: "fetch",
      mode: "single",
      target: "src/generated/openapi/figops-provider-diagnostics.ts"
    }
  },
  "github-source-control": {
    input: {
      target: "docs/openapi/github-source-control.openapi.yaml"
    },
    output: {
      clean: false,
      client: "fetch",
      mode: "single",
      target: "src/generated/openapi/github-source-control.ts"
    }
  },
  "gitlab-source-control": {
    input: {
      target: "docs/openapi/gitlab-source-control.openapi.yaml"
    },
    output: {
      clean: false,
      client: "fetch",
      mode: "single",
      target: "src/generated/openapi/gitlab-source-control.ts"
    }
  },
  "bitbucket-source-control": {
    input: {
      target: "docs/openapi/bitbucket-source-control.openapi.yaml"
    },
    output: {
      clean: false,
      client: "fetch",
      mode: "single",
      target: "src/generated/openapi/bitbucket-source-control.ts"
    }
  },
  "github-issues": {
    input: {
      target: "docs/openapi/github-issues.openapi.yaml"
    },
    output: {
      clean: false,
      client: "fetch",
      mode: "single",
      target: "src/generated/openapi/github-issues.ts"
    }
  },
  "gitlab-issues": {
    input: {
      target: "docs/openapi/gitlab-issues.openapi.yaml"
    },
    output: {
      clean: false,
      client: "fetch",
      mode: "single",
      target: "src/generated/openapi/gitlab-issues.ts"
    }
  },
  "bitbucket-issues": {
    input: {
      target: "docs/openapi/bitbucket-issues.openapi.yaml"
    },
    output: {
      clean: false,
      client: "fetch",
      mode: "single",
      target: "src/generated/openapi/bitbucket-issues.ts"
    }
  },
  "azure-devops-work-tracking": {
    input: {
      target: "docs/openapi/azure-devops-work-tracking.openapi.yaml"
    },
    output: {
      clean: false,
      client: "fetch",
      mode: "single",
      target: "src/generated/openapi/azure-devops-work-tracking.ts"
    }
  },
  "azure-devops-source-control": {
    input: {
      target: "docs/openapi/azure-devops-source-control.openapi.yaml"
    },
    output: {
      clean: false,
      client: "fetch",
      mode: "single",
      target: "src/generated/openapi/azure-devops-source-control.ts"
    }
  },
  "jira-cloud-issues": {
    input: {
      target: "docs/openapi/jira-cloud-issues.openapi.yaml"
    },
    output: {
      clean: false,
      client: "fetch",
      mode: "single",
      target: "src/generated/openapi/jira-cloud-issues.ts"
    }
  },
  "jira-data-center-issues": {
    input: {
      target: "docs/openapi/jira-data-center-issues.openapi.yaml"
    },
    output: {
      clean: false,
      client: "fetch",
      mode: "single",
      target: "src/generated/openapi/jira-data-center-issues.ts"
    }
  },
  "asana-tasks": {
    input: {
      target: "docs/openapi/asana-tasks.openapi.yaml"
    },
    output: {
      clean: false,
      client: "fetch",
      mode: "single",
      target: "src/generated/openapi/asana-tasks.ts"
    }
  },
  "clickup-tasks": {
    input: {
      target: "docs/openapi/clickup-tasks.openapi.yaml"
    },
    output: {
      clean: false,
      client: "fetch",
      mode: "single",
      target: "src/generated/openapi/clickup-tasks.ts"
    }
  },
  "microsoft-planner": {
    input: {
      target: "docs/openapi/microsoft-planner.openapi.yaml"
    },
    output: {
      clean: false,
      client: "fetch",
      mode: "single",
      target: "src/generated/openapi/microsoft-planner.ts"
    }
  },
  "smartsheet-sheets": {
    input: {
      target: "docs/openapi/smartsheet-sheets.openapi.yaml"
    },
    output: {
      clean: false,
      client: "fetch",
      mode: "single",
      target: "src/generated/openapi/smartsheet-sheets.ts"
    }
  },
  "confluence-pages": {
    input: {
      target: "docs/openapi/confluence-pages.openapi.yaml"
    },
    output: {
      clean: false,
      client: "fetch",
      mode: "single",
      target: "src/generated/openapi/confluence-pages.ts"
    }
  }
} as const;

export default config;
