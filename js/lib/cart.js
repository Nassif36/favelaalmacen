export const MAX_QUANTITY = 500;

export function createCart({ storage, key, onError = (message, error) => console.warn(message, error) }) {
  const listeners = new Set();

  function load() {
    if (!storage) return [];
    try {
      const saved = storage.getItem(key);
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      if (parsed?.version !== 1 || !Array.isArray(parsed.items)) throw new Error('Formato de pedido inválido.');
      const ids = new Set();
      return parsed.items.map((item) => {
        if (!item || typeof item.id !== 'string' || !item.id || ids.has(item.id) ||
            !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > MAX_QUANTITY) {
          throw new Error('El pedido guardado contiene datos inválidos.');
        }
        ids.add(item.id);
        return { id: item.id, quantity: item.quantity };
      });
    } catch (error) {
      onError('No se pudo recuperar el pedido guardado en este navegador.', error);
      return [];
    }
  }

  let items = load();

  function notify() {
    listeners.forEach((listener) => listener());
  }

  function commit() {
    if (storage) {
      try {
        storage.setItem(key, JSON.stringify({ version: 1, items }));
      } catch (error) {
        onError('No se pudo guardar el pedido en este navegador.', error);
      }
    }
    notify();
  }

  function validateProduct(product) {
    if (!product || typeof product.id !== 'string' || !product.id) throw new Error('Producto inválido.');
  }

  const api = {
    get items() { return items.map((item) => ({ ...item })); },
    get count() { return items.length; },
    get totalUnits() { return items.reduce((total, item) => total + item.quantity, 0); },
    get(id) { const item = items.find((entry) => entry.id === id); return item ? { ...item } : null; },
    isEmpty() { return items.length === 0; },

    add(product, quantity = 1) {
      if (!Number.isSafeInteger(quantity) || quantity < 1) throw new Error('La cantidad debe ser un entero positivo.');
      validateProduct(product);
      const limit = MAX_QUANTITY;
      const current = items.find((item) => item.id === product.id);
      const requested = (current?.quantity ?? 0) + quantity;
      const next = Math.min(requested, limit);
      const changed = !current || current.quantity !== next;
      if (current) current.quantity = next;
      else items.push({ id: product.id, quantity: next });
      if (changed) commit();
      return { quantity: next, limited: requested > limit, limit };
    },

    setQuantity(product, quantity) {
      if (!Number.isSafeInteger(quantity) || quantity < 0) throw new Error('Ingresá una cantidad entera de unidades.');
      validateProduct(product);
      const limit = MAX_QUANTITY;
      if (quantity === 0) {
        api.remove(product.id);
        return { quantity: 0, limited: false, limit };
      }
      const item = items.find((entry) => entry.id === product.id);
      if (!item) throw new Error('El producto no está en el pedido.');
      const next = Math.min(quantity, limit);
      if (next !== item.quantity) {
        item.quantity = next;
        commit();
      }
      return { quantity: next, limited: quantity > limit, limit };
    },

    remove(id) {
      const next = items.filter((item) => item.id !== id);
      if (next.length !== items.length) {
        items = next;
        commit();
      }
    },

    clear() {
      if (items.length) {
        items = [];
        commit();
      }
    },

    syncWithCatalog(products) {
      const ids = new Set(products.map((product) => product.id));
      let removed = 0;
      items = items.filter((item) => {
        if (!ids.has(item.id)) {
          removed += 1;
          return false;
        }
        return true;
      });
      if (removed) commit();
      return { removed };
    },

    reload(products) {
      items = load();
      if (products) {
        const result = api.syncWithCatalog(products);
        if (!result.removed) notify();
        return result;
      }
      notify();
      return { removed: 0 };
    },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); }
  };

  return api;
}
