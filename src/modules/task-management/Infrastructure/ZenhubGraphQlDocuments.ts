import { defineProviderGraphQlDocument } from "./ProviderGraphQlDocuments";

export const zenhubIssueDocument = defineProviderGraphQlDocument<{
  readonly issueNumber: number;
  readonly repositoryGhId: number;
  readonly workspaceId: string;
}>(`
  query FigOpsZenhubIssue($repositoryGhId: Int!, $issueNumber: Int!, $workspaceId: ID!) {
    issueByInfo(repositoryGhId: $repositoryGhId, issueNumber: $issueNumber) {
      id
      number
      title
      body
      state
      htmlUrl
      pipelineIssue(workspaceId: $workspaceId) {
        pipeline {
          id
        }
      }
      sprints(first: 10) {
        nodes {
          id
          name
        }
      }
    }
  }
`);

export const zenhubSprintCoverageDocument = defineProviderGraphQlDocument<{
  readonly after: string | null;
  readonly workspaceId: string;
}>(`
  query FigOpsZenhubSprintCoverage($workspaceId: ID!, $after: String) {
    workspace(id: $workspaceId) {
      issues(first: 100, after: $after) {
        nodes {
          id
          number
          title
          sprints(first: 10) {
            nodes {
              id
              name
            }
          }
        }
        pageInfo {
          hasNextPage
          endCursor
        }
      }
    }
  }
`);

export const zenhubNativeMetadataDocument = defineProviderGraphQlDocument<{
  readonly repositoryGhId: number;
  readonly workspaceId: string;
}>(`
  query FigOpsZenhubNativeMetadata($repositoryGhId: Int!, $workspaceId: ID!) {
    workspace(id: $workspaceId) {
      pipelinesConnection(first: 50) {
        nodes {
          id
          name
        }
      }
    }
    repositoryByGhId(ghId: $repositoryGhId) {
      assignableIssueTypes(workspaceId: $workspaceId) {
        nodes {
          ... on GithubIssueType {
            id
            name
          }
          ... on ZenhubIssueType {
            id
            name
          }
        }
      }
    }
  }
`);
