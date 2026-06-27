import { AppError, toAppError } from "../errors/AppError";
import type { Event, EventHandler, Request, RequestHandler } from "./contracts";

export class MissingHandlerError extends AppError {
  constructor(messageType: string) {
    super({
      code: "core.mediator.missing_handler",
      message: `No mediator handler registered for "${messageType}".`,
      operation: "mediator.send",
      severity: "error",
      slice: "core"
    });
    this.name = "MissingHandlerError";
  }
}

export class DuplicateHandlerError extends AppError {
  constructor(messageType: string) {
    super({
      code: "core.mediator.duplicate_handler",
      message: `A mediator handler is already registered for "${messageType}".`,
      operation: "mediator.registerRequest",
      severity: "error",
      slice: "core"
    });
    this.name = "DuplicateHandlerError";
  }
}

export class Mediator {
  private readonly requestHandlers = new Map<string, RequestHandler<Request<unknown>, unknown>>();
  private readonly eventHandlers = new Map<string, Array<EventHandler<Event>>>();

  registerRequest<TRequest extends Request<TResponse>, TResponse>(
    type: string,
    handler: RequestHandler<TRequest, TResponse>
  ): void {
    if (this.requestHandlers.has(type)) {
      throw new DuplicateHandlerError(type);
    }

    this.requestHandlers.set(type, handler as RequestHandler<Request<unknown>, unknown>);
  }

  registerEvent<TEvent extends Event>(type: string, handler: EventHandler<TEvent>): void {
    const handlers = this.eventHandlers.get(type) ?? [];
    handlers.push(handler as EventHandler<Event>);
    this.eventHandlers.set(type, handlers);
  }

  async send<TResponse>(request: Request<TResponse>): Promise<TResponse> {
    const handler = this.requestHandlers.get(request.type);

    if (!handler) {
      throw new MissingHandlerError(request.type);
    }

    try {
      return (await handler(request as Request<unknown>)) as TResponse;
    } catch (error) {
      throw toAppError(error, {
        operation: request.type,
        slice: "core"
      });
    }
  }

  async publish<TEvent extends Event>(event: TEvent): Promise<void> {
    const handlers = this.eventHandlers.get(event.type) ?? [];
    try {
      await Promise.all(handlers.map((handler) => handler(event)));
    } catch (error) {
      throw toAppError(error, {
        operation: event.type,
        slice: "core"
      });
    }
  }
}
