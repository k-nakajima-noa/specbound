# 処理仕様ファイル

機能（API、バッチ処理、イベントを受けて実行する処理など）ごとに1つ、AIエージェントが書くファイル。処理手順、手順ごとの処理内容、判定、計算、データ操作、エラーの発生条件を、決まった形式で書く。

## ファイル形式

- YAMLで書き、`.specbound/specs/機能ID.yaml` に置く
- 形式は JSON Schema（`spec.schema.json`）で定義する。定義されていない項目、必須項目の不足、型の誤り、定義されていない処理種別は、全て検証でエラーになる
- 入れ子は `steps`、`do`、`then` などの項目名で表す。インデントの扱いはYAMLの仕様に従う
- 内容が見えにくくなるYAMLの機能（コメント、アンカーとエイリアス、1つのファイルに複数のドキュメント、独自のタグ）は使えない

## 記述例（注文登録）

```yaml
function: createOrder
trigger: POST /orders
steps:
  - text: 実行した利用者のロールが会員かをチェックする。
    do:
      - authorize: ":auth.role IN ('member')"
        else: { status: 403, code: FORBIDDEN, reason: 実行した利用者のロールが会員でない }
  - transaction:
      on_error: { status: 500, code: INTERNAL_ERROR, reason: 手順2〜6の途中でエラーが発生した }
      steps:
        - text: 注文する商品の在庫を取得する。
          do:
            - find: stock
              where: "product_id = :productId"
              lock: true
              on_none: { status: 404, code: PRODUCT_NOT_FOUND, reason: 指定された商品の在庫が登録されていない }
        - text: 指定された数量が在庫数以下かをチェックする。
          do:
            - validate: ":quantity <= stock.quantity"
              else: { status: 409, code: OUT_OF_STOCK, reason: 指定された数量が在庫数を超えている }
        - text: 商品の単価を取得し、単価に数量を掛けて合計金額を算出する。合計金額が1万円以上の場合は10%割引し、1円未満を切り捨てる。
          do:
            - find: products
              where: "id = :productId"
            - calculate: { total: "products.price * :quantity" }
            - if: "total >= 10000"
              then:
                - calculate: { total: "FLOOR(total * 0.9)" }
        - text: 注文を「確定」のステータスで登録する。
          do:
            - create: orders
              set: { status: "'confirmed'", total: total }
        - text: 在庫数から注文した数量を減算する。
          do:
            - update: stock
              set: { quantity: "stock.quantity - :quantity" }
  - text: 登録した注文を返す。
    do:
      - return: { status: 201, schema: Order, with: { total: total } }
```

## 最上位の項目

| 項目 | 内容 | 必須 |
|---|---|---|
| `function` | 機能ID。APIの機能ではOpenAPIの `operationId` と同じにする。ファイル名と同じにする | 必須 |
| `trigger` | 起動条件。下の書式のいずれか | 必須 |
| `name` | 機能名 | API以外の機能では必須。APIの機能では書けない（OpenAPIのオペレーションの `summary` を使う） |
| `summary` | 機能の概要 | API以外の機能では必須。APIの機能では書けない（OpenAPIのオペレーションの `description` を使う） |
| `note` | 備考 | 任意 |
| `steps` | 処理手順 | 必須 |

`trigger` の書式：

- `POST /orders`：API（HTTPメソッドとパス）
- `SCHEDULE '0 3 * * *'`：バッチ処理（cron形式）
- `EVENT order.paid`：イベントを受けたとき
- `INTERNAL`：他の機能から呼び出されるときだけ

## steps に書けるもの

- `text` と `do` を持つもの：手順。`text` が詳細設計書の処理詳細の処理内容になり、上から順に手順番号が振られる。`do` に、その手順で行う処理を並べる
- `transaction`：トランザクション。`on_error` と `steps` を持ち、`steps` の中の手順を全て確定するか、全てロールバックする。`transaction` の中に `transaction` は書けない

