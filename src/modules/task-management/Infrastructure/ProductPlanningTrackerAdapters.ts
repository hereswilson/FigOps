import { Schema } from "effect";
import type { FetchLike } from "@core/http/FetchLike";
import { defaultFetch } from "@core/http/FetchLike";
import { EffectJsonHttpClient, defaultProviderRequestOptions } from "@core/http/EffectProviderHttp";
import type {
  FetchTrackedItemRequest,
  ITaskTrackerReader,
  SprintCoverageRequest
} from "../Domain/TaskPorts";
import {
  type DiscoverNativeFieldsRequest,
  type INativeFieldDiscovery,
  type NativeFieldDescriptor,
  type NativeFieldDiscovery,
  type NativeWorkflowState
} from "../Domain/NativeFieldDiscovery";
import type { SprintCoverage, TrackedItem } from "../Domain/TrackedItem";
import { ProviderPaginationBudget } from "./ProviderPaginationBudget";
import {
  ahaApiBaseUrl,
  assertAha,
  assertJiraAlign,
  assertProductboard,
  assertRally,
  assertServiceNow,
  assertTargetprocess,
  bearerHeaders,
  jiraAlignApiBaseUrl,
  jiraAlignHeaders,
  productboardBaseUrl,
  rallyApiBaseUrl,
  serviceNowApiBaseUrl,
  serviceNowStoryTable,
  targetprocessApiBaseUrl,
  trustedRallyLink
} from "./ProductPlanningProviderConnections";
import {
  AhaCustomFieldDefinitionListSchema,
  type AhaCustomFieldDefinition,
  type AhaCustomFieldDefinitionList,
  AhaCustomFieldOptionsSchema,
  type AhaCustomFieldOptions,
  AhaFeatureEnvelopeSchema,
  type AhaFeature,
  type AhaFeatureEnvelope,
  AhaFeatureListSchema,
  type AhaFeatureList,
  AhaWorkflowFeatureSchema,
  type AhaWorkflowFeature,
  JiraAlignEditMetaResponseSchema,
  type JiraAlignEditMetaResponse,
  JiraAlignStoryListSchema,
  JiraAlignStorySchema,
  type JiraAlignStory,
  ProductboardCustomFieldDefinitionListSchema,
  ProductboardEntityListSchema,
  type ProductboardEntity,
  type ProductboardEntityList,
  RallyAllowedValuesResponseSchema,
  RallyAttributeDefinitionResponseSchema,
  type RallyAttributeDefinition,
  type RallyAttributeDefinitionResponse,
  RallyQueryResultSchema,
  type RallyQueryResult,
  RallyStoryEnvelopeSchema,
  type RallyStory,
  type RallyStoryEnvelope,
  RallyTypeDefinitionResponseSchema,
  type RallyTypeDefinition,
  type RallyTypeDefinitionResponse,
  ServiceNowChoiceResponseSchema,
  type ServiceNowChoiceResponse,
  ServiceNowDictionaryResponseSchema,
  type ServiceNowDictionaryResponse,
  ServiceNowStoryEnvelopeSchema,
  type ServiceNowStory,
  type ServiceNowStoryEnvelope,
  ServiceNowStoryListSchema,
  type ServiceNowStoryList,
  TargetprocessEntityStatesResponseSchema,
  type TargetprocessEntityStatesResponse,
  TargetprocessStoryListSchema,
  type TargetprocessStory,
  type TargetprocessStoryList,
  TargetprocessStorySchema
} from "./ProductPlanningProviderSchemas";
import {
  ahaCoverageParams,
  ahaCoveragePath,
  ahaTotalPages,
  encodePathSegment,
  jiraAlignCoverageParams,
  productboardCoverageParams,
  productboardEntityParams,
  rallyAllowedValueParams,
  rallyAttributeParams,
  rallyCoverageParams,
  rallyTypeDefinitionParams,
  serviceNowChoiceParams,
  serviceNowCoverageParams,
  serviceNowDictionaryParams,
  serviceNowStoryParams,
  targetprocessCoverageParams,
  targetprocessEntityStateParams,
  targetprocessStoryParams,
  withParams
} from "./ProductPlanningProviderRequests";
import {
  ahaFeatureField,
  ahaFieldCanHaveOptions,
  arrayOrEmpty,
  asId,
  asRecord,
  coverage,
  fieldText,
  mapAhaFeature,
  mapAhaNativeField,
  mapAhaWorkflowStates,
  mapJiraAlignNativeFields,
  mapJiraAlignStory,
  mapJiraAlignWorkflowStates,
  mapProductboardEntity,
  mapProductboardNativeFields,
  mapRallyNativeFields,
  mapRallyStory,
  mapRallyWorkflowStates,
  mapServiceNowNativeFields,
  mapServiceNowStory,
  mapServiceNowWorkflowStates,
  mapTargetprocessNativeFields,
  mapTargetprocessStory,
  mapTargetprocessWorkflowStates,
  nativeFieldDiscovery,
  optionLabels,
  rallyScheduleStateAttribute,
  rallyTypeDefinitionId
} from "./ProductPlanningProviderMapping";
import {
  pageSize,
  rallyPageSize,
  type AhaConnection,
  type JiraAlignConnection,
  type ProductboardConnection,
  type RallyConnection,
  type ServiceNowConnection,
  type TargetprocessConnection
} from "./ProductPlanningProviderTypes";

