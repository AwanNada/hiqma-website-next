function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (secret && secret.trim().length >= 32) {
    return secret.trim();
  }

  if (process.env.NODE_ENV === 'production' || process.env.VERCEL) {
    throw new Error('JWT_SECRET wajib disetel (minimal 32 karakter) di production.');
  }

  return 'dev_only_fallback_secret_hiqma_local';
}

module.exports = { getJwtSecret };