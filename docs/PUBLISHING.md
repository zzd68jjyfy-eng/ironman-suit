# 公開の手順

## 1. GitHub Pages で lab を公開する

このリポジトリには `.github/workflows/pages.yml` が入っています。`main` に push すると、`lab/` がサイトのトップに、`lite-web/`（lite のスマホ版）が `/lite/` に公開されます。

1. リポジトリが非公開（Private）なら、先に **Settings → General → Danger Zone → Change visibility** で公開（Public）にする（無料プランでは、非公開リポジトリから Pages を出せません）
2. GitHub のリポジトリで **Settings → Pages** を開く
3. **Build and deployment → Source** を **GitHub Actions** にする
4. **Actions** タブで（失敗していたら「Re-run all jobs」）「Deploy lab to GitHub Pages」が緑になれば完了。URL は `https://<あなたのID>.github.io/ironman-suit/`

## 2. lite を配る（ZIP）

タグを付けて push すると、`.github/workflows/release.yml` が `lite/` を ZIP にして Releases に置きます。

github.com の画面からでも作れます: リポジトリの **Releases → Draft a new release** で、タグに `v0.1.0`（`lite/manifest.json` の `version` に v を付けたもの）を新しく作って **Publish release**。数分後に ZIP が自動で添付されます。

コマンドで作る場合:

```bash
# lite/manifest.json の "version" を上げてから
git tag v0.1.0
git push origin v0.1.0
```

使う人は Releases から ZIP を取り、展開して `chrome://extensions` の「パッケージ化されていない拡張機能を読み込む」で入れます。

## 3. Chrome ウェブストアに出す（任意）

1. [Chrome Web Store デベロッパー ダッシュボード](https://chrome.google.com/webstore/devconsole) に登録（初回のみ登録料がかかります）
2. Releases の ZIP（`manifest.json` が ZIP の一番上にあるもの）をアップロード
3. 掲載情報: 説明、スクリーンショット（1280×800 か 640×400）、アイコン 128px（`lite/icons/icon128.png`）
4. **プライバシー** の欄: 単一用途の説明、各権限の理由（[PRIVACY.md](../PRIVACY.md) の表をそのまま使えます）、プライバシーポリシーの URL（GitHub 上の PRIVACY.md の URL）
5. 審査に出す

ストアに出す前に確認すること:

- **名前:** 「Iron Man」は Marvel の商標です。ストアでは名前に他社の商標が入っていると審査で止まることがあります。必要なら、ストア用の名前を別に考えてください（`manifest.json` の `name`）。
- **リモートコード:** lite は外部のスクリプトを読み込まず、すべて ZIP の中のコードで動きます（Manifest V3 の要件を満たします）。

## 4. 新しいバージョンを出す

1. 変更して、`node scripts/sync-shared.mjs`（API クライアントを直した場合）
2. `python3 tests/lab.e2e.py` と `python3 tests/lite.e2e.py` が通ることを確認（CI でも走ります）
3. `lite/manifest.json` の `version` を上げ、タグを付けて push
