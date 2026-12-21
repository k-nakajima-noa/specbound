# 処理の定義

処理（API、定期実行、イベントを受けて動く処理など）ごとに1つ、AIが書くファイル。処理の手順、各手順の処理内容の文、判定、計算、データの操作、エラーの発生条件を、決まった形で書く。

## ファイル形式

- YAMLで書き、`.specbound/definitions/処理のID.yaml` に置く
- 形は、JSON Schema（`definition.schema.json`）で決める。決まっていない項目、必須の項目の抜け、型の違い、決まっていない処理の種類は、検査で全て見つかる
- 入れ子は `steps`、`do`、`then` などの項目名で表す。字下げの意味はYAMLの仕様に従う
- 内容を隠せるYAMLの機能（コメント、アンカーと参照、1つのファイルに複数の文書、独自のタグ）は使えない

## 例（注文作成）

```yaml
process: createOrder
trigger: POST /orders
steps:
  - text: 実行した利用者が会員か確かめる。
    do:
      - authorize: ":auth.role IN ('member')"
        else: { status: 403, code: FORBIDDEN, reason: 実行した利用者が会員でない }
  - transaction:
      on_error: { status: 500, code: INTERNAL_ERROR, reason: 処理2〜6の途中で失敗した }
      steps:
        - text: 注文する商品の在庫を読む。
          do:
            - find: stock
              where: "product_id = :productId"
              lock: true
              on_none: { status: 404, code: PRODUCT_NOT_FOUND, reason: 指定された商品の在庫が登録されていない }
        - text: 指定された数量が在庫数以内か確かめる。
          do:
            - validate: ":quantity <= stock.quantity"
              else: { status: 409, code: OUT_OF_STOCK, reason: 指定された数量が在庫数を超えている }
        - text: 商品の単価を読み、単価に数量を掛けて合計金額を出す。合計金額が1万円以上の場合は1割引きにし、1円未満を切り捨てる。
          do:
            - find: products
              where: "id = :productId"
            - calculate: { total: "products.price * :quantity" }
            - if: "total >= 10000"
              then:
                - calculate: { total: "FLOOR(total * 0.9)" }
        - text: 注文を確定の状態で登録する。
          do:
            - create: orders
              set: { status: "'confirmed'", total: total }
        - text: 在庫数から、注文した数量を引く。
          do:
            - update: stock
              set: { quantity: "stock.quantity - :quantity" }
  - text: 登録した注文を返す。
    do:
      - return: { status: 201, schema: Order, with: { total: total } }
```

## 先頭の項目

| 項目 | 内容 | 必須か |
|---|---|---|
| `process` | 処理のID。APIの処理ではOpenAPIの `operationId` と同じにする。ファイル名と同じにする | 必須 |
| `trigger` | 処理が始まるきっかけ。次のどれか | 必須 |
| `name` | 処理の名前 | API以外の処理では必須。APIの処理では書けない（OpenAPIの操作の `summary` を使う） |
| `summary` | 処理の概要 | API以外の処理では必須。APIの処理では書けない（OpenAPIの操作の `description` を使う） |
| `note` | 備考 | 任意 |
| `steps` | 処理の並び | 必須 |

`trigger` の書き方：

- `POST /orders`：API（メソッドとパス）
- `SCHEDULE '0 3 * * *'`：定期実行（cronの書き方）
- `EVENT order.paid`：イベントを受けたとき
- `INTERNAL`：他の処理から呼ばれるときだけ

## steps に並べられるもの

- `text` と `do` を持つもの：`text` が詳細設計書の処理詳細の処理内容になり、上から順に番号が振られる。`do` に、その手順で行う処理を並べる
- `transaction`：`on_error` と `steps` を持つ。`steps` の中の手順を、全て成功させるか全て取り消す。`transaction` の中に `transaction` は置けない

## do に並べられる処理の種類

1つの処理は、次の種類のどれか1つを持つ。

