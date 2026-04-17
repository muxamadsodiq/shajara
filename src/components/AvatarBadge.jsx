export default function AvatarBadge({
  avatarUrl,
  firstName,
  lastName,
  size = 'md'
}) {
  const initials = `${firstName?.[0] || ''}${lastName?.[0] || ''}`.toUpperCase();
  const sizeClass =
    size === 'lg'
      ? 'h-16 w-16 text-xl'
      : size === 'sm'
        ? 'h-10 w-10 text-sm'
        : 'h-12 w-12 text-base';

  if (avatarUrl) {
    return (
      <img
        className={`${sizeClass} rounded-full border border-white/80 object-cover shadow-md`}
        src={avatarUrl}
        alt={`${firstName} ${lastName}`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} flex items-center justify-center rounded-full bg-gradient-to-br from-teal-500 to-cyan-500 font-semibold text-white shadow-md`}
    >
      {initials || 'O'}
    </div>
  );
}
