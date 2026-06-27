/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "no-circular",
      severity: "error",
      comment: "Circular dependencies make slice behavior harder to reason about.",
      from: {},
      to: {
        circular: true
      }
    },
    {
      name: "domain-stays-inward",
      severity: "error",
      comment: "Domain layers must not depend on outer Clean Architecture layers.",
      from: {
        path: "^src/modules/[^/]+/Domain/"
      },
      to: {
        path: "^src/modules/[^/]+/(Application|Infrastructure|UI)/"
      }
    },
    {
      name: "application-avoids-ui-and-infrastructure",
      severity: "error",
      comment: "Application handlers depend on Domain ports and PublicAPI contracts, not UI or concrete adapters.",
      from: {
        path: "^src/modules/[^/]+/Application/"
      },
      to: {
        path: "^src/modules/[^/]+/(Infrastructure|UI)/"
      }
    },
    {
      name: "ui-avoids-infrastructure",
      severity: "error",
      comment: "React UI dispatches commands and queries instead of reaching into concrete adapters.",
      from: {
        path: "^src/modules/[^/]+/UI/"
      },
      to: {
        path: "^src/modules/[^/]+/Infrastructure/"
      }
    },
    {
      name: "api-domain-stays-inward",
      severity: "error",
      comment: "API Domain must not depend on outer API layers.",
      from: {
        path: "^apps/api/src/Domain/"
      },
      to: {
        path: "^apps/api/src/(Application|Infrastructure|Presentation)/"
      }
    },
    {
      name: "api-application-avoids-infrastructure-and-presentation",
      severity: "error",
      comment: "API Application code depends on Domain ports and contracts, not concrete adapters or routing.",
      from: {
        path: "^apps/api/src/Application/"
      },
      to: {
        path: "^apps/api/src/(Infrastructure|Presentation)/"
      }
    },
    {
      name: "contracts-do-not-import-app-code",
      severity: "error",
      comment: "Shared contracts must stay app/runtime agnostic.",
      from: {
        path: "^packages/contracts/"
      },
      to: {
        path: "^(apps|src)/"
      }
    },
    {
      name: "plugin-does-not-import-api",
      severity: "error",
      comment: "The plugin may import shared contracts, but not backend implementation code.",
      from: {
        path: "^src/"
      },
      to: {
        path: "^apps/api/"
      }
    },
    {
      name: "not-to-unresolvable",
      severity: "error",
      from: {},
      to: {
        couldNotResolve: true
      }
    }
  ],
  options: {
    doNotFollow: {
      path: "node_modules"
    },
    exclude: {
      path: "^(coverage|dist|node_modules)/"
    },
    reporterOptions: {
      dot: {
        collapsePattern: "node_modules/[^/]+"
      }
    },
    tsConfig: {
      fileName: "tsconfig.json"
    }
  }
};
