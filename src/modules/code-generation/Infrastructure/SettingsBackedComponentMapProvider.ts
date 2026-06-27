import type { Mediator } from "@core/messaging/Mediator";
import { GetActiveSettingsQuery } from "@modules/settings-management/PublicAPI";
import type { ComponentMapProvider } from "../Domain/CodegenTypes";

export class SettingsBackedComponentMapProvider implements ComponentMapProvider {
  constructor(private readonly mediator: Mediator) {}

  async getComponentMap() {
    const settings = await this.mediator.send(new GetActiveSettingsQuery());
    return settings.componentMap;
  }
}
