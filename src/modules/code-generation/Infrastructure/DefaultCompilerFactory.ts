import type { CodegenFramework } from "@core/codegen/ComponentMap";
import type { CompilerFactory, ICodeCompiler } from "../Domain/CodegenTypes";
import {
  AngularCompiler,
  AntDesignCompiler,
  AstroCompiler,
  ComponentMapSchemaCompiler,
  CssModulesCompiler,
  DotNetMauiCompiler,
  EmailHtmlCompiler,
  FlutterCompiler,
  HtmlCssCompiler,
  IonicCompiler,
  LitCompiler,
  MuiCompiler,
  QwikCompiler,
  ReactNativeCompiler,
  ScssCompiler,
  ShadcnRadixCompiler,
  SolidJsCompiler,
  StorybookCompiler,
  StyledComponentsCompiler,
  StyleDictionaryCompiler,
  SvelteCompiler,
  TailwindHtmlCompiler
} from "./ExpandedTargetCompilers";
import { MudBlazorCompiler, PlainRazorCompiler, RadzenCompiler } from "./RazorCompilers";
import { ReactJsxCompiler } from "./ReactJsxCompiler";
import { VueCompiler } from "./VueCompiler";

export class DefaultCompilerFactory implements CompilerFactory {
  private readonly compilers = new Map<CodegenFramework, ICodeCompiler>([
    ["plainRazor", new PlainRazorCompiler()],
    ["mudBlazor", new MudBlazorCompiler()],
    ["radzen", new RadzenCompiler()],
    ["reactJsx", new ReactJsxCompiler()],
    ["mui", new MuiCompiler()],
    ["antDesign", new AntDesignCompiler()],
    ["shadcnRadix", new ShadcnRadixCompiler()],
    ["vue", new VueCompiler()],
    ["angular", new AngularCompiler()],
    ["lit", new LitCompiler()],
    ["svelte", new SvelteCompiler()],
    ["reactNative", new ReactNativeCompiler()],
    ["flutter", new FlutterCompiler()],
    ["dotNetMaui", new DotNetMauiCompiler()],
    ["ionic", new IonicCompiler()],
    ["solidJs", new SolidJsCompiler()],
    ["qwik", new QwikCompiler()],
    ["astro", new AstroCompiler()],
    ["tailwindHtml", new TailwindHtmlCompiler()],
    ["htmlCss", new HtmlCssCompiler()],
    ["storybook", new StorybookCompiler()],
    ["cssModules", new CssModulesCompiler()],
    ["scss", new ScssCompiler()],
    ["styledComponents", new StyledComponentsCompiler()],
    ["emailHtml", new EmailHtmlCompiler()],
    ["styleDictionary", new StyleDictionaryCompiler()],
    ["componentMapSchema", new ComponentMapSchemaCompiler()]
  ]);

  getCompiler(framework: CodegenFramework): ICodeCompiler {
    const compiler = this.compilers.get(framework);
    if (!compiler) {
      throw new Error(`No compiler registered for "${framework}".`);
    }

    return compiler;
  }
}
