import { emptySelectionSnapshot, type SelectionSnapshot } from "@core/figma/SelectionSnapshot";
import type { CodegenSelectionProvider } from "../Domain/CodegenTypes";

export class InMemoryCodegenSelectionProvider implements CodegenSelectionProvider {
  constructor(private readonly snapshot: SelectionSnapshot = emptySelectionSnapshot()) {}

  async getCurrentSelection(): Promise<SelectionSnapshot> {
    return this.snapshot;
  }
}