export class ProductboardTrackerAdapter implements ITaskTrackerReader, INativeFieldDiscovery {
  private readonly http: EffectJsonHttpClient;

  constructor(fetcher: FetchLike = defaultFetch) {
    this.http = new EffectJsonHttpClient(fetcher, "Productboard");
  }

  async discoverNativeFields(request: DiscoverNativeFieldsRequest): Promise<NativeFieldDiscovery> {
    const connection = assertProductboard(request.connection);
    const response = await this.http.getJsonDecoded(
      `${productboardBaseUrl(connection)}/v2/custom-field-definitions`,
      ProductboardCustomFieldDefinitionListSchema,
      {
        headers: bearerHeaders(connection),
        ...defaultProviderRequestOptions
      }
    );
    const fields = mapProductboardNativeFields(response);

    return nativeFieldDiscovery(connection.provider, fields, []);
  }

  async fetchTrackedItem(request: FetchTrackedItemRequest): Promise<TrackedItem> {
    const connection = assertProductboard(request.connection);
    const budget = new ProviderPaginationBudget({
      operation: "entity search",
      provider: "Productboard"
    });
    let cursor: string | undefined;

    do {
      budget.beforeFetch();
      const page = await this.getEntities(connection, productboardEntityParams(cursor));
      for (const entity of page.data ?? []) {
        if (entity.id === request.itemId) {
          return mapProductboardEntity(connection, entity);
        }
      }
      cursor = page.links?.next ?? undefined;
      budget.recordCursor(cursor);
    } while (cursor);

    throw new Error(`Productboard entity ${request.itemId} was not found.`);
  }

  async getSprintCoverage(request: SprintCoverageRequest): Promise<SprintCoverage> {
    const connection = assertProductboard(request.connection);
    const ids: string[] = [];
    const budget = new ProviderPaginationBudget({
      operation: "coverage",
      provider: "Productboard"
    });
    let cursor: string | undefined;

    do {
      budget.beforeFetch();
      const page = await this.getEntities(
        connection,
        productboardCoverageParams(request.sprintName, cursor)
      );
      ids.push(...arrayOrEmpty<ProductboardEntity>(page.data).map((entity) => entity.id));
      cursor = page.links?.next ?? undefined;
      budget.recordCursor(cursor);
    } while (cursor);

    return coverage("productboard", request.sprintName, ids, request.linkedItemIds);
  }

  private async getEntities(
    connection: ProductboardConnection,
    params: readonly (readonly [string, string])[]
  ): Promise<ProductboardEntityList> {
    return this.http.getJsonDecoded(
      withParams(`${productboardBaseUrl(connection)}/v2/entities`, params),
      ProductboardEntityListSchema,
      {
        headers: bearerHeaders(connection),
        ...defaultProviderRequestOptions
      }
    );
  }
}

export class AhaRoadmapsTrackerAdapter implements ITaskTrackerReader, INativeFieldDiscovery {
  private readonly http: EffectJsonHttpClient;

  constructor(fetcher: FetchLike = defaultFetch) {
    this.http = new EffectJsonHttpClient(fetcher, "Aha! Roadmaps");
  }

