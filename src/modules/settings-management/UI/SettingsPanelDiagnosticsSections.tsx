
import { useForm } from "@tanstack/react-form";
import { useDebouncedValue } from "@tanstack/react-pacer";
import type { ReactNode } from "react";
import { DeferredDetails } from "@core/ui/DeferredDetails";
import type {
  ConnectionDiagnostics,
  ProviderDiagnosticProfile,
  RuntimeCapabilityCheck
} from "../PublicAPI/contracts";
import type { MessageTone } from "./SettingsPanelModel";

export const ConnectionDiagnosticsPanel = ({
  diagnostics
}: {
  readonly diagnostics: ConnectionDiagnostics | null;
}) => {
  if (!diagnostics) {
    return null;
  }

  const visibleCapabilities = uniqueCapabilitiesBySeverity(
    diagnostics.capabilities.filter(
      (capability) => capability.implemented || capability.status === "permission-denied"
    )
  );

  return (
    <section
      aria-describedby="connection-diagnostics-summary"
      className="settings-group"
      aria-label="Connection diagnostics"
    >
      <h3>{diagnostics.providerLabel}</h3>
      <p
        className={diagnostics.ready ? "notice notice-status" : "notice notice-error"}
        id="connection-diagnostics-summary"
        role={diagnostics.ready ? "status" : "alert"}
      >
        {diagnostics.ready ? "Ready" : "Needs attention"}
      </p>
      {diagnostics.checks.length > 0 ? (
        <ul aria-label="Setup issues" className="diagnostic-list">
          {diagnostics.checks.map((check) => (
            <li className="diagnostic-item" key={check.code}>
              <div className="status-row">
                <strong>{check.label}</strong>
                <span className={`status-badge diagnostic-${check.severity}`}>
                  {check.severity}
                </span>
              </div>
              <p>{check.message}</p>
              {check.fix ? (
                <p>
                  <strong>Next step:</strong> {check.fix}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="notice">No setup issues detected.</p>
      )}
      <ProviderDiagnosticPlan diagnostics={diagnostics.providerDiagnostics} />
      <CapabilityMatrixTable capabilities={visibleCapabilities} />
    </section>
  );
};

const CapabilityMatrixTable = ({
  capabilities
}: {
  readonly capabilities: readonly RuntimeCapabilityCheck[];
}) => (
    <table>
      <caption>Capability matrix</caption>
      <thead>
        <tr>
          <th scope="col">Capability</th>
          <th scope="col">Status</th>
          <th scope="col">Evidence</th>
        </tr>
      </thead>
      <tbody>
        {capabilities.map((capability) => (
          <tr key={capability.capability}>
            <th scope="row">{capabilityLabel(capability.capability)}</th>
            <td>{capabilityStatusLabel(capability)}</td>
            <td>{capabilityEvidenceLabel(capability)}</td>
          </tr>
        ))}
      </tbody>
    </table>
);

const uniqueCapabilitiesBySeverity = (
  capabilities: readonly RuntimeCapabilityCheck[]
): readonly RuntimeCapabilityCheck[] => {
  const indexed = new Map<RuntimeCapabilityCheck["capability"], RuntimeCapabilityCheck>();

  for (const capability of capabilities) {
    const existing = indexed.get(capability.capability);
    if (!existing || capabilityStatusSeverity(capability.status) > capabilityStatusSeverity(existing.status)) {
      indexed.set(capability.capability, capability);
    }
  }

  return Array.from(indexed.values());
};

const capabilityStatusSeverity = (status: RuntimeCapabilityCheck["status"]): number => {
  switch (status) {
    case "permission-denied":
      return 4;
    case "not-configured":
      return 3;
    case "unknown":
      return 2;
    case "not-implemented":
      return 1;
    case "available":
      return 0;
  }
};

const ProviderDiagnosticPlan = ({
  diagnostics
}: {
  readonly diagnostics: ProviderDiagnosticProfile | undefined;
}) => {
  if (!diagnostics) {
    return null;
  }

  return (
    <DeferredDetails
      className="progressive-details stack"
      data-testid="provider-diagnostic-details"
      summary="Provider diagnostic details"
    >
      <p className="notice">{probeModeLabel(diagnostics.probeMode)} probe</p>
      {diagnostics.pluginChecks.length > 0 ? (
        <>
          <h5>Plugin checks</h5>
          <ul>
            {diagnostics.pluginChecks.map((check) => (
              <li key={check}>{check}</li>
            ))}
          </ul>
        </>
      ) : null}
      {diagnostics.requiredScopes.length > 0 ? (
        <>
          <h5>Expected scopes</h5>
          <ul>
            {diagnostics.requiredScopes.map((scope) => (
              <li key={scope}>{scope}</li>
            ))}
          </ul>
        </>
      ) : null}
      {diagnostics.backendAssistedChecks.length > 0 ? (
        <>
          <h5>Backend-assisted diagnostics</h5>
          <ul>
            {diagnostics.backendAssistedChecks.map((check) => (
              <li key={check}>{check}</li>
            ))}
          </ul>
        </>
      ) : null}
    </DeferredDetails>
  );
};

const probeModeLabel = (mode: ProviderDiagnosticProfile["probeMode"]): string => {
  switch (mode) {
    case "plugin-deep":
      return "Plugin-deep";
    case "plugin-basic":
      return "Plugin-basic";
    case "backend-assisted":
      return "Backend-assisted";
    case "not-applicable":
      return "No external";
  }
};

const capabilityLabel = (capability: RuntimeCapabilityCheck["capability"]): string => {
  switch (capability) {
    case "canReadItems":
      return "Read items";
    case "canWriteComments":
      return "Write comments";
    case "canPushDesignSpec":
      return "Push design spec";
    case "canPushHandoffStatus":
      return "Push handoff status";
    case "canReadPullRequests":
      return "Read pull requests";
    case "canReadCommits":
      return "Read commits";
    case "canReadBranches":
      return "Read branches";
    case "canLinkBranches":
      return "Link branches";
    case "canPublishDocs":
      return "Publish docs";
  }
};

const capabilityStatusLabel = (capability: RuntimeCapabilityCheck): ReactNode => {
  const statusLabel = capabilityStatusText(capability);
  return (
    <span className={`status-badge capability-${capability.status}`}>
      {statusLabel}
    </span>
  );
};

const capabilityStatusText = (capability: RuntimeCapabilityCheck): string => {
  switch (capability.status) {
    case "available":
      return "available";
    case "not-implemented":
      return "not implemented";
    case "permission-denied":
      return "permission denied";
    case "not-configured":
      return "not configured";
    case "unknown":
      return "unknown";
  }
};

const capabilityEvidenceLabel = (capability: RuntimeCapabilityCheck): ReactNode => {
  const label = capability.supportEvidence?.label ?? "Evidence not recorded";
  return <span className="status-badge capability-evidence">{label}</span>;
};

export const ComponentMapEditor = ({
  componentMapJson,
  onChange
}: {
  readonly componentMapJson: string;
  readonly onChange: (value: string) => void;
}) => {
  const componentMapForm = useForm({
    defaultValues: {
      componentMapJson
    }
  });
  const [settledComponentMapJson] = useDebouncedValue(componentMapJson, { wait: 150 });
  const isSettling = settledComponentMapJson !== componentMapJson;

  return (
    <label>
      Component Dictionary Map
      <componentMapForm.Field name="componentMapJson">
        {(field) => (
          <textarea
            aria-label="Component Dictionary Map"
            aria-busy={isSettling}
            onBlur={field.handleBlur}
            value={componentMapJson}
            onChange={(event) => {
              const nextValue = event.target.value;
              field.handleChange(nextValue);
              onChange(nextValue);
            }}
          />
        )}
      </componentMapForm.Field>
    </label>
  );
};

export const SettingsNotice = ({ message, tone }: { readonly message: string; readonly tone: MessageTone }) => (
  <p
    aria-live={tone === "error" ? "assertive" : "polite"}
    className={`notice notice-${tone}`}
    role={tone === "error" ? "alert" : "status"}
  >
    {message}
  </p>
);