## do に書ける処理種別

1つの処理は、次の処理種別のいずれか1つを持つ。

| 処理種別 | 意味 | 必須項目 | 任意項目 |
|---|---|---|---|
| `authorize` | 認可チェック。値は条件式 | `else` | なし |
| `validate` | 業務ルールのチェック。値は条件式 | `else` | なし |
| `limit` | レート制限。値は回数 | `per`、`by`、`else` | なし |
| `idempotent` | 冪等性の確保。同じ値のリクエストが再送されたときは、最初のレスポンスを返し、処理を繰り返さない。値は、同じリクエストかを識別する値 | なし | なし |
| `find` | データの取得。値はテーブル名 | `where` | `as`、`order_by`、`limit`、`lock`、`on_none` |
| `calculate` | 値の算出。値は、変数名と計算式の組 | なし | なし |
| `if` | 条件分岐。値は条件式 | `then` | `else_if`、`else` |
| `for_each` | 繰り返し。一覧の要素ごとに処理する。値は要素の変数名 | `in`、`do` | なし |
| `create` | データの登録。値はテーブル名 | なし | `set`、`on_duplicate` |
| `update` | データの更新。値はテーブル名 | `set` | `where` |
| `transition` | 状態遷移。値は `テーブル名.カラム名` | `from`、`to`、`else` | なし |
| `delete` | データの削除。値はテーブル名 | なし | `where` |
| `call` | 外部サービスの呼び出し。値は `サービス名.オペレーション名` | `on_error`、`on_timeout` | `with`、`retry`、`on_rollback` |
| `publish` | イベントの発行。値はイベント名 | `on_error` | `with` |
| `run` | 他の機能の呼び出し。値は機能ID | なし | `with` |
| `manual` | 上のどの処理種別でも表せない処理。値は処理内容の文 | なし | なし |
| `return` | レスポンスを返す | `status` | `code`、`schema`、`with` |

各項目の意味：

- `else`、`on_none`、`on_error`、`on_timeout`：その結果になったときに返すエラー。`status`（HTTPステータスコード）、`code`（エラーコード）、`reason`（エラーの発生条件の文）を持つ。`status` と `reason` は必須
- `on_duplicate`：一意制約ごとの、重複したときに返すエラー。`column`（カラム名）と、上と同じ3つの項目を持つ
- `on_rollback`：トランザクションの中の `call` で、後の手順が失敗したときに、取り消しのために呼び出す外部サービスのオペレーション。`call` と `with` を持つ
- `per`：回数を数える期間。`1 MINUTE` のように、数と単位（`SECOND`、`MINUTE`、`HOUR`、`DAY`）で書く
- `by`：回数を数える単位（利用者ごと、IPアドレスごとなど）。値は計算式
- `as`：同じテーブルを2回取得するときのエイリアス
- `order_by`：並び順。`カラム名 ASC` か `カラム名 DESC` を並べる
- `limit`（`find` の中）：取得件数の上限
- `lock`：`true` の場合、取得した行を、トランザクションが終わるまで他の処理から更新できないようにする（行ロック）
- `set`：カラム名と計算式の組
- `where`：条件式
- `then`、`else`（`if` の中）：処理の並び。`else_if` は、`if` と `then` を持つものの並び
- `in`：一覧を表す計算式
- `from`、`to`：遷移前の状態と遷移後の状態の値
- `with`：渡す値。名前と計算式の組
- `retry`：失敗したときのリトライ回数
- `schema`：レスポンスの内容を表す、OpenAPIのスキーマ名

## 項目が必須になる場合

- `find` で一意のカラムを条件に取得する場合は、`on_none` が必須。ただし、前に取得した行の外部キーで取得し、行が必ず存在する場合は不要
- 一意制約のあるテーブルに `create` する場合は、一意制約ごとに `on_duplicate` が必須。ただし、前のチェックで重複しないことが保証される場合は不要
- トランザクションの中の `call` は、`on_rollback` が必須
- `lock` は、トランザクションの中でだけ使える

