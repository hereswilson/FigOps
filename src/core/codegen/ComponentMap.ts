export type CodegenFramework =
  | "plainRazor"
  | "mudBlazor"
  | "radzen"
  | "reactJsx"
  | "mui"
  | "antDesign"
  | "shadcnRadix"
  | "vue"
  | "angular"
  | "lit"
  | "svelte"
  | "reactNative"
  | "flutter"
  | "dotNetMaui"
  | "ionic"
  | "solidJs"
  | "qwik"
  | "astro"
  | "tailwindHtml"
  | "htmlCss"
  | "storybook"
  | "cssModules"
  | "scss"
  | "styledComponents"
  | "emailHtml"
  | "styleDictionary"
  | "componentMapSchema";

export interface CodegenFrameworkOption {
  readonly value: CodegenFramework;
  readonly label: string;
}

export const codegenFrameworkOptions = [
  { value: "mudBlazor", label: "MudBlazor" },
  { value: "radzen", label: "Radzen" },
  { value: "plainRazor", label: "Plain Razor" },
  { value: "reactJsx", label: "React JSX" },
  { value: "mui", label: "MUI" },
  { value: "antDesign", label: "Ant Design" },
  { value: "shadcnRadix", label: "shadcn/Radix" },
  { value: "vue", label: "Vue SFC" },
  { value: "angular", label: "Angular" },
  { value: "lit", label: "Web Components / Lit" },
  { value: "svelte", label: "Svelte" },
  { value: "reactNative", label: "React Native" },
  { value: "flutter", label: "Flutter" },
  { value: "dotNetMaui", label: ".NET MAUI" },
  { value: "ionic", label: "Ionic" },
  { value: "solidJs", label: "Solid JSX" },
  { value: "qwik", label: "Qwik" },
  { value: "astro", label: "Astro" },
  { value: "tailwindHtml", label: "Tailwind HTML" },
  { value: "htmlCss", label: "HTML/CSS" },
  { value: "storybook", label: "Storybook" },
  { value: "cssModules", label: "CSS Modules" },
  { value: "scss", label: "Sass/SCSS" },
  { value: "styledComponents", label: "Styled Components" },
  { value: "emailHtml", label: "Email HTML" },
  { value: "styleDictionary", label: "Style Dictionary" },
  { value: "componentMapSchema", label: "Component Map Schema" }
] as const satisfies readonly CodegenFrameworkOption[];

export const codegenFrameworkKinds = codegenFrameworkOptions.map(
  (option) => option.value
) as readonly CodegenFramework[];

export const defaultCodegenFramework = "mudBlazor" as const satisfies CodegenFramework;

export interface ComponentMapStorybookLink {
  readonly variant?: {
    readonly name: string;
    readonly value: string | number | boolean;
  };
  readonly storyId: string;
  readonly storyUrl: string;
  readonly args?: Record<string, string | number | boolean>;
}

export interface ComponentMapEntry {
  readonly figmaComponentName: string;
  readonly targetComponentName: string;
  readonly framework?: CodegenFramework;
  readonly defaultProps?: Record<string, string | number | boolean>;
  readonly imports?: readonly string[];
  readonly storybookLinks?: readonly ComponentMapStorybookLink[];
}

export interface ComponentMap {
  readonly entries: readonly ComponentMapEntry[];
}
