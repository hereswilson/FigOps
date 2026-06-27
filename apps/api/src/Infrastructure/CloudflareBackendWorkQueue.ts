import type { BackendQueuedWork, BackendWorkQueue } from "../Domain/BackendState";

export interface CloudflareQueueBinding {
  readonly send: (message: unknown) => Promise<void>;
}

export class CloudflareBackendWorkQueue implements BackendWorkQueue {
  constructor(private readonly queue: CloudflareQueueBinding) {}

  enqueue(input: BackendQueuedWork): Promise<void> {
    return this.queue.send(input);
  }
}
