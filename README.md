# specbound

specbound は、AIエージェントにシステム開発を任せるための、コマンドラインのツールです。設計、実装、テスト、準備は全てAIエージェントが行い、人は要件を伝えて、AIエージェントからの質問に答えるだけで開発が進みます。

## 解決すること

AIエージェントに開発を任せると、次のことが起きます。specbound は、これを防ぎます。

| 起きること | specbound が行うこと |
|---|---|
| 設計書が増えるほど、AIエージェントが一度に読む量が増え、作業の精度が落ちる | 今行う作業と、1つの機能に関係する部分だけをAIエージェントに渡す |
| 実装中に仕様が変わっても設計書が更新されず、設計書と実装が食い違う | 設計書を、AIエージェントが書いた処理の手順、OpenAPI、DBのマイグレーションから毎回生成する |
| テストの範囲がAIエージェントごとに異なり、境界値などのテストケースが漏れる | 処理の手順からテストケースを機械的に作り、全てのテストケースのテストが成功しているかを確かめる |
| ヒアリングから実装までの進め方が、AIエージェントごとに異なる | 決める項目と順番を決めておき、AIエージェントに次の作業を1つずつ指示する |

specbound は外部のAIサービスを呼び出さず、AIエージェントも起動しません。判断が必要な作業は、使っているAIエージェントが行います。specbound の利用に料金はかかりません。

## 必要なもの

- Git で管理しているリポジトリ（新しく作る場合は、空のフォルダで `git init` を実行したもの）
- コマンドを実行でき、Agent Skills を読め、サブエージェントを起動できるAIエージェント（Claude Code、Codex CLI、Gemini CLI など）。設計とテストコードのレビューは、AIエージェントが、製品に入っているサブエージェントの機能を使い、specbound が決めた指示のとおりにレビューするサブエージェントを起動して行います。サブエージェントは、ふだん使っているモデルで、それまでの会話の内容を引き継がずに動きます。人が会話を開く必要はありません
- Node.js 22 以降（無い場合は、下の「インストール」の方法で specbound の実行ファイルを入れます）

プログラムの言語とテストツールは限定しません。APIがある場合は OpenAPI 3.0 か 3.1 で定義し、DBがある場合は PostgreSQL、MySQL、SQLite のいずれかを使います。新しく作るシステムでは、AIエージェントがこの形で作ります。既存のプロジェクトで OpenAPI が無い場合は、導入するときにAIエージェントが実装から作ります。

## 使い方

### 1. AIエージェントに頼む

リポジトリのフォルダでAIエージェントを起動し、次の文を送ります。「（作りたいシステム）」の部分は、作りたいものを自由な文で書き換えます。資料がある場合は、資料のファイルの場所を書きます。

新しいシステムを作る場合：

```
specbound（https://github.com/k-nakajima-noa/specbound）を使って開発してください。最初に、このリポジトリのルートで npx --yes specbound init を実行し、作られた .claude/skills/specbound-hearing/SKILL.md か .agents/skills/specbound-hearing/SKILL.md のどちらかを読んで、そのとおりに進めてください。作りたいシステム：（作りたいシステム）
```

すでにプログラムがあるプロジェクトに導入する場合：

```
specbound（https://github.com/k-nakajima-noa/specbound）を導入してください。最初に、このリポジトリのルートで npx --yes specbound init を実行し、作られた .claude/skills/specbound-import/SKILL.md か .agents/skills/specbound-import/SKILL.md のどちらかを読んで、そのとおりに進めてください。
```

AIエージェントがコマンドの実行やファイルの変更の許可を求めた場合は、許可します。

### 2. 質問に答える

AIエージェントは、システム化の目的、利用者、業務のルールなど、人が決めることを、選択肢と推奨案を添えて質問します。会話の中で答えます。決まっていないことは「わからない」と答えると、AIエージェントが推奨案で進めます。技術的なことは、AIエージェントが決めます。

### 3. 必要なときに設計書を読む

設計書は、AIエージェントが `.specbound/docs/` に作ります。`.specbound/docs/README.md` が基本設計書で、機能一覧から各機能の詳細設計書（`.specbound/docs/機能ID.md`）に移れます。詳細設計書には、テストケースの一覧が入ります。意図と違う箇所があれば、AIエージェントにそう伝えます。

設計書は specbound が生成するため、直接書き換えません。書き換えても、次に生成したときに元に戻ります。

## 途中で止まったとき

AIエージェントの会話が終わったり、新しい会話を始めたりした場合は、次の文を送ると続きから進みます。

新しいシステムを作っている場合：

```
specbound を使った開発の続きをしてください。.claude/skills/specbound-hearing/SKILL.md か .agents/skills/specbound-hearing/SKILL.md のどちらかを読んで、そのとおりに進めてください。
```

導入を頼んで、AIエージェントから導入が終わったと伝えられていない場合：

```
specbound の導入の続きをしてください。.claude/skills/specbound-import/SKILL.md か .agents/skills/specbound-import/SKILL.md のどちらかを読んで、そのとおりに進めてください。
```

## 仕様を変えたいとき

AIエージェントに、変えたい内容を会話で伝えます。AIエージェントが決定事項を記録し直し、設計、実装、テストを直します。

## 作られるファイル

