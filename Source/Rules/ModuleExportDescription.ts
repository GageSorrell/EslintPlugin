/**
 * Rule that requires a module exporting exactly one variable or function to
 * describe that export the same way it describes the module as a whole.
 *
 * @module @sorrell/eslint-plugin/Rules/ModuleExportDescription
 *
 * @file      ModuleExportDescription.ts
 * @author    Gage Sorrell <gage@sorrell.sh>
 * @copyright (c) 2026 Gage Sorrell
 * @license   MIT
 */

import type * as Estree from "estree";
import type { Rule } from "eslint";

/** The `SourceCode` object ESLint exposes on a rule's context. */
type SourceCode = Rule.RuleContext["sourceCode"];

/** The parameter type ESLint passes to a `Program` node listener. */
type ProgramListenerNode = Parameters<NonNullable<Rule.NodeListener["Program"]>>[0];

/** A top-level declaration that an indirect export may refer back to. */
interface LocalDeclaration
{
    /** Whether the declaration binds a variable or a function, as opposed to a `class`. */
    IsFunctionOrVariable: boolean;

    /** The declaration statement, before which its doc comment (if any) is found. */
    Node: Estree.ClassDeclaration | Estree.FunctionDeclaration | Estree.VariableDeclaration;
}

/** A distinct value (non-type) export of a module. */
interface ExportedValue
{
    /** The doc comment that documents the export itself, or `null` when it has none. */
    DocComment: Estree.Comment | null;

    /** Whether the export is a variable or a function, as opposed to a `class` or other value. */
    IsFunctionOrVariable: boolean;

    /** Identifies the local declaration behind the export, so re-exports of it are deduplicated. */
    Key: string;

    /** The export's name, as it appears in a report. */
    Name: string;

    /** The node reported against. */
    ReportNode: Estree.Node;
}

/** Matches a normalized comment line that begins a block tag, such as `@since 1.0.0`. */
const TagLineRegExp: RegExp = /^@\S/;

/**
 * Strip a JSDoc comment line's leading decoration — its indentation and, when
 * present, a single leading `*` and the one space that follows it — leaving
 * the line's own text.
 *
 * @since 1.3.0
 */
const StripLineDecoration = (Line: string): string =>
{
    const Trimmed: string = Line.replace(/^[ \t]+/, "");
    const WithoutStar: string = Trimmed.startsWith("*") ? Trimmed.slice(1) : Trimmed;

    return WithoutStar.startsWith(" ") ? WithoutStar.slice(1) : WithoutStar;
};

/**
 * Extract a JSDoc/TSDoc comment's description: its trimmed text from the
 * start of the comment up to, but not including, the first line that is
 * itself a block tag such as `@category`, `@example`, or `@since`.
 *
 * @since 1.3.0
 */
const ExtractDescription = (CommentValue: string): string =>
{
    const DescriptionLines: Array<string> = [];

    for (const RawLine of CommentValue.split(/\r\n|\r|\n/))
    {
        const Line: string = StripLineDecoration(RawLine);

        if (TagLineRegExp.test(Line))
        {
            break;
        }

        DescriptionLines.push(Line);
    }

    return DescriptionLines.join("\n").trim();
};

/**
 * Determine whether `Comment` is a JSDoc/TSDoc block comment, i.e. one that
 * opens with `/**`.
 *
 * @since 1.3.0
 */
const IsJsdocComment = (Comment: Estree.Comment): boolean =>
    Comment.type === "Block" && Comment.value.startsWith("*");

/**
 * Determine whether `Declaration` is a TypeScript type-only declaration —
 * `interface` or `type` — which a module may export any number of.  These
 * node kinds fall outside the base `estree` types, so `Declaration` is read
 * structurally rather than through `Estree.Declaration`.
 *
 * @since 1.3.0
 */
const IsTypeOnlyDeclaration = (Declaration: unknown): boolean =>
{
    if (typeof Declaration !== "object" || Declaration === null)
    {
        return false;
    }

    const DeclarationType: unknown = (Declaration as { type?: unknown }).type;

    return DeclarationType === "TSTypeAliasDeclaration" || DeclarationType === "TSInterfaceDeclaration";
};

/**
 * Read the `name` of a node's `id`, when it has an `Identifier` one.  Nodes
 * are read structurally so this also works for TypeScript-only declaration
 * kinds that fall outside the base `estree` types.
 *
 * @since 1.3.0
 */
const IdentifierName = (Node: unknown): string | null =>
{
    if (typeof Node !== "object" || Node === null)
    {
        return null;
    }

    const Id: unknown = (Node as { id?: unknown }).id;

    if (typeof Id !== "object" || Id === null || (Id as { type?: unknown }).type !== "Identifier")
    {
        return null;
    }

    return (Id as Estree.Identifier).name;
};

