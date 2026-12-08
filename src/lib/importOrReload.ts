// Carga diferida de una página que sobrevive a un deploy.
//
// Cada deploy cambia el nombre de los archivos de las páginas. Si el visitante
// tenía el sitio abierto desde antes (pestaña del celular, navegador de
// Instagram), al tocar un link busca el archivo viejo, que ya no existe, y la
// página no carga. En ese caso recargamos el sitio una vez: baja la versión
// nueva y la navegación sigue. Si vuelve a fallar enseguida, el error es otro
// y se muestra (el ErrorBoundary), sin recargar en bucle.

const KEY = 'ezyhome:recarga-por-version';
const MIN_MS_BETWEEN_RELOADS = 10_000;

export interface ReloadDeps {
  storage: Pick<Storage, 'getItem' | 'setItem'>;
  reload: () => void;
  now: () => number;
}

const browserDeps = (): ReloadDeps => ({
  storage: window.sessionStorage,
  reload: () => window.location.reload(),
  now: () => Date.now(),
});

const reloadedRecently = (deps: ReloadDeps): boolean => {
  const last = Number(deps.storage.getItem(KEY));
  return Number.isFinite(last) && last > 0 && deps.now() - last < MIN_MS_BETWEEN_RELOADS;
};

/** Ejecuta `load`; si falla, recarga el sitio una vez en vez de mostrar el error. */
export const importOrReload = async <T>(
  load: () => Promise<T>,
  deps: ReloadDeps = browserDeps(),
): Promise<T> => {
  try {
    return await load();
  } catch (error) {
    try {
      if (reloadedRecently(deps)) throw error;
      deps.storage.setItem(KEY, String(deps.now()));
    } catch {
      throw error;
    }
    deps.reload();
    // La recarga reemplaza la página: mientras tanto queda el "Cargando…".
    return new Promise<T>(() => undefined);
  }
};
