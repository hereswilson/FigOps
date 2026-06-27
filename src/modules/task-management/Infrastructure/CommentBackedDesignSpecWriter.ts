import { redactSensitiveText } from "@core/errors/AppError";
import { truncateProviderText } from "@core/security/TrustedContent";
import type { IDesignSpecWriter, ITaskCommentWriter } from "../Domain/TaskPorts";

interface CommentBackedDesignSpecWriterOptions {
  readonly maxCommentLength?: number;
}

const defaultMaxCommentLength = 20_000;

export class CommentBackedDesignSpecWriter implements IDesignSpecWriter {
  constructor(
    private readonly commentWriter: ITaskCommentWriter,
    private readonly options: CommentBackedDesignSpecWriterOptions = {}
  ) {}

  async pushDesignSpec(
    request: Parameters<IDesignSpecWriter["pushDesignSpec"]>[0]
  ): Promise<boolean> {
    return this.commentWriter.addComment({
      connection: request.connection,
      itemId: request.itemId,
      markdownMessage: formatDesignSpecComment(request, this.options)
    });
  }
}

export const formatDesignSpecComment = (
  request: Parameters<IDesignSpecWriter["pushDesignSpec"]>[0],
  options: CommentBackedDesignSpecWriterOptions = {}
): string => {
  const tokens = stableDesignTokenJson(request.designTokens);
  const tokenBlock = tokens ? `\n\nDesign tokens\n\n\`\`\`json\n${tokens}\n\`\`\`` : "";
  const comment = `FigOps design spec${tokenBlock}\n\n${request.markdownSpec}`;

  return truncateProviderText(redactSensitiveText(comment), {
    maxLength: options.maxCommentLength ?? defaultMaxCommentLength
  });
};

const stableDesignTokenJson = (tokens: Record<string, string>): string => {
  const entries = Object.entries(tokens).sort(([left], [right]) => left.localeCompare(right));
  if (entries.length === 0) {
    return "";
  }

  return JSON.stringify(Object.fromEntries(entries), null, 2);
};