## 書かないもの

OpenAPIの制約による入力チェック（必須、型、範囲、桁数、形式）と、認証済みかのチェックは、specbound が自動でテストケースにするため書かない。

## 自由に文を書ける項目

`name`、`summary`、`note`、`text`、`reason`、`manual` だけとする。これらの文の内容が判定や計算と一致しているかは機械では確認できないため、設計レビューでAIエージェントが確認する。

## 条件式と計算式の文法

条件式と計算式は文字列で書き、specbound が次の文法で全て解析する。文法に合わないものは、検証でエラーになる。予約語（`AND`、`IN`、`FLOOR` など）は大文字で書く。

```ebnf
condition     = or_expr ;
or_expr       = and_expr , { "OR" , and_expr } ;
and_expr      = not_expr , { "AND" , not_expr } ;
not_expr      = [ "NOT" ] , predicate ;
predicate     = comparison | in_pred | null_pred | exists_pred | "(" , condition , ")" ;
comparison    = expr , comp_op , expr ;
comp_op       = "=" | "<>" | "<" | "<=" | ">" | ">=" ;
in_pred       = expr , [ "NOT" ] , "IN" , "(" , literal , { "," , literal } , ")" ;
null_pred     = expr , "IS" , [ "NOT" ] , "NULL" ;
exists_pred   = "EXISTS" , identifier , "WHERE" , condition ;

expr          = term , { ( "+" | "-" ) , term } ;
term          = factor , { ( "*" | "/" ) , factor } ;
factor        = literal | reference | function_call | count_expr | "(" , expr , ")" | "-" , factor ;
count_expr    = "COUNT" , identifier , "WHERE" , condition ;
function_call = func_name , "(" , [ expr , { "," , expr } ] , ")" ;
func_name     = "FLOOR" | "CEIL" | "ROUND" | "MIN" | "MAX" | "ABS" | "LENGTH" | "NOW" | "TODAY" ;

reference     = request_ref | auth_ref | column_ref | identifier ;
request_ref   = ":" , [ location , "." ] , param_name ;
location      = "path" | "query" | "header" | "body" ;
auth_ref      = ":auth." , identifier ;
column_ref    = identifier , "." , identifier ;

literal       = number | string | "TRUE" | "FALSE" | "NULL" ;
number        = digit , { digit } , [ "." , digit , { digit } ] ;
string        = "'" , { string_char | "''" } , "'" ;
identifier    = letter , { letter | digit | "_" } ;
param_name    = letter , { letter | digit | "_" | "-" } ;
```

- `string_char` は `'` 以外の1文字。`'` は `''` と書く
- `letter` は英字、`digit` は数字
- `request_ref` は、`:` から、次の空白、括弧、演算子の前までを1つのパラメーター名として解析する。そのため、`Idempotency-Key` のように `-` を含むヘッダー名も書ける
- `ROUND` は引数を2つ（値と、小数点以下の桁数）、`NOW` と `TODAY` は引数なし、`MIN` と `MAX` は2つ以上、それ以外の関数は1つ取る

### 参照できる値

| 書式 | 参照する値 |
|---|---|
| `:quantity` | リクエストのパラメーター。パス、クエリ、ヘッダー、ボディのいずれか1か所だけに、その名前がある場合 |
| `:path.id` | リクエストのパラメーター。同じ名前が2か所以上にある場合は、場所を付けて書く。付けない場合は検証でエラーになる |
| `:auth.role` | 認証済みユーザーの項目（設定ファイルの `auth.fields`） |
| `stock.quantity` | `find` で取得した行のカラム。`as` を付けた場合はエイリアスで書く |
| `product_id` | `find`、`update`、`delete` の `where` と、`EXISTS`、`COUNT` の `WHERE` の中では、対象テーブルのカラム。それ以外では、`calculate` で算出した変数か、`for_each` の要素の変数 |