  async discoverNativeFields(request: DiscoverNativeFieldsRequest): Promise<NativeFieldDiscovery> {
    const connection = assertAha(request.connection);
    const response = await this.getJson<AhaCustomFieldDefinitionList>(
      connection,
      "custom_field_definitions",
      [],
      AhaCustomFieldDefinitionListSchema
    );
    const fieldPromises: Promise<NativeFieldDescriptor>[] = [];
    for (const definition of arrayOrEmpty<AhaCustomFieldDefinition>(
      response.custom_field_definitions
    )) {
      if (ahaFeatureField(definition)) {
        fieldPromises.push(
          this.ahaAllowedValuesFor(connection, definition).then((allowedValues) => ({
            ...mapAhaNativeField(definition),
            ...allowedValues
          }))
        );
      }
    }
    const fields = await Promise.all(fieldPromises);
    const workflowStates = request.sampleItemId
      ? mapAhaWorkflowStates(
          await this.getJson<AhaWorkflowFeature>(
            connection,
            `features/${encodePathSegment(request.sampleItemId)}`,
            [["fields", "workflow_status"]],
            AhaWorkflowFeatureSchema
          )
        )
      : [];

    return nativeFieldDiscovery(connection.provider, fields, workflowStates);
  }

  async fetchTrackedItem(request: FetchTrackedItemRequest): Promise<TrackedItem> {
    const connection = assertAha(request.connection);
    const response = await this.getJson<AhaFeatureEnvelope>(
      connection,
      `features/${encodePathSegment(request.itemId)}`,
      [],
      AhaFeatureEnvelopeSchema
    );
    if (!response.feature) {
      throw new Error(`Aha! feature ${request.itemId} was not found.`);
    }

    return mapAhaFeature(response.feature, request.itemId);
  }

  async getSprintCoverage(request: SprintCoverageRequest): Promise<SprintCoverage> {
    const connection = assertAha(request.connection);
    const features: AhaFeature[] = [];
    const budget = new ProviderPaginationBudget({
      operation: "coverage",
      provider: "Aha! Roadmaps"
    });
    let pageNumber = 1;

    while (true) {
      budget.beforeFetch();
      const page = await this.getJson<AhaFeatureList>(
        connection,
        ahaCoveragePath(connection),
        ahaCoverageParams(connection, request.sprintName, pageNumber),
        AhaFeatureListSchema
      );
      features.push(...arrayOrEmpty<AhaFeature>(page.features));
      const totalPages = ahaTotalPages(page);
      if (pageNumber >= totalPages) {
        break;
      }
      pageNumber += 1;
    }

    return coverage(
      "aha-roadmaps",
      request.sprintName,
      features.map((feature) => feature.reference_num ?? feature.id ?? ""),
      request.linkedItemIds
    );
  }

  private async getJson<TResponse>(
    connection: AhaConnection,
    path: string,
    params: readonly (readonly [string, string])[],
    schema: Schema.Schema<TResponse, any, never>
  ): Promise<TResponse> {
    return this.http.getJsonDecoded(
      withParams(`${ahaApiBaseUrl(connection)}/${path}`, params),
      schema,
      {
        headers: bearerHeaders(connection),
        ...defaultProviderRequestOptions
      }
    );
  }

  private async ahaAllowedValuesFor(
    connection: AhaConnection,
    definition: AhaCustomFieldDefinition
  ): Promise<Pick<NativeFieldDescriptor, "allowedValues"> | Record<string, never>> {
    if (!ahaFieldCanHaveOptions(definition)) {
      return {};
    }

    const response = await this.getJson<AhaCustomFieldOptions>(
      connection,
      `custom_field_definitions/${encodePathSegment(String(definition.id))}/options`,
      [],
      AhaCustomFieldOptionsSchema
    );
    const allowedValues = optionLabels([
      ...arrayOrEmpty(response.custom_field_options),
      ...arrayOrEmpty(response.options)
    ]);

    return allowedValues.length ? { allowedValues } : {};
  }
}

export class ServiceNowAgileTrackerAdapter implements ITaskTrackerReader, INativeFieldDiscovery {
  private readonly http: EffectJsonHttpClient;

  constructor(fetcher: FetchLike = defaultFetch) {
    this.http = new EffectJsonHttpClient(fetcher, "ServiceNow Agile");
  }

