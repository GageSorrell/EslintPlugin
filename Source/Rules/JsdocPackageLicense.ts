/**
 * Rule that enforces that a module's `@license` JSDoc tag matches the
 * `"license"` field of its owning package's `package.json`.
 *
 * @module @sorrell/eslint-plugin/Rules/JsdocPackageLicense
 *
 * @file      JsdocPackageLicense.ts
 * @author    Gage Sorrell <gage@sorrell.sh>
 * @copyright (c) 2026 Gage Sorrell
 * @license   MIT
 */

import type * as Estree from "estree";
import * as Fs from "node:fs";
import * as Path from "node:path";
import type { Rule } from "eslint";
import { minimatch } from "minimatch";

/** The `SourceCode` object ESLint exposes on a rule's context. */
type SourceCode = Rule.RuleContext["sourceCode"];

/** The nearest `package.json` to a file: its directory, and its `"license"` field. */
interface PackageDetails
{
    /** The directory that contains the `package.json`, against which globs are resolved. */
    Directory: string;

    /** The `package.json`'s `"license"` field, or `null` when it has none. */
    License: string | null;
}

/** This rule's options, exactly as authored in an ESLint config. */
interface OptionsShape
{
    aliases?: Record<string, Array<string>>;
    overrides?: Record<string, Array<string>>;
}

/** This rule's options, resolved against their documented defaults. */
interface ResolvedOptions
{
    Aliases: Readonly<Record<string, ReadonlyArray<string>>>;
    Overrides: Readonly<Record<string, ReadonlyArray<string>>>;
}

/*
 * Captures the rest of a `@license` tag's line — not just its first token —
 * since a license specifier or configured alias may itself contain spaces
 * (an SPDX expression such as `(MIT OR Apache-2.0)`, or a custom alias such
 * as `The MIT License`).  `.` does not cross the line's own newline, so
 * neither the `m` nor `g` flag is needed.
 */
const LicenseTagRegExp: RegExp = /@license[ \t]+(.+)/;

/** File names that ESLint supplies for virtual inputs, such as standard input. */
const VirtualFileNames: ReadonlyArray<string> = [ "", "<input>", "<text>" ];

/** Memoized lookups of a starting directory to its nearest package's directory and license. */
const PackageInfoCache: Map<string, PackageDetails | null> = new Map();

/**
 * Read the `"license"` field from the `package.json` at `PackagePath`,
 * returning `null` when the file is absent, unreadable, or malformed.
 *
 * @since 1.4.0
 */
const ReadPackageLicense = (PackagePath: string): string | null =>
{
    try
    {
        const Parsed: { license?: unknown } | null =
            JSON.parse(Fs.readFileSync(PackagePath, "utf8")) as { license?: unknown } | null;

        if (Parsed !== null && typeof Parsed.license === "string")
        {
            return Parsed.license;
        }
    }
    catch
    {
        /* An absent or malformed package.json simply yields no license. */
    }

    return null;
};

/**
 * Walk upward from `StartDirectory` to the nearest `package.json` and return
 * its directory alongside its `"license"` field, or `null` when no
 * `package.json` is found.
 *
 * @since 1.4.0
 */
const ResolvePackageInfo = (StartDirectory: string): PackageDetails | null =>
{
    const Cached: PackageDetails | null | undefined = PackageInfoCache.get(StartDirectory);

    if (Cached !== undefined)
    {
        return Cached;
    }

    let Result: PackageDetails | null = null;
    let Directory: string = StartDirectory;
    let Parent: string = Path.dirname(Directory);

    while (Directory !== Parent)
    {
        const PackagePath: string = Path.join(Directory, "package.json");

        /* Stop at the nearest package.json — that is the owning package. */
        if (Fs.existsSync(PackagePath))
        {
            Result = { Directory, License: ReadPackageLicense(PackagePath) };
            break;
        }

        Directory = Parent;
        Parent = Path.dirname(Directory);
    }

    PackageInfoCache.set(StartDirectory, Result);

    return Result;
};

/**
 * Determine whether `Comment` is a JSDoc/TSDoc block comment, i.e. one that
 * opens with `/**`.
 *
 * @since 1.4.0
 */
const IsJsdocComment = (Comment: Estree.Comment): boolean =>
    Comment.type === "Block" && Comment.value.startsWith("*");

/**
 * Find the file-overview comment at the very top of the file: the first
 * comment in `Source`, provided nothing but whitespace precedes it.  Returns
 * `null` when the file has no such comment.
 *
 * @since 1.4.0
 */
const FindModuleComment = (Source: SourceCode): Estree.Comment | null =>
{
    const First: Estree.Comment | undefined = Source.getAllComments()[0];

    if (First === undefined || First.range === undefined || !IsJsdocComment(First))
    {
        return null;
    }

    return Source.text.slice(0, First.range[0]).trim() === "" ? First : null;
};

/**
 * Read this rule's options, applying the documented defaults: both
 * `aliases` and `overrides` are empty records.
 *
 * @since 1.4.0
 */
const ResolveOptions = (Context: Rule.RuleContext): ResolvedOptions =>
{
    const Raw: OptionsShape | undefined = Context.options[0] as OptionsShape | undefined;

    return {
        Aliases: Raw?.aliases ?? { },
        Overrides: Raw?.overrides ?? { }
    };
};

