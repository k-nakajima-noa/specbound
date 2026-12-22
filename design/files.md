# ファイル構成と管理データ

## ユーザーのリポジトリに置くファイル

| パス | 内容 | 書き込むもの |
|---|---|---|
| `specbound.yaml` | 設定ファイル | `init` で作成し、AIエージェントが編集する |
| `.specbound/specs/機能ID.yaml` | 処理仕様ファイル（機能ごとに1つ） | AIエージェント |
| `.specbound/data/*.json` | 管理データ（1件ごとに1つ） | specbound だけ |
| `docs/design/README.md` | 基本設計書 | specbound だけ |
| `docs/design/機能ID.md` | 詳細設計書（機能ごとに1つ） | specbound だけ |

このほかに使うのは、プロジェクトにもともと必要な、OpenAPIとDBのマイグレーションだけとする。

## リポジトリの外に置くファイル

- DBスキーマの読み取り結果のキャッシュ：`~/.cache/specbound/` に、DDLのハッシュ値ごとに保存する。複数の worktree で共有しても問題は起きない

## 管理データ

AIエージェントは管理データのファイルを直接編集しない。`ask`、`answer`、`decide`、`review`、`resolve` の各コマンドを通して、specbound が書き込む。変更履歴だけは、specbound が自動で書き込む。

### 競合を防ぐための決まり

- 1件のデータを1つのファイルにする。ファイル名は `種類-ID.json` とし、IDには作成時刻の順に並び、重複しない ULID を使う
- 別々の worktree でデータを追加しても、ファイルが異なるため、マージ時に競合しない
- 書き込むときは一時ファイルに書いてから置き換え、書きかけのファイルを残さない

### データの種類

| 種類 | 内容 |
|---|---|
| `decision`（決定事項） | 確認項目ID、機能ID（工程5の場合）、決定内容（決定事項の管理場所が管理データの確認項目の場合）、「該当なし」かどうかとその理由、決定者（ユーザーかAIか）、根拠（質問への回答、資料の該当箇所の文、AIが決めた理由のいずれか）、更新前の決定事項のID |
| `question`（質問） | 関係する確認項目ID、機能ID、質問文、背景、選択肢、推奨案とその理由 |
| `answer`（回答） | 質問のID、回答文 |
| `review`（レビュー結果） | 対象（機能IDかテストケースID）、レビューした時点の対象のハッシュ値、結果（OK・NG）、理由 |
| `change`（変更履歴） | 機能ID、変更前の処理仕様ファイルのハッシュ値、変更後の処理仕様ファイルのハッシュ値 |
| `resolution`（競合の解消） | 機能ID、競合した変更それぞれの変更後のハッシュ値、解消後のハッシュ値 |

### 決定事項の形式

決定事項は文章で記録する。ただし、次の確認項目は、specbound が検証に使うため、文章に加えて決まった形式でも記録する。

| 確認項目ID | 形式 |
|---|---|
| `roles` | ロールの値の一覧 |
| `error_format` | エラーレスポンスに使うOpenAPIのスキーマ名と、その中でエラーコードを表すプロパティ名 |
| `pagination` | 一覧を返すオペレーションで使う、取得件数と続きの位置を指定するクエリパラメーター名 |
| `datetime` | 日時を表すプロパティに使う、OpenAPIの `format` の値 |
| `id_format` | IDを表すプロパティに使う、OpenAPIの `type` と `format` の値 |
| `state_transitions` | テーブル、状態を表すカラム、許可する状態遷移（遷移前と遷移後の状態の組の一覧。作成時の状態は遷移前を空にする） |
| `owners` | テーブルごとの、所有者を表すカラム（所有者がいないテーブルは空にする） |

### 決定事項の更新

確認項目を決め直したときは、新しい決定事項に、更新前の決定事項のIDを入れる。specbound は、更新されていない決定事項を、その確認項目の現在の決定事項として使う。

同じ決定事項を更新する決定事項が2件ある場合は、2つの worktree で同じ確認項目が別々に決め直されたことを表す。この場合、specbound はその確認項目を未決定として扱い、両方の内容を出力して、決め直すよう指示する。決め直した決定事項は、競合した両方の決定事項を更新前として持つ。

### 変更履歴の自動記録

`next`、`check`、`generate` を実行したとき、処理仕様ファイルのハッシュ値が、その機能の最新の変更履歴の変更後のハッシュ値と異なる場合、specbound が変更履歴を自動で追加する。そのため、AIエージェントが記録を忘れることはない。

## 設定ファイル

```yaml
language: ja                     # 設計書の見出しと specbound の出力の言語（ja / en）。省略した場合はOSの言語設定に従う
openapi: openapi.yaml
database:
  dialect: postgresql            # postgresql / mysql / sqlite
  ddl:
    files: drizzle/**/*.sql      # ファイル名の順に適用する
    # command: npx drizzle-kit export   # ファイルの代わりに、DDLを出力するコマンドも指定できる
  logical_names: {}              # SQLite の場合だけ使う（テーブルとカラムの論理名）
auth:
  fields:                        # 認証済みユーザーの項目と型。処理仕様ファイルで :auth.項目名 として使う
    id: integer
    role: string                 # ロールの値は、決定事項の roles から取る
services:
  payment:
    openapi: specs/payment.yaml  # 外部サービスのOpenAPI（ある場合）
events:
  external: [payment.succeeded]  # 外部から受け取るイベント
tests:
  results: reports/**/*.xml      # テスト結果（JUnit XML）
  sources: [src/**/*.test.ts, tests/**]
import:
  docs: [docs/old/**]            # 導入時に読み込む既存の設計書
```

## DBスキーマの読み取り

- PostgreSQL：DDLを、specbound に内蔵した PostgreSQL（PGlite）で実行して読み取る。読み取る情報は、テーブル、カラム、型、NOT NULL、デフォルト値、主キー、一意制約、外部キー、CHECK制約、ENUMの値、テーブルとカラムのコメント。マイグレーションのSQLファイルを順に実行するため、ALTERを含む変更の履歴もそのまま扱える
- SQLite：内蔵の SQLite で同じように実行して読み取る。SQLite にはコメントの機能が無いため、論理名は設定ファイルの `database.logical_names` から取る
- MySQL：実行できるエンジンを内蔵できないため、SQLの構文解析で、CREATE文とALTER文を順に適用して読み取る。コメントも読み取る
- ORMごとの読み取り処理は持たない。DDLのSQLファイルか、DDLを出力するコマンドを設定ファイルに書く。ORMのバージョンが上がると、DDLを出力するコマンドが変わることがあるため
- 内蔵した PostgreSQL の起動には、1回あたり約12秒かかる。読み取り結果をDDLのハッシュ値ごとにキャッシュし、DDLが変わったときだけ読み直す
