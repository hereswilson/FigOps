
import type {
  AhaConnection,
  JiraAlignConnection,
  RallyConnection
} from "./ProductPlanningProviderTypes";
import { pageSize, rallyPageSize } from "./ProductPlanningProviderTypes";
import type { AhaFeatureList } from "./ProductPlanningProviderSchemas";

export const productboardEntityParams = (
  cursor?: string
): readonly (readonly [string, string])[] => [
  ["type[]", "feature"],
  ["fields[]", "all"],
  ...(cursor ? ([["pageCursor", cursor]] as const) : [])
];

export const productboardCoverageParams = (
  sprintName: string,
  cursor?: string
): readonly (readonly [string, string])[] => [
  ["type[]", "feature"],
  ["fields[]", "id"],
  ["status[name]", sprintName],
  ...(cursor ? ([["pageCursor", cursor]] as const) : [])
];

export const serviceNowDictionaryParams = (
  tableName: string
): readonly (readonly [string, string])[] => [
  ["sysparm_query", `name=${tableName}^active=true`],
  ["sysparm_fields", "element,column_label,internal_type,mandatory,read_only"],
  ["sysparm_display_value", "true"]
];

export const serviceNowChoiceParams = (
  tableName: string,
  fieldName: string
): readonly (readonly [string, string])[] => [
  ["sysparm_query", `name=${tableName}^element=${fieldName}^inactive=false`],
  ["sysparm_fields", "value,label,sequence"],
  ["sysparm_display_value", "true"]
];

export const serviceNowStoryParams = (): readonly (readonly [string, string])[] => [
  ["sysparm_fields", "sys_id,number,short_description,description,state,sprint,comments,sys_updated_on"],
  ["sysparm_display_value", "true"]
];

export const serviceNowCoverageParams = (
  sprintName: string,
  offset: number
): readonly (readonly [string, string])[] => [
  ["sysparm_query", `sprint.name=${sprintName}`],
  ["sysparm_fields", "sys_id,number"],
  ["sysparm_limit", String(pageSize)],
  ["sysparm_offset", String(offset)],
  ["sysparm_display_value", "true"]
];

export const ahaCoveragePath = (connection: AhaConnection): string =>
  connection.profile.project
    ? `releases/${encodePathSegment(connection.profile.project)}/features`
    : "features";

export const ahaCoverageParams = (
  connection: AhaConnection,
  sprintName: string,
  pageNumber: number
): readonly (readonly [string, string])[] => [
  ["page", String(pageNumber)],
  ...(connection.profile.project ? [] : ([["q", sprintName]] as const))
];

export const jiraAlignCoverageParams = (
  connection: JiraAlignConnection,
  sprintName: string,
  skip: number
): readonly (readonly [string, string])[] => [
  ["expand", "true"],
  [
    "$filter",
    connection.profile.project ?? connection.profile.repository
      ? `releaseVehicleIds/any(r: r eq ${connection.profile.project ?? connection.profile.repository})`
      : `contains(title, '${escapeSingleQuotedODataValue(sprintName)}')`
  ],
  ["$top", String(pageSize)],
  ["$skip", String(skip)]
];

export const rallyCoverageParams = (
  connection: RallyConnection,
  start: number,
  sprintName: string
): readonly (readonly [string, string])[] => [
  ["query", `(Iteration = /iteration/${connection.profile.project ?? sprintName})`],
  ["fetch", "ObjectID,FormattedID"],
  ["start", String(start)],
  ["pagesize", String(rallyPageSize)]
];

export const rallyTypeDefinitionParams = (): readonly (readonly [string, string])[] => [
  ["query", "(Name = HierarchicalRequirement)"],
  ["fetch", "ObjectID,Name"]
];

export const rallyAttributeParams = (): readonly (readonly [string, string])[] => [
  ["pagesize", "200"],
  [
    "fetch",
    "ObjectID,ElementName,Name,Type,AttributeType,Custom,ReadOnly,Required,Constrained,AllowedValues"
  ]
];

export const rallyAllowedValueParams = (): readonly (readonly [string, string])[] => [
  ["pagesize", "200"],
  ["fetch", "StringValue,Value,Name"]
];

export const targetprocessStoryParams = (): readonly (readonly [string, string])[] => [
  ["format", "json"],
  ["include", "[Name,Description,EntityState,Iteration]"]
];

export const targetprocessCoverageParams = (
  sprintName: string,
  skip: number
): readonly (readonly [string, string])[] => [
  ["format", "json"],
  ["include", "[Id]"],
  ["where", `(Iteration.Name eq '${escapeSingleQuotedODataValue(sprintName)}')`],
  ["take", String(pageSize)],
  ["skip", String(skip)]
];

export const targetprocessEntityStateParams = (): readonly (readonly [string, string])[] => [
  ["format", "json"],
  ["include", "[Id,Name,NumericPriority]"],
  ["where", "(EntityType.Name eq 'UserStory')"]
];

export const ahaTotalPages = (page: AhaFeatureList): number => {
  const pagination = Array.isArray(page.pagination) ? page.pagination[0] : page.pagination;
  return pagination?.total_pages ?? pagination?.current_page ?? 1;
};

export const escapeSingleQuotedODataValue = (value: string): string => value.replace(/'/g, "''");

export const encodePathSegment = (value: string): string => encodeURIComponent(value);

export const withParams = (
  url: string,
  params: readonly (readonly [string, string])[]
): string => {
  const query = new URLSearchParams();
  params.forEach(([key, value]) => query.append(key, value));
  const queryString = query.toString();
  return queryString ? `${url}?${queryString}` : url;
};
