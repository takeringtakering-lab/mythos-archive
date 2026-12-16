# Mythos Archive — 画像・資料庫追加パッチ

このZIPは既存アーカイブを置き換えず、画像・資料庫機能を追加するための差分パッケージです。
既存の `works.json` / `entities.json` / `timeline.json` などの内容は変更しません。

## 1. ファイル配置

ZIP内の以下のファイルを、GitHubリポジトリの同じ階層に配置してください。

- `media-library.js` → リポジトリ直下
- `media-library.css` → リポジトリ直下
- `supabase/` → リポジトリ直下（Supabase設定・Edge Function・SQL）

## 2. index.html に2行追加

`<head>` 内の既存 `style.css` 読み込みの直後に追加：

```html
<link rel="stylesheet" href="./media-library.css">
```

既存の `app.js` 読み込み行の直後に追加：

```html
<script src="./media-library.js"></script>
```

## 3. Supabaseのデータベース

Supabase Dashboard → SQL Editor で
`supabase/migrations/202612160001_archive_media.sql` の内容を実行してください。

すでに同じテーブル・バケットを作成済みの場合も、基本的に再実行可能な内容です。

## 4. Edge Function のデプロイ

Supabase CLIを利用できる環境で、リポジトリのルートから実行します。

```bash
supabase login
supabase link --project-ref hnrfqpvkyqebgkjikxym
supabase secrets set ARCHIVE_EDITOR_PIN='（編集用パスワード）' ARCHIVE_SESSION_SECRET='（十分に長いランダムな秘密文字列）'
supabase functions deploy archive-media --no-verify-jwt
```

- `ARCHIVE_EDITOR_PIN` はサーバー側だけに保存します。HTML/JavaScriptやGitHubへ書き込まないでください。
- `ARCHIVE_SESSION_SECRET` は32文字以上のランダムな値にしてください。
- `SUPABASE_SERVICE_ROLE_KEY` と `SUPABASE_URL` はSupabase Edge Functionsの環境変数として利用します。service role keyをフロントエンドに置かないでください。
- 4桁の共有パスワードは推測されやすいため、可能なら長いパスワードに変更してください。

## 5. 動作

- サイドバーに「画像・資料庫」が追加されます。
- 登録済み資料は誰でも閲覧できます。
- 編集モードの認証後、画像・PDFを追加・削除できます。
- 作品・固有名詞との紐付け欄があります。
- 認証トークンは `sessionStorage` に保持し、タブを閉じると通常は破棄されます。
- 1ファイル25MBまで。JPEG/PNG/WebP/GIF/AVIF/PDFに対応します。

## 6. 注意事項

- Edge Functionのログイン処理には基本的な遅延を入れていますが、これは本格的なIP単位レート制限の代替ではありません。共有パスワードを広範囲に配布しないでください。
- このパッチは既存のアーカイブデータを移行・上書きしません。
- 反映後、公開アプリでキャッシュが残る場合はブラウザの再読み込み、またはPWAの再起動をしてください。
