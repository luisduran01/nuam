import React, { useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  Lock,
  Plus,
  Search,
  Shield,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import type {
  AuthSession,
  MarketCode,
  NuamUser,
  RoleDefinition,
  UserRole,
} from '../types/nuam.ts';

interface UsersAdminViewProps {
  users: NuamUser[];
  roles: RoleDefinition[];
  loading?: boolean;
  currentUserId: string;
  permissions: AuthSession['permissions'];
  searchQuery: string;
  onCreateUser: (payload: {
    email: string;
    fullName: string;
    role: UserRole;
    market: MarketCode;
    password?: string;
  }) => Promise<void>;
  onUpdateUser: (
    id: string,
    payload: Partial<{
      fullName: string;
      role: UserRole;
      market: MarketCode;
      active: boolean;
      password?: string;
    }>
  ) => Promise<void>;
  onDeleteUser: (user: NuamUser) => Promise<void>;
}

export const UsersAdminView: React.FC<UsersAdminViewProps> = ({
  users,
  roles,
  loading = false,
  currentUserId,
  permissions,
  searchQuery,
  onCreateUser,
  onUpdateUser,
  onDeleteUser,
}) => {
  const [localSearch, setLocalSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<NuamUser | null>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('operador');
  const [market, setMarket] = useState<MarketCode>('CL');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const combinedSearch = (localSearch || searchQuery).trim().toLowerCase();

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
      if (combinedSearch) {
        return (
          u.fullName.toLowerCase().includes(combinedSearch) ||
          u.email.toLowerCase().includes(combinedSearch) ||
          u.market.toLowerCase().includes(combinedSearch)
        );
      }
      return true;
    });
  }, [users, roleFilter, combinedSearch]);

  const formatLastLogin = (iso: string | null) => {
    if (!iso) return 'Sin ingresos';
    try {
      return new Intl.DateTimeFormat('es-CL', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  const openCreateModal = () => {
    setEditingUser(null);
    setFullName('');
    setEmail('');
    setPassword('nuam2026!');
    setRole('operador');
    setMarket('CL');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (u: NuamUser) => {
    setEditingUser(u);
    setFullName(u.fullName);
    setEmail(u.email);
    setPassword('');
    setRole(u.role);
    setMarket(u.market);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      if (editingUser) {
        await onUpdateUser(editingUser.id, {
          fullName,
          role,
          market,
          ...(password.trim() ? { password: password.trim() } : {}),
        });
      } else {
        await onCreateUser({
          email,
          fullName,
          role,
          market,
          password: password.trim() || 'nuam2026!',
        });
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo guardar el usuario.');
    } finally {
      setSubmitting(false);
    }
  };

  const roleLabels: Record<UserRole, string> = {
    admin: 'Administrador',
    operador: 'Operador',
    consultor: 'Consultor',
    cliente: 'Cliente',
  };

  const showSkeleton = loading && users.length === 0;

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-6">
        {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <div className="text-xs font-semibold tracking-[0.04em] text-rosegold-600 dark:text-rosegold-300">
            Seguridad & Gobierno Corporativo
          </div>
          <h1 className="font-display text-2xl sm:text-[1.75rem] font-extrabold text-petrol-950 dark:text-white tracking-[-0.025em] leading-[1.15] mt-1">
            Administración de Usuarios y Roles
          </h1>
          <p className="text-sm text-slate-600 dark:text-diamond-100/80 mt-1 max-w-prose leading-relaxed">
            Control de acceso basado en roles (RBAC) en Django + Supabase PostgreSQL con tokens JWT
          </p>
        </div>

        {permissions.manageUsers ? (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-petrol-800 hover:bg-petrol-700 dark:bg-rosegold-300 dark:hover:bg-rosegold-400 active:scale-[0.98] transition-all text-white dark:text-petrol-950 text-xs font-semibold cursor-pointer whitespace-nowrap self-start sm:self-auto shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nuevo Usuario</span>
          </button>
        ) : (
          <div className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-diamond-200 dark:border-petrol-700 text-xs text-petrol-700 dark:text-diamond-200 shadow-xs">
            <Lock className="w-3.5 h-3.5 text-rosegold-600 dark:text-rosegold-300" />
            <span>Solo administradores pueden modificar roles y usuarios</span>
          </div>
        )}
      </div>

      {/* Role Matrix Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {roles.map((r, idx) => {
          const count = users.filter((u) => u.role === r.role).length;
          return (
            <motion.div
              key={r.role}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, delay: idx * 0.045, ease: [0.16, 1, 0.3, 1] }}
              whileHover={{ y: -2 }}
              className={`nuam-card-glow rounded-xl border p-5 shadow-xs transition-all duration-200 hover:shadow-md cursor-default ${
                r.role === 'admin'
                  ? 'border-rosegold-200/80 dark:border-petrol-800 bg-rosegold-50/45 dark:bg-petrol-900 hover:border-rosegold-300'
                  : r.role === 'operador'
                    ? 'border-diamond-200/80 dark:border-petrol-800 bg-diamond-50/45 dark:bg-petrol-900 hover:border-diamond-300'
                    : 'border-diamond-200/80 dark:border-petrol-800 bg-white dark:bg-petrol-900 hover:border-diamond-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Shield
                    className={`w-4 h-4 ${
                      r.role === 'admin'
                        ? 'text-rosegold-600 dark:text-rosegold-300'
                        : r.role === 'operador'
                          ? 'text-diamond-600 dark:text-diamond-300'
                          : 'text-emerald-600'
                    }`}
                  />
                  <h2 className="font-display text-sm font-bold text-petrol-950 dark:text-white tracking-[-0.01em]">
                    {r.label}
                  </h2>
                </div>
                <span className="font-mono tabular-nums text-xs font-semibold text-rosegold-600 dark:text-rosegold-300">
                  {count} cuentas
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-petrol-200/75 mt-2 leading-relaxed max-w-prose">
                {r.description}
              </p>
              <div className="mt-4 pt-3 border-t border-diamond-200/60 dark:border-petrol-800 grid grid-cols-2 gap-y-1.5 text-[11px]">
                <span className="flex items-center gap-1.5 text-petrol-900 dark:text-petrol-100">
                  {r.permissions.createQualification ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <X className="w-3.5 h-3.5 text-slate-400" />
                  )}
                  Calificaciones
                </span>
                <span className="flex items-center gap-1.5 text-petrol-900 dark:text-petrol-100">
                  {r.permissions.uploadDj1948 ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <X className="w-3.5 h-3.5 text-slate-400" />
                  )}
                  Carga DJ1948
                </span>
                <span className="flex items-center gap-1.5 text-petrol-900 dark:text-petrol-100">
                  {r.permissions.exportReports ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <X className="w-3.5 h-3.5 text-slate-400" />
                  )}
                  Reportes
                </span>
                <span className="flex items-center gap-1.5 text-petrol-900 dark:text-petrol-100">
                  {r.permissions.manageUsers ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <X className="w-3.5 h-3.5 text-slate-400" />
                  )}
                  Admin Usuarios
                </span>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Filters */}
      <div className="rounded-xl border border-diamond-200/80 dark:border-petrol-800/80 bg-white dark:bg-petrol-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-diamond-600 dark:text-diamond-300 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Buscar usuario por nombre, correo o plaza..."
            className="w-full h-10 pl-9 pr-3 rounded-lg border border-diamond-200 dark:border-petrol-700 bg-diamond-50/40 dark:bg-petrol-950 text-xs text-petrol-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-rosegold-400"
          />
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-diamond-50 dark:bg-petrol-950 border border-diamond-200/80 dark:border-petrol-800 self-start sm:self-auto overflow-x-auto max-w-full">
          {(['ALL', 'admin', 'operador', 'consultor', 'cliente'] as const).map((rf) => {
            const active = roleFilter === rf;
            return (
              <button
                key={rf}
                type="button"
                onClick={() => setRoleFilter(rf)}
                className={`relative px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  active
                    ? 'text-white dark:text-petrol-950'
                    : 'text-petrol-700 dark:text-diamond-300 hover:text-petrol-950 dark:hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="usersRoleFilter"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-md bg-petrol-800 dark:bg-rosegold-300 shadow-xs"
                  />
                )}
                <span className="relative z-10">{rf === 'ALL' ? 'Todos' : roleLabels[rf]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Users Table */}
      <div className="rounded-xl border border-diamond-200/80 dark:border-petrol-800/80 bg-white dark:bg-petrol-900 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-diamond-50/75 dark:bg-petrol-950/70 border-b border-diamond-200/70 dark:border-petrol-800 text-[11px] font-semibold tracking-wider text-petrol-700 dark:text-diamond-200">
                <th className="py-3 px-5">USUARIO</th>
                <th className="py-3 px-4">ROL ASIGNADO</th>
                <th className="py-3 px-4">PLAZA</th>
                <th className="py-3 px-4">ESTADO</th>
                <th className="py-3 px-4">ÚLTIMO ACCESO (24H)</th>
                <th className="py-3 px-5 text-right">ACCIONES</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-diamond-100/70 dark:divide-petrol-800 text-xs">
              {showSkeleton
                ? [0, 1, 2].map((idx) => (
                    <tr key={idx} className="animate-pulse">
                      <td className="py-4 px-5">
                        <div className="h-3.5 w-36 rounded bg-diamond-100 dark:bg-petrol-800" />
                        <div className="h-2.5 w-44 rounded bg-diamond-50 dark:bg-petrol-800/70 mt-1.5" />
                      </td>
                      <td className="py-4 px-4">
                        <div className="h-3.5 w-24 rounded bg-diamond-100 dark:bg-petrol-800" />
                      </td>
                      <td className="py-4 px-4">
                        <div className="h-3.5 w-16 rounded bg-diamond-100 dark:bg-petrol-800" />
                      </td>
                      <td className="py-4 px-4">
                        <div className="h-3.5 w-16 rounded bg-diamond-100 dark:bg-petrol-800" />
                      </td>
                      <td className="py-4 px-4">
                        <div className="h-3.5 w-32 rounded bg-diamond-100/80 dark:bg-petrol-800/70" />
                      </td>
                      <td className="py-4 px-5">
                        <div className="h-3.5 w-16 rounded bg-diamond-100/70 dark:bg-petrol-800/70 ml-auto" />
                      </td>
                    </tr>
                  ))
                : filteredUsers.map((u, idx) => (
                    <motion.tr
                      key={u.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.22,
                        delay: Math.min(idx * 0.03, 0.24),
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      className="hover:bg-diamond-50/55 dark:hover:bg-petrol-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-5">
                        <div className="font-semibold text-petrol-950 dark:text-white">{u.fullName}</div>
                        <div className="text-[11px] text-slate-500 dark:text-petrol-200/75 mt-0.5">
                          {u.email}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap font-medium text-petrol-900 dark:text-petrol-100">
                        {roleLabels[u.role]}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap font-mono text-rosegold-600 dark:text-rosegold-300">
                        {u.market}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`font-mono font-semibold ${
                            u.active
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {u.active ? 'ACTIVO' : 'INACTIVO'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-slate-500 dark:text-petrol-200/75 whitespace-nowrap">
                        {formatLastLogin(u.lastLoginAt)}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        {permissions.manageUsers ? (
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(u)}
                              title="Editar usuario y rol"
                              className="p-1.5 rounded-lg text-petrol-600 hover:text-petrol-900 hover:bg-rosegold-50 dark:text-diamond-200 dark:hover:bg-petrol-800 active:scale-[0.96] transition-all cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            {u.id !== currentUserId && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onUpdateUser(u.id, { active: !u.active })}
                                  title={u.active ? 'Desactivar cuenta' : 'Activar cuenta'}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-rosegold-600 hover:bg-rosegold-50 dark:hover:bg-petrol-800 active:scale-[0.96] transition-all cursor-pointer"
                                >
                                  {u.active ? (
                                    <UserX className="w-4 h-4" />
                                  ) : (
                                    <UserCheck className="w-4 h-4" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteUser(u)}
                                  title="Eliminar usuario"
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 active:scale-[0.96] transition-all cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    </motion.tr>
                  ))}
              {!showSkeleton && filteredUsers.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-slate-500 dark:text-petrol-200/75">
                    No se encontraron usuarios para los filtros seleccionados.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit User Modal */}
      <AnimatePresence>
        {modalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setModalOpen(false)}
            className="fixed inset-0 z-50 bg-petrol-950/60 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-xl bg-white dark:bg-petrol-900 border border-diamond-200/80 dark:border-petrol-800 p-6 shadow-xl"
            >
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-diamond-100 dark:border-petrol-800">
              <h3 className="font-display font-bold text-base text-petrol-950 dark:text-white tracking-[-0.015em]">
                {editingUser ? 'Editar Usuario y Rol' : 'Registrar Nuevo Usuario Corporativo'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:bg-diamond-50 dark:hover:bg-petrol-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="mb-3 p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-petrol-900 dark:text-petrol-100 mb-1">
                  Nombre Completo
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-diamond-200 dark:border-petrol-700 bg-diamond-50/40 dark:bg-petrol-950 text-xs text-petrol-950 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-petrol-900 dark:text-petrol-100 mb-1">
                  Correo Institucional
                </label>
                <input
                  type="email"
                  required
                  disabled={Boolean(editingUser)}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-diamond-200 dark:border-petrol-700 bg-diamond-50/40 dark:bg-petrol-950 text-xs text-petrol-950 dark:text-white disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-petrol-900 dark:text-petrol-100 mb-1">
                  {editingUser ? 'Nueva Contraseña (opcional)' : 'Contraseña Inicial'}
                </label>
                <input
                  type="password"
                  required={!editingUser}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={editingUser ? 'Dejar vacío para mantener actual' : 'Mínimo 6 caracteres'}
                  className="w-full h-10 px-3 rounded-lg border border-diamond-200 dark:border-petrol-700 bg-diamond-50/40 dark:bg-petrol-950 text-xs text-petrol-950 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-petrol-900 dark:text-petrol-100 mb-1">
                    Rol RBAC
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    className="w-full h-10 px-3 rounded-lg border border-diamond-200 dark:border-petrol-700 bg-diamond-50/40 dark:bg-petrol-950 text-xs text-petrol-950 dark:text-white"
                  >
                    <option value="admin">Administrador</option>
                    <option value="operador">Operador</option>
                    <option value="consultor">Consultor</option>
                    <option value="cliente">Cliente</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-petrol-900 dark:text-petrol-100 mb-1">
                    Plaza Regional
                  </label>
                  <select
                    value={market}
                    onChange={(e) => setMarket(e.target.value as MarketCode)}
                    className="w-full h-10 px-3 rounded-lg border border-diamond-200 dark:border-petrol-700 bg-diamond-50/40 dark:bg-petrol-950 text-xs text-petrol-950 dark:text-white"
                  >
                    <option value="REGIONAL">REGIONAL</option>
                    <option value="CL">CL (Santiago)</option>
                    <option value="PE">PE (Lima)</option>
                    <option value="CO">CO (Colombia)</option>
                  </select>
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-diamond-200 dark:border-petrol-700 text-xs font-medium text-petrol-800 dark:text-petrol-200 active:scale-[0.98] transition-all cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-petrol-800 hover:bg-petrol-700 dark:bg-rosegold-300 dark:hover:bg-rosegold-400 active:scale-[0.98] transition-all text-white dark:text-petrol-950 text-xs font-semibold cursor-pointer"
                >
                  {submitting ? 'Guardando...' : editingUser ? 'Guardar Cambios' : 'Crear Usuario'}
                </button>
              </div>
            </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      </div>
    </MotionConfig>
  );
};
