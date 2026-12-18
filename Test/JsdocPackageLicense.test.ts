/**
 * Tests for the `jsdoc-package-license` rule.
 *
 * @module @sorrell/eslint-plugin/Test/JsdocPackageLicense
 *
 * @file      JsdocPackageLicense.test.ts
 * @author    Gage Sorrell <gage@sorrell.sh>
 * @copyright (c) 2026 Gage Sorrell
 * @license   MIT
 */

import * as Path from "node:path";
import { describe, it } from "vitest";
import JsdocPackageLicense from "../Source/Rules/JsdocPackageLicense.js";
import { RuleTester } from "eslint";
import { fileURLToPath } from "node:url";

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const PackageRoot: string = Path.join(Path.dirname(fileURLToPath(import.meta.url)), "..");

/* Resolves to this package, whose `"license"` field is `"MIT"`. */
const SampleFile: string = Path.join(PackageRoot, "Source", "Sample.ts");

/* Resolves beneath `Source/Rules`, for exercising glob-scoped `overrides`. */
const NestedSampleFile: string = Path.join(PackageRoot, "Source", "Rules", "Sample.ts");

const Header = (LicenseValue: string): string =>
    [
        "/**",
        " * A module.",
        " *",
        " * @license " + LicenseValue,
        " */",
        "",
        "export const Value = 1;",
        ""
    ].join("\n");

const NoLicenseHeader: string =
    [
        "/**",
        " * A module.",
        " */",
        "",
        "export const Value = 1;",
        ""
    ].join("\n");

const Tester: RuleTester = new RuleTester({
    languageOptions:
    {
        ecmaVersion: 2022,
        sourceType: "module"
    }
});

Tester.run("jsdoc-package-license", JsdocPackageLicense, {
    invalid:
    [
        {
            code: Header("Apache-2.0"),
            errors: [ { data: { expected: "\"MIT\"", tagValue: "Apache-2.0" }, messageId: "mismatch" } ],
            filename: SampleFile,
            name: "reports a @license tag that does not match the package's license"
        },
        {
            code: Header("MIT"),
            errors: [ { messageId: "mismatch" } ],
            filename: SampleFile,
            name: "reports the package's own license when aliases are configured for it",
            options: [ { aliases: { MIT: [ "The MIT License" ] } } ]
        },
        {
            code: Header("MIT"),
            errors: [ { messageId: "mismatch" } ],
            filename: NestedSampleFile,
            name: "reports a @license tag that does not match a glob override for the file",
            options: [ { overrides: { "Apache-2.0": [ "Source/Rules/**" ] } } ]
        }
    ],
    valid:
    [
        {
            code: NoLicenseHeader,
            filename: SampleFile,
            name: "ignores a module without a @license tag"
        },
        {
            code:
            [
                "const Noise = 1;",
                "",
                Header("Apache-2.0")
            ].join("\n"),
            filename: SampleFile,
            name: "ignores a JSDoc comment that is not at the very top of the file"
        },
        {
            code: Header("MIT"),
            filename: SampleFile,
            name: "accepts a @license tag matching the package's license"
        },
        {
            code: Header("Apache-2.0"),
            name: "ignores virtual files with no resolvable package"
        },
        {
            code: Header("The MIT License"),
            filename: SampleFile,
            name: "accepts a configured alias in place of the package's own license",
            options: [ { aliases: { MIT: [ "The MIT License" ] } } ]
        },
        {
            code: Header("Apache-2.0"),
            filename: NestedSampleFile,
            name: "accepts a glob override's license regardless of the package's own",
            options: [ { overrides: { "Apache-2.0": [ "Source/Rules/**" ] } } ]
        }
    ]
});
