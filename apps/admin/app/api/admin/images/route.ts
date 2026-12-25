import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseServiceClient } from '@stoncrops/shared/server';
import { audit, withAdmin } from '../../../../lib/session';

const PRODUCT_ID = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
const MAX_FILE_SIZE = 4 * 1024 * 1024; // Vercel rejects request bodies above 4.5 MB

const updateSchema = z.object({
  imageId: z.string().uuid(),
  isPrimary: z.boolean().optional(),
  caption: z.string().trim().max(200).optional(),
  sortOrder: z.number().int().min(0).max(1000).optional(),
});

/** Read the real type from the file's first bytes; its name and claimed type can lie. */
function detectImage(b: Buffer): { ext: string; mime: string } | null {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: 'jpg', mime: 'image/jpeg' };
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { ext: 'png', mime: 'image/png' };
  }
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

const bad = (error: string) => NextResponse.json({ error }, { status: 400 });

async function clearPrimary() {
  const { error } = await getSupabaseServiceClient()
    .from('product_images')
    .update({ is_primary: false })
    .eq('product_id', PRODUCT_ID);
  if (error) throw error;
}

export const GET = withAdmin(async () => {
  const { data, error } = await getSupabaseServiceClient()
    .from('product_images')
    .select('*')
    .order('is_primary', { ascending: false })
    .order('sort_order', { ascending: true });
  if (error) throw error;
  return NextResponse.json({ images: data });
});

export const POST = withAdmin(async (req, session) => {
  const form = await req.formData();
  const file = form.get('file');
  if (!(file instanceof File)) return bad('No image file provided');
  if (file.size > MAX_FILE_SIZE) return bad('Photo is larger than 4 MB.');

  const buffer = Buffer.from(await file.arrayBuffer());
  const type = detectImage(buffer);
  if (!type) return bad('Only JPEG, PNG and WebP photos are allowed.');

  const caption = String(form.get('caption') || 'STONCROPS Garment Photograph').trim().slice(0, 200);
  const isPrimary = form.get('isPrimary') === 'true';
  const sortOrder = Math.min(1000, Math.max(0, parseInt(String(form.get('sortOrder')), 10) || 0));

  const supabase = getSupabaseServiceClient();
  const bucket = supabase.storage.from(process.env.NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET || 'product-images');
  const fileName = `${crypto.randomUUID()}.${type.ext}`;
  const { error: uploadError } = await bucket.upload(fileName, buffer, { contentType: type.mime });
  if (uploadError) throw uploadError;

  if (isPrimary) await clearPrimary();
  const { data, error } = await supabase
    .from('product_images')
    .insert({
      product_id: PRODUCT_ID,
      image_url: bucket.getPublicUrl(fileName).data.publicUrl,
      alt_text: caption,
      caption,
      is_primary: isPrimary,
      sort_order: sortOrder,
    })
    .select()
    .single();
  if (error) throw error;
  await audit(session, 'upload_image', 'product_images', data.id);
  return NextResponse.json({ success: true, image: data });
});

export const PATCH = withAdmin(async (req, session) => {
  const parsed = updateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return bad('Invalid image update');
  const { imageId, isPrimary, caption, sortOrder } = parsed.data;

  if (isPrimary) await clearPrimary();
  const update = {
    ...(isPrimary !== undefined && { is_primary: isPrimary }),
    ...(caption !== undefined && { caption, alt_text: caption }),
    ...(sortOrder !== undefined && { sort_order: sortOrder }),
  };
  const { data, error } = await getSupabaseServiceClient()
    .from('product_images')
    .update(update)
    .eq('id', imageId)
    .select()
    .single();
  if (error) throw error;
  await audit(session, 'update_image', 'product_images', imageId, update);
  return NextResponse.json({ success: true, image: data });
});

export const DELETE = withAdmin(async (req, session) => {
  const id = z.string().uuid().safeParse(req.nextUrl.searchParams.get('id'));
  if (!id.success) return bad('Image ID required');
  const { error } = await getSupabaseServiceClient().from('product_images').delete().eq('id', id.data);
  if (error) throw error;
  await audit(session, 'delete_image', 'product_images', id.data);
  return NextResponse.json({ success: true });
});
