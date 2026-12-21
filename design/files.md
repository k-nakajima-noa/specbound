# ファイル

## 利用者のリポジトリに置くもの

| 場所 | 中身 | 書くもの |
|---|---|---|
| `specbound.yaml` | 設定ファイル | `init` で作り、AIが書く |
| `.specbound/definitions/処理のID.yaml` | 処理の定義（処理ごとに1つ） | AI |
| `.specbound/records/*.json` | 記録（1件ごとに1つ） | specbound だけ |
| `docs/design/README.md` | サービス全体の設計書 | specbound だけ |
| `docs/design/処理のID.md` | 詳細設計書（処理ごとに1つ） | specbound だけ |

このほかに使うのは、プロジェクトにもともと必要な、OpenAPIとDBのマイグレーションだけとする。

## リポジトリの外に置くもの

- DBのスキーマを読んだ結果：`~/.cache/specbound/` に、DDLの内容のハッシュごとに分けて置く。複数のworktreeで共有しても問題が起きない

## 記録

AIは記録のファイルを直接書かない。`ask`、`answer`、`record`、`review record`、`resolve` のコマンドを通して、specbound が書く。`change` の記録だけは、specbound が自動で書く。

### ぶつからないための決まり

- 1件の記録を、1つのファイルにする。ファイル名は `種類-ID.json` とし、IDには作った時刻の順に並び重ならないULIDを使う
- 別々のworktreeで記録を足しても、ファイルが違うので、取り込むときにぶつからない
- 書くときは一時ファイルに書いてから置き換え、書きかけのファイルを残さない
- 設計書に出す質問の番号は、ファイル名ではなく、設計書を作るときに記録の作られた順で振る

### 記録の種類

| 種類 | 中身 |
|---|---|
| `item` | 項目が決まったこと。項目のID、処理のID（段階5のとき）、決めた内容（決めた内容の置き場所が記録の項目だけ）、「この機能には無い」かどうかとその理由、決めた人（人かAIか）、どこから分かったか（質問への答え、渡された資料の該当する文、AIが決めた理由のどれか）、置き換える前の記録のID |
| `question` | 人への質問。関わる項目のID、処理のID、質問の文、背景、選択肢、推奨とその理由 |
| `answer` | 質問への答え。質問のID、答えの文 |
| `review` | 評価。対象（処理のIDかケースのID）、評価した時点の対象の内容のハッシュ、結果（合っている・合っていない）、理由 |
| `change` | 処理の定義の変更の履歴。処理のID、変わる前の内容のハッシュ、変わった後の内容のハッシュ |
| `resolution` | 並行して変えられた処理の定義を直したこと。処理のID、ぶつかった変更の、変わった後のハッシュの全て、直した後のハッシュ |

### 決めた内容の形

決めた内容は文で記録する。ただし、次の項目は、specbound が検査に使うため、文に加えて決まった形でも記録する。

- `roles`：役割の値の一覧
- `error_format`：エラーの応答に使う、OpenAPIのスキーマの名前と、その中でエラーコードを持つ項目の名前
- `pagination`：一覧を返す操作で使う、件数と続きを指定するクエリの名前
- `datetime`：日時を表す項目に使う、OpenAPIの `format` の値
- `id_format`：IDを表す項目に使う、OpenAPIの `type` と `format` の値
- `states`：テーブル、状態の列、移れる組み合わせ（移る前の状態と移った後の状態の組の一覧。作るときの状態は、移る前の状態を空にする）
- `ownership`：テーブルごとの、持ち主を表す列（持ち主がいないテーブルは空にする）

### 項目の記録が置き換わるとき

同じ項目を決め直したときは、新しい `item` の記録に、置き換える前の記録のIDを入れる。specbound は、置き換えられていない記録を、その項目の今の内容として使う。

同じ記録を置き換える記録が2件ある場合は、2つの作業で同じ項目が別々に決め直されたことを表す。この場合、specbound はその項目を決まっていないものとして扱い、両方の内容を出して、決め直すよう指示する。決め直した記録は、ぶつかった両方の記録を置き換える。

### 処理の定義の変更の履歴

`next`、`check`、`view` を実行したとき、処理の定義の内容のハッシュが、その処理の最後の `change` の記録の、変わった後のハッシュと違えば、specbound が `change` の記録を自動で足す。そのため、AIが記録し忘れることはない。

## 設定ファイル

```yaml
language: ja                     # 設計書の見出しと、specbound の出力の言語（ja / en）。書かない場合はOSの言語設定に従う
openapi: openapi.yaml
database:
  dialect: postgresql            # postgresql / mysql / sqlite
  ddl:
    files: drizzle/**/*.sql      # ファイル名の順に適用する
    # command: npx drizzle-kit export   # ファイルの代わりに、DDLを出力するコマンドも指定できる
  names: {}                      # SQLiteのときだけ使う（テーブルと列の表示名）
auth:
  fields:                        # 認証した利用者の項目と型。処理の定義で :auth.項目 として使う
    id: integer
    role: string                 # 役割の値は、段階1の roles の記録から取る
services:
  payment:
    openapi: specs/payment.yaml  # 外部サービスのOpenAPI（ある場合）
events:
  external: [payment.succeeded]  # 外から届くイベント
tests:
  results: reports/**/*.xml      # テスト結果（JUnit XML）
  sources: [src/**/*.test.ts, tests/**]
import:
  docs: [docs/old/**]            # 取り込む既存の設計文書
```

## DBのスキーマの読み方

- PostgreSQL：DDLを、specbound に内蔵したPostgreSQL（PGlite）で実際に実行して読み取る。読み取るものは、テーブル、列、型、NOT NULL、既定値、主キー、一意制約、外部キー、CHECK制約、ENUMの値、テーブルと列のコメント。マイグレーションのSQLファイルを順に実行するので、ALTERを含む履歴もそのまま扱える
- SQLite：内蔵のSQLiteで同じように実行して読み取る。SQLiteにはコメントの仕組みが無いため、表示名は設定の `database.names` から取る
- MySQL：実行できるエンジンを内蔵できないため、SQLの構文解析で、CREATEとALTERを順に当てはめて読み取る。コメントも読み取る
- ORMごとの専用の読み取り処理は持たない。DDLのSQLファイルか、DDLを出力するコマンドを設定に書く。ORMのコマンドは、ORMのバージョンが上がると変わることがあるため
- 内蔵したPostgreSQLの起動には、1回あたり約12秒かかる。読み取った結果はDDLの内容のハッシュごとに保存し、DDLが変わったときだけ読み直す
