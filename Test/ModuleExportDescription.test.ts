/**
 * Tests for the `module-export-description` rule.
 *
 * @module @sorrell/eslint-plugin/Test/ModuleExportDescription
 *
 * @file      ModuleExportDescription.test.ts
 * @author    Gage Sorrell <gage@sorrell.sh>
 * @copyright (c) 2026 Gage Sorrell
 * @license   MIT
 */

import { describe, it } from "vitest";
import ModuleExportDescription from "../Source/Rules/ModuleExportDescription.js";
import { RuleTester } from "eslint";
import TypeScriptParser from "@typescript-eslint/parser";

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const Tester: RuleTester = new RuleTester({
    languageOptions:
    {
        ecmaVersion: 2022,
        sourceType: "module"
    }
});

/** `languageOptions` for the handful of cases that need TypeScript-only syntax. */
const TypeScriptLanguageOptions =
    {
        ecmaVersion: 2022 as const,
        parser: TypeScriptParser,
        sourceType: "module" as const
    };

Tester.run("module-export-description", ModuleExportDescription, {
    invalid:
    [
        {
            code:
            [
                "/**",
                " * Formats a widget.",
                " */",
                "",
                "export/**",
                "       * Prints a widget to the console.",
                "       */",
                "const FormatWidget = () => 1;",
                ""
            ].join("\n"),
            errors: [ { data: { name: "FormatWidget" }, messageId: "mismatch" } ],
            name: "reports a sole export whose description differs from the module's"
        },
        {
            code:
            [
                "/**",
                " * Formats a widget.",
                " */",
                "",
                "const Noise = 1;",
                "",
                "export const FormatWidget = () => Noise;",
                ""
            ].join("\n"),
            errors: [ { messageId: "mismatch" } ],
            name: "reports a sole export with no doc comment of its own, distinct from the module's"
        },
        {
            code:
            [
                "/**",
                " * Formats a widget.",
                " */",
                "",
                "export/**",
                "       * Prints a widget to the console.",
                "       */",
                "const FormatWidget = () => 1;",
                "",
                "export default FormatWidget;",
                ""
            ].join("\n"),
            errors: [ { messageId: "mismatch" } ],
            name: "reports a mismatch when the sole export is re-exported via `export default`"
        }
    ],
    valid:
    [
        {
            code: "export const Value = 1;\n",
            name: "ignores a module with no file-overview comment at all"
        },
        {
            code:
            [
                "/* Not a TSDoc comment. */",
                "",
                "export const Value = 1;",
                ""
            ].join("\n"),
            name: "ignores a top comment that is not a JSDoc/TSDoc block"
        },
        {
            code:
            [
                "/**",
                " * Formats a widget.",
                " */",
                "export const FormatWidget = () => 1;",
                ""
            ].join("\n"),
            name: "accepts a lone top comment that doubles as the sole export's own doc comment"
        },
        {
            code:
            [
                "const Noise = 1;",
                "",
                "/**",
                " * A module.",
                " */",
                "",
                "export const Value = Noise;",
                ""
            ].join("\n"),
            name: "ignores a JSDoc comment that is not at the very top of the file"
        },
        {
            code:
            [
                "/**",
                " * A module.",
                " */",
                "",
                "export const A = 1;",
                "export const B = 2;",
                ""
            ].join("\n"),
            name: "ignores a module that exports more than one variable"
        },
        {
            code:
            [
                "/**",
                " * A module.",
                " */",
                "",
                "export class Widget",
                "{",
                "}",
                ""
            ].join("\n"),
            name: "ignores a module whose sole export is a class"
        },
        {
            code:
            [
                "/**",
                " * Formats a widget.",
                " *",
                " * @module Example",
                " */",
                "",
                "export/**",
                "       * Formats a widget.",
                "       *",
                "       * @since 1.0.0",
                "       */",
                "const FormatWidget = () => 1;",
                ""
            ].join("\n"),
            name: "accepts a sole export whose description matches the module's, ignoring their tags"
        },
        {
            code:
            [
                "/**",
                " * Formats a widget.",
                " */",
                "",
                "export/**",
                "       * Formats a widget.",
                "       */",
                "const FormatWidget = () => 1;",
                "",
                "export default FormatWidget;",
                ""
            ].join("\n"),
            name: "accepts a matching description when the sole export is re-exported via `export default`"
        },
        {
            code:
            [
                "/**",
                " * Formats a widget.",
                " */",
                "",
                "export/**",
                "       * Formats a widget.",
                "       */",
                "const FormatWidget = (): number => 1;",
                "",
                "export type WidgetOptions = { size: number };",
                "export interface WidgetResult { ok: boolean }",
                ""
            ].join("\n"),
            languageOptions: TypeScriptLanguageOptions,
            name: "allows any number of type and interface exports alongside a matching sole export"
        }
    ]
});