  async discoverNativeFields(request: DiscoverNativeFieldsRequest): Promise<NativeFieldDiscovery> {
    const connection = assertServiceNow(request.connection);
    const [dictionary, stateChoices] = await Promise.all([
      this.getJson<ServiceNowDictionaryResponse>(
        connection,
        "sys_dictionary",
        serviceNowDictionaryParams(serviceNowStoryTable(connection)),
        ServiceNowDictionaryResponseSchema
      ),
      this.getJson<ServiceNowChoiceResponse>(
        connection,
        "sys_choice",
        serviceNowChoiceParams(serviceNowStoryTable(connection), "state"),
        ServiceNowChoiceResponseSchema
      )
    ]);
    const fields = mapServiceNowNativeFields(dictionary.result ?? []);

    return nativeFieldDiscovery(
      connection.provider,
      fields,
      mapServiceNowWorkflowStates(stateChoices.result ?? [])
    );
  }

  async fetchTrackedItem(request: FetchTrackedItemRequest): Promise<TrackedItem> {
    const connection = assertServiceNow(request.connection);
    const response = await this.getJson<ServiceNowStoryEnvelope>(
      connection,
      `${serviceNowStoryTable(connection)}/${encodePathSegment(request.itemId)}`,
      serviceNowStoryParams(),
      ServiceNowStoryEnvelopeSchema
    );
    if (!response.result) {
      throw new Error(`ServiceNow Agile story ${request.itemId} was not found.`);
    }

    return mapServiceNowStory(response.result, request.itemId);
  }

  async getSprintCoverage(request: SprintCoverageRequest): Promise<SprintCoverage> {
    const connection = assertServiceNow(request.connection);
    const stories: ServiceNowStory[] = [];
    const budget = new ProviderPaginationBudget({
      operation: "coverage",
      provider: "ServiceNow Agile"
    });
    let offset = 0;

    while (true) {
      budget.beforeFetch();
      const response = await this.getJson<ServiceNowStoryList>(
        connection,
        serviceNowStoryTable(connection),
        serviceNowCoverageParams(request.sprintName, offset),
        ServiceNowStoryListSchema
      );
      const page = arrayOrEmpty<ServiceNowStory>(response.result);
      if (page.length === 0) {
        break;
      }
      stories.push(...page);
      offset += pageSize;
    }

    return coverage(
      "servicenow-agile",
      request.sprintName,
      stories.map((story) => story.number ?? story.sys_id ?? ""),
      request.linkedItemIds
    );
  }

  private async getJson<TResponse>(
    connection: ServiceNowConnection,
    path: string,
    params: readonly (readonly [string, string])[],
    schema: Schema.Schema<TResponse, any, never>
  ): Promise<TResponse> {
    return this.http.getJsonDecoded(
      withParams(`${serviceNowApiBaseUrl(connection)}/${path}`, params),
      schema,
      {
        headers: bearerHeaders(connection),
        ...defaultProviderRequestOptions
      }
    );
  }
}

export class JiraAlignTrackerAdapter implements ITaskTrackerReader, INativeFieldDiscovery {
  private readonly http: EffectJsonHttpClient;

  constructor(fetcher: FetchLike = defaultFetch) {
    this.http = new EffectJsonHttpClient(fetcher, "Jira Align");
  }

  async discoverNativeFields(request: DiscoverNativeFieldsRequest): Promise<NativeFieldDiscovery> {
    const connection = assertJiraAlign(request.connection);
    if (!request.sampleItemId) {
      return nativeFieldDiscovery(connection.provider, [], []);
    }

    const editMeta = await this.getJson<JiraAlignEditMetaResponse>(
      connection,
      `stories/${encodePathSegment(request.sampleItemId)}/editmeta`,
      [],
      JiraAlignEditMetaResponseSchema
    );
    const fieldRecords = asRecord(editMeta.fields);
    const fields = mapJiraAlignNativeFields(fieldRecords);

    return nativeFieldDiscovery(
      connection.provider,
      fields,
      mapJiraAlignWorkflowStates(fieldRecords)
    );
  }

  async fetchTrackedItem(request: FetchTrackedItemRequest): Promise<TrackedItem> {
    const connection = assertJiraAlign(request.connection);
    const story = await this.getJson<JiraAlignStory>(
      connection,
      `stories/${encodePathSegment(request.itemId)}`,
      [["expand", "true"]],
      JiraAlignStorySchema
    );
    if (story.id === undefined) {
      throw new Error(`Jira Align story ${request.itemId} was not found.`);
    }

    return mapJiraAlignStory(story);
  }

