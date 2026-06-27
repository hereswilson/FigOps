import { defineProviderGraphQlDocument } from "./ProviderGraphQlDocuments";

export const mondayItemDocument = defineProviderGraphQlDocument<{
  readonly itemId: string;
}>(`
  query FigOpsMondayItem($itemId: ID!) {
    items(ids: [$itemId]) {
      id
      name
      state
      url
      group {
        title
      }
      column_values {
        id
        text
        value
        type
      }
      updates(limit: 25, page: 1) {
        id
        body
        text_body
        created_at
        creator {
          name
        }
      }
    }
  }
`);

export const mondaySprintCoverageDocument = defineProviderGraphQlDocument<{
  readonly boardId: string;
}>(`
  query FigOpsMondaySprintCoverage($boardId: ID!) {
    boards(ids: [$boardId]) {
      items_page(limit: 500) {
        cursor
        items {
          id
          group {
            title
          }
        }
      }
    }
  }
`);

export const mondayNextItemsPageDocument = defineProviderGraphQlDocument<{
  readonly cursor: string;
}>(`
  query FigOpsMondayNextItemsPage($cursor: String!) {
    next_items_page(cursor: $cursor) {
      cursor
      items {
        id
        group {
          title
        }
      }
    }
  }
`);

export const mondayCreateUpdateDocument = defineProviderGraphQlDocument<{
  readonly body: string;
  readonly itemId: string;
}>(`
  mutation FigOpsMondayCreateUpdate($itemId: ID!, $body: String!) {
    create_update(item_id: $itemId, body: $body) {
      id
    }
  }
`);

export const mondayUpdateHandoffStatusDocument = defineProviderGraphQlDocument<{
  readonly boardId: string;
  readonly columnId: string;
  readonly itemId: string;
  readonly value: string;
}>(`
  mutation FigOpsMondayUpdateHandoffStatus(
    $boardId: ID!
    $itemId: ID!
    $columnId: String!
    $value: JSON!
  ) {
    change_column_value(
      board_id: $boardId
      item_id: $itemId
      column_id: $columnId
      value: $value
    ) {
      id
    }
  }
`);

export const mondayNativeFieldsDocument = defineProviderGraphQlDocument<{
  readonly boardId: string;
}>(`
  query FigOpsMondayNativeFields($boardId: ID!) {
    boards(ids: [$boardId]) {
      columns {
        id
        title
        type
        settings_str
      }
      groups {
        id
        title
      }
    }
  }
`);