| 種類 | 意味 | 必須の項目 | 任意の項目 |
|---|---|---|---|
| `authorize` | 権限の判定。値は条件 | `else` | なし |
| `validate` | 業務上の決まりの判定。値は条件 | `else` | なし |
| `limit` | 回数制限。値は回数 | `per`、`by`、`else` | なし |
| `idempotent` | 同じ値で再送されたときは、最初の応答を返し、処理を繰り返さない。値は、同じ要求かどうかを見分ける値 | なし | なし |
| `find` | 行を読む。値はテーブル | `where` | `as`、`order_by`、`limit`、`lock`、`on_none` |
| `calculate` | 値を求める。値は、名前と式の組 | なし | なし |
| `if` | 分岐。値は条件 | `then` | `else_if`、`else` |
| `for_each` | 一覧の各要素に対して行う。値は要素を指す名前 | `in`、`do` | なし |
| `create` | 行を作る。値はテーブル | なし | `set`、`on_duplicate` |
| `update` | 行を変える。値はテーブル | `set` | `where` |
| `transition` | 状態を移す。値は `テーブル.列` | `from`、`to`、`else` | なし |
| `delete` | 行を消す。値はテーブル | なし | `where` |
| `call` | 外部サービスを呼ぶ。値は `サービス.操作` | `on_error`、`on_timeout` | `with`、`retry`、`on_rollback` |
| `publish` | イベントを出す。値はイベントの名前 | `on_error` | `with` |
| `run` | 他の処理を呼ぶ。値は処理のID | なし | `with` |
| `manual` | 上のどの種類でも表せない処理。値は処理の内容の文 | なし | なし |
| `return` | 応答を返す | `status` | `code`、`schema`、`with` |

各項目の意味：

- `else`、`on_none`、`on_error`、`on_timeout`：その結果になったときに返すもの。`status`（HTTPステータス）、`code`（エラーコード）、`reason`（エラーの発生条件の文）を持つ。`status` と `reason` は必須
- `on_duplicate`：一意制約のある列ごとの、重複したときに返すもの。`column` と、上と同じ3つの項目を持つ
- `on_rollback`：transactionの中の `call` で、後の手順が失敗したときに取り消すために呼ぶもの。`call` と `with` を持つ
- `per`：回数を数える期間。`1 MINUTE` のように、数と単位（`SECOND`、`MINUTE`、`HOUR`、`DAY`）で書く
- `by`：回数を誰ごとに数えるか。値は式
- `as`：同じテーブルを2回読むときの別名
- `order_by`：並び順。`列 ASC` か `列 DESC` を並べる
- `limit`（`find` の中）：読む件数の上限
- `lock`：`true` のとき、読んだ行を、transactionが終わるまで他の処理から変えられないようにする
- `set`：列と式の組
- `where`：条件
- `then`、`else`（`if` の中）：処理の並び。`else_if` は、`if` と `then` を持つものの並び
- `in`：一覧を表す式
- `from`、`to`：移る前の状態と、移った後の状態の値
- `with`：渡す値。名前と式の組
- `retry`：失敗したときに呼び直す回数
- `schema`：応答の中身を表す、OpenAPIのスキーマの名前

## 項目が必須になる場合

- `find` で一意な列を読む場合は、`on_none` が必須。ただし、前に読んだ行の外部キーから、読む行があると分かる場合は不要
- `create` するテーブルに一意制約がある場合は、制約ごとに `on_duplicate` が必須。ただし、前の判定で重複しないことが分かる場合は不要
- transactionの中の `call` は、`on_rollback` が必須
- `lock` は、transactionの中でだけ使える

## 書かないもの

OpenAPIの制約による入力の判定（必須、型、範囲、長さ、形式）と、認証の有無の判定は、specbound が自動でケースにするので書かない。

## 自由に文を書ける項目

`name`、`summary`、`note`、`text`、`reason`、`manual` だけ。これらの文の中身が判定や計算と合っているかは機械では確かめられないため、設計の評価でAIが確かめる。

## 条件と計算式の文法

条件と計算式は文字列で書き、specbound が次の文法で全て読み取る。文法に合わないものは、検査で見つかる。決まった言葉（`AND`、`IN`、`FLOOR` など）は大文字で書く。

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

- `string_char` は `'` 以外の1文字。`'` そのものは `''` と書く
- `letter` は英字、`digit` は数字
- `request_ref` は、`:` から次の空白、括弧、演算子の前までを1つのまとまりとして読む。そのため、`Idempotency-Key` のように `-` を含むヘッダー名も書ける
- `ROUND` は2つの値（値と、小数点以下の桁数）、`NOW` と `TODAY` は値なし、`MIN` と `MAX` は2つ以上、それ以外の関数は1つの値を取る

### 値の出どころ

| 書き方 | 指すもの |
|---|---|
| `:quantity` | リクエストの値。パス、クエリ、ヘッダー、ボディのどこかに同じ名前が1つだけある場合 |
| `:path.id` | リクエストの値。同じ名前が2か所以上にある場合は、場所を付けて書く。付けないと検査で見つかる |
| `:auth.role` | 認証した利用者の項目（設定の `auth.fields`） |
| `stock.quantity` | `find` で読んだ行の列。`as` を付けた場合は別名で書く |
| `product_id` | `find`、`update`、`delete` の `where` と、`EXISTS`、`COUNT` の `WHERE` の中では、対象のテーブルの列。それ以外では、`calculate` で決めた値か `for_each` の要素の名前 |