| 場所 | 内容 |
|---|---|
| `.specbound/config.yaml` | specbound の設定 |
| `.specbound/.gitignore` | テスト結果を Git で管理しないための設定 |
| `.specbound/specs/` | 機能ごとの処理の手順（AIエージェントが書く） |
| `.specbound/data/` | 決まったこと、質問と回答、レビューの結果、変更の履歴（specbound が書く） |
| `.specbound/docs/` | 設計書（specbound が生成する） |
| `.specbound/test-results/` | テスト結果（Git では管理しない） |
| `.claude/skills/specbound-*/`、`.agents/skills/specbound-*/` | AIエージェントが従う手順 |
| `.claude/agents/specbound-reviewer.md` | Claude Code が使う、レビュー用のサブエージェントの定義 |

このほかに、AIエージェントが、プログラム、テストコード、OpenAPI、DBのマイグレーションを作ります。

## インストール

Node.js 22 以降がある場合は、インストールは要りません。AIエージェントが `npx` で実行します。

Node.js が無い場合は、GitHub Releases から、OSとCPUに合う実行ファイルを入れます。AIエージェントに「specbound の README の『インストール』のとおりに specbound を入れてください」と頼むと、AIエージェントが次の手順で入れます。

実行ファイルの名前：

| OS と CPU | 実行ファイル |
|---|---|
| macOS（Apple シリコン） | `specbound-darwin-arm64` |
| macOS（Intel） | `specbound-darwin-x64` |
| Linux（x64） | `specbound-linux-x64` |
| Linux（arm64） | `specbound-linux-arm64` |
| musl を使う Linux（Alpine Linux など。x64） | `specbound-linux-x64-musl` |
| musl を使う Linux（Alpine Linux など。arm64） | `specbound-linux-arm64-musl` |
| Windows（x64） | `specbound-windows-x64.exe` |
| Windows（arm64） | `specbound-windows-arm64.exe` |

CPU は、macOS と Linux では `uname -m` の結果が `arm64` か `aarch64` なら arm64、`x86_64` なら x64 とします。Windows では、PowerShell で `$env:PROCESSOR_ARCHITECTURE` の結果が `ARM64` なら arm64、`AMD64` なら x64 とします。Linux で musl を使うかは、`ldd --version 2>&1 | head -n 1` の結果に `musl` が含まれるかで決めます。

最新のバージョンを入れる場合のURLは `https://github.com/k-nakajima-noa/specbound/releases/latest/download/（実行ファイル）`、バージョンを指定して入れる場合のURLは `https://github.com/k-nakajima-noa/specbound/releases/download/v（バージョン）/（実行ファイル）`（例：`https://github.com/k-nakajima-noa/specbound/releases/download/v1.0.0/specbound-linux-x64`）です。

macOS と Linux（`（URL）` を上のURLに書き換えます）：

```sh
mkdir -p "$HOME/.local/bin" &&
curl -fL -o "$HOME/.local/bin/specbound" "（URL）" &&
chmod +x "$HOME/.local/bin/specbound"
```

Alpine Linux など、`curl` が無い環境では、`curl -fL -o` を `wget -O` に書き換えます。`$HOME/.local/bin` が環境変数 `PATH` に入っていない場合は、使っているシェルの設定ファイル（bash は `~/.bashrc`、zsh は `~/.zshrc`）の最後に `export PATH="$HOME/.local/bin:$PATH"` の1行を加え、ターミナルを開き直します。

Windows（PowerShell。`（URL）` を上のURLに書き換えます）：

```powershell
$dir = "$env:LOCALAPPDATA\Programs\specbound"
New-Item -ItemType Directory -Force -Path $dir | Out-Null
Invoke-WebRequest -Uri "（URL）" -OutFile "$dir\specbound.exe"
$userPath = [Environment]::GetEnvironmentVariable("Path", "User")
if (($userPath -split ";") -notcontains $dir) { [Environment]::SetEnvironmentVariable("Path", "$userPath;$dir", "User") }
```

実行した後に PowerShell を開き直すと、`specbound` で実行できます。

## specbound を新しいバージョンにする

AIエージェントに次の文を送ります。

```
npx --yes specbound@latest init を実行し、出力されたとおりに進めてください。
```

## CI で検証する

AIエージェントに「CI で specbound check を実行する設定を作ってください」と頼みます。AIエージェントが、プロジェクトのCIの仕組み（GitHub Actions など）で、プルリクエストごとに設計と実装の食い違いを確かめる設定を作ります。

## 複数のAIエージェントで並行して作る

基本設計書ができた後は、機能ごとに別のAIエージェントに担当させて、並行して作れます。

1. 今使っているAIエージェントに、次の文を送ります。「（機能ID）」は、基本設計書の機能一覧の機能IDに書き換えます。

   ```
   （機能ID）を担当するAIエージェントのために、git worktree add で、新しいブランチの作業用のフォルダをこのリポジトリの隣に作り、そのフォルダの場所を教えてください。
   ```

2. 教えられたフォルダで、別のAIエージェントを起動し、次の文を送ります。

   ```
   specbound を使った開発の続きをしてください。担当する機能は（機能ID）です。.claude/skills/specbound-hearing/SKILL.md か .agents/skills/specbound-hearing/SKILL.md のどちらかを読んで、そのとおりに進めてください。
   ```

3. 担当したAIエージェントが作業を終えたと伝えたら、元のAIエージェントに「（ブランチ名）のブランチを取り込んでください」と頼みます。

1つの機能を2つ以上のAIエージェントに担当させないでください。担当したAIエージェントが、担当外の機能を変える必要があると伝えてきた場合は、その内容を元のAIエージェントに伝えて直してもらいます。

## 設計の詳細

specbound の設計は [design/README.md](design/README.md) にあります。

## ライセンス

MIT
