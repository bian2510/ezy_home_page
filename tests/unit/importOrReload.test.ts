import { describe, expect, it, vi } from 'vitest';
import { importOrReload, type ReloadDeps } from '@/lib/importOrReload';

const KEY = 'ezyhome:recarga-por-version';

const buildDeps = (overrides: Partial<ReloadDeps> = {}): ReloadDeps => {
  const store = new Map<string, string>();
  return {
    storage: {
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => void store.set(k, v),
    },
    reload: vi.fn(),
    now: () => 100_000,
    ...overrides,
  };
};

const pending = async (promise: Promise<unknown>): Promise<boolean> => {
  const marker = Symbol('pending');
  const result = await Promise.race([promise, new Promise((r) => setTimeout(() => r(marker), 0))]);
  return result === marker;
};

describe('importOrReload', () => {
  it('devuelve la página cuando el archivo carga', async () => {
    const deps = buildDeps();
    await expect(importOrReload(() => Promise.resolve('pagina'), deps)).resolves.toBe('pagina');
    expect(deps.reload).not.toHaveBeenCalled();
  });

  it('recarga el sitio una vez si el archivo de la página ya no existe (versión vieja)', async () => {
    const deps = buildDeps();
    const result = importOrReload(
      () => Promise.reject(new TypeError('Failed to fetch dynamically imported module')),
      deps,
    );

    expect(await pending(result)).toBe(true);
    expect(deps.reload).toHaveBeenCalledTimes(1);
    expect(deps.storage.getItem(KEY)).toBe('100000');
  });

  it('si ya recargó hace poco, muestra el error en vez de recargar en bucle', async () => {
    const deps = buildDeps({ now: () => 105_000 });
    deps.storage.setItem(KEY, '100000');
    const error = new TypeError('Failed to fetch dynamically imported module');

    await expect(importOrReload(() => Promise.reject(error), deps)).rejects.toBe(error);
    expect(deps.reload).not.toHaveBeenCalled();
  });

  it('vuelve a recargar si la recarga anterior fue hace más de 10 segundos', async () => {
    const deps = buildDeps({ now: () => 111_000 });
    deps.storage.setItem(KEY, '100000');

    const result = importOrReload(() => Promise.reject(new Error('chunk')), deps);

    expect(await pending(result)).toBe(true);
    expect(deps.reload).toHaveBeenCalledTimes(1);
  });

  it('sin poder guardar la marca (navegador privado), muestra el error y no recarga', async () => {
    const deps = buildDeps({
      storage: {
        getItem: () => null,
        setItem: () => {
          throw new Error('QuotaExceededError');
        },
      },
    });
    const error = new Error('chunk');

    await expect(importOrReload(() => Promise.reject(error), deps)).rejects.toBe(error);
    expect(deps.reload).not.toHaveBeenCalled();
  });
});
