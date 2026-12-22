# 開発言語と配布方法

## 開発言語

TypeScript で開発し、Bun で各OS向けの単一の実行ファイルにする。

選定した理由は次のとおりで、いずれも実際に動作させて確認した。

- PostgreSQL（PGlite）、SQLite（Bun に組み込まれたもの）、SMTソルバー（Z3）を1つの実行ファイルに含め、別のディレクトリにコピーして動作させられた。そのため、Node.js などがインストールされていない環境でも使える
- その実行ファイルの中で、次のことができた
  - PostgreSQLのDDLを実行し、カラムの定義を取得する
  - SQLiteのDDLを実行し、カラムの定義を取得する
  - 掛け算を含む条件（単価×数量＝9,999）を満たす値を求める（約1.1秒）
- PGlite で、テーブルとカラムのコメントを取得できる（Node.js 上で確認した）
- Drizzle の `drizzle-kit export` が出力したDDLを、PGlite で実行して読み取れる
- MySQL のCREATE文とALTER文を、コメントも含めて、SQLパーサー（node-sql-parser）で解析できる
- OpenAPI 3.1 の検証と、`$ref` の展開ができる（@apidevtools/swagger-parser）
- YAMLのコメントを検出できる（yaml）。JSON Schema で、定義されていない項目を検出できる（Ajv）

実行ファイルのサイズは、PGlite、SQLite、Z3を全て含めた試作で約179MBだった。

## 配布方法

- GitHub Releases：OSごとの実行ファイルを公開する
- npm：OSごとの実行ファイルを含め、`npx specbound` で実行できるようにする

## ライセンス

MIT
