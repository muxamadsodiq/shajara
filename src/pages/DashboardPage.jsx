import { useEffect, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow
} from '@xyflow/react';
import dayjs from 'dayjs';
import {
  Bell,
  CalendarDays,
  Camera,
  Check,
  ChevronRight,
  Edit3,
  History,
  LoaderCircle,
  LogOut,
  MailPlus,
  MessageSquare,
  Plus,
  Save,
  Send,
  Sparkles,
  Trash2,
  UserRound,
  UsersRound,
  X
} from 'lucide-react';
import AvatarBadge from '../components/AvatarBadge.jsx';
import FamilyNode from '../components/FamilyNode.jsx';
import Modal from '../components/Modal.jsx';
import { apiRequest } from '../lib/api.js';
import { buildFlowGraph } from '../lib/layout.js';

const nodeTypes = {
  familyMember: FamilyNode
};

const relationLabels = {
  father: "Otamni qo'sh",
  mother: "Onamni qo'sh",
  son: "O'g'il qo'sh",
  daughter: "Qiz qo'sh"
};

const relationDescriptions = {
  father: 'Tanlangan tugun uchun ota sifatida qo‘shiladi.',
  mother: 'Tanlangan tugun uchun ona sifatida qo‘shiladi.',
  son: 'Tanlangan tugun uchun o‘g‘il sifatida qo‘shiladi.',
  daughter: 'Tanlangan tugun uchun qiz sifatida qo‘shiladi.'
};

const selectedPersonRelationLabels = {
  father: 'Otasi',
  mother: 'Onasi',
  son: "O'g'li",
  daughter: 'Qizi'
};

function getRelationPreview(selectedNode, relationType) {
  if (!selectedNode) {
    return 'Avval daraxtdan odamni tanlang.';
  }

  return `${selectedNode.first_name} ${selectedNode.last_name} uchun ${selectedPersonRelationLabels[relationType].toLowerCase()} sifatida ulanadi.`;
}

function SectionTitle({ icon: Icon, title, action }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <div className="rounded-2xl bg-teal-500/10 p-2 text-teal-700">
          <Icon size={16} />
        </div>
        <h3 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-700">
          {title}
        </h3>
      </div>
      {action}
    </div>
  );
}

function EmptyState({ text }) {
  return (
    <div className="rounded-3xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-5 text-sm leading-6 text-slate-500">
      {text}
    </div>
  );
}

function InvitationCard({ invitation, type = 'incoming', onAccept, onReject }) {
  return (
    <div className="rounded-3xl border border-slate-200 bg-white/70 p-4">
      <p className="text-sm font-semibold text-slate-900">
        {invitation.anchor_first_name} {invitation.anchor_last_name}
      </p>
      <p className="mt-1 text-sm leading-6 text-slate-500">
        {type === 'incoming'
          ? `${invitation.from_first_name} ${invitation.from_last_name} sizni "${relationLabels[invitation.relation_type]}" yo‘nalishida ulamoqchi.`
          : `${invitation.to_unique_id} ID uchun "${relationLabels[invitation.relation_type]}" taklifi yuborilgan.`}
      </p>
      <p className="mt-2 text-xs text-slate-400">
        {dayjs(invitation.created_at).format('DD.MM.YYYY HH:mm')}
      </p>
      {type === 'incoming' ? (
        <div className="mt-4 flex gap-2">
          <button className="btn-primary flex-1" onClick={() => onAccept(invitation.id)} type="button">
            <Check size={15} />
            Qabul qilish
          </button>
          <button className="btn-secondary flex-1" onClick={() => onReject(invitation.id)} type="button">
            <X size={15} />
            Rad etish
          </button>
        </div>
      ) : (
        <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-700">
          <Sparkles size={14} />
          Pending
        </div>
      )}
    </div>
  );
}

function formatArchiveState(state) {
  if (!state) {
    return [];
  }

  const source = state.node || state.user || state;
  const items = [];

  if (source.first_name || source.last_name) {
    items.push(`${source.first_name || ''} ${source.last_name || ''}`.trim());
  }

  if (source.birth_year) {
    items.push(`T.y: ${source.birth_year}`);
  }

  if (source.notes !== undefined) {
    items.push(source.notes ? `Izoh: ${source.notes}` : 'Izoh bo‘shatilgan');
  }

  if (source.avatar_url !== undefined) {
    items.push(source.avatar_url ? 'Rasm bor' : 'Rasm olib tashlangan');
  }

  if (source.content) {
    items.push(`Comment: ${source.content}`);
  }

  if (state.to_unique_id) {
    items.push(`ID: ${state.to_unique_id}`);
  }

  if (state.relation_type) {
    items.push(`Aloqa: ${relationLabels[state.relation_type] || state.relation_type}`);
  }

  return items.slice(0, 4);
}

