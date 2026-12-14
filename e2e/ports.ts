const base = Number(process.env.E2E_PORT ?? 4373);
if (!Number.isInteger(base) || base < 1024 || base > 65534) {
  throw new Error(
    "E2E_PORT は 1024〜65534 の整数で指定してください: " + process.env.E2E_PORT,
  );
}

/** ローカル版（dist-local）を配信するポート。 */
export const localPort = base;
/** 本番版（dist）を配信するポート。 */
export const productionPort = base + 1;
export const localURL = `http://127.0.0.1:${localPort}/`;
export const productionURL = `http://127.0.0.1:${productionPort}/`;
