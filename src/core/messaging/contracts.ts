export interface Command<TResponse = void> {
  readonly type: string;
  readonly __response?: TResponse;
}

export interface Query<TResponse> {
  readonly type: string;
  readonly __response?: TResponse;
}

export interface Event {
  readonly type: string;
}

export type Request<TResponse = unknown> = Command<TResponse> | Query<TResponse>;

export type RequestHandler<TRequest extends Request<TResponse>, TResponse> = (
  request: TRequest
) => TResponse | Promise<TResponse>;

export type EventHandler<TEvent extends Event> = (event: TEvent) => void | Promise<void>;