  async getSprintCoverage(request: SprintCoverageRequest): Promise<SprintCoverage> {
    const connection = assertJiraAlign(request.connection);
    const stories: JiraAlignStory[] = [];
    const budget = new ProviderPaginationBudget({
      operation: "coverage",
      provider: "Jira Align"
    });
    let skip = 0;

    while (true) {
      budget.beforeFetch();
      const page = await this.getJson<readonly JiraAlignStory[]>(
        connection,
        "stories",
        jiraAlignCoverageParams(connection, request.sprintName, skip),
        JiraAlignStoryListSchema
      );
      if (page.length === 0) {
        break;
      }
      stories.push(...page);
      skip += pageSize;
    }

    return coverage(
      "jira-align",
      request.sprintName,
      stories.map((story) => asId(story.id)),
      request.linkedItemIds
    );
  }

  private async getJson<TResponse>(
    connection: JiraAlignConnection,
    path: string,
    params: readonly (readonly [string, string])[],
    schema: Schema.Schema<TResponse, any, never>
  ): Promise<TResponse> {
    return this.http.getJsonDecoded(
      withParams(`${jiraAlignApiBaseUrl(connection)}/${path}`, params),
      schema,
      {
        headers: jiraAlignHeaders(connection),
        ...defaultProviderRequestOptions
      }
    );
  }
}

export class RallyTrackerAdapter implements ITaskTrackerReader, INativeFieldDiscovery {
  private readonly http: EffectJsonHttpClient;

  constructor(fetcher: FetchLike = defaultFetch) {
    this.http = new EffectJsonHttpClient(fetcher, "Rally");
  }

  async discoverNativeFields(request: DiscoverNativeFieldsRequest): Promise<NativeFieldDiscovery> {
    const connection = assertRally(request.connection);
    const typeDefinition = await this.getJson<RallyTypeDefinitionResponse>(
      connection,
      "typedefinition",
      rallyTypeDefinitionParams(),
      RallyTypeDefinitionResponseSchema
    );
    const typeDefinitionId = rallyTypeDefinitionId(
      arrayOrEmpty<RallyTypeDefinition>(typeDefinition.QueryResult?.Results)[0]
    );
    const attributes = await this.getJson<RallyAttributeDefinitionResponse>(
      connection,
      `TypeDefinition/${encodePathSegment(typeDefinitionId)}/Attributes`,
      rallyAttributeParams(),
      RallyAttributeDefinitionResponseSchema
    );
    const attributeDefinitions = arrayOrEmpty<RallyAttributeDefinition>(
      attributes.QueryResult?.Results
    );
    const scheduleState = attributeDefinitions.find(rallyScheduleStateAttribute);
    const workflowStates = scheduleState
      ? await this.rallyWorkflowStatesFor(connection, scheduleState)
      : [];

    return nativeFieldDiscovery(
      connection.provider,
      mapRallyNativeFields(attributeDefinitions),
      workflowStates
    );
  }

  async fetchTrackedItem(request: FetchTrackedItemRequest): Promise<TrackedItem> {
    const connection = assertRally(request.connection);
    const response = await this.getJson<RallyStoryEnvelope>(
      connection,
      `hierarchicalrequirement/${encodePathSegment(request.itemId)}`,
      [["fetch", "ObjectID,FormattedID,Name,Description,ScheduleState,Iteration"]],
      RallyStoryEnvelopeSchema
    );
    if (!response.HierarchicalRequirement) {
      throw new Error(`Rally user story ${request.itemId} was not found.`);
    }

    return mapRallyStory(response.HierarchicalRequirement, request.itemId);
  }

  async getSprintCoverage(request: SprintCoverageRequest): Promise<SprintCoverage> {
    const connection = assertRally(request.connection);
    const stories: RallyStory[] = [];
    const budget = new ProviderPaginationBudget({
      operation: "coverage",
      provider: "Rally"
    });
    let start = 1;
    let total = Number.POSITIVE_INFINITY;

    while (stories.length < total) {
      budget.beforeFetch();
      const response = await this.getJson<RallyQueryResult>(
        connection,
        "hierarchicalrequirement",
        rallyCoverageParams(connection, start, request.sprintName),
        RallyQueryResultSchema
      );
      const page = arrayOrEmpty<RallyStory>(response.QueryResult?.Results);
      stories.push(...page);
      total = response.QueryResult?.TotalResultCount ?? stories.length;
      if (page.length === 0) {
        break;
      }
      start += rallyPageSize;
    }

    return coverage(
      "rally",
      request.sprintName,
      stories.map((story) => story.FormattedID ?? asId(story.ObjectID)),
      request.linkedItemIds
    );
  }