function ArchiveList({ entries, emptyText = 'Arxiv yozuvlari hozircha yo‘q.' }) {
  if (!entries?.length) {
    return <EmptyState text={emptyText} />;
  }

  return (
    <div className="space-y-3">
      {entries.map((entry) => (
        <div className="rounded-3xl border border-slate-200 bg-white/75 p-4" key={entry.id}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-slate-900">{entry.summary}</p>
              <p className="mt-1 text-xs text-slate-400">
                {dayjs(entry.created_at).format('DD.MM.YYYY HH:mm')}
                {entry.actor_first_name
                  ? ` • ${entry.actor_first_name} ${entry.actor_last_name || ''}`
                  : ''}
              </p>
            </div>
            <div className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
              {entry.entity_type}
            </div>
          </div>

          {entry.before_state ? (
            <div className="mt-3 rounded-2xl bg-amber-50 px-3 py-3 text-xs text-amber-800">
              <p className="font-semibold uppercase tracking-[0.18em]">Eski holat</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {formatArchiveState(entry.before_state).map((item) => (
                  <span className="rounded-full bg-white px-2.5 py-1" key={item}>
                    {item}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {entry.after_state ? (
            <div className="mt-3 rounded-2xl bg-emerald-50 px-3 py-3 text-xs text-emerald-800">
              <p className="font-semibold uppercase tracking-[0.18em]">Yangi holat</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {formatArchiveState(entry.after_state).map((item) => (
                  <span className="rounded-full bg-white px-2.5 py-1" key={item}>
                    {item}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}

function AddRelativeModal({
  open,
  onClose,
  onSubmit,
  selectedNode,
  initialRelation = 'father'
}) {
  const [mode, setMode] = useState('manual');
  const [relationType, setRelationType] = useState('father');
  const [manualForm, setManualForm] = useState({
    first_name: '',
    last_name: '',
    birth_year: '',
    notes: ''
  });
  const [inviteId, setInviteId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) {
      setMode('manual');
      setRelationType(initialRelation);
      setManualForm({
        first_name: '',
        last_name: '',
        birth_year: '',
        notes: ''
      });
      setInviteId('');
      setError('');
      setLoading(false);
    }
  }, [initialRelation, open]);

  async function handleSubmit(event) {
    event.preventDefault();
    setLoading(true);
    setError('');

    try {
      await onSubmit({
        mode,
        relation_type: relationType,
        manual: manualForm,
        to_unique_id: inviteId
      });
      onClose();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Oila a’zosini qo‘shish">
      <div className="space-y-5">
        <div className="rounded-3xl bg-teal-500/8 p-4 text-sm leading-6 text-slate-600">
          <span className="font-semibold text-slate-900">
            Tanlangan tugun:
          </span>{' '}
          {selectedNode
            ? `${selectedNode.first_name} ${selectedNode.last_name}`
            : 'Tugun tanlanmagan'}
        </div>

        <div className="rounded-3xl border border-cyan-100 bg-cyan-50/80 px-4 py-3 text-sm text-cyan-800">
          {getRelationPreview(selectedNode, relationType)}
        </div>

        <div className="rounded-2xl bg-slate-100 p-1">
          <div className="grid grid-cols-2 gap-1">
            <button
              className={`tab-button ${mode === 'manual' ? 'tab-button-active' : ''}`}
              onClick={() => setMode('manual')}
              type="button"
            >
              Oddiy tugun
            </button>
            <button
              className={`tab-button ${mode === 'invite' ? 'tab-button-active' : ''}`}
              onClick={() => setMode('invite')}
              type="button"
            >
              ID orqali ulash
            </button>
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          {Object.entries(relationLabels).map(([key, label]) => (
            <button
              className={`choice-button ${relationType === key ? 'choice-button-active' : ''}`}
              key={key}
              onClick={() => setRelationType(key)}
              type="button"
            >
              <span>{label}</span>
              <span className="mt-1 text-xs font-normal text-slate-500">
                {relationDescriptions[key]}
              </span>
            </button>
          ))}
        </div>

        {error ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        ) : null}

        <form className="space-y-4" onSubmit={handleSubmit}>
          {mode === 'manual' ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="field">
                  <span>Ism</span>
                  <div className="input-shell">
                    <UserRound size={16} />
                    <input
                      onChange={(event) =>
                        setManualForm((current) => ({
                          ...current,
                          first_name: event.target.value
                        }))
                      }
                      required
                      value={manualForm.first_name}
                    />
                  </div>
                </label>
                <label className="field">
                  <span>Familiya</span>
                  <div className="input-shell">
                    <UserRound size={16} />
                    <input
                      onChange={(event) =>
                        setManualForm((current) => ({
                          ...current,
                          last_name: event.target.value
                        }))
                      }
                      required
                      value={manualForm.last_name}
                    />
                  </div>
                </label>
              </div>
              <label className="field">
                <span>Tug‘ilgan yil</span>
                <div className="input-shell">
                  <CalendarDays size={16} />
                  <input
                    onChange={(event) =>
                      setManualForm((current) => ({
                        ...current,
                        birth_year: event.target.value
                      }))
                    }
                    placeholder="Masalan, 1988"
                    type="number"
                    value={manualForm.birth_year}
                  />
                </div>
              </label>
              <label className="field">
                <span>Qisqacha ma’lumot</span>
                <textarea
                  className="textarea-shell"
                  onChange={(event) =>
                    setManualForm((current) => ({
                      ...current,
                      notes: event.target.value
                    }))
                  }
                  placeholder="Hayoti yoki eslatma haqida qisqa yozuv"
                  rows={4}
                  value={manualForm.notes}
                />
              </label>
            </>
          ) : (
            <label className="field">
              <span>Taklif qilinadigan UNIQUE ID</span>
              <div className="input-shell">
                <MailPlus size={16} />
                <input
                  onChange={(event) => setInviteId(event.target.value.toLowerCase())}
                  placeholder="aa000001"
                  required
                  value={inviteId}
                />
              </div>
            </label>
          )}

          <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
            <button className="btn-secondary" onClick={onClose} type="button">
              Bekor qilish
            </button>
            <button className="btn-primary" disabled={loading} type="submit">
              {loading ? 'Saqlanmoqda...' : mode === 'manual' ? 'Qo‘shish' : 'Taklif yuborish'}
              <ChevronRight size={16} />
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
}

function ProfileModal({ open, onClose, token, user, onUserUpdate, onProfileSaved }) {
  const [form, setForm] = useState({
    first_name: '',
    last_name: '',
    birth_year: ''
  });
  const [avatarFile, setAvatarFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (user) {
      setForm({
        first_name: user.first_name || '',
        last_name: user.last_name || '',
        birth_year: user.birth_year || ''
      });
    }

    if (!open) {
      setAvatarFile(null);
      setError('');
      setSaving(false);
    }
  }, [open, user]);

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError('');

    try {
      const profileData = await apiRequest('/api/profile', {
        method: 'PUT',
        token,
        body: form
      });
      onUserUpdate(profileData.user);

      if (avatarFile) {
        const avatarForm = new FormData();
        avatarForm.append('avatar', avatarFile);
        const avatarData = await apiRequest('/api/profile/avatar', {
          method: 'POST',
          token,
          body: avatarForm
        });
        onUserUpdate(avatarData.user);
      }

      await onProfileSaved();
      onClose();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleAvatarRemove() {
    setSaving(true);
    setError('');

    try {
      const data = await apiRequest('/api/profile/avatar', {
        method: 'DELETE',
        token
      });
      onUserUpdate(data.user);
      setAvatarFile(null);
      await onProfileSaved();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Profil sozlamalari">
      <form className="space-y-4" onSubmit={handleSubmit}>
        <div className="rounded-3xl bg-gradient-to-r from-teal-500/10 to-cyan-500/10 p-4">
          <div className="flex items-center gap-4">
            <AvatarBadge
              avatarUrl={user?.avatar_url}
              firstName={user?.first_name}
              lastName={user?.last_name}
              size="lg"
            />
            <div>
              <p className="text-lg font-semibold text-slate-950">
                {user?.first_name} {user?.last_name}
              </p>
              <p className="mt-1 text-sm text-slate-500">{user?.email}</p>
              <p className="mt-1 inline-flex rounded-full bg-white px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-teal-700">
                {user?.unique_family_id}
              </p>
            </div>
          </div>
        </div>

        {error ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="field">
            <span>Ism</span>
            <div className="input-shell">
              <UserRound size={16} />
              <input
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    first_name: event.target.value
                  }))
                }
                required
                value={form.first_name}
              />
            </div>
          </label>
          <label className="field">
            <span>Familiya</span>
            <div className="input-shell">
              <UserRound size={16} />
              <input
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    last_name: event.target.value
                  }))
                }
                required
                value={form.last_name}
              />
            </div>
          </label>
        </div>

        <label className="field">
          <span>Tug‘ilgan yil</span>
          <div className="input-shell">
            <CalendarDays size={16} />
            <input
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  birth_year: event.target.value
                }))
              }
              placeholder="Masalan, 1998"
              type="number"
              value={form.birth_year}
            />
          </div>
        </label>

        <label className="field">
          <span>Profil rasmi</span>
          <div className="rounded-3xl border border-dashed border-slate-300 bg-slate-50 px-4 py-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3 text-sm text-slate-500">
                <Camera size={18} />
                PNG, JPG yoki WEBP. Maksimal 5MB.
              </div>
              <input onChange={(event) => setAvatarFile(event.target.files?.[0] || null)} type="file" />
            </div>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
              {user?.avatar_url ? (
                <button className="btn-secondary" disabled={saving} onClick={handleAvatarRemove} type="button">
                  <Trash2 size={16} />
                  Rasmni olib tashlash
                </button>
              ) : null}
            </div>
          </div>
        </label>

        <div className="flex justify-end">
          <button className="btn-primary" disabled={saving} type="submit">
            {saving ? 'Saqlanmoqda...' : 'Profilni saqlash'}
            <Save size={16} />
          </button>
        </div>
      </form>
    </Modal>
  );
}

function OnboardingModal({ open, onClose, onPick }) {
  return (
    <Modal open={open} onClose={onClose} title="Shajarani boshlash">
      <div className="space-y-5">
        <p className="text-sm leading-7 text-slate-600">
          Hozircha daraxtda faqat siz turibsiz. Avval ota-onangizdan birini
          qo‘shib boshlasangiz, shajara tezroq shakllanadi.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <button className="choice-button choice-button-active" onClick={() => onPick('father')} type="button">
            Otamni qo‘shish
          </button>
          <button className="choice-button choice-button-active" onClick={() => onPick('mother')} type="button">
            Onamni qo‘shish
          </button>
        </div>
        <div className="flex justify-end">
          <button className="btn-secondary" onClick={onClose} type="button">
            Keyinroq
          </button>
        </div>
      </div>
    </Modal>
  );
}

export default function DashboardPage({ token, user, onLogout, onUserUpdate }) {
  const [tree, setTree] = useState(null);
  const [treeLoading, setTreeLoading] = useState(true);
  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [selectedNode, setSelectedNode] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [flash, setFlash] = useState(null);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [preferredRelation, setPreferredRelation] = useState('father');
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [nodeForm, setNodeForm] = useState({
    first_name: '',
    last_name: '',
    birth_year: '',
    notes: ''
  });
  const [nodeAvatarFile, setNodeAvatarFile] = useState(null);
  const [savingNode, setSavingNode] = useState(false);
  const [commentDraft, setCommentDraft] = useState('');
  const [editingCommentId, setEditingCommentId] = useState(null);
  const [editingCommentContent, setEditingCommentContent] = useState('');

  useEffect(() => {
    loadTree();
  }, []);

  useEffect(() => {
    if (!tree) {
      return;
    }

    const selectedExists = tree.nodes.some((node) => node.id === selectedNodeId);

    if (!selectedNodeId || !selectedExists) {
      setSelectedNodeId(tree.currentUserNodeId || tree.nodes[0]?.id || null);
    }

    const onboardingKey = `shajara-onboarding-${user.id}`;

    if (tree.nodes.length === 1 && !localStorage.getItem(onboardingKey)) {
      setOnboardingOpen(true);
    }
  }, [tree, selectedNodeId, user.id]);

  useEffect(() => {
    if (!selectedNodeId) {
      setSelectedNode(null);
      return;
    }

    loadNode(selectedNodeId);
  }, [selectedNodeId]);

  useEffect(() => {
    if (!selectedNode) {
      return;
    }

    setNodeForm({
      first_name: selectedNode.first_name || '',
      last_name: selectedNode.last_name || '',
      birth_year: selectedNode.birth_year || '',
      notes: selectedNode.notes || ''
    });
    setNodeAvatarFile(null);
    setCommentDraft('');
    setEditingCommentId(null);
    setEditingCommentContent('');
  }, [selectedNode?.id]);

  async function loadTree() {
    setTreeLoading(true);

    try {
      const data = await apiRequest('/api/tree', { token });
      setTree(data);
    } catch (error) {
      setFlash({ type: 'error', text: error.message });
    } finally {
      setTreeLoading(false);
    }
  }

  async function loadNode(nodeId) {
    setDetailLoading(true);

    try {
      const data = await apiRequest(`/api/nodes/${nodeId}`, { token });
      setSelectedNode(data.node);
    } catch (error) {
      setFlash({ type: 'error', text: error.message });
    } finally {
      setDetailLoading(false);
    }
  }

  function showSuccess(text) {
    setFlash({ type: 'success', text });
  }

  function openAddRelative(relationType = 'father') {
    setPreferredRelation(relationType);
    setAddModalOpen(true);
  }

  async function handleAddRelative(payload) {
    if (!selectedNodeId) {
      throw new Error('Avval tugun tanlang.');
    }

    if (payload.mode === 'manual') {
      const data = await apiRequest('/api/nodes/manual', {
        method: 'POST',
        token,
        body: {
          anchor_node_id: selectedNodeId,
          relation_type: payload.relation_type,
          ...payload.manual
        }
      });
      setTree(data.graph);
      setSelectedNodeId(data.created_node_id || selectedNodeId);
      showSuccess('Yangi oila a’zosi qo‘shildi.');
    } else {
      const data = await apiRequest('/api/nodes/invite', {
        method: 'POST',
        token,
        body: {
          anchor_node_id: selectedNodeId,
          relation_type: payload.relation_type,
          to_unique_id: payload.to_unique_id
        }
      });
      setTree(data.graph);
      showSuccess('Taklif yuborildi va pending holatida turibdi.');
      await loadNode(selectedNodeId);
    }
  }

  async function handleInvitationAction(invitationId, action) {
    const data = await apiRequest(`/api/invitations/${invitationId}/${action}`, {
      method: 'POST',
      token
    });
    setTree(data.graph);
    showSuccess(
      action === 'accept'
        ? 'Taklif qabul qilindi va oilalar ulandi.'
        : 'Taklif rad etildi.'
    );
  }

  async function handleNodeSave(event) {
    event.preventDefault();
    if (!selectedNode) {
      return;
    }

    setSavingNode(true);

    try {
      const data = await apiRequest(`/api/nodes/${selectedNode.id}`, {
        method: 'PUT',
        token,
        body: nodeForm
      });
      setSelectedNode(data.node);

      if (nodeAvatarFile) {
        const avatarForm = new FormData();
        avatarForm.append('avatar', nodeAvatarFile);
        const avatarData = await apiRequest(`/api/nodes/${selectedNode.id}/avatar`, {
          method: 'POST',
          token,
          body: avatarForm
        });

        setSelectedNode(avatarData.node);

        if (avatarData.user) {
          onUserUpdate(avatarData.user);
        }
      }

      if (selectedNode.linked_user_id === user.id) {
        const me = await apiRequest('/api/auth/me', { token });
        onUserUpdate(me.user);
      }

      await loadTree();
      await loadNode(selectedNode.id);
      showSuccess('Tugun ma’lumotlari yangilandi.');
    } catch (error) {
      setFlash({ type: 'error', text: error.message });
    } finally {
      setSavingNode(false);
    }
  }

  async function handleNodeAvatarRemove() {
    if (!selectedNode) {
      return;
    }

    setSavingNode(true);

    try {
      const data = await apiRequest(`/api/nodes/${selectedNode.id}/avatar`, {
        method: 'DELETE',
        token
      });
      setSelectedNode(data.node);
      setNodeAvatarFile(null);

      if (data.user) {
        onUserUpdate(data.user);
      }

      await loadTree();
      await loadNode(selectedNode.id);
      showSuccess('Tugundagi rasm olib tashlandi.');
    } catch (error) {
      setFlash({ type: 'error', text: error.message });
    } finally {
      setSavingNode(false);
    }
  }

  async function handleCommentCreate(event) {
    event.preventDefault();

    try {
      const data = await apiRequest(`/api/nodes/${selectedNode.id}/comments`, {
        method: 'POST',
        token,
        body: {
          content: commentDraft
        }
      });
      setSelectedNode(data.node);
      setCommentDraft('');
      showSuccess('Comment qo‘shildi.');
    } catch (error) {
      setFlash({ type: 'error', text: error.message });
    }
  }

  async function handleCommentSave(commentId) {
    try {
      const data = await apiRequest(`/api/comments/${commentId}`, {
        method: 'PUT',
        token,
        body: {
          content: editingCommentContent
        }
      });
      setSelectedNode(data.node);
      setEditingCommentId(null);
      setEditingCommentContent('');
      showSuccess('Comment yangilandi.');
    } catch (error) {
      setFlash({ type: 'error', text: error.message });
    }
  }

  function dismissOnboarding() {
    localStorage.setItem(`shajara-onboarding-${user.id}`, 'done');
    setOnboardingOpen(false);
  }

  const selectedGraphNode = tree?.nodes.find((node) => node.id === selectedNodeId) || null;
  const flowGraph = buildFlowGraph(tree, (nodeId) => setSelectedNodeId(Number(nodeId)));

  return (
    <div className="min-h-screen px-4 py-4 sm:px-6">
      <div className="mx-auto max-w-[1800px]">
        <header className="panel mb-4 flex flex-col gap-5 p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.26em] text-teal-600">
              Oila Shajarasi
            </p>
            <h1 className="mt-2 text-3xl font-semibold text-slate-950">
              Xush kelibsiz, {user.first_name}
            </h1>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              Sizning oilaviy ID: <span className="font-semibold text-slate-800">{user.unique_family_id}</span>.
              Daraxtda o‘zingizning pozitsiyangiz avtomatik ko‘rinadi.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="rounded-3xl bg-slate-100 px-4 py-3 text-sm text-slate-600">
              <span className="font-semibold text-slate-900">{tree?.stats.memberCount || 0}</span>{' '}
              a’zo,{' '}
              <span className="font-semibold text-slate-900">{tree?.incomingInvitations.length || 0}</span>{' '}
              kutilayotgan taklif
            </div>
            <button className="btn-secondary" onClick={() => setProfileModalOpen(true)} type="button">
              <Edit3 size={16} />
              Profil
            </button>
            <button className="btn-secondary" onClick={onLogout} type="button">
              <LogOut size={16} />
              Chiqish
            </button>
          </div>
        </header>

        {flash ? (
          <div
            className={`mb-4 rounded-3xl px-5 py-4 text-sm font-medium ${
              flash.type === 'success'
                ? 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border border-rose-200 bg-rose-50 text-rose-700'
            }`}
          >
            {flash.text}
          </div>
        ) : null}

        <div className="grid gap-4 xl:grid-cols-[320px,1fr,360px]">
          <aside className="space-y-4">
            <section className="panel p-5">
              <SectionTitle icon={UsersRound} title="Sizning profilingiz" />
              <div className="rounded-3xl bg-gradient-to-r from-teal-500/10 to-cyan-500/10 p-4">
                <div className="flex items-center gap-4">
                  <AvatarBadge
                    avatarUrl={user.avatar_url}
                    firstName={user.first_name}
                    lastName={user.last_name}
                    size="lg"
                  />
                  <div>
                    <p className="text-lg font-semibold text-slate-950">
                      {user.first_name} {user.last_name}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">{user.email}</p>
                    <p className="mt-2 inline-flex rounded-full bg-white px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-teal-700">
                      {user.unique_family_id}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            <section className="panel p-5">
              <SectionTitle
                action={
                  <button className="btn-primary" onClick={() => setAddModalOpen(true)} type="button">
                    <Plus size={15} />
                    Oila qo‘sh
                  </button>
                }
                icon={Plus}
                title="Oila qo‘shish"
              />
              <div className="grid gap-3">
                {Object.entries(relationLabels).map(([key, label]) => (
                  <button
                    className="choice-button"
                    key={key}
                    onClick={() => {
                      openAddRelative(key);
                    }}
                    type="button"
                  >
                    <span>{label}</span>
                    <span className="mt-1 text-xs font-normal text-slate-500">
                      {relationDescriptions[key]}
                    </span>
                  </button>
                ))}
              </div>
              <p className="mt-4 text-sm leading-6 text-slate-500">
                Avval daraxtdan odamni tanlang, keyin aynan o‘sha odamga ota, ona,
                o‘g‘il yoki qiz qo‘shing. Shu usul bilan bobodan yuqori avlodlarni ham
                zanjir bo‘lib kiritish osonlashadi.
              </p>
            </section>

            <section className="panel p-5">
              <SectionTitle icon={Bell} title="Kiruvchi takliflar" />
              <div className="space-y-3">
                {tree?.incomingInvitations.length ? (
                  tree.incomingInvitations.map((invitation) => (
                    <InvitationCard
                      invitation={invitation}
                      key={invitation.id}
                      onAccept={(id) => handleInvitationAction(id, 'accept')}
                      onReject={(id) => handleInvitationAction(id, 'reject')}
                    />
                  ))
                ) : (
                  <EmptyState text="Hozircha sizga kelgan family invitation yo‘q." />
                )}
              </div>
            </section>

            <section className="panel p-5">
              <SectionTitle icon={Send} title="Yuborilgan takliflar" />
              <div className="space-y-3">
                {tree?.outgoingInvitations.length ? (
                  tree.outgoingInvitations.map((invitation) => (
                    <InvitationCard invitation={invitation} key={invitation.id} type="outgoing" />
                  ))
                ) : (
                  <EmptyState text="Pending takliflar bu yerda ko‘rinadi." />
                )}
              </div>
            </section>

            <section className="panel p-5">
              <SectionTitle icon={History} title="Arxiv" />
              <ArchiveList
                emptyText="Bu oilaviy daraxt uchun arxiv yozuvlari hozircha yo‘q."
                entries={tree?.archiveEntries?.slice(0, 12)}
              />
            </section>
          </aside>

          <main className="panel min-h-[75vh] overflow-hidden p-0">
            <div className="border-b border-white/60 px-5 py-4 sm:px-6">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.24em] text-teal-600">
                    Interaktiv daraxt
                  </p>
                  <h2 className="mt-2 text-2xl font-semibold text-slate-950">
                    {selectedGraphNode
                      ? `${selectedGraphNode.first_name} ${selectedGraphNode.last_name} atrofidagi shajara`
                      : 'Oilaviy daraxt'}
                  </h2>
                </div>
                <div className="rounded-full bg-slate-100 px-4 py-2 text-sm text-slate-500">
                  Zoom, pan va tugunga bosib detail ko‘ring
                </div>
              </div>
              {selectedGraphNode ? (
                <div className="mt-4 rounded-3xl border border-teal-100 bg-teal-50/70 px-4 py-3 text-sm leading-6 text-slate-600">
                  <span className="font-semibold text-slate-900">
                    Faol odam:
                  </span>{' '}
                  {selectedGraphNode.first_name} {selectedGraphNode.last_name}. Agar boboni
                  qo‘shmoqchi bo‘lsangiz, avval otasini tanlang, keyin yana uning
                  <span className="font-semibold text-slate-900"> otasini </span>
                  qo‘shing.
                </div>
              ) : null}
            </div>

            <div className="relative h-[70vh] min-h-[560px]">
              {treeLoading ? (
                <div className="flex h-full items-center justify-center">
                  <div className="flex items-center gap-3 rounded-full bg-white px-5 py-3 text-sm font-medium text-slate-600 shadow-lg">
                    <LoaderCircle className="animate-spin" size={18} />
                    Shajara yuklanmoqda...
                  </div>
                </div>
              ) : (
                <ReactFlow
                  defaultViewport={{ x: 400, y: 60, zoom: 0.8 }}
                  edges={flowGraph.edges}
                  fitView
                  fitViewOptions={{ padding: 0.25 }}
                  nodes={flowGraph.nodes}
                  nodeTypes={nodeTypes}
                >
                  <Controls />
                  <MiniMap
                    className="!bg-white/85"
                    maskColor="rgba(13, 148, 136, 0.08)"
                    pannable
                  />
                  <Background
                    color="#99f6e4"
                    gap={24}
                    size={1.3}
                    variant={BackgroundVariant.Dots}
                  />
                </ReactFlow>
              )}
            </div>
          </main>

          <aside className="panel p-5">
            <SectionTitle icon={MessageSquare} title="Tugun tafsilotlari" />
            {detailLoading ? (
              <div className="flex items-center gap-3 rounded-3xl bg-slate-100 px-4 py-4 text-sm text-slate-500">
                <LoaderCircle className="animate-spin" size={16} />
                Tugun ma’lumotlari yuklanmoqda...
              </div>
            ) : selectedNode ? (
              <div className="space-y-6">
                <div className="rounded-3xl bg-gradient-to-r from-teal-500/10 to-cyan-500/10 p-4">
                  <div className="flex items-center gap-4">
                    <AvatarBadge
                      avatarUrl={selectedNode.avatar_url}
                      firstName={selectedNode.first_name}
                      lastName={selectedNode.last_name}
                      size="lg"
                    />
                    <div>
                      <p className="text-xl font-semibold text-slate-950">
                        {selectedNode.first_name} {selectedNode.last_name}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2 text-xs">
                        {selectedNode.birth_year ? (
                          <span className="rounded-full bg-white px-3 py-1 font-semibold text-slate-700">
                            {selectedNode.birth_year}
                          </span>
                        ) : null}
                        {selectedNode.unique_family_id ? (
                          <span className="rounded-full bg-cyan-500/10 px-3 py-1 font-semibold text-cyan-700">
                            {selectedNode.unique_family_id}
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-500/10 px-3 py-1 font-semibold text-amber-700">
                            Oddiy tugun
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-3xl border border-slate-200 bg-slate-50/80 p-4">
                  <div className="mb-3 flex items-center gap-2">
                    <div className="rounded-2xl bg-teal-500/10 p-2 text-teal-700">
                      <Plus size={16} />
                    </div>
                    <div>
                      <p className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-700">
                        Shu odamga qarindosh qo‘shish
                      </p>
                      <p className="mt-1 text-sm text-slate-500">
                        Hozir qo‘shiladigan barcha a’zolar {selectedNode.first_name}{' '}
                        {selectedNode.last_name} ga ulanadi.
                      </p>
                    </div>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {Object.entries(relationLabels).map(([key, label]) => (
                      <button
                        className="choice-button"
                        key={key}
                        onClick={() => openAddRelative(key)}
                        type="button"
                      >
                        <span>{label}</span>
                        <span className="mt-1 text-xs font-normal text-slate-500">
                          {selectedNode.first_name} {selectedNode.last_name} uchun{' '}
                          {selectedPersonRelationLabels[key].toLowerCase()} sifatida
                          qo‘shiladi.
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {selectedNode.is_managed_by_current_user ? (
                  <form className="space-y-4" onSubmit={handleNodeSave}>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className="field">
                        <span>Ism</span>
                        <div className="input-shell">
                          <UserRound size={16} />
                          <input
                            onChange={(event) =>
                              setNodeForm((current) => ({
                                ...current,
                                first_name: event.target.value
                              }))
                            }
                            value={nodeForm.first_name}
                          />
                        </div>
                      </label>
                      <label className="field">
                        <span>Familiya</span>
                        <div className="input-shell">
                          <UserRound size={16} />
                          <input
                            onChange={(event) =>
                              setNodeForm((current) => ({
                                ...current,
                                last_name: event.target.value
                              }))
                            }
                            value={nodeForm.last_name}
                          />
                        </div>
                      </label>
                    </div>

                    <label className="field">
                      <span>Tug‘ilgan yil</span>
                      <div className="input-shell">
                        <CalendarDays size={16} />
                        <input
                          onChange={(event) =>
                            setNodeForm((current) => ({
                              ...current,
                              birth_year: event.target.value
                            }))
                          }
                          type="number"
                          value={nodeForm.birth_year}
                        />
                      </div>
                    </label>

                    <label className="field">
                      <span>Node bio / ma’lumot</span>
                      <textarea
                        className="textarea-shell"
                        onChange={(event) =>
                          setNodeForm((current) => ({
                            ...current,
                            notes: event.target.value
                          }))
                        }
                        rows={5}
                        value={nodeForm.notes}
                      />
                    </label>

                    <label className="field">
                      <span>Rasm yangilash</span>
                      <div className="rounded-3xl border border-dashed border-slate-300 bg-slate-50 px-4 py-4">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2 text-sm text-slate-500">
                            <Camera size={16} />
                            Profil rasmi yuklash
                          </div>
                          <input
                            onChange={(event) =>
                              setNodeAvatarFile(event.target.files?.[0] || null)
                            }
                            type="file"
                          />
                        </div>
                        <div className="mt-4 flex justify-end">
                          {selectedNode.avatar_url ? (
                            <button
                              className="btn-secondary"
                              disabled={savingNode}
                              onClick={handleNodeAvatarRemove}
                              type="button"
                            >
                              <Trash2 size={16} />
                              Rasmni olib tashlash
                            </button>
                          ) : null}
                        </div>
                      </div>
                    </label>

                    <button className="btn-primary w-full" disabled={savingNode} type="submit">
                      {savingNode ? 'Saqlanmoqda...' : 'Tugunni saqlash'}
                      <Save size={16} />
                    </button>
                  </form>
                ) : (
                  <div className="rounded-3xl bg-slate-50 p-4">
                    <p className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500">
                      Ma’lumot
                    </p>
                    <p className="mt-3 text-sm leading-7 text-slate-600">
                      {selectedNode.notes || 'Hozircha qisqacha ma’lumot kiritilmagan.'}
                    </p>
                  </div>
                )}

                <div>
                  <SectionTitle icon={MessageSquare} title="Commentlar" />
                  <form className="mb-4 space-y-3" onSubmit={handleCommentCreate}>
                    <textarea
                      className="textarea-shell"
                      onChange={(event) => setCommentDraft(event.target.value)}
                      placeholder="Hayoti, esdalik yoki izoh qoldiring..."
                      rows={3}
                      value={commentDraft}
                    />
                    <button className="btn-primary w-full" type="submit">
                      <Send size={16} />
                      Comment yozish
                    </button>
                  </form>

                  <div className="space-y-3">
                    {selectedNode.comments.length ? (
                      selectedNode.comments.map((comment) => (
                        <div className="rounded-3xl border border-slate-200 bg-white/70 p-4" key={comment.id}>
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <p className="text-sm font-semibold text-slate-900">
                                {comment.author_first_name} {comment.author_last_name}
                              </p>
                              <p className="text-xs text-slate-400">
                                {dayjs(comment.updated_at).format('DD.MM.YYYY HH:mm')}
                              </p>
                            </div>
                            {comment.can_edit ? (
                              <button
                                className="icon-button"
                                onClick={() => {
                                  setEditingCommentId(comment.id);
                                  setEditingCommentContent(comment.content);
                                }}
                                type="button"
                              >
                                <Edit3 size={15} />
                              </button>
                            ) : null}
                          </div>

                          {editingCommentId === comment.id ? (
                            <div className="mt-3 space-y-3">
                              <textarea
                                className="textarea-shell"
                                onChange={(event) =>
                                  setEditingCommentContent(event.target.value)
                                }
                                rows={3}
                                value={editingCommentContent}
                              />
                              <div className="flex gap-2">
                                <button
                                  className="btn-primary flex-1"
                                  onClick={() => handleCommentSave(comment.id)}
                                  type="button"
                                >
                                  <Save size={15} />
                                  Saqlash
                                </button>
                                <button
                                  className="btn-secondary flex-1"
                                  onClick={() => {
                                    setEditingCommentId(null);
                                    setEditingCommentContent('');
                                  }}
                                  type="button"
                                >
                                  Bekor qilish
                                </button>
                              </div>
                            </div>
                          ) : (
                            <p className="mt-3 text-sm leading-7 text-slate-600">
                              {comment.content}
                            </p>
                          )}
                        </div>
                      ))
                    ) : (
                      <EmptyState text="Bu tugun uchun hali commentlar yo‘q." />
                    )}
                  </div>
                </div>

                <div>
                  <SectionTitle icon={History} title="Tugun arxivi" />
                  <ArchiveList
                    emptyText="Bu tugun uchun o‘zgarishlar arxivi hali yo‘q."
                    entries={selectedNode.archiveEntries}
                  />
                </div>
              </div>
            ) : (
              <EmptyState text="Chapdagi daraxtdan tugun tanlang." />
            )}
          </aside>
        </div>
      </div>

      <AddRelativeModal
        onClose={() => setAddModalOpen(false)}
        onSubmit={handleAddRelative}
        open={addModalOpen}
        initialRelation={preferredRelation}
        selectedNode={selectedGraphNode}
      />
      <ProfileModal
        onClose={() => setProfileModalOpen(false)}
        onProfileSaved={loadTree}
        onUserUpdate={onUserUpdate}
        open={profileModalOpen}
        token={token}
        user={user}
      />
      <OnboardingModal
        onClose={dismissOnboarding}
        onPick={(relationType) => {
          setPreferredRelation(relationType);
          setAddModalOpen(true);
          dismissOnboarding();
        }}
        open={onboardingOpen}
      />
    </div>
  );
}
