/**
 * Tests for the plugin object exported by `@sorrell/eslint-plugin`, as it is
 * registered in an ESLint flat config.
 *
 * @module @sorrell/eslint-plugin/Test/Plugin
 *
 * @file      Plugin.test.ts
 * @author    Gage Sorrell <gage@sorrell.sh>
 * @copyright (c) 2026 Gage Sorrell
 * @license   MIT
 */

import * as Fs from "node:fs";
import * as Path from "node:path";
import { describe, expect, it } from "vitest";
import { Linter } from "eslint";
import Plugin from "../Source/index.js";
import TypeScriptParser from "@typescript-eslint/parser";
import { fileURLToPath } from "node:url";

const PackageRoot: string = Path.join(Path.dirname(fileURLToPath(import.meta.url)), "..");

/* Resolves to this package, whose name is `@sorrell/eslint-plugin` and whose license is `MIT`. */
const SampleFile: string = Path.join(PackageRoot, "Source", "Sample.ts");

const PackageJson: { name: string; version: string } =
    JSON.parse(Fs.readFileSync(Path.join(PackageRoot, "package.json"), "utf8")) as { name: string; version: string };

/** A flat config that registers the plugin under `@sorrell` and enables every one of its rules. */
const FlatConfig: Array<Linter.Config> =
    [
        {
            files: [ "**/*.{ts,tsx}" ],
            languageOptions:
            {
                parser: TypeScriptParser
            },
            plugins:
            {
                "@sorrell": Plugin
            },
            rules:
            {
                "@sorrell/jsdoc-file-name": "error",
                "@sorrell/jsdoc-module-name-package": "error",
                "@sorrell/jsdoc-package-license": "error",
                "@sorrell/module-export-description": "error",
                "@sorrell/react-displayname": "error"
            }
        }
    ];

describe("plugin", () =>
{
    it("reports the name and version of its package.json", () =>
    {
        expect(Plugin.meta).toEqual({ name: PackageJson.name, version: PackageJson.version });
    });

    it("provides each documented rule", () =>
    {
        expect(Object.keys(Plugin.rules ?? { }).sort()).toEqual([
            "jsdoc-file-name",
            "jsdoc-module-name-package",
            "jsdoc-package-license",
            "module-export-description",
            "react-displayname"
        ]);
    });

    it("lints a conforming TypeScript module in a flat config without problems", () =>
    {
        const Code: string =
            [
                "/**",
                " * Formats a widget.",
                " *",
                " * @module @sorrell/eslint-plugin/Sample",
                " *",
                " * @file      Sample.ts",
                " * @license   MIT",
                " */",
                "",
                "export interface Widget { Name: string; }",
                "",
                "export/**",
                "       * Formats a widget.",
                "       */",
                "const FormatWidget = (Value: Widget): string => Value.Name;",
                ""
            ].join("\n");

        expect(new Linter().verify(Code, FlatConfig, SampleFile)).toEqual([]);
    });

    it("reports each rule's violation through the `@sorrell` namespace", () =>
    {
        const Code: string =
            [
                "/**",
                " * Formats a widget.",
                " *",
                " * @module @sorrell/other/Sample",
                " *",
                " * @file      Wrong.ts",
                " * @license   Apache-2.0",
                " */",
                "",
                "export/**",
                "       * Prints a widget.",
                "       */",
                "const FormatWidget = (Value: string): string => Value;",
                "",
                "function Widget() { return <div />; }",
                ""
            ].join("\n");

        const RuleIds: Array<string | null> =
            new Linter().verify(Code, FlatConfig, SampleFile.replace(/\.ts$/u, ".tsx"))
                .map((Message: Linter.LintMessage) => Message.ruleId);

        expect(RuleIds.sort()).toEqual([
            "@sorrell/jsdoc-file-name",
            "@sorrell/jsdoc-module-name-package",
            "@sorrell/jsdoc-package-license",
            "@sorrell/module-export-description",
            "@sorrell/react-displayname"
        ]);
    });
});
