import type { ComponentMap } from "@core/codegen/ComponentMap";
import { createComponentMap } from "./ComponentMapFactory";

export const validateComponentMap = (componentMap: ComponentMap): readonly string[] => {
  const result = createComponentMap(componentMap);
  return result.ok ? [] : result.errors;
};
