import type { Event, EventHandler, Request, RequestHandler } from "@core/messaging/contracts";
import type { Mediator } from "@core/messaging/Mediator";

export interface MediatorRegistration {
  readonly registerRequest: <TRequest extends Request<TResponse>, TResponse>(
    type: string,
    handler: RequestHandler<TRequest, TResponse>
  ) => void;
  readonly registerEvent: <TEvent extends Event>(
    type: string,
    handler: EventHandler<TEvent>
  ) => void;
}

export type AppEventPublisher = (event: Parameters<Mediator["publish"]>[0]) => Promise<void>;

export const createMediatorRegistration = (mediator: Mediator): MediatorRegistration => ({
  registerRequest: (type, handler) => mediator.registerRequest(type, handler),
  registerEvent: (type, handler) => mediator.registerEvent(type, handler)
});

export const createAppEventPublisher =
  (mediator: Mediator): AppEventPublisher =>
  (event) =>
    mediator.publish(event);