/**
 * Find the file-overview comment at the very top of the file: the first
 * comment in `Source`, provided nothing but whitespace precedes it.  Returns
 * `null` when the file has no such comment.
 *
 * @since 1.3.0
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
 * Find the nearest JSDoc/TSDoc comment that documents an export, trying each
 * of `Candidates` in order.  This lets both this codebase's convention of
 * placing the comment between the `export` keyword and the declaration it
 * documents, and the conventional placement of the comment before `export`
 * itself, resolve correctly.
 *
 * @since 1.3.0
 */
const FindOwnDocComment = (
    Source: SourceCode,
    /*
     * Typed loosely because some candidates are "maybe-named" declaration
     * variants (an anonymous `export default function () {}`, for example)
     * whose nullable `id` keeps them from structurally matching `Estree.Node`,
     * even though they carry the `range` that `getCommentsBefore` needs.
     */
    Candidates: ReadonlyArray<object>
): Estree.Comment | null =>
{
    for (const Candidate of Candidates)
    {
        const Comments: Array<Estree.Comment> = Source.getCommentsBefore(Candidate as Estree.Node);
        const Nearest: Estree.Comment | undefined = Comments[Comments.length - 1];

        if (Nearest !== undefined && IsJsdocComment(Nearest))
        {
            return Nearest;
        }
    }

    return null;
};

/**
 * Collect every top-level `function`, variable, and `class` declaration in
 * `Program`, keyed by the name(s) they bind, so indirect exports —
 * `export default X;` and `export { X };` — can be resolved back to the
 * declaration that documents them.
 *
 * @since 1.3.0
 */
const CollectLocalDeclarations = (Program: Estree.Program): Map<string, LocalDeclaration> =>
{
    const Declarations: Map<string, LocalDeclaration> = new Map();

    for (const Statement of Program.body)
    {
        if (Statement.type === "FunctionDeclaration" && Statement.id !== null)
        {
            Declarations.set(Statement.id.name, { IsFunctionOrVariable: true, Node: Statement });
            continue;
        }

        if (Statement.type === "ClassDeclaration" && Statement.id !== null)
        {
            Declarations.set(Statement.id.name, { IsFunctionOrVariable: false, Node: Statement });
            continue;
        }

        if (Statement.type === "VariableDeclaration")
        {
            for (const Declarator of Statement.declarations)
            {
                if (Declarator.id.type === "Identifier")
                {
                    Declarations.set(Declarator.id.name, { IsFunctionOrVariable: true, Node: Statement });
                }
            }
        }
    }

    return Declarations;
};

/**
 * Collect every distinct value (non-type) export of `Program`, deduplicating
 * re-exports of the same local declaration — for example a `const` that is
 * both named- and default-exported, a pattern used throughout this package.
 *
 * @since 1.3.0
 */
