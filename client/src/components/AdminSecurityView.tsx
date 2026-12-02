import { useEffect, useState, type FormEvent } from 'react';
import {
  Shield, Users, Smartphone, FileText, Download,
  Plus, Ban, CheckCircle2, RefreshCw
} from 'lucide-react';
import { api } from '../services/api';
import { ROLE_LABELS, ROLE_BADGE_STYLES } from '../config/permissions';
import type { AuditLog, PairedDevice, UserProfile, UserRole } from '../types';

type AdminSection = 'users' | 'devices' | 'audit';

export const AdminSecurityView = () => {
  const [section, setSection] = useState<AdminSection>('users');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [devices, setDevices] = useState<PairedDevice[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // New user form
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<UserRole>('VET');

  const notify = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => setFeedback(null), 4000);
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const [u, d, a] = await Promise.all([
        api.getUsers(),
        api.getDevices(),
        api.getAuditLogs(),
      ]);
      setUsers(u);
      setDevices(d);
      setAuditLogs(a);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Error cargando datos de seguridad');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !username.trim()) return;
    try {
      const created = await api.createUser({ name: name.trim(), username: username.trim(), role });
      setUsers((prev) => [...prev, created]);
      setName('');
      setUsername('');
      notify('ok', `Usuario ${created.name} creado correctamente.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'No se pudo crear el usuario');
    }
  };

  const handleToggleUser = async (u: UserProfile) => {
    try {
      const updated = await api.updateUser(u.id, { active: u.active === 1 ? false : true });
      setUsers((prev) => prev.map((item) => (item.id === u.id ? updated : item)));
      notify('ok', `Estado de ${updated.name} actualizado.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'No se pudo actualizar usuario');
    }
  };

  const handleRoleChange = async (u: UserProfile, nextRole: UserRole) => {
    try {
      const updated = await api.updateUser(u.id, { role: nextRole });
      setUsers((prev) => prev.map((item) => (item.id === u.id ? updated : item)));
      notify('ok', `Rol de ${updated.name} cambiado a ${nextRole}.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Error al cambiar rol');
    }
  };

  const handleRevokeDevice = async (d: PairedDevice) => {
    try {
      await api.revokeDevice(d.id);
      setDevices((prev) => prev.map((item) => (item.id === d.id ? { ...item, revoked: 1 } : item)));
      notify('ok', `Dispositivo "${d.device_name}" revocado inmediatamente.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'No se pudo revocar el dispositivo');
    }
  };

  const handleBackup = async () => {
    try {
      await api.downloadBackup();
      notify('ok', 'Respaldo SQLite generado y descargado.');
      loadAll();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Error generando respaldo');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-vet-100 shadow-sm p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center space-x-3">
          <div className="w-11 h-11 rounded-xl bg-vet-100 text-vet-700 flex items-center justify-center">
            <Shield className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-800">Seguridad, Usuarios y Auditoría</h1>
            <p className="text-xs text-slate-500">
              Control de acceso RBAC, celulares vinculados por QR, trazabilidad y respaldo local
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={loadAll}
            disabled={loading}
            className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-medium"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>
          <button
            onClick={handleBackup}
            className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-lg bg-vet-600 hover:bg-vet-700 text-white text-xs font-semibold shadow-sm"
          >
            <Download className="w-4 h-4" />
            <span>Respaldo SQLite</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl text-xs font-medium border ${
            feedback.type === 'ok'
              ? 'bg-green-50 border-green-200 text-green-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex space-x-2 border-b border-slate-200 pb-2">
        <button
          onClick={() => setSection('users')}
          className={`flex items-center space-x-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            section === 'users' ? 'bg-vet-600 text-white' : 'text-slate-600 hover:bg-white'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Usuarios ({users.length})</span>
        </button>
        <button
          onClick={() => setSection('devices')}
          className={`flex items-center space-x-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            section === 'devices' ? 'bg-vet-600 text-white' : 'text-slate-600 hover:bg-white'
          }`}
        >
          <Smartphone className="w-4 h-4" />
          <span>Dispositivos QR ({devices.filter((d) => d.revoked === 0).length} activos)</span>
        </button>
        <button
          onClick={() => setSection('audit')}
          className={`flex items-center space-x-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            section === 'audit' ? 'bg-vet-600 text-white' : 'text-slate-600 hover:bg-white'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>Auditoría ({auditLogs.length})</span>
        </button>
      </div>

      {/* Users Section */}
      {section === 'users' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleCreateUser} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 h-fit">
            <h2 className="font-semibold text-slate-800 flex items-center space-x-2">
              <Plus className="w-4 h-4 text-vet-600" />
              <span>Nuevo Usuario</span>
            </h2>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Nombre completo</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Dra. Sofía Méndez"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-vet-500 focus:border-vet-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Usuario (identificador)</label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Ej. smendez"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-vet-500 focus:border-vet-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Rol y permisos</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:ring-2 focus:ring-vet-500 outline-none"
              >
                <option value="ADMIN">ADMIN — Acceso total</option>
                <option value="VET">VET — Médico Veterinario</option>
                <option value="TECH">TECH — Técnico / Ronda</option>
                <option value="RECEPTION">RECEPTION — Recepción / Caja</option>
              </select>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 bg-vet-600 hover:bg-vet-700 text-white text-sm font-semibold rounded-lg shadow-sm"
            >
              Crear Usuario
            </button>
          </form>

          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Personal</th>
                  <th className="px-4 py-3">Rol</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-800">{u.name}</div>
                      <div className="text-xs text-slate-500">@{u.username} · {ROLE_LABELS[u.role]}</div>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={u.role}
                        onChange={(e) => handleRoleChange(u, e.target.value as UserRole)}
                        className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${ROLE_BADGE_STYLES[u.role]}`}
                      >
                        <option value="ADMIN">ADMIN</option>
                        <option value="VET">VET</option>
                        <option value="TECH">TECH</option>
                        <option value="RECEPTION">RECEPTION</option>
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      {u.active === 1 ? (
                        <span className="inline-flex items-center space-x-1 text-xs font-medium text-vet-700 bg-vet-50 px-2 py-0.5 rounded-full">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Activo</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center space-x-1 text-xs font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                          <Ban className="w-3.5 h-3.5" />
                          <span>Inactivo</span>
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => handleToggleUser(u)}
                        className="text-xs font-medium px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700"
                      >
                        {u.active === 1 ? 'Desactivar' : 'Activar'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Devices Section */}
      {section === 'devices' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          {devices.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Aún no hay celulares vinculados mediante QR. Abre &ldquo;Conectar Celular&rdquo; para emparejar un dispositivo.
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Dispositivo</th>
                  <th className="px-4 py-3">Vinculado</th>
                  <th className="px-4 py-3">Última actividad</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {devices.map((d) => (
                  <tr key={d.id}>
                    <td className="px-4 py-3 font-medium text-slate-800">{d.device_name}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{new Date(d.paired_at).toLocaleString()}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{new Date(d.last_seen_at).toLocaleString()}</td>
                    <td className="px-4 py-3">
                      {d.revoked === 0 ? (
                        <span className="text-xs font-semibold text-vet-700 bg-vet-50 px-2.5 py-0.5 rounded-full">
                          Autorizado
                        </span>
                      ) : (
                        <span className="text-xs font-semibold text-red-700 bg-red-50 px-2.5 py-0.5 rounded-full">
                          Revocado
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {d.revoked === 0 && (
                        <button
                          onClick={() => handleRevokeDevice(d)}
                          className="inline-flex items-center space-x-1 text-xs font-semibold text-red-600 hover:text-red-700 px-3 py-1.5 rounded-lg border border-red-200 hover:bg-red-50"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>Revocar Acceso</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Audit Logs Section */}
      {section === 'audit' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Fecha / Hora</th>
                <th className="px-4 py-3">Usuario</th>
                <th className="px-4 py-3">Acción</th>
                <th className="px-4 py-3">Entidad</th>
                <th className="px-4 py-3">Detalle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">
                    {new Date(log.created_at).toLocaleString()}
                  </td>
                  <td className="px-4 py-2.5 font-medium text-slate-800 whitespace-nowrap">
                    {log.user_name || 'Sistema'} ({log.user_role || '-'})
                  </td>
                  <td className="px-4 py-2.5 font-mono text-vet-700 font-semibold whitespace-nowrap">
                    {log.action}
                  </td>
                  <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">
                    {log.entity || '-'} {log.entity_id ? `#${log.entity_id}` : ''}
                  </td>
                  <td className="px-4 py-2.5 text-slate-500 max-w-md truncate" title={log.details || ''}>
                    {log.details || '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
