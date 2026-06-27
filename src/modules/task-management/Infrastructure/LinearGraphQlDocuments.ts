import { defineProviderGraphQlDocument } from "./ProviderGraphQlDocuments";

export const linearIssueDocument = defineProviderGraphQlDocument<{
  readonly id: string;
}>(`
  query FigOpsLinearIssue($id: String!) {
    issue(id: $id) {
      id
      identifier
      title
      description
      url
      state {
        name
      }
      cycle {
        name
      }
      comments(first: 25) {
        nodes {
          id
          body
          createdAt
          user {
            name
            displayName
            email
          }
        }
      }
    }
  }
`);

export const linearSprintCoverageDocument = defineProviderGraphQlDocument<{
  readonly cycleName: string;
  readonly after: string | null;
}>(`
  query FigOpsLinearSprintCoverage($cycleName: String!, $after: String) {
    issues(first: 100, after: $after, filter: { cycle: { name: { eq: $cycleName } } }) {
      nodes {
        id
        identifier
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`);

export const linearCommentMutationDocument = defineProviderGraphQlDocument<{
  readonly issueId: string;
  readonly body: string;
}>(`
  mutation FigOpsLinearComment($issueId: String!, $body: String!) {
    commentCreate(input: { issueId: $issueId, body: $body }) {
      success
    }
  }
`);

export const linearUpdateHandoffStatusDocument = defineProviderGraphQlDocument<{
  readonly issueId: string;
  readonly stateId: string;
}>(`
  mutation FigOpsLinearUpdateHandoffStatus($issueId: String!, $stateId: String!) {
    issueUpdate(id: $issueId, input: { stateId: $stateId }) {
      success
    }
  }
`);

export const linearNativeFieldsDocument = defineProviderGraphQlDocument<Record<string, never>>(`
  query FigOpsLinearNativeFields {
    workflowStates(first: 100) {
      nodes {
        id
        name
        type
        color
      }
    }
    issueLabels(first: 100) {
      nodes {
        id
        name
        group {
          id
          name
        }
      }
    }
  }
`);