const CollectExportedValues = (Program: Estree.Program, Source: SourceCode): ReadonlyArray<ExportedValue> =>
{
    const Locals: Map<string, LocalDeclaration> = CollectLocalDeclarations(Program);
    const ByKey: Map<string, ExportedValue> = new Map();
    let AnonymousCount: number = 0;

    const Record = (Value: ExportedValue): void =>
    {
        const Existing: ExportedValue | undefined = ByKey.get(Value.Key);

        ByKey.set(
            Value.Key,
            Existing === undefined
                ? Value
                : {
                    ...Existing,
                    DocComment: Existing.DocComment ?? Value.DocComment,
                    IsFunctionOrVariable: Existing.IsFunctionOrVariable || Value.IsFunctionOrVariable
                }
        );
    };

    for (const Statement of Program.body)
    {
        if (Statement.type === "ExportNamedDeclaration")
        {
            const Declaration: Estree.Declaration | null | undefined = Statement.declaration;

            if (Declaration !== null && Declaration !== undefined)
            {
                if (IsTypeOnlyDeclaration(Declaration))
                {
                    continue;
                }

                if (Declaration.type === "FunctionDeclaration")
                {
                    Record({
                        DocComment: FindOwnDocComment(Source, [ Declaration, Statement ]),
                        IsFunctionOrVariable: true,
                        Key: "name:" + Declaration.id.name,
                        Name: Declaration.id.name,
                        ReportNode: Declaration.id
                    });
                }
                else if (Declaration.type === "VariableDeclaration")
                {
                    for (const Declarator of Declaration.declarations)
                    {
                        if (Declarator.id.type === "Identifier")
                        {
                            Record({
                                DocComment: FindOwnDocComment(Source, [ Declaration, Statement ]),
                                IsFunctionOrVariable: true,
                                Key: "name:" + Declarator.id.name,
                                Name: Declarator.id.name,
                                ReportNode: Declarator.id
                            });
                        }
                    }
                }
                else
                {
                    /* A `class`, `enum`, or similar: a value export, but not a variable or a function. */
                    Record({
                        DocComment: FindOwnDocComment(Source, [ Declaration, Statement ]),
                        IsFunctionOrVariable: false,
                        Key: "name:" + (IdentifierName(Declaration) ?? "node:" + String(AnonymousCount++)),
                        Name: IdentifierName(Declaration) ?? "the export",
                        ReportNode: Declaration
                    });
                }

                continue;
            }

            for (const Specifier of Statement.specifiers)
            {
                if (Specifier.local.type !== "Identifier" || Specifier.exported.type !== "Identifier")
                {
                    continue;
                }

                const Local: LocalDeclaration | undefined = Locals.get(Specifier.local.name);

                Record({
                    DocComment: Local === undefined ? null : FindOwnDocComment(Source, [ Local.Node ]),
                    IsFunctionOrVariable: Local?.IsFunctionOrVariable ?? true,
                    Key: "name:" + Specifier.local.name,
                    Name: Specifier.exported.name,
                    ReportNode: Specifier.exported
                });
            }

            continue;
        }

        if (Statement.type === "ExportDefaultDeclaration")
        {
            const Declaration: Estree.ExportDefaultDeclaration["declaration"] = Statement.declaration;

            if (Declaration.type === "FunctionDeclaration")
            {
                Record({
                    DocComment: FindOwnDocComment(Source, [ Declaration, Statement ]),
                    IsFunctionOrVariable: true,
                    Key: Declaration.id === null
                        ? "node:" + String(AnonymousCount++)
                        : "name:" + Declaration.id.name,
                    Name: Declaration.id === null ? "the default export" : Declaration.id.name,
                    ReportNode: Declaration.id ?? Statement
                });
            }
            else if (Declaration.type === "Identifier")
            {
                const Local: LocalDeclaration | undefined = Locals.get(Declaration.name);

                Record({
                    DocComment: Local === undefined
                        ? FindOwnDocComment(Source, [ Statement ])
                        : FindOwnDocComment(Source, [ Local.Node, Statement ]),
                    IsFunctionOrVariable: Local?.IsFunctionOrVariable ?? false,
                    Key: "name:" + Declaration.name,
                    Name: Declaration.name,
                    ReportNode: Declaration
                });
            }
            else if (
                Declaration.type === "ArrowFunctionExpression"
                || Declaration.type === "FunctionExpression"
            )
            {
                Record({
                    DocComment: FindOwnDocComment(Source, [ Statement ]),
                    IsFunctionOrVariable: true,
                    Key: "node:" + String(AnonymousCount++),
                    Name: "the default export",
                    ReportNode: Statement
                });
            }
            else
            {
                /* A `class`, or any other exported expression: a value, but not a variable or function. */
                Record({
                    DocComment: FindOwnDocComment(Source, [ Declaration, Statement ]),
                    IsFunctionOrVariable: false,
                    Key: "name:" + (IdentifierName(Declaration) ?? "node:" + String(AnonymousCount++)),
                    Name: IdentifierName(Declaration) ?? "the default export",
                    ReportNode: Statement
                });
            }
        }
    }

    return Array.from(ByKey.values());
};

export/**
       * ESLint rule that reports when a module documents its sole `function`
       * or variable export with a description that does not match the
       * module's own file-overview description.  A module that exports more
       * than one variable or function — or none — is left alone, as is one
       * whose sole export is a `class` or other non-function, non-variable
       * value.  Any number of exported `type` aliases and `interface`s are
       * always ignored.
       *
       * @since 1.3.0
       */
const ModuleExportDescription: Rule.RuleModule = {
    create(Context: Rule.RuleContext): Rule.RuleListener
    {
        const Source: SourceCode = Context.sourceCode;

        return {
            Program(ProgramNode: ProgramListenerNode): void
            {
                const ModuleComment: Estree.Comment | null = FindModuleComment(Source);

                if (ModuleComment === null)
                {
                    return;
                }

                const Values: ReadonlyArray<ExportedValue> = CollectExportedValues(ProgramNode, Source);
                const [ Value ]: ReadonlyArray<ExportedValue> = Values;

                if (Values.length !== 1 || Value === undefined || !Value.IsFunctionOrVariable)
                {
                    return;
                }

                const ModuleDescription: string = ExtractDescription(ModuleComment.value);
                const ExportDescription: string =
                    Value.DocComment === null ? "" : ExtractDescription(Value.DocComment.value);

                if (ModuleDescription !== ExportDescription)
                {
                    Context.report({
                        data: { name: Value.Name },
                        messageId: "mismatch",
                        node: Value.ReportNode
                    });
                }
            }
        };
    },
    meta:
    {
        docs:
        {
            description:
                "Require a module's file-overview description to match the description of its sole "
                + "variable or function export.",
            recommended: false
        },
        messages:
        {
            mismatch:
                "The module's file-overview description does not match the description of its export "
                + "\"{{ name }}\"."
        },
        schema: [],
        type: "problem"
    }
};

export default ModuleExportDescription;
