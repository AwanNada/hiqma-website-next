const path = require('path');
const { randomUUID } = require('crypto');

async function uploadPublicImage(file, folder) {
  const { put } = await import('@vercel/blob');
  const extension = path.extname(file.originalname).toLowerCase();

  const blob = await put(`${folder}/${randomUUID()}${extension}`, file.buffer, {
    access: 'public',
    contentType: file.mimetype
  });

  return blob.url;
}

async function deletePublicImage(url) {
  if (typeof url !== 'string') return;

  let hostname;
  try {
    hostname = new URL(url).hostname;
  } catch {
    return;
  }

  if (!hostname.endsWith('.public.blob.vercel-storage.com')) return;

  const { del } = await import('@vercel/blob');
  await del(url);
}

module.exports = { uploadPublicImage, deletePublicImage };