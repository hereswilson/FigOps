import { createSelectionSnapshotFromNodesAsync } from "@core/figma/createSelectionSnapshot";
import type { CodegenSelectionProvider } from "../Domain/CodegenTypes";

export class FigmaCodegenSelectionProvider implements CodegenSelectionProvider {
  async getCurrentSelection() {
    return createSelectionSnapshotFromNodesAsync(figma.currentPage.selection);
  }
}
