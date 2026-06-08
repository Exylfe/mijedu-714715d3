import { toast } from 'sonner';

const APP_URL = 'https://mijedumw.pages.dev';

export interface ShareProductInput {
  id: string;
  title: string;
  description?: string | null;
}

export async function shareProduct({ id, title, description }: ShareProductInput) {
  const url = `${APP_URL}/product/${id}`;
  const shortDesc = (description || '').replace(/\s+/g, ' ').trim().slice(0, 140);
  const text = `Check out this on Mijedu marketplace!\nDownload the app: ${APP_URL}\n${shortDesc ? shortDesc + '\n' : ''}`;
  const shareTitle = `${title} - Found on Mijedu`;

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: shareTitle, text, url });
      return;
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      // fall through to clipboard
    }
  }

  try {
    await navigator.clipboard.writeText(`${shareTitle}\n${text}${url}`);
    toast.success('Link copied!');
  } catch {
    toast.error('Could not share. Try again.');
  }
}
