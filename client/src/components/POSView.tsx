import { useState, useEffect, useCallback, type FormEvent } from 'react';
import { 
  CreditCard, DollarSign, ShoppingCart, Plus, 
  Trash2, ArrowUpRight, ArrowDownRight, CheckCircle2, 
  User
} from 'lucide-react';
import { api } from '../services/api';
import { APP_CONFIG } from '../config/brand';
import { canCloseCash } from '../config/permissions';
import { clearZeroForEditing, restoreNumericDefault } from '../utils/numericInput';
import type { InventoryItem, Tutor, CashMovement, UserRole } from '../types';

interface CartItem {
  inventory_id: number;
  item_name: string;
  quantity: number;
  unit_price: number;
}

export const POSView = ({ userRole }: { userRole: UserRole }) => {
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [tutors, setTutors] = useState<Tutor[]>([]);
  const [cashStatus, setCashStatus] = useState<{ balance: number; total_in: number; total_out: number; movements: CashMovement[] } | null>(null);

  // Cart state
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedTutorId, setSelectedTutorId] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<string>('EFECTIVO');
  const [selectedItemId, setSelectedItemId] = useState<number>(0);

  // Cash Movement Modal
  const [showCashModal, setShowCashModal] = useState(false);
  const [newMovement, setNewMovement] = useState({
    type: 'EGRESO_GASTO',
    amount: '0',
    description: '',
    payment_method: 'EFECTIVO',
  });

  const loadData = useCallback(async () => {
    try {
      const [inv, tuts, cash] = await Promise.all([
        api.getInventory(),
        api.getTutors(),
        api.getCashStatus(),
      ]);
      setInventory(inv);
      setTutors(tuts);
      setCashStatus(cash);
    } catch (e) {
      console.error(e);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddToCart = () => {
    if (!selectedItemId) return;
    const item = inventory.find(i => i.id === selectedItemId);
    if (!item) return;

    const existingIndex = cart.findIndex(c => c.inventory_id === item.id);
    if (existingIndex > -1) {
      const updated = [...cart];
      updated[existingIndex].quantity += 1;
      setCart(updated);
    } else {
      setCart([
        ...cart,
        {
          inventory_id: item.id,
          item_name: item.name,
          quantity: 1,
          unit_price: item.price,
        }
      ]);
    }
  };

  const handleUpdateQuantity = (index: number, delta: number) => {
    const updated = [...cart];
    updated[index].quantity += delta;
    if (updated[index].quantity <= 0) {
      updated.splice(index, 1);
    }
    setCart(updated);
  };

  const handleRemoveFromCart = (index: number) => {
    const updated = [...cart];
    updated.splice(index, 1);
    setCart(updated);
  };

  const cartTotal = cart.reduce((sum, item) => sum + (item.quantity * item.unit_price), 0);

  const handleProcessSale = async () => {
    if (cart.length === 0) {
      alert('Agrega al menos un ítem al comprobante de cobro.');
      return;
    }

    try {
      const res = await api.processSale({
        tutor_id: selectedTutorId > 0 ? selectedTutorId : undefined,
        items: cart,
        payment_method: paymentMethod,
      });

      alert(`¡Venta #${res.saleId} procesada con éxito por un total de ${APP_CONFIG.currencySymbol} ${res.total.toLocaleString('es-CL')}!`);
      setCart([]);
      setSelectedItemId(0);
      await loadData();
    } catch (err) {
      alert((err as Error).message);
    }
  };

  const handleCreateCashMovement = async (e: FormEvent) => {
    e.preventDefault();
    if (Number(newMovement.amount) <= 0) {
      alert('Ingresa un monto válido mayor a 0');
      return;
    }

    try {
      await api.addCashMovement({
        type: newMovement.type,
        amount: Number(newMovement.amount),
        description: newMovement.description,
        payment_method: newMovement.payment_method,
      });
      setShowCashModal(false);
      setNewMovement({
        type: 'EGRESO_GASTO',
        amount: '0',
        description: '',
        payment_method: 'EFECTIVO',
      });
      await loadData();
    } catch (err) {
      alert((err as Error).message);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-6 gap-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 flex items-center space-x-2">
            <span>Punto de Venta (POS) & Control de Caja (Wirevet)</span>
          </h1>
          <p className="text-sm text-slate-500">
            Cobro integrado de consultas médicas, vacunas y farmacia con actualización automática de stock y caja diaria.
          </p>
        </div>

        <div className="flex items-center space-x-3">
          <button
            onClick={() => setShowCashModal(true)}
            className="flex items-center space-x-2 bg-slate-800 hover:bg-slate-900 text-white px-4 py-2.5 rounded-xl text-sm font-semibold shadow-xs transition-colors"
          >
            <DollarSign className="w-4 h-4 text-vet-400" />
            <span>+ Movimiento de Caja</span>
          </button>
        </div>
      </div>

      {/* Cash Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Saldo en Caja Actual</span>
            <div className="text-2xl font-black text-vet-800 mt-1">
              {APP_CONFIG.currencySymbol} {(cashStatus?.balance || 0).toLocaleString('es-CL')}
            </div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-vet-100 text-vet-800 flex items-center justify-center font-bold">
            <DollarSign className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Ingresos Hoy</span>
            <div className="text-2xl font-black text-slate-800 mt-1 flex items-center space-x-1">
              <ArrowUpRight className="w-5 h-5 text-vet-600 inline" />
              <span>{APP_CONFIG.currencySymbol} {(cashStatus?.total_in || 0).toLocaleString('es-CL')}</span>
            </div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center font-bold">
            <CreditCard className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Egresos / Gastos</span>
            <div className="text-2xl font-black text-slate-800 mt-1 flex items-center space-x-1">
              <ArrowDownRight className="w-5 h-5 text-red-500 inline" />
              <span>{APP_CONFIG.currencySymbol} {(cashStatus?.total_out || 0).toLocaleString('es-CL')}</span>
            </div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-red-50 text-red-600 flex items-center justify-center font-bold">
            <DollarSign className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* POS Terminal Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Cart & Item Selection (8 cols) */}
        <div className="lg:col-span-8 space-y-4">
          {/* Item Selector Box */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
            <h3 className="font-bold text-slate-800 text-sm flex items-center space-x-2">
              <ShoppingCart className="w-4 h-4 text-vet-600" />
              <span>Agregar Producto o Servicio a la Boleta</span>
            </h3>

            <div className="flex flex-col sm:flex-row gap-3">
              <select
                value={selectedItemId}
                onChange={(e) => setSelectedItemId(Number(e.target.value))}
                className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm"
              >
                <option value={0}>-- Selecciona producto, medicamento o servicio --</option>
                {inventory.map(item => (
                  <option key={item.id} value={item.id}>
                    [{item.category}] {item.name} - {APP_CONFIG.currencySymbol} {item.price.toLocaleString('es-CL')} (Stock: {item.stock})
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleAddToCart}
                disabled={!selectedItemId}
                className="bg-vet-600 hover:bg-vet-700 disabled:opacity-50 text-white px-5 py-2 rounded-xl text-sm font-semibold transition-colors flex items-center justify-center space-x-1.5 shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>Agregar</span>
              </button>
            </div>
          </div>

          {/* Cart Items Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <span className="font-bold text-slate-800 text-sm">Detalle de la Venta</span>
              <span className="text-xs text-slate-500 font-medium">{cart.length} ítems en boleta</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-white border-b border-slate-100 text-slate-500 uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-2.5 px-4">Ítem / Servicio</th>
                    <th className="py-2.5 px-4 text-center">Cantidad</th>
                    <th className="py-2.5 px-4 text-right">Precio Unitario</th>
                    <th className="py-2.5 px-4 text-right">Subtotal</th>
                    <th className="py-2.5 px-4 text-center">Quitar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {cart.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-slate-400">
                        La boleta de cobro está vacía. Selecciona un producto o servicio arriba para comenzar.
                      </td>
                    </tr>
                  ) : (
                    cart.map((c, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-semibold text-slate-800">{c.item_name}</td>
                        <td className="py-3 px-4 text-center">
                          <div className="inline-flex items-center space-x-1.5">
                            <button
                              onClick={() => handleUpdateQuantity(idx, -1)}
                              className="w-6 h-6 bg-slate-100 hover:bg-slate-200 rounded text-slate-700 font-bold"
                            >
                              -
                            </button>
                            <span className="font-bold text-slate-800 px-1">{c.quantity}</span>
                            <button
                              onClick={() => handleUpdateQuantity(idx, 1)}
                              className="w-6 h-6 bg-slate-100 hover:bg-slate-200 rounded text-slate-700 font-bold"
                            >
                              +
                            </button>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-medium text-slate-600">
                          {APP_CONFIG.currencySymbol} {c.unit_price.toLocaleString('es-CL')}
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-slate-800 text-sm">
                          {APP_CONFIG.currencySymbol} {(c.quantity * c.unit_price).toLocaleString('es-CL')}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <button
                            onClick={() => handleRemoveFromCart(idx)}
                            className="text-slate-400 hover:text-red-600 p-1 rounded"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right Column: Checkout Summary (4 cols) */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
            <h3 className="font-bold text-slate-800 text-base border-b border-slate-100 pb-3">
              Resumen de Cobro
            </h3>

            {/* Tutor Selection */}
            <div>
              <label className="text-xs font-semibold text-slate-700 flex items-center space-x-1 mb-1">
                <User className="w-3.5 h-3.5 text-vet-600" />
                <span>Asignar a Tutor / Paciente</span>
              </label>
              <select
                value={selectedTutorId}
                onChange={(e) => setSelectedTutorId(Number(e.target.value))}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
              >
                <option value={0}>Cliente General / Venta Mostrador</option>
                {tutors.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.phone})
                  </option>
                ))}
              </select>
            </div>

            {/* Payment Method */}
            <div>
              <label className="text-xs font-semibold text-slate-700 mb-1.5 block">
                Medio de Pago
              </label>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {['EFECTIVO', 'TARJETA_DEBITO', 'TARJETA_CREDITO', 'TRANSFERENCIA'].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPaymentMethod(m)}
                    className={`py-2 px-2 rounded-xl font-semibold border text-[11px] transition-colors ${
                      paymentMethod === m
                        ? 'bg-vet-600 text-white border-vet-600 shadow-xs'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {m.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>

            {/* Total display */}
            <div className="pt-4 border-t border-slate-100 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Subtotal Neto</span>
                <span>{APP_CONFIG.currencySymbol} {Math.round(cartTotal * 0.81).toLocaleString('es-CL')}</span>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>IVA (19%)</span>
                <span>{APP_CONFIG.currencySymbol} {Math.round(cartTotal * 0.19).toLocaleString('es-CL')}</span>
              </div>
              <div className="flex items-center justify-between text-base font-extrabold text-slate-800 pt-2 border-t border-slate-100">
                <span>Total a Cobrar</span>
                <span className="text-xl text-vet-800 font-black">
                  {APP_CONFIG.currencySymbol} {cartTotal.toLocaleString('es-CL')}
                </span>
              </div>
            </div>

            {/* Finalize Button */}
            <button
              type="button"
              onClick={handleProcessSale}
              disabled={cart.length === 0}
              className="w-full bg-vet-600 hover:bg-vet-700 disabled:opacity-50 text-white py-3 rounded-xl font-bold text-sm shadow-md shadow-vet-600/20 transition-colors flex items-center justify-center space-x-2"
            >
              <CheckCircle2 className="w-5 h-5" />
              <span>Confirmar y Cobrar</span>
            </button>
          </div>
        </div>
      </div>

      {/* Modal: Movimiento de Caja */}
      {showCashModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-vet-100 my-8 overflow-hidden animate-in fade-in">
            <div className="bg-gradient-to-r from-vet-800 to-vet-600 px-6 py-4 flex items-center justify-between text-white">
              <h3 className="font-bold text-lg">Registrar Movimiento de Caja</h3>
              <button onClick={() => setShowCashModal(false)} className="text-white/80 hover:text-white text-sm font-semibold">
                Cerrar
              </button>
            </div>

            <form onSubmit={handleCreateCashMovement} className="p-6 space-y-4 text-xs">
              <div>
                <label className="font-semibold text-slate-700">Tipo de Movimiento *</label>
                <select
                  value={newMovement.type}
                  onChange={(e) => setNewMovement({ ...newMovement, type: e.target.value })}
                  className="w-full mt-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                >
                  {canCloseCash(userRole) && (
                    <option value="APERTURA">Apertura de Caja Inicial</option>
                  )}
                  <option value="INGRESO_EXTRA">Ingreso Extra / Sencillo</option>
                  <option value="EGRESO_GASTO">Egreso / Gasto Menor / Compra Insumos</option>
                  {canCloseCash(userRole) && (
                    <option value="CIERRE">Cierre de Caja Diario</option>
                  )}
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700">Monto ($) *</label>
                <input
                  type="number"
                  required
                  value={newMovement.amount}
                  onFocus={() => setNewMovement((current) => ({ ...current, amount: clearZeroForEditing(current.amount) }))}
                  onBlur={() => setNewMovement((current) => ({ ...current, amount: restoreNumericDefault(current.amount, '0') }))}
                  onChange={(e) => setNewMovement((current) => ({ ...current, amount: e.target.value }))}
                  className="w-full mt-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-bold text-vet-800"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700">Descripción / Justificación *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Compra de jeringas de urgencia / Apertura de caja turno mañana"
                  value={newMovement.description}
                  onChange={(e) => setNewMovement({ ...newMovement, description: e.target.value })}
                  className="w-full mt-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCashModal(false)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg text-sm font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="bg-vet-600 hover:bg-vet-700 text-white px-5 py-2.5 rounded-xl text-sm font-semibold shadow-md shadow-vet-600/20"
                >
                  Registrar en Caja
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
