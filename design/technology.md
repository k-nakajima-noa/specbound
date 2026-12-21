# 作る言語と配布

## 作る言語

TypeScript で書き、Bun で各OS向けの単一の実行ファイルにする。

選んだ理由は次のとおりで、いずれも実際に動かして確かめた。

- PostgreSQL（PGlite）、SQLite（Bun に内蔵のもの）、制約を解く仕組み（Z3）を1つの実行ファイルに入れ、別の場所にコピーして動かせた。そのため、Node.js などが入っていない環境でも使える
- その実行ファイルの中で、次のことができた
  - PostgreSQLのDDLを実行し、列の定義を読み取る
  - SQLiteのDDLを実行し、列の定義を読み取る
  - 掛け算を含む条件（単価×数量＝9,999）を満たす値を見つける（約1.1秒）
- PGlite で、テーブルと列のコメントを読み取れる（Node.js 上で確かめた）
- Drizzle の `drizzle-kit export` が出したDDLを、PGlite で実行して読み取れる
- MySQL のCREATEとALTERを、コメントも含めて、構文解析のライブラリ（node-sql-parser）で読める
- OpenAPI 3.1 の検証と、参照先の展開ができる（@apidevtools/swagger-parser）
- YAMLのコメントを見つけられる（yaml）。JSON Schema で、決まっていない項目を見つけられる（Ajv）

実行ファイルの大きさは、PGlite、SQLite、Z3を全て入れた試作で約179MBだった。

## 配布

- GitHub Releases：OSごとの実行ファイルを置く
- npm：OSごとの実行ファイルを中に含め、`npx specbound` で使えるようにする

## ライセンス

MIT
