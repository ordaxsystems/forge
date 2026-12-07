// Bounded async reads used by Forge Studio. A silent Host must not leave the
// shell permanently loading or prevent later refreshes.
export async function settleRead(promise, timeoutMs = 12_000) {
  const limit = Number.isFinite(timeoutMs) ? Math.max(1, Math.min(60_000, Math.trunc(timeoutMs))) : 12_000;
  let timer = null;
  try {
    return await Promise.race([
      Promise.resolve(promise),
      new Promise(resolve => {
        timer = setTimeout(() => resolve({__error: 'timeout'}), limit);
      })
    ]);
  } catch (error) {
    return {__error: error?.code || error?.message || 'error'};
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}
