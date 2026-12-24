.PHONY: run audio-report introduction-movie

# 依存関係と非公開音源をそろえてから開発サーバーを起動する。
# 起動中に private-assets.sha が変わったら、サーバーが音源を復元する
run: node_modules/.package-lock.json
	python3 tools/private-assets.py
	MELSLOT_AUDIO_PIN="$$(cat private-assets.sha)" npm run dev

introduction-movie: node_modules/.package-lock.json
	node tools/introduction/run.ts

audio-report: node_modules/.package-lock.json
	python3 tools/private-assets.py
	node tools/audio-report.ts

# package-lock.json が更新されたときだけ npm ci をやり直す
node_modules/.package-lock.json: package-lock.json
	npm ci
