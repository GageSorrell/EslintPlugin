*Copyright &copy; 2026 Gage Sorrell.  Released under the [MIT license](./License.md).*

# Change Log

## 2.0.0

### Breaking changes

* Requires ESLint `^10.0.0`, which is now the peer dependency (previously `^9.39.4`).
* Requires Node.js `^20.19.0 || ^22.13.0 || >=24`, matching ESLint 10.

### Changes

* Moved from the `SorrellWm` monorepo (`Package/EsLintPluginSorrell`) to its own repository,
  [`GageSorrell/EslintPlugin`](https://github.com/GageSorrell/EslintPlugin).
* Built with TypeScript 7.  Its published types also check under TypeScript 7.
* Published source maps now embed their TypeScript sources.
* The published package now contains only `./Distribution`, `ReadMe.md`, `License.md`,
  and `package.json`.  The tests and tsconfig files are no longer included.
* `minimatch` is updated to `^11.0.18`.

The five rules (`jsdoc-file-name`, `jsdoc-module-name-package`, `jsdoc-package-license`,
`module-export-description`, and `react-displayname`) behave exactly as in 1.4.0.
