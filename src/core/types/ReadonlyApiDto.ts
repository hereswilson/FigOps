export type ReadonlyApiDto<TValue> = TValue extends readonly (infer TItem)[]
  ? readonly ReadonlyApiDto<TItem>[]
  : TValue extends (infer TItem)[]
    ? readonly ReadonlyApiDto<TItem>[]
    : TValue extends object
      ? { readonly [TKey in keyof TValue]: ReadonlyApiDto<TValue[TKey]> }
      : TValue;
