import { Handle, Position } from '@xyflow/react';
import { CalendarDays, Link as LinkIcon, Sparkles } from 'lucide-react';
import AvatarBadge from './AvatarBadge.jsx';

export default function FamilyNode({ data }) {
  const isCurrent = data.is_current_user_node;

  return (
    <button
      className={`family-node-card ${isCurrent ? 'family-node-current' : ''}`}
      onClick={() => data.onSelectNode(data.id)}
      type="button"
    >
      <Handle className="opacity-0" position={Position.Top} type="target" />
      <div className="flex items-start gap-3">
        <AvatarBadge
          avatarUrl={data.avatar_url}
          firstName={data.first_name}
          lastName={data.last_name}
        />
        <div className="min-w-0 flex-1 text-left">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-base font-semibold text-slate-950">
              {data.first_name} {data.last_name}
            </p>
            {isCurrent ? (
              <span className="rounded-full bg-teal-500/12 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-teal-700">
                Siz
              </span>
            ) : null}
          </div>

          <div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-500">
            {data.birth_year ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1">
                <CalendarDays size={12} />
                {data.birth_year}
              </span>
            ) : null}
            {data.unique_family_id ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500/10 px-2.5 py-1 text-cyan-700">
                <LinkIcon size={12} />
                {data.unique_family_id}
              </span>
            ) : null}
            {data.pending_invitation_count ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2.5 py-1 text-amber-700">
                <Sparkles size={12} />
                {data.pending_invitation_count} pending
              </span>
            ) : null}
          </div>
        </div>
      </div>
      <Handle className="opacity-0" position={Position.Bottom} type="source" />
    </button>
  );
}
