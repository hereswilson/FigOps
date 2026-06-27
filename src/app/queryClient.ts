import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { operationFromQueryKey, publishAppError } from "./queryErrorEvents";

export const createFigOpsQueryClient = (): QueryClient =>
  new QueryClient({
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) => {
        publishAppError(error, {
          operation: operationFromQueryKey("mutation", mutation.options.mutationKey)
        });
      }
    }),
    queryCache: new QueryCache({
      onError: (error, query) => {
        publishAppError(error, {
          operation: operationFromQueryKey("query", query.queryKey)
        });
      }
    }),
    defaultOptions: {
      queries: {
        gcTime: 5 * 60 * 1000,
        refetchOnWindowFocus: false,
        retry: 1,
        staleTime: 30 * 1000
      },
      mutations: {
        retry: 0
      }
    }
  });