/**
 * Convert a platform-specific relative path to the forward-slash form that
 * globs are written against.
 *
 * @since 1.4.0
 */
const ToPosixPath = (RelativePath: string): string => RelativePath.split(Path.sep).join("/");

/**
 * Determine the set of `@license` tag values this rule accepts for a file:
 * the license specifiers whose `overrides` globs match `RelativeFilePath`,
 * when any do; otherwise the aliases configured for `PackageLicense`, when
 * any are; otherwise `PackageLicense` itself, alone.
 *
 * @since 1.4.0
 */
const ResolveAcceptableValues = (
    PackageLicense: string,
    RelativeFilePath: string,
    Options: ResolvedOptions
): ReadonlySet<string> =>
{
    const OverrideMatches: Array<string> = [];

    for (const [ LicenseValue, Globs ] of Object.entries(Options.Overrides))
    {
        if (Globs.some((Glob: string): boolean => minimatch(RelativeFilePath, Glob)))
        {
            OverrideMatches.push(LicenseValue);
        }
    }

    if (OverrideMatches.length > 0)
    {
        return new Set(OverrideMatches);
    }

    const AliasesForLicense: ReadonlyArray<string> | undefined = Options.Aliases[PackageLicense];

    return new Set(AliasesForLicense ?? [ PackageLicense ]);
};

/**
 * Describe a set of acceptable `@license` values for use in a report
 * message, e.g. `"MIT"` or `one of "MIT-0", "X11"`.
 *
 * @since 1.4.0
 */
const DescribeAcceptableValues = (Values: ReadonlySet<string>): string =>
{
    const Quoted: Array<string> = Array.from(Values, (Value: string): string => "\"" + Value + "\"");

    if (Quoted.length === 0)
    {
        return "a value, but none is configured as acceptable";
    }

    return Quoted.length === 1 ? Quoted.join("") : "one of " + Quoted.join(", ");
};

export/**
       * ESLint rule that reports when a module's `@license` JSDoc tag does
       * not match the `"license"` field of its owning package's
       * `package.json`.  A module with no `@license` tag, or one whose
       * owning `package.json` has no `"license"` field, is left alone.
       *
       * This rule does not require the `@license` tag to be present — see
       * this package's `ReadMe.md` for how to require it with
       * `eslint-plugin-jsdoc`'s `require-tags` rule instead.
       *
       * @since 1.4.0
       */
const JsdocPackageLicense: Rule.RuleModule = {
    create(Context: Rule.RuleContext): Rule.RuleListener
    {
        const FilePath: string = Context.filename;

        if (VirtualFileNames.includes(FilePath))
        {
            return { };
        }

        const PackageInfo: PackageDetails | null = ResolvePackageInfo(Path.dirname(FilePath));

        /* Without a package.json license to compare against, there is nothing to enforce. */
        if (PackageInfo === null || PackageInfo.License === null)
        {
            return { };
        }

        const Options: ResolvedOptions = ResolveOptions(Context);
        const RelativeFilePath: string = ToPosixPath(Path.relative(PackageInfo.Directory, FilePath));
        const AcceptableValues: ReadonlySet<string> =
            ResolveAcceptableValues(PackageInfo.License, RelativeFilePath, Options);
        const Source: SourceCode = Context.sourceCode;

        return {
            Program(): void
            {
                const ModuleComment: Estree.Comment | null = FindModuleComment(Source);

                if (ModuleComment === null || ModuleComment.range === undefined)
                {
                    return;
                }

                const Match: RegExpExecArray | null = LicenseTagRegExp.exec(ModuleComment.value);
                const RawValue: string | undefined = Match?.[1];
                const TagValue: string | undefined = RawValue?.trim();

                if (
                    Match === null
                    || TagValue === undefined
                    || TagValue === ""
                    || AcceptableValues.has(TagValue)
                )
                {
                    return;
                }

                const FullMatch: string = Match[0];
                const ValueStart: number =
                    ModuleComment.range[0] + 2 + Match.index + FullMatch.indexOf(TagValue);
                const ValueEnd: number = ValueStart + TagValue.length;

                Context.report({
                    data:
                    {
                        expected: DescribeAcceptableValues(AcceptableValues),
                        tagValue: TagValue
                    },
                    loc:
                    {
                        end: Source.getLocFromIndex(ValueEnd),
                        start: Source.getLocFromIndex(ValueStart)
                    },
                    messageId: "mismatch"
                });
            }
        };
    },
    meta:
    {
        docs:
        {
            description:
                "Enforce that a module's `@license` JSDoc tag matches its package's `package.json` "
                + "\"license\" field.",
            recommended: false
        },
        messages:
        {
            mismatch: "The `@license` tag \"{{ tagValue }}\" must be {{ expected }}."
        },
        schema:
        [
            {
                additionalProperties: false,
                properties:
                {
                    aliases:
                    {
                        additionalProperties:
                        {
                            items: { type: "string" },
                            type: "array"
                        },
                        type: "object"
                    },
                    overrides:
                    {
                        additionalProperties:
                        {
                            items: { type: "string" },
                            type: "array"
                        },
                        type: "object"
                    }
                },
                type: "object"
            }
        ],
        type: "problem"
    }
};

export default JsdocPackageLicense;
