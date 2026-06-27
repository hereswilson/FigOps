import { graphql } from "gql.tada";

interface ProviderGraphQlDocument<TVariables extends object> {
  readonly source: string;
  readonly typedDocument: ReturnType<typeof graphql>;
  readonly __variables?: TVariables;
}

export const defineProviderGraphQlDocument = <TVariables extends object>(
  source: string
): ProviderGraphQlDocument<TVariables> => ({
  source,
  typedDocument: graphql(source)
});
