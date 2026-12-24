export const avatarOf = (p: { photo_url?: string | null; sex?: string }) =>
  p.photo_url || `${import.meta.env.BASE_URL}avatar-${p.sex === 'M' ? 'male' : p.sex === 'F' ? 'female' : 'unknown'}.jpg`;
