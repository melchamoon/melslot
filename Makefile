.PHONY: run

# 依存関係を入れてから開発サーバーを起動する
run: node_modules/.package-lock.json
	npm run dev

# package-lock.json が更新されたときだけ npm ci をやり直す
node_modules/.package-lock.json: package-lock.json
	npm ci
