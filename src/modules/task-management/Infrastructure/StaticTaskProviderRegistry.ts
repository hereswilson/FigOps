import type {
  SourceControlProviderKind,
  TrackerProviderKind
} from "@core/platform/TrackerProviderKind";
import type {
  IDesignSpecWriter,
  IHandoffStatusWriter,
  ITaskCommentWriter,
  ISourceControlReader,
  ITaskTrackerReader,
  ITaskTrackerWriter,
  TaskProviderRegistry
} from "../Domain/TaskPorts";
import type { INativeFieldDiscovery } from "../Domain/NativeFieldDiscovery";

type ProviderBundle = {
  readonly fieldDiscovery?: INativeFieldDiscovery;
  readonly reader: ITaskTrackerReader;
  readonly sourceControl: ISourceControlReader;
} & (
  | {
      readonly writer: ITaskTrackerWriter;
      readonly commentWriter?: never;
      readonly handoffStatusWriter?: never;
      readonly designSpecWriter?: never;
    }
  | {
      readonly writer?: ITaskTrackerWriter;
      readonly commentWriter: ITaskCommentWriter;
      readonly handoffStatusWriter: IHandoffStatusWriter;
      readonly designSpecWriter: IDesignSpecWriter;
    }
);

type RegistryProviderKind = TrackerProviderKind | SourceControlProviderKind;

export class StaticTaskProviderRegistry implements TaskProviderRegistry {
  constructor(private readonly providers: Partial<Record<RegistryProviderKind, ProviderBundle>>) {}

  readerFor(provider: TrackerProviderKind): ITaskTrackerReader {
    return this.bundleFor(provider).reader;
  }

  writerFor(provider: TrackerProviderKind): ITaskTrackerWriter {
    const bundle = this.bundleFor(provider);
    if (bundle.writer) {
      return bundle.writer;
    }
    const commentWriter = this.commentWriterFor(provider);
    const handoffStatusWriter = this.handoffStatusWriterFor(provider);
    const designSpecWriter = this.designSpecWriterFor(provider);

    return {
      addComment: (request) => commentWriter.addComment(request),
      pushHandoffStatus: (request) => handoffStatusWriter.pushHandoffStatus(request),
      pushDesignSpec: (request) => designSpecWriter.pushDesignSpec(request)
    };
  }

  commentWriterFor(provider: TrackerProviderKind): ITaskCommentWriter {
    const bundle = this.bundleFor(provider);
    if (bundle.commentWriter) return bundle.commentWriter;
    if (bundle.writer) return bundle.writer;
    throw new Error(`Provider ${provider} is missing a comment writer.`);
  }

  handoffStatusWriterFor(provider: TrackerProviderKind): IHandoffStatusWriter {
    const bundle = this.bundleFor(provider);
    if (bundle.handoffStatusWriter) return bundle.handoffStatusWriter;
    if (bundle.writer) return bundle.writer;
    throw new Error(`Provider ${provider} is missing a handoff status writer.`);
  }

  designSpecWriterFor(provider: TrackerProviderKind): IDesignSpecWriter {
    const bundle = this.bundleFor(provider);
    if (bundle.designSpecWriter) return bundle.designSpecWriter;
    if (bundle.writer) return bundle.writer;
    throw new Error(`Provider ${provider} is missing a design spec writer.`);
  }

  fieldDiscoveryFor(provider: TrackerProviderKind): INativeFieldDiscovery {
    const bundle = this.bundleFor(provider);
    if (bundle.fieldDiscovery) return bundle.fieldDiscovery;
    if (isNativeFieldDiscovery(bundle.reader)) return bundle.reader;
    throw new Error(`Provider ${provider} is missing a native field discovery adapter.`);
  }

  sourceControlFor(provider: SourceControlProviderKind): ISourceControlReader {
    return this.bundleFor(provider).sourceControl;
  }

  private bundleFor(provider: RegistryProviderKind): ProviderBundle {
    const bundle = this.providers[provider];
    if (!bundle) {
      throw new Error(`Provider ${provider} is not registered.`);
    }

    return bundle;
  }
}

const isNativeFieldDiscovery = (value: unknown): value is INativeFieldDiscovery =>
  typeof value === "object" &&
  value !== null &&
  "discoverNativeFields" in value &&
  typeof (value as { readonly discoverNativeFields?: unknown }).discoverNativeFields === "function";