  private async getJson<TResponse>(
    connection: RallyConnection,
    path: string,
    params: readonly (readonly [string, string])[],
    schema: Schema.Schema<TResponse, any, never>
  ): Promise<TResponse> {
    return this.http.getJsonDecoded(
      withParams(`${rallyApiBaseUrl(connection)}/${path}`, params),
      schema,
      {
        headers: bearerHeaders(connection),
        ...defaultProviderRequestOptions
      }
    );
  }

  private async rallyWorkflowStatesFor(
    connection: RallyConnection,
    attribute: RallyAttributeDefinition
  ): Promise<readonly NativeWorkflowState[]> {
    const allowedValuesRef = fieldText(asRecord(attribute.AllowedValues)._ref);
    if (!allowedValuesRef) {
      return [];
    }

    const response = await this.http.getJsonDecoded(
      withParams(trustedRallyLink(connection, allowedValuesRef), rallyAllowedValueParams()),
      RallyAllowedValuesResponseSchema,
      {
        headers: bearerHeaders(connection),
        ...defaultProviderRequestOptions
      }
    );

    return mapRallyWorkflowStates(response.QueryResult?.Results ?? []);
  }
}

export class TargetprocessTrackerAdapter implements ITaskTrackerReader, INativeFieldDiscovery {
  private readonly http: EffectJsonHttpClient;

  constructor(fetcher: FetchLike = defaultFetch) {
    this.http = new EffectJsonHttpClient(fetcher, "Targetprocess");
  }

  async discoverNativeFields(request: DiscoverNativeFieldsRequest): Promise<NativeFieldDiscovery> {
    const connection = assertTargetprocess(request.connection);
    const [metadata, entityStates] = await Promise.all([
      this.getJson<unknown>(
        connection,
        "index/meta",
        [["format", "json"]],
        Schema.Unknown
      ),
      this.getJson<TargetprocessEntityStatesResponse>(
        connection,
        "EntityStates",
        targetprocessEntityStateParams(),
        TargetprocessEntityStatesResponseSchema
      )
    ]);
    const fields = mapTargetprocessNativeFields(metadata);

    return nativeFieldDiscovery(
      connection.provider,
      fields,
      mapTargetprocessWorkflowStates(entityStates.Items ?? [])
    );
  }

  async fetchTrackedItem(request: FetchTrackedItemRequest): Promise<TrackedItem> {
    const connection = assertTargetprocess(request.connection);
    const story = await this.getJson<TargetprocessStory>(
      connection,
      `UserStories/${encodePathSegment(request.itemId)}`,
      targetprocessStoryParams(),
      TargetprocessStorySchema
    );
    if (story.Id === undefined) {
      throw new Error(`Targetprocess user story ${request.itemId} was not found.`);
    }

    return mapTargetprocessStory(connection, story);
  }

  async getSprintCoverage(request: SprintCoverageRequest): Promise<SprintCoverage> {
    const connection = assertTargetprocess(request.connection);
    const stories: TargetprocessStory[] = [];
    const budget = new ProviderPaginationBudget({
      operation: "coverage",
      provider: "Targetprocess"
    });
    let skip = 0;

    while (true) {
      budget.beforeFetch();
      const response = await this.getJson<TargetprocessStoryList>(
        connection,
        "UserStories",
        targetprocessCoverageParams(request.sprintName, skip),
        TargetprocessStoryListSchema
      );
      stories.push(...arrayOrEmpty<TargetprocessStory>(response.Items));
      if (!response.Next) {
        break;
      }
      budget.recordCursor(response.Next);
      skip += pageSize;
    }

    return coverage(
      connection.provider,
      request.sprintName,
      stories.map((story) => asId(story.Id)),
      request.linkedItemIds
    );
  }

  private async getJson<TResponse>(
    connection: TargetprocessConnection,
    path: string,
    params: readonly (readonly [string, string])[],
    schema: Schema.Schema<TResponse, any, never>
  ): Promise<TResponse> {
    return this.http.getJsonDecoded(
      withParams(`${targetprocessApiBaseUrl(connection)}/${path}`, params),
      schema,
      {
        headers: bearerHeaders(connection),
        ...defaultProviderRequestOptions
      }
    );
  }
}
