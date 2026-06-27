import type { ReadonlyApiDto } from "@core/types/ReadonlyApiDto";
import { describe, expectTypeOf, it } from "vitest";

interface GeneratedApiDtoFixture {
  id?: string;
  metadata?: {
    provider?: string;
  };
  children?: {
    id?: string;
  }[];
}

describe("ReadonlyApiDto", () => {
  it("keeps generated API DTO boundaries deeply readonly for decoded provider payloads", () => {
    type ExpectedDecodedDto = {
      readonly id?: string;
      readonly metadata?: {
        readonly provider?: string;
      };
      readonly children?: readonly {
        readonly id?: string;
      }[];
    };

    expectTypeOf<ReadonlyApiDto<GeneratedApiDtoFixture>>().toEqualTypeOf<ExpectedDecodedDto>();
  });
});
