import { useState, useEffect, useCallback } from 'react';
import type { FormEvent } from 'react';
import { 
  Plus, Search, AlertTriangle, Barcode, Calendar
} from 'lucide-react';
import { api } from '../services/api';
import { APP_CONFIG } from '../config/brand';
import { canManageInventory } from '../config/permissions';
import { clearZeroForEditing, restoreNumericDefault } from '../utils/numericInput';
import type { InventoryItem, InventoryCategory, UserRole } from '../types';

export const InventoryView = ({ userRole }: { userRole: UserRole }) => {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [showModal, setShowModal] = useState(false);

  const [newItem, setNewItem] = useState({
    name: '',
    category: 'MEDICAMENTO' as InventoryCategory,
    sku_barcode: '',
    stock: '10',
    min_stock: '5',
    unit: 'unidad',
    price: '5000',
    cost: '2500',
    batch_number: '',
    expiry_date: '',
  });

  const loadInventory = useCallback(async () => {
    try {
      setLoading(true);
      const data = await api.getInventory();
      setItems(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  const handleStockAdjust = async (id: number, delta: number) => {
    try {
      const updated = await api.updateStock(id, delta);
      setItems(items.map(i => i.id === id ? updated : i));
    } catch (e) {
      alert((e as Error).message);
    }
  };

  const handleCreateItem = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const created = await api.createInventoryItem({
        ...newItem,
        stock: Number(newItem.stock),
        min_stock: Number(newItem.min_stock),
        price: Number(newItem.price),
        cost: Number(newItem.cost),
      });
      setItems([...items, created]);
      setShowModal(false);
      setNewItem({
        name: '',
        category: 'MEDICAMENTO',
        sku_barcode: '',
        stock: '10',
        min_stock: '5',
        unit: 'unidad',
        price: '5000',
        cost: '2500',
        batch_number: '',
        expiry_date: '',
      });
    } catch (err) {
      alert((err as Error).message);
    }
  };

  const filteredItems = items.filter(i => {
    const matchesSearch = 
      i.name.toLowerCase().includes(search.toLowerCase()) ||
      (i.sku_barcode && i.sku_barcode.includes(search)) ||
      (i.batch_number && i.batch_number.toLowerCase().includes(search.toLowerCase()));

    const matchesCategory = categoryFilter === 'ALL' || i.category === categoryFilter;
    return matchesSearch && matchesCategory;
  });

  const categories: Array<{ id: string; label: string }> = [
    { id: 'ALL', label: 'Todos' },
    { id: 'MEDICAMENTO', label: 'Medicamentos' },
    { id: 'VACUNA', label: 'Vacunas' },
    { id: 'INSUMO', label: 'Insumos Clínicos' },
    { id: 'ALIMENTO', label: 'Alimentos' },
    { id: 'SERVICIO', label: 'Servicios' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-6 gap-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 flex items-center space-x-2">
            <span>Inventario, Farmacia & Trazabilidad (GVET)</span>
          </h1>
          <p className="text-sm text-slate-500">
            Control de medicamentos por lote y caducidad, descuento automático de insumos y alertas de quiebre de stock.
          </p>
        </div>

        {canManageInventory(userRole) && (
          <button
            onClick={() => setShowModal(true)}
            className="flex items-center space-x-2 bg-vet-600 hover:bg-vet-700 text-white px-4 py-2.5 rounded-xl text-sm font-semibold shadow-md shadow-vet-600/20 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Nuevo Producto / Fármaco</span>
          </button>
        )}
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mt-6">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
          <input
            type="text"
            placeholder="Buscar por fármaco, lote o código de barras..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-vet-500/20 focus:border-vet-500 shadow-xs"
          />
        </div>

        <div className="flex items-center space-x-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
          {categories.map((c) => (
            <button
              key={c.id}
              onClick={() => setCategoryFilter(c.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                categoryFilter === c.id
                  ? 'bg-vet-600 text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden mt-6">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-3 px-4">Producto / Fármaco</th>
                <th className="py-3 px-4">Categoría</th>
                <th className="py-3 px-4">Código / Lote</th>
                <th className="py-3 px-4">Vencimiento</th>
                <th className="py-3 px-4 text-center">Stock Actual</th>
                <th className="py-3 px-4 text-right">Precio Venta</th>
                <th className="py-3 px-4 text-center">Ajuste Rápido</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-slate-400">
                    Cargando inventario...
                  </td>
                </tr>
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-slate-400">
                    No se encontraron productos en esta categoría
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const isLowStock = item.stock <= item.min_stock && item.category !== 'SERVICIO';
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-800 text-sm">{item.name}</div>
                        <div className="text-[11px] text-slate-500">Unidad: {item.unit}</div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-vet-50 text-vet-800 border border-vet-200">
                          {item.category}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center space-x-1 font-mono text-[11px] text-slate-600">
                          <Barcode className="w-3 h-3 text-slate-400" />
                          <span>{item.sku_barcode || 'S/N'}</span>
                        </div>
                        {item.batch_number && (
                          <div className="text-[10px] text-slate-400">
                            Lote: <span className="font-semibold text-slate-700">{item.batch_number}</span>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {item.expiry_date ? (
                          <span className="flex items-center space-x-1 text-slate-600 font-medium">
                            <Calendar className="w-3 h-3 text-slate-400" />
                            <span>{item.expiry_date}</span>
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="inline-flex items-center space-x-1.5">
                          <span className={`font-bold text-sm ${isLowStock ? 'text-red-600' : 'text-slate-800'}`}>
                            {item.stock} {item.unit}
                          </span>
                          {isLowStock && (
                            <span title="Stock crítico" className="text-red-500">
                              <AlertTriangle className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400">Mín: {item.min_stock}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-slate-800 text-sm">
                        {APP_CONFIG.currencySymbol} {item.price.toLocaleString('es-CL')}
                      </td>
                      <td className="py-3 px-4 text-center">
                        {canManageInventory(userRole) ? (
                          <div className="inline-flex items-center space-x-1">
                            <button
                              onClick={() => handleStockAdjust(item.id, -1)}
                              className="w-7 h-7 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg flex items-center justify-center font-bold text-xs transition-colors"
                              title="Restar 1"
                            >
                              -1
                            </button>
                            <button
                              onClick={() => handleStockAdjust(item.id, 1)}
                              className="w-7 h-7 bg-vet-50 hover:bg-vet-100 text-vet-800 rounded-lg flex items-center justify-center font-bold text-xs transition-colors"
                              title="Sumar 1"
                            >
                              +1
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">Solo lectura</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Nuevo Producto */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full border border-vet-100 my-8 overflow-hidden animate-in fade-in">
            <div className="bg-gradient-to-r from-vet-800 to-vet-600 px-6 py-4 flex items-center justify-between text-white">
              <h3 className="font-bold text-lg">Registrar Ítem de Inventario</h3>
              <button onClick={() => setShowModal(false)} className="text-white/80 hover:text-white text-sm font-semibold">
                Cerrar
              </button>
            </div>

            <form onSubmit={handleCreateItem} className="p-6 space-y-4 text-xs">
              <div>
                <label className="font-semibold text-slate-700">Nombre del Producto / Servicio *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Vacuna Puppy DP / Cefalexina 500mg / Consulta Médica"
                  value={newItem.name}
                  onChange={(e) => setNewItem({ ...newItem, name: e.target.value })}
                  className="w-full mt-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700">Categoría *</label>
                  <select
                    value={newItem.category}
                    onChange={(e) => setNewItem({ ...newItem, category: e.target.value as InventoryCategory })}
                    className="w-full mt-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                  >
                    <option value="MEDICAMENTO">Medicamento</option>
                    <option value="VACUNA">Vacuna</option>
                    <option value="INSUMO">Insumo Clínico</option>
                    <option value="ALIMENTO">Alimento</option>
                    <option value="SERVICIO">Servicio</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Código de Barras / SKU</label>
                  <input
                    type="text"
                    placeholder="780..."
                    value={newItem.sku_barcode}
                    onChange={(e) => setNewItem({ ...newItem, sku_barcode: e.target.value })}
                    className="w-full mt-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold text-slate-700">Stock Inicial</label>
                  <input
                    type="number"
                    value={newItem.stock}
                    onFocus={() => setNewItem((current) => ({ ...current, stock: clearZeroForEditing(current.stock) }))}
                    onBlur={() => setNewItem((current) => ({ ...current, stock: restoreNumericDefault(current.stock, '0') }))}
                    onChange={(e) => setNewItem((current) => ({ ...current, stock: e.target.value }))}
                    className="w-full mt-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-bold text-vet-800"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Stock Mínimo</label>
                  <input
                    type="number"
                    value={newItem.min_stock}
                    onFocus={() => setNewItem((current) => ({ ...current, min_stock: clearZeroForEditing(current.min_stock) }))}
                    onBlur={() => setNewItem((current) => ({ ...current, min_stock: restoreNumericDefault(current.min_stock, '0') }))}
                    onChange={(e) => setNewItem((current) => ({ ...current, min_stock: e.target.value }))}
                    className="w-full mt-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Unidad de medida</label>
                  <input
                    type="text"
                    placeholder="unidad, dosis, ml"
                    value={newItem.unit}
                    onChange={(e) => setNewItem({ ...newItem, unit: e.target.value })}
                    className="w-full mt-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700">Precio Venta al Público ($)</label>
                  <input
                    type="number"
                    required
                    value={newItem.price}
                    onFocus={() => setNewItem((current) => ({ ...current, price: clearZeroForEditing(current.price) }))}
                    onBlur={() => setNewItem((current) => ({ ...current, price: restoreNumericDefault(current.price, '0') }))}
                    onChange={(e) => setNewItem((current) => ({ ...current, price: e.target.value }))}
                    className="w-full mt-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Costo Unitario ($)</label>
                  <input
                    type="number"
                    value={newItem.cost}
                    onFocus={() => setNewItem((current) => ({ ...current, cost: clearZeroForEditing(current.cost) }))}
                    onBlur={() => setNewItem((current) => ({ ...current, cost: restoreNumericDefault(current.cost, '0') }))}
                    onChange={(e) => setNewItem((current) => ({ ...current, cost: e.target.value }))}
                    className="w-full mt-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700">Número de Lote</label>
                  <input
                    type="text"
                    placeholder="Ej. LOT-2026-X"
                    value={newItem.batch_number}
                    onChange={(e) => setNewItem({ ...newItem, batch_number: e.target.value })}
                    className="w-full mt-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Fecha de Vencimiento</label>
                  <input
                    type="date"
                    value={newItem.expiry_date}
                    onChange={(e) => setNewItem({ ...newItem, expiry_date: e.target.value })}
                    className="w-full mt-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg text-sm font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="bg-vet-600 hover:bg-vet-700 text-white px-5 py-2.5 rounded-xl text-sm font-semibold shadow-md shadow-vet-600/20"
                >
                  Guardar Ítem
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
