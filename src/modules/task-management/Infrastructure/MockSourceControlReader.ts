import type { ISourceControlReader } from "../Domain/TaskPorts";

export class MockSourceControlReader implements ISourceControlReader {
  async getDevelopmentFeed(request: Parameters<ISourceControlReader["getDevelopmentFeed"]>[0]) {
    return {
      itemId: request.itemId,
      pullRequests: [],
      commits: [],
      branches: []
    };
  }

  async linkBranch(request: Parameters<ISourceControlReader["linkBranch"]>[0]) {
    return {
      name: request.branchName
    };
  }
}
