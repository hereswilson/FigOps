import type { CacheProvider } from "@core/cache/CacheProvider";
import type { ITaskTrackerReader } from "../Domain/TaskPorts";
import {
  ReadThroughTaskTrackerReaderDecorator,
  type ReadThroughTaskTrackerReaderOptions
} from "./ProviderReaderDecorators";

export interface CachedTaskReaderOptions extends ReadThroughTaskTrackerReaderOptions {}

export class CachedTaskTrackerReader extends ReadThroughTaskTrackerReaderDecorator {
  constructor(upstream: ITaskTrackerReader, cache: CacheProvider, options: CachedTaskReaderOptions) {
    super(upstream, cache, options);
  }
}
